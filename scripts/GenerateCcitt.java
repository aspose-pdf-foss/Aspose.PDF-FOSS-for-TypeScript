import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.plugins.tiff.TIFFDirectory;
import static javax.imageio.plugins.tiff.BaselineTIFFTagSet.*;

/** Run from the repository root with java scripts/GenerateCcitt.java (ickw). */
class GenerateCcitt {
    public static void main(String[] args) throws Exception {
        int width = 4940;
        int[][] edges = {{100, 200, 2200, 4900}, {103, 197, 2203, 4897}};
        var image = new BufferedImage(width, edges.length, BufferedImage.TYPE_BYTE_BINARY);
        for (int y = 0; y < edges.length; y++) {
            int[] e = edges[y];
            for (int x = 0; x < width; x++) {
                boolean black = (e[0] <= x && x < e[1]) || (e[2] <= x && x < e[3]);
                image.setRGB(x, y, black ? 0xff000000 : 0xffffffff);
            }
        }

        var writer = ImageIO.getImageWritersByFormatName("TIFF").next();
        var bytes = new ByteArrayOutputStream();
        try (var out = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(out);
            var param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionType("CCITT T.4");
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }

        // Take the complete strip as written, including its end-of-facsimile framing.
        byte[] tiff = bytes.toByteArray();
        var reader = ImageIO.getImageReadersByFormatName("TIFF").next();
        try (var in = ImageIO.createImageInputStream(new ByteArrayInputStream(tiff))) {
            reader.setInput(in);
            var dir = TIFFDirectory.createFromMetadata(reader.getImageMetadata(0));
            var offsets = dir.getTIFFField(TAG_STRIP_OFFSETS);
            if (offsets.getCount() != 1 || dir.getTIFFField(TAG_T4_OPTIONS).getAsInt(0) != 1
                    || dir.getTIFFField(TAG_PHOTOMETRIC_INTERPRETATION).getAsInt(0) != 0)
                throw new IllegalStateException("Expected one mixed Group 3 strip with white at zero");
            int start = offsets.getAsInt(0);
            int length = dir.getTIFFField(TAG_STRIP_BYTE_COUNTS).getAsInt(0);
            var decoded = reader.read(0);
            for (int y = 0; y < edges.length; y++)
                for (int x = 0; x < width; x++)
                    if (image.getRGB(x, y) != decoded.getRGB(x, y))
                        throw new IllegalStateException("TIFF pixel mismatch at " + x + "," + y);
            Files.write(Path.of("test/fixtures/ccitt/java_g3_2d.fax"),
                    Arrays.copyOfRange(tiff, start, start + length));
        } finally {
            reader.dispose();
        }
    }
}

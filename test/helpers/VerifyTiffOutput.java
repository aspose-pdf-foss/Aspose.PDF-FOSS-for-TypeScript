import java.awt.image.BufferedImage;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.plugins.tiff.TIFFDirectory;
import javax.imageio.stream.ImageInputStream;

class VerifyTiffOutput {
    public static void main(String[] args) throws Exception {
        verify(Path.of(args[0], "lzw.tif"), 5);
        verify(Path.of(args[0], "packbits.tif"), 32773);
        verify(Path.of(args[0], "g3.tif"), 3);
    }

    static void verify(Path path, int compression) throws Exception {
        ImageReader reader = ImageIO.getImageReadersByFormatName("TIFF").next();
        try (ImageInputStream in = ImageIO.createImageInputStream(path.toFile())) {
            reader.setInput(in);
            if (reader.getNumImages(true) != 2) throw new AssertionError(path + " page count");
            for (int page = 0; page < 2; page++) {
                var dir = TIFFDirectory.createFromMetadata(reader.getImageMetadata(page));
                if (dir.getTIFFField(259).getAsInt(0) != compression)
                    throw new AssertionError(path + " compression on page " + page);
                BufferedImage img = reader.read(page);
                boolean fax = compression == 3;
                if (fax && dir.getTIFFField(292).getAsLong(0) != 0)
                    throw new AssertionError(path + " expected one-dimensional T.4");
                int width = fax ? 2689 + 2 * page : (page == 0 ? 129 : 257);
                int height = fax ? 199 : 200;
                if (img.getWidth() != width || img.getHeight() != height)
                    throw new AssertionError(path + " dimensions on page " + page);
                for (int y = 0; y < height; y++) {
                    for (int x = 0; x < width; x++) {
                        int expected = x < width - 7 ? 0xffff0000 : 0xffffffff;
                        if (fax) {
                            boolean black = y >= 194 ? x >= 7 : y > 0 && x < width - 7;
                            expected = black ? 0xff000000 : 0xffffffff;
                        }
                        if (img.getRGB(x, y) != expected)
                            throw new AssertionError(path + " page " + page + " at " + x + "," + y);
                    }
                }
            }
        } finally {
            reader.dispose();
        }
    }
}

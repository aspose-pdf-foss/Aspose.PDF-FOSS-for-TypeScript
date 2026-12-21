import java.awt.image.BufferedImage;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.plugins.tiff.TIFFDirectory;
import javax.imageio.stream.ImageInputStream;

class VerifyTiffOutput {
    public static void main(String[] args) throws Exception {
        verify(Path.of(args[0], "lzw.tif"), 5, 0);
        verify(Path.of(args[0], "packbits.tif"), 32773, 0);
        verify(Path.of(args[0], "g3.tif"), 3, 0);
        verify(Path.of(args[0], "bradley.tif"), 4, 0);
        verify(Path.of(args[0], "quantized.tif"), 8, 4);
        verify(Path.of(args[0], "mapped.tif"), 8, 8);
        verifyIndexed(Path.of(args[0], "indexed-none.tif"), 1);
        verifyIndexed(Path.of(args[0], "indexed-deflate.tif"), 8);
        verifyIndexed(Path.of(args[0], "indexed-lzw.tif"), 5);
        verifyIndexed(Path.of(args[0], "indexed-packbits.tif"), 32773);
    }

    static void verifyIndexed(Path path, int compression) throws Exception {
        ImageReader reader = ImageIO.getImageReadersByFormatName("TIFF").next();
        try (ImageInputStream in = ImageIO.createImageInputStream(path.toFile())) {
            reader.setInput(in);
            if (reader.getNumImages(true) != 2) throw new AssertionError(path + " page count");
            for (int page = 0; page < 2; page++) {
                int bits = page == 0 ? 4 : 8, colors = 1 << bits;
                int width = page == 0 ? 513 : 257, height = 257;
                var dir = TIFFDirectory.createFromMetadata(reader.getImageMetadata(page));
                if (dir.getTIFFField(258).getAsInt(0) != bits || dir.getTIFFField(259).getAsInt(0) != compression
                    || dir.getTIFFField(262).getAsInt(0) != 3 || dir.getTIFFField(277).getAsInt(0) != 1
                    || dir.getTIFFField(273).getCount() != 2 || dir.getTIFFField(279).getCount() != 2
                    || dir.getTIFFField(278).getAsInt(0) != 255)
                    throw new AssertionError(path + " directory " + page);
                var map = dir.getTIFFField(320);
                if (map.getCount() != 3 * colors || map.getType() != 3)
                    throw new AssertionError(path + " ColorMap type or count");
                for (int i = 0; i < colors; i++) {
                    if (map.getAsInt(i) != 257 * i || map.getAsInt(colors + i) != 257 * (255 - i)
                        || map.getAsInt(2 * colors + i) != 257 * ((37 * i + 19) & 255))
                        throw new AssertionError(path + " ColorMap entry " + i);
                }
                BufferedImage img = reader.read(page);
                if (img.getWidth() != width || img.getHeight() != height)
                    throw new AssertionError(path + " dimensions on page " + page);
                for (int y = 0; y < height; y++) {
                    for (int x = 0; x < width; x++) {
                        int i = (y * width + x) % colors;
                        int expected = 0xff000000 | (i << 16) | ((255 - i) << 8) | ((37 * i + 19) & 255);
                        if (img.getRGB(x, y) != expected)
                            throw new AssertionError(path + " page " + page + " at " + x + "," + y);
                    }
                }
            }
        } finally {
            reader.dispose();
        }
    }

    static void verify(Path path, int compression, int paletteBits) throws Exception {
        ImageReader reader = ImageIO.getImageReadersByFormatName("TIFF").next();
        try (ImageInputStream in = ImageIO.createImageInputStream(path.toFile())) {
            reader.setInput(in);
            if (reader.getNumImages(true) != 2) throw new AssertionError(path + " page count");
            for (int page = 0; page < 2; page++) {
                var dir = TIFFDirectory.createFromMetadata(reader.getImageMetadata(page));
                if (dir.getTIFFField(259).getAsInt(0) != compression)
                    throw new AssertionError(path + " compression on page " + page);
                if (paletteBits != 0) {
                    if (dir.getTIFFField(258).getAsInt(0) != paletteBits || dir.getTIFFField(262).getAsInt(0) != 3)
                        throw new AssertionError(path + " indexed mode on page " + page);
                    // The custom 8-bit mapper puts white first. The default 4-bit palette starts with red.
                    int green = dir.getTIFFField(320).getAsInt(1 << paletteBits);
                    if (green != (paletteBits == 8 ? 65535 : 0))
                        throw new AssertionError(path + " palette order on page " + page);
                }
                BufferedImage img = reader.read(page);
                boolean fax = compression == 3;
                boolean bradley = compression == 4;
                if (bradley && (dir.getTIFFField(258).getAsInt(0) != 1 || dir.getTIFFField(262).getAsInt(0) != 0))
                    throw new AssertionError(path + " expected one-bit WhiteIsZero");
                if (fax && dir.getTIFFField(292).getAsLong(0) != 0)
                    throw new AssertionError(path + " expected one-dimensional T.4");
                int width = fax ? 2689 + 2 * page : (page == 0 ? 129 : 257);
                int height = fax ? 199 : 200;
                if (img.getWidth() != width || img.getHeight() != height)
                    throw new AssertionError(path + " dimensions on page " + page);
                for (int y = 0; y < height; y++) {
                    for (int x = 0; x < width; x++) {
                        int expected = x < width - 7 ? 0xffff0000 : 0xffffffff;
                        // Only the last red pixel has a lighter neighbor in its radius-one window.
                        if (bradley) expected = x == width - 8 ? 0xff000000 : 0xffffffff;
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

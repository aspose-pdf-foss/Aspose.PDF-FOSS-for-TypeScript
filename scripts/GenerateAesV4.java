import com.itextpdf.io.font.constants.StandardFonts;
import com.itextpdf.kernel.font.PdfFontFactory;
import com.itextpdf.kernel.pdf.*;
import com.itextpdf.kernel.pdf.canvas.PdfCanvas;
import com.itextpdf.kernel.pdf.canvas.parser.PdfTextExtractor;
import java.nio.file.Files;
import java.nio.file.Path;
import static java.nio.charset.StandardCharsets.UTF_8;
import static com.itextpdf.kernel.pdf.EncryptionConstants.*;

/** Optional fixture generator. See test/fixtures/itext-aesv4/PROVENANCE.md. */
class GenerateAesV4 {
    public static void main(String[] args) throws Exception {
        var dir = Files.createDirectories(Path.of("test/fixtures/itext-aesv4"));
        for (boolean clear : new boolean[]{false, true}) {
            var file = dir.resolve(clear ? "clear-xmp.pdf" : "encrypted-xmp.pdf").toString();
            var user = (clear ? "" : "reader").getBytes(UTF_8);
            var owner = "owner".getBytes(UTF_8);
            var options = new WriterProperties().setPdfVersion(PdfVersion.PDF_2_0)
                .setFullCompressionMode(clear).addXmpMetadata()
                .setStandardEncryption(user, owner, ALLOW_PRINTING,
                    ENCRYPTION_AES_GCM | (clear ? DO_NOT_ENCRYPT_METADATA : 0), null);
            try (var pdf = new PdfDocument(new PdfWriter(file, options))) {
                pdf.getDocumentInfo().setTitle("GCM title");
                var page = pdf.addNewPage();
                page.getPdfObject().put(new PdfName("Probe"), new PdfString("GCM string").setHexWriting(true));
                new PdfCanvas(page).beginText().setFontAndSize(PdfFontFactory.createFont(StandardFonts.HELVETICA), 12)
                    .moveText(72, 700).showText("GCM page").endText();
            }
            for (var password : new byte[][]{user, owner}) {
                var reader = new PdfReader(file, new ReaderProperties().setPassword(password));
                try (var pdf = new PdfDocument(reader)) {
                    if (!"GCM title".equals(pdf.getDocumentInfo().getTitle())
                        || !"GCM string".equals(pdf.getPage(1).getPdfObject().getAsString(new PdfName("Probe")).getValue())
                        || !"GCM page".equals(PdfTextExtractor.getTextFromPage(pdf.getPage(1))))
                        throw new AssertionError(file);
                }
            }
        }
    }
}

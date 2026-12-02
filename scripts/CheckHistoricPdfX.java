import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import com.qoppa.pdfPreflight.PDFPreflight;
import com.qoppa.pdfPreflight.profiles.PDFX_1a_2001;
import com.qoppa.pdfPreflight.profiles.PDFX_3_2002;

/** Optional independent check. Run with the jPDFPreflight JAR on the classpath. */
class CheckHistoricPdfX {
    public static void main(String[] args) throws Exception {
        if (args.length != 2) throw new IllegalArgumentException("Expected edition and PDF path");
        var path = Path.of(args[1]);
        var doc = new PDFPreflight(path.toString(), null);
        var results = switch (args[0]) {
            case "1a:2001" -> doc.verifyDocument(new PDFX_1a_2001(), null);
            case "3:2002" -> doc.verifyDocument(new PDFX_3_2002(), null);
            default -> throw new IllegalArgumentException("Unknown historic PDF/X edition");
        };
        var hash = MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(path));
        System.out.printf("%s %s  %s  %s%n", args[0], results.isSuccessful() ? "PASS" : "FAIL",
                HexFormat.of().formatHex(hash), path.getFileName());
        for (var entry : results.getResults()) {
            System.out.printf("  %s: %s%n", entry.getHeader(), entry.getDetail());
        }
        if (!results.isSuccessful()) System.exit(1);
    }
}

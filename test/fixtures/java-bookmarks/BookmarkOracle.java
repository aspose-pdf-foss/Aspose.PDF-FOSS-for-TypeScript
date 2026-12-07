import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.aspose.pdf.Document;
import org.aspose.pdf.ExplicitDestination;
import org.aspose.pdf.GoToAction;
import org.aspose.pdf.GoToURIAction;
import org.aspose.pdf.OutlineCollection;
import org.aspose.pdf.OutlineItemCollection;
import org.aspose.pdf.XYZExplicitDestination;
import org.aspose.pdf.facades.PdfBookmarkEditor;

/** Rebuilds the Java fixtures with a compiled copy of the upstream library. */
public class BookmarkOracle {
    private static OutlineItemCollection item(Document doc, String title, int page) throws Exception {
        OutlineItemCollection node = new OutlineItemCollection(doc.getOutlines());
        node.setTitle(title);
        if (page > 0) {
            node.setDestination(new XYZExplicitDestination(doc.getPages().get(page),
                    Double.NaN, Double.NaN, 0));
        }
        return node;
    }

    private static void writeRows(Iterable<OutlineItemCollection> nodes, String parent,
                                  StringBuilder rows) throws Exception {
        int index = 0;
        for (OutlineItemCollection node : nodes) {
            String path = parent + (++index);
            rows.append(path).append('\t').append(node.getTitle()).append('\t');
            ExplicitDestination dest = node.getDestination();
            if (dest == null) {
                rows.append("none");
            } else {
                XYZExplicitDestination xyz = (XYZExplicitDestination) dest;
                rows.append(xyz.getPageNumber()).append(" XYZ ").append(xyz.getLeft())
                    .append(' ').append(xyz.getTop()).append(' ').append(xyz.getZoom());
            }
            rows.append('\t').append(node.getCount() == 0 ? "leaf" : node.isOpen() ? "open" : "closed")
                .append('\n');
            writeRows(node, path + ".", rows);
        }
    }

    public static void main(String[] args) throws Exception {
        try (Document doc = new Document()) {
            for (int i = 0; i < 3; i++) doc.getPages().add();
            OutlineCollection outlines = doc.getOutlines();
            PdfBookmarkEditor editor = new PdfBookmarkEditor(doc);
            if (args[0].equals("export")) {
                OutlineItemCollection root = item(doc, "Café & <章> \"A\" 'B'", 3);
                outlines.add(root);
                OutlineItemCollection heading = item(doc, "Contents", 0);
                root.add(heading);
                heading.add(item(doc, "Repeat", 1));
                root.add(item(doc, "Repeat", 2));
                outlines.add(item(doc, "Fin", 0));
                editor.exportBookmarksToXML(args[1]);
            } else if (args[0].equals("export-actions")) {
                OutlineItemCollection local = item(doc, "Local action", 0);
                local.setAction(new GoToAction(doc.getPages().get(2)));
                outlines.add(local);
                OutlineItemCollection external = item(doc, "External action", 0);
                external.setAction(new GoToURIAction("https://example.org/"));
                outlines.add(external);
                editor.exportBookmarksToXML(args[1]);
            } else if (args[0].equals("import")) {
                outlines.add(item(doc, "Already here", 1));
                editor.importBookmarksWithXML(args[1]);
                StringBuilder rows = new StringBuilder();
                writeRows(outlines, "", rows);
                Files.writeString(Path.of(args[2]), rows, StandardCharsets.UTF_8);
            } else {
                throw new IllegalArgumentException("Expected export, export-actions, or import");
            }
        }
    }
}

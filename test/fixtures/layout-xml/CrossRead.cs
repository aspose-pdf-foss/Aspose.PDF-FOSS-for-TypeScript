using System;
using System.Globalization;
using System.Linq;
using Aspose.Pdf;
using Aspose.Pdf.Drawing;
using Aspose.Pdf.Text;

static void Check(bool ok, string field)
{
    if (!ok) throw new Exception("Unexpected " + field);
}

CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("fr-FR");
using var doc = new Document();
doc.BindXml(args[0]);
Check(doc.Pages.Count == 2, "page count");
var first = doc.Pages[1];
Check(first.MediaBox.Width == 432.5 && first.MediaBox.Height == 288, "landscape sheet");
Check(Math.Abs(first.PageInfo.Margin.Left - 43.05) < 0.001 && first.PageInfo.Margin.Top == 18, "margins");
var items = first.Paragraphs;
Check(items.Count == 4, "paragraph count");
var title = (TextFragment)items[0];
Check(title.TextState.FontName == "Courier" && title.TextState.FontSize == 13, "inherited font");
var segments = title.Segments.Cast<TextSegment>().ToArray();
Check(segments.Length == 2 && segments[0].Text == "A & B " && segments[1].Text == "<total>"
    && segments[1].TextState.IsBold, "styled segments");
var table = (Table)items[1];
Check(table.DefaultCellTextState.FontSize == 13 && table.ColumnWidths == "72 90" && table.Rows[0].Cells[0].ColSpan == 2
    && table.Rows[1].Cells[0].RowSpan == 2, "table geometry");
var cell = (TextFragment)table.Rows[0].Cells[0].Paragraphs[0];
Check(cell.Segments.Cast<TextSegment>().Single().Text == "Sum", "cell");
var line = (Line)((Graph)items[2]).Shapes[0];
Check(line.PositionArray.SequenceEqual(new float[] { 0, 1, 72, 1 }), "line coordinates");
var image = (Image)items[3];
Check(image.File == "img/a&b.png" && image.FixWidth == 54 && image.FixHeight == 12, "image reference");
var second = doc.Pages[2];
Check(second.MediaBox.Width == 350 && second.MediaBox.Height == 410, "second sheet");
var order = second.Paragraphs.OfType<TextFragment>().ToArray();
Check(order.Length == 2 && order[0].Text == "Order 72"
    && order[1].Segments.Cast<TextSegment>().Single().Text == "Tools & parts", "XSLT output");
Console.WriteLine("Read two TypeScript layout pages with " + typeof(Document).Assembly.FullName);

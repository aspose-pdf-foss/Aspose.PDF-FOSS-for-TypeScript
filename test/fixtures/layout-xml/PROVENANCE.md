# Aspose.PDF layout XML

`layout.xml` was generated with Aspose.PDF FOSS for .NET 26.12.0, commit
`f2031d86385754816d35804717d2e02a6e1ecbd6`, on .NET 9. To reproduce it,
reference the net9.0 assembly from a console project and run this program.
The file reference is deliberately relative. SaveXml writes the name and
the TypeScript test supplies the PNG from memory.

```cs
using Aspose.Pdf;
using Aspose.Pdf.Text;
using Aspose.Pdf.Drawing;

using var doc = new Document();
var page = doc.Pages.Add();
page.SetPageSize(360.5, 420);
page.PageInfo.Margin = new MarginInfo { Left = 25, Right = 30, Top = 35, Bottom = 40 };
var title = new TextFragment("Parts & costs");
title.TextState.FontSize = 16;
title.TextState.IsBold = true;
page.Paragraphs.Add(title);
var table = new Table {
    ColumnWidths = "120 150", RepeatingRowsCount = 1,
    DefaultCellBorder = new BorderInfo(BorderSide.All, 1, Aspose.Pdf.Color.Black)
};
table.Rows.Add().Cells.Add("Wide").ColSpan = 2;
var row = table.Rows.Add();
row.Cells.Add("Tall").RowSpan = 2;
row.Cells.Add("Right");
table.Rows.Add().Cells.Add("Below");
page.Paragraphs.Add(table);
var graph = new Graph(100, 25);
var box = new Aspose.Pdf.Drawing.Rectangle(5, 3, 70, 18);
box.GraphInfo.FillColor = Aspose.Pdf.Color.Red;
graph.Shapes.Add(box);
page.Paragraphs.Add(graph);
page.Paragraphs.Add(new Image { File = "images/logo.png", FixWidth = 42, FixHeight = 17 });
doc.Pages.Add().SetPageSize(500, 300);
doc.SaveXml("layout.xml");
```

The expected sizes and spans come from this program. This checks the
writer's vocabulary and the resulting PDF geometry, without assuming
identical pagination or font metrics across the two engines.

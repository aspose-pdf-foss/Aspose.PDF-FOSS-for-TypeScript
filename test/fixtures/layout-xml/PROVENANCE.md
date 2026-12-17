# Aspose.PDF layout XML

The [generator XML guide](../../../README.md#bind-an-asposepdf-xml-template)
describes the public contract. [Binding tests](../../layout-xml.test.ts)
read the .NET layout and [retention tests](../../layout-xml-save.test.ts)
exercise `SaveXml`, rebinding and a caller-supplied transform. Run both
with `npm test -- test/layout-xml.test.ts test/layout-xml-save.test.ts`.
The tests use the committed transform result. Running the stylesheet and
reading TypeScript output in .NET are separate checks described below.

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

## Check the reopened table

The [binding test](../../layout-xml.test.ts) starts with a Letter page.
After `BindXml`, `Save` and `Document.Open`, the first template page is
`pages[1]`. The test checks four stroked cell rectangles with `GetPaths()`
and independently checks the table model with `GetTables()`.

Expect one table with three rows and two columns. `Wide` spans both
columns. `Tall` starts in the second row and spans the bottom two rows.
`Right` and `Below` both have `col === 1`. No cell has a child table.
The [README example](../../../README.md#read-merged-cells-and-nested-tables)
reproduces the grid without the title, graph, logo or extra pages.

Before `3b8f`, the four borders were correct but extraction placed the
body in a nested table. Run both the fixture and the [nesting controls](../../table-nested.test.ts)
to check that the detector also preserves a real shared-border child.

```sh
npm test -- test/layout-xml.test.ts test/table-nested.test.ts
```

## Read the TypeScript output in .NET

`order.xml` and `order.xsl` are test inputs. To regenerate `transformed.xml`
with .NET's XslCompiledTransform, run this in Windows PowerShell from the
repository root.

```powershell
$dir = (Resolve-Path test/fixtures/layout-xml).Path
$xsl = [System.Xml.Xsl.XslCompiledTransform]::new()
$xsl.Load("$dir/order.xsl")
$out = [System.IO.StringWriter]::new()
$xsl.Transform("$dir/order.xml", $null, $out)
[System.IO.File]::WriteAllText("$dir/transformed.xml", $out.ToString() + "`n")
```

The Vitest helper binds a TypeScript-authored sheet and then supplies this
XSLT result through the application callback. To check the combined layout
with the same .NET assembly as above, put `CrossRead.cs` in a net9.0 console
project as its only source file, reference the assembly and run the following
from the repository root. Set `$project` to that project's path.

```powershell
New-Item -ItemType Directory -Force .tmp | Out-Null
node --import tsx --input-type=module -e "import {buildLayoutXml} from './test/helpers/build-layout-xml.ts'; import {writeFileSync} from 'node:fs'; writeFileSync('.tmp/retained.xml', buildLayoutXml().SaveXml());"
dotnet run --project $project -- .tmp/retained.xml
```

The cross-read passed with version 26.12.0 at the commit above under
`fr-FR`. It checks the two sheet sizes, inherited margins, styled segments,
table defaults and spans, line coordinates, relative image name and size,
and transformed text. It inspects the bound .NET objects before PDF output,
so the relative file need not exist. Vitest runs without .NET.

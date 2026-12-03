"""From the repository root, run with Python and openpyxl 3.1.5 installed.

The XLSX crosses the process boundary as ZIP bytes. openpyxl resolves the
package itself, with formulas visible so accidental formula cells fail.
"""
from datetime import datetime
from io import BytesIO
from subprocess import check_output

from openpyxl import load_workbook
from openpyxl.drawing.spreadsheet_drawing import AbsoluteAnchor, OneCellAnchor


def read_generated(generate):
    data = check_output(["node", "--import", "tsx", "--input-type=module", "-e", generate])
    return load_workbook(BytesIO(data), data_only=False)


def check_package():
    generate = """
        import { writeXlsx } from './src/xlsxpackage.ts';
        import { buildXlsxSheets } from './test/helpers/build-xlsx-sheets.ts';
        process.stdout.write(writeXlsx(buildXlsxSheets()));
    """
    workbook = read_generated(generate)
    assert workbook.sheetnames == ['Sales & "tax"', '第二']
    sheet = workbook.worksheets[0]
    expected = {
        "A1": ("00123", "s"), "B1": ("=1+2", "s"), "C1": (12.5, "n"),
        "D1": (True, "b"), "E1": (False, "b"), "F1": (None, "n"),
        "G1": (" <A&B> 🐝 ", "s"), "H1": ("", "s"), "Z3": ("Across Z", "s"),
    }
    for address, pair in expected.items():
        cell = sheet[address]
        assert (cell.value, cell.data_type) == pair, (address, cell.value, cell.data_type)
    assert {str(r) for r in sheet.merged_cells.ranges} == {"Z3:AB4"}
    assert list(workbook.worksheets[1].values) == [(0, -7)]
    workbook.close()


def check_pdf_tables():
    workbook = read_generated("""
        import { Document } from './src/index.ts';
        import { buildXlsxTablePdf } from './test/helpers/build-xlsx-table-pdf.ts';
        process.stdout.write(Document.Open(buildXlsxTablePdf()).ToXlsx());
    """)
    assert workbook.sheetnames == ["T1"]
    sheet = workbook.active
    assert list(sheet.values) == [("Register", None), ("00123", "=1+2"), ("00456", "Final")]
    assert sheet["B2"].data_type == "s"
    assert {str(r) for r in sheet.merged_cells.ranges} == {"A1:B1"}
    workbook.close()

    workbook = read_generated("""
        import { Document } from './src/index.ts';
        import { buildNestedTablePdf } from './test/helpers/build-nested-table-pdf.ts';
        process.stdout.write(await Document.Open(buildNestedTablePdf()).ToXlsxAsync());
    """)
    assert workbook.sheetnames == ["T1", "T2 (T1!B2)", "T3 (T2!A2)"]
    assert [sheet["A1"].value for sheet in workbook] == ["A", "D", "G"]
    workbook.close()


def check_native_table_values():
    workbook = read_generated("""
        import { Document } from './src/index.ts';
        import { buildTablePdf, hline, text, vline } from './test/helpers/build-table-pdf.ts';
        const xs = [15, 105, 195, 285], ys = [260, 220, 180, 140];
        const rows = [
            ['-19.7500', 'TRUE', 'FALSE'],
            ['12.50%', '5%', '2024-02-29'],
            ['00123', '03/04/2024', '=1+2'],
        ];
        let stream = ys.map(y => hline(15, 285, y)).join('')
            + xs.map(x => vline(x, 140, 260)).join('');
        rows.forEach((row, r) => row.forEach((value, c) => {
            stream += text(xs[c] + 4, ys[r] - 18, value);
        }));
        process.stdout.write(Document.Open(buildTablePdf(stream)).ToXlsx({inferTypes: true}));
    """)
    sheet = workbook.active
    expected = {
        "A1": (-19.75, "n"), "B1": (True, "b"), "C1": (False, "b"),
        "A2": (0.125, "n"), "B2": (0.05, "n"), "C2": (datetime(2024, 2, 29), "d"),
        "A3": ("00123", "s"), "B3": ("03/04/2024", "s"), "C3": ("=1+2", "s"),
    }
    for address, pair in expected.items():
        cell = sheet[address]
        assert (cell.value, cell.data_type) == pair, (address, cell.value, cell.data_type)
    assert sheet["A1"].number_format == "0.0000"
    assert sheet["A2"].number_format == "0.00%"
    assert sheet["B2"].number_format == "0%"
    assert sheet["C2"].number_format == "yyyy-mm-dd"
    workbook.close()


def check_stacked_table_presentation():
    fixture = """
        import { buildXlsxPresentationDoc } from './test/helpers/build-xlsx-presentation-pdf.ts';
        const doc = buildXlsxPresentationDoc();
    """
    workbook = read_generated(fixture + """
        process.stdout.write(await doc.ToXlsxAsync({
            presentation: true, stackTables: true, inferTypes: true, stitch: false
        }));
    """)
    assert workbook.sheetnames == ["Tables"], workbook.sheetnames
    sheet = workbook.active
    assert {str(r) for r in sheet.merged_cells.ranges} == {"A1:B1", "B5:C5"}
    assert all(cell.value is None for cell in sheet[4])
    expected = {
        "A1": ("Sales", "s"), "B2": (0.125, "n"), "A3": ("00123", "s"),
        "B3": (True, "b"), "C3": ("=1+2", "s"), "B5": ("Costs", "s"),
        "B6": (datetime(2024, 2, 29), "d"), "C6": (-19.75, "n"),
        "B7": (False, "b"), "C7": ("003", "s"),
    }
    for address, pair in expected.items():
        cell = sheet[address]
        assert (cell.value, cell.data_type) == pair, (address, cell.value, cell.data_type)
    assert sheet["B2"].number_format == "0.00%"
    assert sheet["B6"].number_format == "yyyy-mm-dd"
    assert sheet["C6"].number_format == "0.000"
    assert sheet["B2"].fill.patternType == "solid"
    assert sheet["B2"].fill.fgColor.rgb[-6:] == "3366CC"
    assert sheet["B2"].alignment.horizontal == "right"
    for address in ("A1", "B5"):
        assert sheet[address].alignment.horizontal == "center", address
        assert sheet[address].font.bold, address
    assert not sheet["A2"].font.bold
    # openpyxl resolves each relationship and decodes each picture. Offsets and
    # extents below are hand-calculated from the PDF at 12,700 EMUs per point.
    pictures = []
    for pic in sheet._images:
        assert isinstance(pic.anchor, OneCellAnchor)
        marker, extent = pic.anchor._from, pic.anchor.ext
        pictures.append((marker.row, marker.col, marker.colOff, marker.rowOff,
                         extent.cx, extent.cy, pic.width, pic.height))
    assert sorted(pictures) == [
        (1, 2, 63500, 254000, 304800, 152400, 2, 1),
        (5, 0, 88900, 177800, 177800, 177800, 1, 1),
    ], pictures
    workbook.close()

    workbook = read_generated(fixture + "process.stdout.write(doc.ToXlsx({stitch: false}));")
    assert workbook.sheetnames == ["T1", "T2"]
    first, second = workbook.worksheets
    for cell, value in [(first["B2"], "12.50%"), (second["B2"], "2024-02-29")]:
        assert (cell.value, cell.data_type, cell.number_format) == (value, "s", "General")
    assert not first._images and not second._images
    assert first["B2"].fill.patternType is None
    workbook.close()

    workbook = read_generated(fixture + "process.stdout.write(doc.ToXlsx({mode: 'pages'}));")
    assert workbook.sheetnames == ["Page 1", "Page 2"]
    for page, literal in zip(workbook, ("12.50%", "2024-02-29")):
        assert any(c.value == literal and c.data_type == "s" for row in page for c in row)
        pic, = page._images
        assert isinstance(pic.anchor, AbsoluteAnchor)
    workbook.close()


def check_go_fixtures():
    # xlsx_write_test.go at dfa75dbfb300e6eb5a8e5d2199f81d07ed602916.
    # Both default exports keep the extracted cell text literal.
    workbook = read_generated("""
        import { buildXlsxGoTable } from './test/helpers/build-xlsx-page-pdf.ts';
        process.stdout.write(buildXlsxGoTable().ToXlsx());
    """)
    table = workbook.active
    assert list(table.values) == [("Item", "Qty", "Price"), ("Apples", "3", "€4.50"),
                                  ("Pears", "2", "€5.25"), ("Total", None, "€9.75")]
    assert {str(r) for r in table.merged_cells.ranges} == {"A4:B4"}
    workbook.close()

    workbook = read_generated("""
        import { buildXlsxPageDoc } from './test/helpers/build-xlsx-page-pdf.ts';
        process.stdout.write(await buildXlsxPageDoc().ToXlsxAsync({mode: 'pages'}));
    """)
    assert workbook.sheetnames == ["Page 1", "Page 2"]
    sheet = workbook.worksheets[0]
    rows = [[cell for cell in row if cell.value is not None] for row in sheet]
    title, amounts = [row for row in rows if row]
    assert [cell.value for cell in title + amounts] == ["Report Title", "Revenue", "1200"]
    assert amounts[1].data_type == "s" and amounts[1].column > amounts[0].column
    assert amounts[0].column == title[0].column
    assert [cell.value for row in workbook.worksheets[1] for cell in row if cell.value] == ["Second page"]
    assert sheet.column_dimensions["A"].width > 0 and sheet.row_dimensions[1].height > 0
    for page in workbook:
        pic, = page._images
        assert (pic.width, pic.height) == (2, 1)
        assert (pic.anchor.pos.x, pic.anchor.pos.y) == (762000, 2844800)
        assert (pic.anchor.ext.cx, pic.anchor.ext.cy) == (457200, 228600)
    workbook.close()


if __name__ == "__main__":
    check_package()
    check_pdf_tables()
    check_go_fixtures()
    check_native_table_values()
    check_stacked_table_presentation()
    print("Verified XLSX packaging, table and page layouts, stacked table presentation, native and literal values, and picture anchors.")

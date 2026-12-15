import { readFileSync } from 'node:fs';
import { Document } from '../../src/index.js';
import { solidPng } from './solid-png.js';

/** The first sheet is authored here. The second comes from the application's
 *  XSLT output. The .NET cross-read uses this same document. */
export function buildLayoutXml(): Document {
  const doc = Document.New();
  doc.BindXml(`<Document>
    <PageInfo Width="4in" Height="432.5" IsLandscape="true">
      <Margin Left="15mm" Right="30" Top="20" Bottom="25"/>
      <DefaultTextState Font="Courier" FontSize="13"/>
    </PageInfo>
    <Page>
      <PageInfo><Margin Top="18"/></PageInfo>
      <TextFragment><TextSegment>A &amp; B </TextSegment><TextSegment><TextState FontStyle="1"/>&lt;total&gt;</TextSegment></TextFragment>
      <Table ColumnWidths="1in 90"><Row><Cell ColSpan="2"><TextFragment Text="Sum"/></Cell></Row>
        <Row><Cell RowSpan="2"><TextFragment Text="Fees"/></Cell><Cell/></Row><Row><Cell/></Row>
      </Table>
      <Graph Width="100" Height="25"><Line PositionArray="0,1 1in,1"><GraphInfo Color="#f00"/></Line></Graph>
      <Image File="img/a&amp;b.png" FixWidth="54" FixHeight="12"/>
    </Page>
  </Document>`, { resolveImage: file => file === 'img/a&b.png' ? solidPng(6, 2, [0, 0, 255]) : undefined });
  const order = readFileSync(new URL('../fixtures/layout-xml/order.xml', import.meta.url));
  doc.BindXml(order, {
    transform: xml => {
      if (xml !== order.toString('utf8')) throw new Error('unexpected input to application transform');
      return readFileSync(new URL('../fixtures/layout-xml/transformed.xml', import.meta.url));
    },
  });
  return doc;
}

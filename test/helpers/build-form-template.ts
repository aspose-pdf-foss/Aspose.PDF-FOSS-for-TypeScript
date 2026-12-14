import { Document, PageFormat } from '../../src/index.js';

/** Two pages, sibling text fields and a checkbox. Defaults expose leaks between rows. */
export function buildFormTemplate(): Document {
  const doc = Document.New(PageFormat.Letter);
  doc.AddPage(PageFormat.Letter);
  const form = doc.Form;
  form.AddTextField({ name: 'client.name', page: 1, rect: [20, 700, 300, 730], value: 'Template name' });
  form.AddTextField({ name: 'client.note', page: 2, rect: [20, 700, 300, 730], value: 'Template note' });
  form.AddCheckbox({ name: 'paid', page: 1, rect: [20, 650, 40, 670], checked: true });
  return doc;
}

import type { Page } from '../../src/index.js';
import type { Box } from './theme.js';
import { addText, pageWidth, pageHeight, sectionHeader } from './theme.js';

/** Values destroyed by the apply pass — absent from the saved page's text. */
export const REDACTED_VALUES = ['$185,000.00', '+1 (415) 555-0182'];
/** Values left intact beneath unapplied marks — still present in the saved text. */
export const MARKED_VALUES = ['026009593', '4421-9087-7733-2104'];

type Phase = 'none' | 'apply' | 'mark';

interface Row { label: string; value: string; y: number; phase: Phase }

export function addRedactionDemo(page: Page): void {
  const w = pageWidth(page);
  const h = pageHeight(page);

  sectionHeader(page, 'Redactions',
    'Mark-mode  vs  applied — both phases side by side on the same page');

  addText(page,
    'The black boxes replace the bonus and phone number. The amber outlines are pending marks. '
    + 'You can still read and copy the values inside them. Flattening a mark leaves the value in the PDF '
    + 'and removes the annotation needed to apply it.',
    [50, h - 180, w - 50, h - 130],
    { size: 10.5, color: [0.3, 0.3, 0.3], lineSpacing: 1.4 });

  addText(page, 'Internal memo — Q3 personnel changes', [60, h - 220, w - 60, h - 200],
    { font: 'Helvetica-Bold', size: 14 });

  const valueLLX = 220;
  const valueURX = 460;
  const rows: Row[] = [
    { label: 'Employee:', value: 'Maria Castellano (ID 47821)', y: 580, phase: 'none' },
    { label: 'Retention bonus:', value: REDACTED_VALUES[0], y: 550, phase: 'apply' },
    { label: 'Direct phone:', value: REDACTED_VALUES[1], y: 520, phase: 'apply' },
    { label: 'Bank routing:', value: MARKED_VALUES[0], y: 490, phase: 'mark' },
    { label: 'Account number:', value: MARKED_VALUES[1], y: 460, phase: 'mark' },
    { label: 'Effective date:', value: '2026-04-15', y: 430, phase: 'none' },
  ];

  for (const r of rows) {
    addText(page, r.label, [60, r.y, 215, r.y + 16],
      { font: 'Helvetica-Bold', size: 12, color: [0.3, 0.3, 0.3] });
    addText(page, r.value, [valueLLX, r.y, valueURX, r.y + 16],
      { font: 'Times-Roman', size: 12 });
    if (r.phase !== 'none') {
      const tag = r.phase === 'apply' ? 'applied' : 'mark-mode';
      const color: [number, number, number] =
        r.phase === 'apply' ? [0.7, 0.1, 0.1] : [0.5, 0.4, 0.0];
      addText(page, tag, [475, r.y + 1, w - 50, r.y + 15],
        { font: 'Helvetica-Bold', size: 8, color });
    }
  }

  const rectFor = (y: number): Box => [valueLLX - 4, y - 2, valueURX, y + 18];

  // Apply the first pair before creating the review marks. The saved
  // page contains the replacement boxes and their overlay captions.
  for (const r of rows.filter((x) => x.phase === 'apply')) {
    page.AddRedact({
      rect: rectFor(r.y),
      fill: [0, 0, 0],
      overlayText: '[REDACTED]',
      align: 'center',
      fontSize: 9,
      textColor: [1, 1, 1],
    });
  }
  page.ApplyRedactions();

  // Keep the pending marks hollow (ar2o). Drawing an opaque preview would
  // hide values that remain extractable, even after flattening. The adjacent
  // labels are ordinary page text. Only a later apply uses fill and overlayText.
  for (const r of rows.filter((x) => x.phase === 'mark')) {
    page.AddRedact({
      rect: rectFor(r.y),
      color: [0.98, 0.82, 0.18],
      fill: [0.98, 0.82, 0.18],
      overlayText: 'MARK — annotation, not applied',
      align: 'center',
      fontSize: 9,
      textColor: [0.4, 0.3, 0],
    });
  }

  addText(page,
    'Copy a marked value, then search for the original bonus or phone number in the saved PDF.',
    [50, 380, w - 50, 400],
    { font: 'Helvetica-Oblique', size: 10, color: [0.5, 0.5, 0.5], align: 'center' });
}

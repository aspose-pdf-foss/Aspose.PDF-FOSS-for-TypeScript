import { hline, text, vline } from './build-table-pdf.js';

/** Two columns on a 300 pt page. Paint the rows backwards so content-stream
 * order cannot stand in for the reading order of the table. */
export function ruledRows(top: number, rows: [string, string][], offset = 0, height = 25): string {
  const left = 25 + offset, bottom = top - height * rows.length;
  const columns = [left, left + 100, left + 200].map(x => vline(x, bottom, top)).join('');
  const rules = Array.from({ length: rows.length + 1 }, (_, i) => hline(left, left + 200, top - height * i));
  const labels = rows.map(([a, b], i) => {
    const y = top - (i + 0.6) * height;
    return text(left + 105, y, b) + text(left + 5, y, a);
  });
  return columns + rules.join('') + labels.reverse().join('');
}

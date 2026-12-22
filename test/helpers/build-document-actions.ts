import { buildRawPdf } from './build-page-tree-pdf.js';

/** Independent catalog entries. WC uses an indirect action with stream text.
 * The private catalog entry also owns the indirect /AA, to expose shared edits. */
export function buildDocumentActions(indirect: boolean): Uint8Array {
  const aa = `<< /WC 4 0 R /WS << /S /JavaScript /JS (before save) >>
    /DS << /S /JavaScript /JS (after save) >> /WP << /S /JavaScript /JS (before print) >>
    /DP << /S /JavaScript /JS (after print) >> /Vendor 4 0 R >>`;
  return buildRawPdf([
    `<< /Type /Catalog /Pages 2 0 R /AA ${indirect ? '6 0 R' : aa}
      /Private ${indirect ? '6 0 R' : 'true'} /OpenAction [3 0 R /Fit]
      /Names << /JavaScript << /Names [(init) << /S /JavaScript /JS (named) >>] >> >> >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 200 200] >>',
    '<< /Type /Page /Parent 2 0 R /Resources << >> >>',
    '<< /S /JavaScript /JS 5 0 R >>',
    '<< /Length 12 >>\nstream\nbefore close\nendstream',
    ...(indirect ? [aa] : []),
  ]);
}

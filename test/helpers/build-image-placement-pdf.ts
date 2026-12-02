import { emitObjs, type Obj } from './build-image-pdf.js';

/** Page two calls the same pair of nested forms twice. The innermost matrix
 * gives the image axes lengths 5 and 2, although its bounding box is 3 by 6. */
export function buildImagePlacementPdf(innerMatrix = '3 4 0 -2 0 0', extraForms = 0): Uint8Array {
  function stream(content: string, entries = ''): Obj {
    const raw = new TextEncoder().encode(content);
    return { dict: `<< ${entries} /Length ${raw.length} >>`, raw };
  }
  const objects: Obj[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = '<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] /MediaBox [0 0 100 100] >>';
  objects[3] = '<< /Type /Page /Parent 2 0 R /Resources << >> >>';
  objects[4] = '<< /Type /Page /Parent 2 0 R /UserUnit 2 /Resources << /XObject << /Outer 5 0 R >> >> /Contents 8 0 R >>';
  const wrapper = (child: number) => stream('/Inner Do',
    `/Type /XObject /Subtype /Form /BBox [-5 -5 5 5] /Resources << /XObject << /Inner ${child} 0 R >> >>`);
  objects[5] = wrapper(extraForms ? 10 : 6);
  objects[6] = stream('/Photo Do', `/Type /XObject /Subtype /Form /BBox [0 0 1 1] /Matrix [${innerMatrix}] /Resources << /XObject << /Photo 7 0 R >> >>`);
  objects[7] = stream('X'.repeat(200), '/Type /XObject /Subtype /Image /Width 10 /Height 20 /BitsPerComponent 8 /ColorSpace /DeviceGray');
  objects[8] = stream([
    'q 1 0 0 1 20 30 cm /Outer Do Q',
    'q 0 1 -1 0 10 20 cm BI /W 2 /H 2 /CS /G /BPC 8 /F /AHx ID ff00ff00> EI Q',
    'q 2 0 0 2 50 60 cm /Outer Do Q',
  ].join('\n'));
  objects[9] = '3'; // May supply an indirect matrix coefficient.
  for (let i = 0; i < extraForms; i++) objects[10 + i] = wrapper(i + 1 === extraForms ? 6 : 11 + i);
  return emitObjs(objects, objects.length - 1);
}

# AI copilot verification

The [workflow guide](../../../README.md#connect-an-ai-model) describes
the data sent to the model. The [API reference](../../../README.md#ai)
lists the five document methods and their options. The original implementation
records cover the [model client](../specs/2026-10-01-ai-model-client-design.md),
[searchable scans](../specs/2026-10-01-make-searchable-design.md) and
[summaries, questions and figures](../specs/2026-10-01-ai-summarize-ask-alt-design.md).

## Run the regression tests

From the repository root with development dependencies installed, run the
following command. The HTTP tests use a server bound to `127.0.0.1`. The
document tests supply scripted responses. No provider account is needed.

```sh
npm test -- test/ai- test/aichunk.test.ts test/aiocr.test.ts test/bm25.test.ts test/make-searchable test/recognize-text.test.ts test/ocrlayer.test.ts test/hocr.test.ts test/text-rotated-layout.test.ts test/glyphless.test.ts
```

On 17 December 2026, 214 tests across 18 files passed on Node.js 24.16.0.
Run `npm test -- test/readme-api.test.ts` separately to check the public
exports and example imports.

| Issue | What to verify | Evidence |
|---|---|---|
| `3ywf.1` Network decision | The application supplies the model. The built-in client requires a base URL and sends inline image data. Construction and invalid requests cause no HTTP traffic. | [Model interface](../../../src/aimodel.ts), [client tests](../../../test/ai-openai.test.ts) |
| `3ywf.2` Client | Inspect the path, headers and JSON body. Check size limits, truncated answers, key redaction, cancellation, retryable statuses and the maximum wait. | [Loopback server](../../../test/helpers/ai-server.ts), [retry tests](../../../test/ai-openai-retry.test.ts) |
| `3ywf.3` OCR | Compare extracted glyphs with hand-derived coordinates for each page rotation. Check the reopened layer, rendered bytes and Unicode search. Compare read-only results on a signed input. | [Vision adapter](../../../test/aiocr.test.ts), [geometry](../../../test/make-searchable-geometry.test.ts), [read-only OCR](../../../test/recognize-text.test.ts), [rotated layout](../../../test/text-rotated-layout.test.ts) |
| `3ywf.4` Text | Check that only the final summary call gets instructions. Compare document order on the wire with relevance order in the result. Drop citations outside the supplied pages. | [Summaries](../../../test/ai-summarize.test.ts), [questions](../../../test/ai-ask.test.ts), [follow-up cases](../../../test/ai-polish.test.ts) |
| `3ywf.4` Figures | Reopen the output and read the actual figure descriptions. Check existing text, decorative verdicts, failed descriptions, shared images, cancellation and cropped vector figures. | [Figure tests](../../../test/ai-alttext.test.ts), [render reuse](../../../test/ai-alttext-crop-once.test.ts) |

## Exercise the README examples together

For a check independent of the model adapter, [use the local OCR engine](2026-12-30-inspection-and-output.md#locate-recognized-text)
on rotated and signed inputs. Compare selection order, clipped boxes
and PDF coordinates before testing the model's normalized grid.

Eight TypeScript snippets from the model, OCR, summary, question and
description examples were compiled in strict NodeNext mode against
[`src/index.ts`](../../../src/index.ts). The run used two in-memory inputs
and a scripted endpoint. To repeat the checks, build a 240 × 160 point
page with [a small RGB PNG](../../../test/helpers/build-embed-images.ts)
and save it as `scanBytes`. Add the line `Warranty lasts two years.` and
save again as `bytes`. Set `AI_BASE_URL` to the loopback server's URL and
use a synthetic model name and key.

| Call | Scripted response content | Observed result |
|---|---|---|
| `complete` | `PDF/A` | Returned text and the server's 12 input and 3 output tokens. |
| `RecognizeText` | `{"lines":[{"text":"Scan","box":[50,50,400,200]}]}` | Page 1 returned `Scan` with pixel and PDF coordinates. |
| `MakeSearchable` | The same line and box | One span written and zero dropped. After reopening, `GetText()` returned `Scan` and `Search('Scan')` found one match. |
| `Summarize` | `Two years.` | One model call returned the summary. |
| `Ask` | `{"found":true,"answer":"Two years.","pages":[5,1,1]}` | The sole excerpt contained the warranty sentence. The citation list was `[1]`. |
| `GenerateAltText` | `{"decorative":false,"alt":"Red square."}` | The reopened PDF was tagged, its figure had `/Alt` equal to `Red square.` and the PDF/UA-1 check reported no `IllustrationAlt` issue. |

The server received six calls at `/v1/chat/completions`. Both OCR calls
requested `ocr_lines`, the question requested `document_answer` and the
figure requested `alt_text`. The separate word adapter converted a rectangle
at (3, 9) with width 12 and height 5 to the pixel box `[3, 9, 15, 14]`.

These checks establish how the library handles supplied responses. They
do not measure recognition accuracy, factual correctness, description
quality, full PDF/UA conformance or compatibility with a live provider.

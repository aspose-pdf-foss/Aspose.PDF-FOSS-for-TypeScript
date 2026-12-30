import type { LimitField } from './loadlimits.js';
import type { SeedRequirement } from './sigseed.js';

export class PdfParseError extends Error {
  constructor(message: string, readonly offset?: number) {
    super(offset === undefined ? message : `${message} (at byte ${offset})`);
    this.name = 'PdfParseError';
  }
}
/** A failed authentication check must unwind even a recovery pass. @internal */
export class PdfAuthenticationError extends PdfParseError {}
export class UnsupportedFeatureError extends Error {
  constructor(message: string) { super(message); this.name = 'UnsupportedFeatureError'; }
}
/** A document exceeded a {@link LoadLimits} bound (`ibzo`).
 *
 *  **Invariant:** a SIBLING of {@link PdfParseError}, never a subclass. "This
 *  file is too big" is categorically not "this file is broken", and the
 *  difference is load-bearing rather than cosmetic: a caller who branches on
 *  `PdfParseError` to run the recovery ladder must NOT catch this, since a
 *  brute-force sweep over a hostile file is exactly the scan the bound refused.
 *
 *  `limit` names the field. `reached` is the observed count at refusal.
 *  A decoder can stop early, so this may be less than the full output size.
 *  `detail` is optional diagnostic context. */
export class ResourceLimitError extends Error {
  constructor(
    readonly limit: LimitField,
    readonly allowed: number,
    readonly reached: number,
    readonly detail?: string,
  ) {
    super(`${limit} exceeded: allowed ${allowed}, reached ${reached}`
      + (detail === undefined ? '' : ` (${detail})`));
    this.name = 'ResourceLimitError';
  }
}
/** Propagate resource limits, authentication failures and caller errors through recovery.
 *
 *  For every `catch` on a path that treats a failure as DAMAGE — the recovery
 *  ladder, a per-object parse, a salvage attempt. Those catches exist to keep
 *  going past a broken object, and a bound reached is not a broken object:
 *  swallowed there, the ladder sweeps precisely the file the bound refused, and
 *  the limit refuses nothing. One helper rather than an `instanceof` at each
 *  site, so a new catch has one thing to remember.
 *
 *  Skipping a failed authentication check could expose a partially verified
 *  document. Swallowing a {@link markCallerError | caller error} would hide
 *  the caller's own bug. */
export function rethrowLimit(e: unknown): void {
  if (e instanceof ResourceLimitError || e instanceof PdfAuthenticationError) throw e;
  if (typeof e === 'object' && e !== null && callerErrors.has(e)) throw e;
}

const callerErrors = new WeakSet<object>();

/** Only the outer source-preflight boundary converts a limit refusal to data.
 * The exception first unwinds the entire inspection, including any per-object catches. */
export function captureResourceLimit(inspect: () => void): ResourceLimitError | undefined {
  try {
    inspect();
    return undefined;
  } catch (e) {
    if (e instanceof ResourceLimitError) return e;
    throw e;
  }
}
/** Mark an error thrown by caller-supplied code (a font substitution handler,
 *  g0ky.6) so every `catch` in `src/` lets it through via {@link rethrowLimit}.
 *  A non-object throw is wrapped in an `Error` whose `cause` is the value.
 *  @internal */
export function markCallerError(e: unknown): unknown {
  const obj = typeof e === 'object' && e !== null ? e : new Error(String(e), { cause: e });
  callerErrors.add(obj);
  return obj;
}
/** A signature field's seed value (`/SV`) makes a demand this signing call
 *  cannot meet (`puep.3`). A REFUSAL, not damage: signing around a constraint
 *  the document states is worse than declining. `entry` names the seed-value
 *  entry at fault, so a caller reacts by name rather than by parsing a message. */
export class SeedValueError extends Error {
  constructor(readonly entry: SeedRequirement | 'mdp' | 'timestamp', message: string) {
    super(message); this.name = 'SeedValueError';
  }
}
/** An AI model service (`3ywf.2`) failed, or answered with something unusable:
 *  a non-2xx status, a refusal, a reply cut off at the token limit, a body that
 *  is not a chat completion, a response past the size cap, or no answer in
 *  time. `status` gives an HTTP error code when available. The built-in
 *  client redacts its configured `apiKey` from service error messages. */
export class AiServiceError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message); this.name = 'AiServiceError';
  }
}
export class InvalidPasswordError extends Error {
  constructor(message = 'PDF is password-protected: wrong or missing password') {
    super(message); this.name = 'InvalidPasswordError';
  }
}

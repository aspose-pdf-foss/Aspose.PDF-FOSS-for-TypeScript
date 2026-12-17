import { setImmediate } from 'node:timers/promises';
import { markCallerError, rethrowLimit } from './errors.js';

/** A fresh snapshot delivered to {@link OperationControlOptions.onProgress}.
 *  A phase may recur. Only the return value or settled promise signals completion. */
export interface OperationProgress {
  /** Outer method name without the Async suffix, including during nested work. */
  readonly operation: string;
  /** Stage name, possibly qualified, for example `validate.rules`. */
  readonly phase?: string;
  /** Units processed in this phase, including skipped candidates. */
  readonly completed: number;
  /** Number of units in this phase when known. */
  readonly total?: number;
  /** One-based source document page, independent of selection order. */
  readonly pageNumber?: number;
}

/** Controls captured at entry. A synchronous method observes a pre-aborted
 *  signal and aborts requested in callbacks. Choose its Async partner to
 *  allow timers and I/O to run between units. */
export interface OperationControlOptions {
  /** Checked around notifications and after yielding. Completed edits can remain. */
  readonly signal?: AbortSignal;
  /** Runs synchronously. A throw stops the operation. Returned promises are ignored. */
  readonly onProgress?: (progress: OperationProgress) => void;
}

/** Cancellation is observed only at checkpoints, with no rollback of earlier
 *  work. A synchronous checkpoint cannot service timer-driven cancellation
 *  while the calling operation blocks the event loop. @internal */
export interface OperationControl {
  /** Check before and after an optional progress notification. */
  checkpoint(progress?: OperationProgress): void;
  /** Check and notify once, yield an event-loop turn, then check again. Even
   *  without options, this yields so timers and I/O can run between units. */
  checkpointAsync(progress?: OperationProgress): Promise<void>;
}

/** Capture controls once for one operation. Cancellation and callback failures
 *  are marked as caller errors so damage-recovery boundaries let them escape.
 *  Object reasons retain identity; primitives are wrapped with Error.cause.
 *  @internal */
export function createOperationControl(options?: OperationControlOptions): OperationControl {
  const signal = options?.signal, onProgress = options?.onProgress;

  function checkAbort(): void {
    if (signal?.aborted) throw markCallerError(signal.reason);
  }

  function checkpoint(progress?: OperationProgress): void {
    checkAbort();
    if (onProgress && progress !== undefined) {
      try { onProgress({ ...progress }); } catch (caught) {
        rethrowLimit(caught);
        throw markCallerError(caught);
      }
    }
    checkAbort();
  }

  async function checkpointAsync(progress?: OperationProgress): Promise<void> {
    checkpoint(progress);
    await setImmediate();
    checkAbort();
  }

  return { checkpoint, checkpointAsync };
}

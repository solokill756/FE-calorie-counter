/** For calls that carry a photo or wait for an AI answer. */
export const SLOW_ANSWER_MS = 120_000;

/** React Native may wait for an answer forever. Gives up after `ms`, also when the request itself does not stop. */
export async function within<T>(ms: number, send: (signal: AbortSignal) => Promise<T>, caller?: AbortSignal): Promise<T> {
  const stop = new AbortController();
  const abort = () => stop.abort();
  if (caller?.aborted) abort();
  caller?.addEventListener('abort', abort);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      stop.abort();
      // What fetch says without a connection, so that every screen treats it as one.
      reject(new TypeError('Network request failed'));
    }, ms);
  });
  try {
    return await Promise.race([send(stop.signal), late]);
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener('abort', abort);
  }
}

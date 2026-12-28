import { randomUUID } from 'expo-crypto';
import { useRef } from 'react';
import { ApiError } from '../../lib/api-client';
import { isRefusal, mayTakeNewId, UnknownOutcomeError } from './confirm-save';

type Send<Answer> = (requestId: string, repeat: boolean) => Promise<Answer>;
/** Reads again what an answer is about; `undefined`: it was removed since. */
type Current<Answer> = (answer: Answer) => Promise<Answer | undefined>;
type Sent = { content: string; id: string; send: Send<unknown>; running?: Promise<unknown> };

/** For `current`: `undefined` when the server does not have it any more. */
export function unlessRemoved<Answer>(reading: Promise<Answer>) {
  return reading.catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return undefined;
    throw error;
  });
}

/**
 * What went wrong with a repeat. When the server fails, that says nothing about the first try, which may be stored.
 * A first try that fails there is stored nowhere: the server takes it back.
 */
export function repeatError(error: unknown) {
  return error instanceof ApiError && isRefusal(error) && error.status >= 500 ? new UnknownOutcomeError() : error;
}

/**
 * For a form or a button that adds something. The server runs each request id once, so after an unknown outcome the same
 * content is sent with the same id. Changed content, or the next one after an answer, gets a new id.
 */
export function useSendOnce() {
  const last = useRef<Sent>(undefined);
  /** For when the screen shows that the earlier try arrived: the next one is meant as another. */
  function forget() { last.current = undefined; }

  /**
   * `content` is all that the person chose. A repeat calls the first `send` again, so that also the time in it is the same.
   * The answer to a repeat may be the one of the first time, so `current` gives how that is now.
   */
  function sendOnce<Answer>(content: object, send: Send<Answer>, current?: Current<Answer>): Promise<Answer> {
    const key = JSON.stringify(content);
    const earlier = last.current?.content === key ? last.current : undefined;
    // The second tap of a double tap.
    if (earlier?.running) return earlier.running as Promise<Answer>;
    const request: Sent = earlier ?? { content: key, id: randomUUID(), send };
    const done = () => { if (last.current === request) forget(); };
    last.current = request;
    async function deliver() {
      const answer = await (request.send as Send<Answer>)(request.id, Boolean(earlier));
      if (!earlier || !current) return answer;
      const now = await current(answer);
      if (now !== undefined) return now;
      // Removed since: this one is meant as another.
      request.id = randomUUID();
      request.send = send;
      return send(request.id, false);
    }
    const running = deliver().then((answer) => {
      done();
      return answer;
    }, (error: unknown) => {
      request.running = undefined;
      if (mayTakeNewId(error, Boolean(earlier))) done();
      throw earlier ? repeatError(error) : error;
    });
    request.running = running;
    return running;
  }
  return { sendOnce, forget };
}

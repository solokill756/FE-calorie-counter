import { randomUUID } from 'expo-crypto';
import { useRef } from 'react';
import { mayTakeNewId } from './confirm-save';

type Send<Answer> = (requestId: string, repeat: boolean) => Promise<Answer>;
type Sent = { content: string; id: string; send: Send<unknown>; running?: Promise<unknown> };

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
   * With `repeat` the answer may be the one of the first time, so it can be out of date.
   */
  function sendOnce<Answer>(content: object, send: Send<Answer>): Promise<Answer> {
    const key = JSON.stringify(content);
    const earlier = last.current?.content === key ? last.current : undefined;
    // The second tap of a double tap.
    if (earlier?.running) return earlier.running as Promise<Answer>;
    const request: Sent = earlier ?? { content: key, id: randomUUID(), send };
    const done = () => { if (last.current === request) forget(); };
    last.current = request;
    const running = (request.send as Send<Answer>)(request.id, Boolean(earlier)).then((answer) => {
      done();
      return answer;
    }, (error: unknown) => {
      request.running = undefined;
      if (mayTakeNewId(error, Boolean(earlier))) done();
      throw error;
    });
    request.running = running;
    return running;
  }
  return { sendOnce, forget };
}

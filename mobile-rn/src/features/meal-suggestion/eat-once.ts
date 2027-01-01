import { randomUUID } from 'expo-crypto';
import type { ApiClient } from '../../lib/api-client';
import { entriesForMeal } from '../diary/api';
import { isRefusal, isReusedId, mayTakeNewId, readDay, UnknownOutcomeError } from '../diary/confirm-save';
import { requestKey, runningRequests, sentRequests, type Outcome, type SentRequest } from '../diary/request-ids';
import { createSuggestionApi } from './api';
import type { MealView } from './types';

type Eat = {
  api: ApiClient;
  account?: number;
  view: Pick<MealView, 'id' | 'dateKey' | 'meal'>;
  /** The suggested meal: another one is another request. */
  key: string;
};

/** Logs a suggested meal. While that is running, another call for it gets the same outcome. */
export function eatOnce(eat: Eat): Promise<Outcome> {
  const key = requestKey(eat.account, eat.view.dateKey, eat.view.meal, `suggestion ${eat.view.id} ${eat.key}`);
  const running = runningRequests.get(key);
  if (running) return running;
  const started = run(key, eat).finally(() => {
    // After a change of account there may be another one.
    if (runningRequests.get(key) === started) runningRequests.delete(key);
  });
  runningRequests.set(key, started);
  return started;
}

/**
 * After an unanswered try the same request is sent again. To an id that it knows the server only repeats its first answer,
 * even when the entries are gone, so the day tells whether they are still there.
 */
async function run(key: string, { api, view, key: option }: Eat): Promise<Outcome> {
  const suggestion = createSuggestionApi(api);
  // Signing in or out forgets the requests. One that is forgotten does not touch what is kept for its key any more.
  const kept = (request: SentRequest) => sentRequests.get(key) === request;
  const forget = (request: SentRequest) => {
    if (kept(request)) sentRequests.delete(key);
  };

  async function attempt(request: SentRequest, repeat: boolean) {
    sentRequests.set(key, request);
    try {
      return await suggestion.eat(view.id, option, request.id);
    } catch (error) {
      if (mayTakeNewId(error, repeat)) forget(request);
      if (isReusedId(error) || (!repeat && isRefusal(error))) throw error;
      throw new UnknownOutcomeError();
    }
  }

  const earlier = sentRequests.get(key);
  let request: SentRequest = earlier ?? { id: randomUUID() };
  const answer = await attempt(request, Boolean(earlier));
  let outcome: Outcome = 'added';
  if (earlier) {
    const shown = await readDay(api, answer.dateKey);
    if (entriesForMeal(shown, view.meal).some(({ id }) => answer.ids.includes(id))) outcome = 'there';
    else {
      // Not for the next person.
      if (!kept(request)) throw new UnknownOutcomeError();
      // Removed or moved since: this one is meant as another.
      request = { id: randomUUID() };
      await attempt(request, false);
    }
  }
  forget(request);
  return outcome;
}

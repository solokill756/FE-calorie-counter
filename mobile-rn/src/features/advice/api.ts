import type { ApiClient } from '../../lib/api-client';
import type { LabelLanguage } from '../labels/language';
import type { AdviceFeedback, AdviceView } from './types';

// The server answers within 20 seconds.
const GENERATE_TIMEOUT_MS = 25_000;
const CONSENT_TIMEOUT_MS = 15_000;

/** React Native may wait for an answer forever. Gives up after `ms`, also when the request itself does not stop. */
async function within<T>(ms: number, send: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      stop.abort();
      reject(new Error('No answer in time.'));
    }, ms);
  });
  try {
    return await Promise.race([send(stop.signal), late]);
  } finally {
    clearTimeout(timer);
  }
}

export function createAdviceApi(api: ApiClient) {
  return {
    today: (language: LabelLanguage) => api.request<AdviceView>('api/advice/today', { query: { language } }),
    generate: (language: LabelLanguage) => within(GENERATE_TIMEOUT_MS, (signal) =>
      api.request<AdviceView>('api/advice/today', { method: 'POST', query: { language }, signal })),
    async feedback(id: number, value: AdviceFeedback) {
      await api.request(`api/advice/${id}/feedback`, { method: 'POST', body: { value } });
    },
    async setConsent(allowed: boolean) {
      await within(CONSENT_TIMEOUT_MS, (signal) =>
        api.request('api/advice/consent', { method: 'PUT', body: { allowed }, signal }));
    },
  };
}

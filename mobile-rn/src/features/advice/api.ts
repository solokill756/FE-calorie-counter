import type { ApiClient } from '../../lib/api-client';
import type { LabelLanguage } from '../labels/language';
import type { AdviceFeedback, AdviceView } from './types';

// The server answers within 20 seconds.
const GENERATE_TIMEOUT_MS = 25_000;

export function createAdviceApi(api: ApiClient) {
  return {
    today: (language: LabelLanguage) => api.request<AdviceView>('api/advice/today', { query: { language } }),
    async generate(language: LabelLanguage) {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), GENERATE_TIMEOUT_MS);
      try {
        return await api.request<AdviceView>('api/advice/today', {
          method: 'POST', query: { language }, signal: stop.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    },
    async feedback(id: number, value: AdviceFeedback) {
      await api.request(`api/advice/${id}/feedback`, { method: 'POST', body: { value } });
    },
    async setConsent(allowed: boolean) {
      await api.request('api/advice/consent', { method: 'PUT', body: { allowed } });
    },
  };
}

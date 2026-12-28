import type { ApiClient } from '../../lib/api-client';
import { within } from '../../lib/time-limit';
import type { LabelLanguage } from '../labels/language';
import type { AdviceFeedback, AdviceView } from './types';

// The server answers within 20 seconds.
const GENERATE_TIMEOUT_MS = 25_000;
const CONSENT_TIMEOUT_MS = 15_000;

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

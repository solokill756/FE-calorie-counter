import type { ApiClient } from '../../lib/api-client';
import type { LabelLanguage } from '../labels/language';
import type { MealSuggestionResponse } from './types';

export function createSuggestionApi(api: ApiClient) {
  return {
    get: (language: LabelLanguage) => api.request<MealSuggestionResponse>('api/MealSuggestion', { query: { language } }),
    select: (id: number, key: string) =>
      api.request<unknown>(`api/MealSuggestion/${id}/select`, { method: 'POST', body: { key } }),
    /** The server runs each `requestId` once; a repeat changes nothing. */
    eat: (id: number, key: string, requestId: string) => api.request<{ ids: number[]; dateKey: string }>(
      `api/MealSuggestion/${id}/eat`, { method: 'POST', body: { key, requestId } }),
  };
}

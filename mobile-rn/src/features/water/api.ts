import type { ApiClient } from '../../lib/api-client';

export type WaterLog = { date: string; amountMl: number; targetMl: number };

export function createWaterApi(api: ApiClient) {
  return {
    day: (date: string) => api.request<WaterLog>(`api/water-log/day/${date}`),
    history: (from: string, to: string) => api.request<WaterLog[]>('api/water-log/history', { query: { from, to } }),
    add: (amountMl: number, date: string) => api.request('api/water-log/add', { method: 'POST', body: { amountMl, date } }),
    set: (amountMl: number, date: string) => api.request(`api/water-log/day/${date}`, { method: 'PUT', body: { amountMl } }),
  };
}

import type { ApiClient } from '../../lib/api-client';
import { known, type Diary } from '../diary/api';

export type WaterLog = { date: string; amountMl: number; targetMl: number };

export function createWaterApi(api: ApiClient) {
  return {
    day: (date: string) => api.request<WaterLog>(`api/water-log/day/${date}`),
    history: (from: string, to: string) => api.request<WaterLog[]>('api/water-log/history', { query: { from, to } }),
    add: (amountMl: number, date: string, requestId?: string) =>
      api.request('api/water-log/add', { method: 'POST', body: { amountMl, date, requestId } }),
    set: (amountMl: number, date: string) => api.request(`api/water-log/day/${date}`, { method: 'PUT', body: { amountMl } }),
  };
}

/** For `confirmSave`. Any other total means that water was changed elsewhere too, so it does not tell. */
export function waterArrived({ waterLog }: Diary, before: number | undefined, after: number | undefined) {
  const total = known(waterLog?.amountMl);
  if (total === undefined) return undefined;
  if (total === after) return true;
  return total === before ? false : undefined;
}

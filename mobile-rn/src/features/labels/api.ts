import { ApiError, type ApiClient } from '../../lib/api-client';
import type { LabelReading, LabelView, SavedKind, SaveLabelInput } from './types';

/** `file` only in a browser. */
export type LabelPhoto = { uri: string; name: string; type: string; file?: Blob };

/** A little longer than the server waits for the AI, so that its own answer comes first. */
const READ_TIMEOUT_MS = 50_000;

/** Short, because the label is saved only after the answers before it. */
const KIND_TIMEOUT_MS = 10_000;

function nullWhenMissing(error: unknown) {
  if (error instanceof ApiError && error.status === 404) return null;
  throw error;
}

export function createLabelApi(api: ApiClient) {
  return {
    read(photos: LabelPhoto[], signal?: AbortSignal) {
      const body = new FormData();
      for (const { file, ...photo } of photos) body.append('files', file ?? (photo as unknown as Blob));
      return api.request<LabelReading>('api/food-labels/read', { method: 'POST', body, signal, timeoutMs: READ_TIMEOUT_MS });
    },
    /** The server runs each `requestId` once; a repeat gets the label that was saved. */
    create: (input: SaveLabelInput, requestId: string) =>
      api.request<LabelView>('api/food-labels', { method: 'POST', body: { ...input, requestId } }),
    update: (foodId: number, input: SaveLabelInput) =>
      api.request<LabelView>(`api/food-labels/${foodId}`, { method: 'PUT', body: input }),
    /** `null` when nobody saved it yet. */
    findByBarcode: (code: string) => api.request<LabelView>(`api/food-labels/barcode/${encodeURIComponent(code)}`)
      .catch(nullWhenMissing),
    /** The person's own label. `null` when the food has none. */
    findByFood: (foodId: number) => api.request<LabelView>(`api/food-labels/${foodId}`).catch(nullWhenMissing),
    /** `null`: not answered. */
    setKind: (foodId: number, kind: Omit<SavedKind, 'by'> | null) =>
      api.request<LabelView>(`api/food-labels/${foodId}/kind`, { method: 'PUT', body: { kind }, timeoutMs: KIND_TIMEOUT_MS }),
  };
}

import { useRef } from 'react';
import { useSession } from '../account/session';
import { confirmSave } from '../diary/confirm-save';
import { useSendOnce } from '../diary/send-once';
import { createWaterApi, waterArrived } from './api';

/** Adds water to a day, once also when it is sent again after a lost reply. `before` is the total on screen, when it is known. */
export function useAddWater() {
  const { api } = useSession();
  const { sendOnce, forget } = useSendOnce();
  const expected = useRef<number>(undefined);
  return (day: string, amountMl: number, before?: number) => {
    // The total has the water of the last try: this is another glass.
    if (before !== undefined && before === expected.current) forget();
    const after = before === undefined ? undefined : before + amountMl;
    expected.current = after;
    return sendOnce({ day, amountMl }, (requestId) => confirmSave({
      api, day,
      save: () => createWaterApi(api).add(amountMl, day, requestId),
      arrived: (diary) => waterArrived(diary, before, after),
    }));
  };
}

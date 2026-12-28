import { useSession } from '../account/session';
import { known } from '../diary/api';
import { confirmSave, isRefusal, readDay, UnknownOutcomeError } from '../diary/confirm-save';
import { useSendOnce } from '../diary/send-once';
import { createWaterApi, waterArrived } from './api';

/** `there`: nothing was added, because an earlier try had arrived. */
export type WaterOutcome = 'added' | 'there';
export type Glass = { day: string; amountMl: number; before?: number };

/** Whether the total on screen has the water of a try that got no answer. */
export function isCounted(error: Error | null, glass: Glass | undefined, total: number | undefined) {
  return Boolean(error && !isRefusal(error) && glass?.before !== undefined && total === glass.before + glass.amountMl);
}

/** Adds water to a day, once also when it is sent again after a lost reply. `before` is the total on screen, when it is known. */
export function useAddWater() {
  const { api } = useSession();
  const { sendOnce, forget } = useSendOnce();
  async function total(day: string) {
    const amount = known((await readDay(api, day)).waterLog?.amountMl);
    if (amount === undefined) throw new UnknownOutcomeError();
    return amount;
  }
  function add({ day, amountMl, before }: Glass): Promise<WaterOutcome> {
    return sendOnce({ day, amountMl }, async (requestId, repeat) => {
      const start = repeat ? await total(day) : before;
      await confirmSave({
        api, day,
        save: () => createWaterApi(api).add(amountMl, day, requestId),
        arrived: (diary) => {
          const arrived = waterArrived(diary, start, start === undefined ? undefined : start + amountMl);
          // An unchanged total after a repeat: the first try may be in it already.
          return repeat && !arrived ? undefined : arrived;
        },
      });
      // To an id that it knows the server only repeats its answer, so the total tells whether this one added water.
      return start === undefined || !repeat || await total(day) >= start + amountMl ? 'added' : 'there';
    });
  }
  return { add, forget };
}

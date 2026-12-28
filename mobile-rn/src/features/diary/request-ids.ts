import { randomUUID } from 'expo-crypto';
import { useRef } from 'react';

/**
 * Ids for `copyEntries`. A change keeps its id until it is known to be saved, so trying again after a lost reply is not a
 * second copy. `change` names what is copied, to which meal and day: with another meal or day it is another change.
 */
export function useRequestIds() {
  const ids = useRef(new Map<string, string>());
  return {
    wasSent: (change: string) => ids.current.has(change),
    idFor(change: string) {
      const id = ids.current.get(change) ?? randomUUID();
      ids.current.set(change, id);
      return id;
    },
    saved: (change: string) => { ids.current.delete(change); },
  };
}

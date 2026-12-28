import { useState } from 'react';

/** Which field is being typed in. What is wrong with it is said once it is left. */
export function useTyping<Name extends string>() {
  const [typing, setTyping] = useState<Name>();
  const watch = (name: Name) => ({
    onFocus: () => setTyping(name),
    onBlur: () => setTyping((current) => (current === name ? undefined : current)),
  });
  /** For a field that goes away with the focus in it: it is never left. */
  const stopTyping = () => setTyping(undefined);
  return { typing, watch, stopTyping };
}

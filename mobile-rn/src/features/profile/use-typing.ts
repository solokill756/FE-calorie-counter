import { useState } from 'react';

/** Which field is being typed in. What is wrong with it is said once it is left. */
export function useTyping<Name extends string>() {
  const [typing, setTyping] = useState<Name>();
  const watch = (name: Name) => ({
    onFocus: () => setTyping(name),
    onBlur: () => setTyping((current) => (current === name ? undefined : current)),
  });
  return { typing, watch };
}

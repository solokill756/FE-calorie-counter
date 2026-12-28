import { useEffect } from 'react';
import type { UserProfile } from '../account/api';

export type ProfilePart = 'account' | 'body' | 'goal' | 'health' | 'reminder';
/** What leaving would lose: typed changes, or the result of saving them. */
export type Pending = 'unsaved' | 'saving' | false;
export type ReportPending = (part: ProfilePart, pending: Pending) => void;
export type SectionProps = {
  profile: UserProfile;
  report: ReportPending;
  /** Whether the form is there from the start. */
  startOpen?: boolean;
};

/** Tells the screen what this part still holds. */
export function useReportPending(part: ProfilePart, unsaved: boolean, saving: boolean, report: ReportPending) {
  const pending = saving ? 'saving' : unsaved && 'unsaved';
  useEffect(() => {
    report(part, pending);
    return () => report(part, false);
  }, [part, pending, report]);
}

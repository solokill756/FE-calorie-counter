import { useEffect } from 'react';
import type { UserProfile } from '../account/api';

export type ProfilePart = 'account' | 'body' | 'goal' | 'health' | 'reminder';
export type ReportUnsaved = (part: ProfilePart, unsaved: boolean) => void;
export type SectionProps = { profile: UserProfile; report: ReportUnsaved };

/** Tells the screen whether this part holds changes that leaving would lose. */
export function useReportUnsaved(part: ProfilePart, unsaved: boolean, report: ReportUnsaved) {
  useEffect(() => {
    report(part, unsaved);
    return () => report(part, false);
  }, [part, report, unsaved]);
}

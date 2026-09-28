import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { AlertDialog } from '@/components/ui/alert-dialog';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTourStore } from '@/hooks/use-tour-store';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import {
  pendingInvitationNoticeAccountReady,
  pendingInvitationNoticeCopy,
  pendingInvitationNoticeMayProbe,
  type PendingInvitationNoticeCopy,
} from '@/view-models/pending-invitation-notice';

type PendingInvitationNoticeDialogProps = {
  notice: PendingInvitationNoticeCopy;
  onDismiss: () => void;
  onView: () => void;
};

/** Exported composition seam: the runtime decides when; this decides what the person can do. */
export function PendingInvitationNoticeDialog({
  notice,
  onDismiss,
  onView,
}: PendingInvitationNoticeDialogProps) {
  return (
    <AlertDialog
      title={notice.title}
      message={notice.message}
      dismissible
      onDismiss={onDismiss}
      actions={[
        { label: 'Later', onPress: onDismiss },
        { label: 'View invitations', emphasis: 'preferred', onPress: onView },
      ]}
    />
  );
}

/**
 * Announces unanswered squad invitations once per mounted real-account session.
 *
 * There is deliberately no durable "dismissed" flag. "Later" means later than this launch; if the
 * invitation is still unanswered on the next launch, it is still waiting and should be announced
 * again. The existing Squads screen remains the single place that accepts or declines it.
 */
export function PendingInvitationNotice() {
  const api = useMatchApi();
  const pathname = usePathname();
  const { mode } = useExperienceMode();
  const tourStore = useTourStore();
  const probe = useRef<'idle' | 'checking' | 'done'>('idle');
  const [notice, setNotice] = useState<PendingInvitationNoticeCopy | null>(null);

  useEffect(() => {
    if (probe.current !== 'idle' || !pendingInvitationNoticeMayProbe(mode, pathname)) return;

    let active = true;
    probe.current = 'checking';
    Promise.all([api.me(), tourStore.read()])
      .then(async ([profile, seenTourVersion]) => {
        if (!active) return null;
        if (!pendingInvitationNoticeAccountReady(profile, seenTourVersion)) {
          // A redirect owns the screen first. Its eventual return changes the pathname and retries.
          probe.current = 'idle';
          return null;
        }
        return api.listMyInvitations();
      })
      .then((invitations) => {
        if (!active || invitations === null) return;
        probe.current = 'done';
        setNotice(pendingInvitationNoticeCopy(invitations));
      })
      .catch(() => {
        if (active) probe.current = 'done';
        // Best effort: offline and signed-out surfaces already explain their own failures.
      });

    return () => {
      active = false;
      if (probe.current === 'checking') probe.current = 'idle';
    };
  }, [api, mode, pathname, tourStore]);

  if (!notice) return null;

  const dismiss = () => setNotice(null);
  const view = () => {
    setNotice(null);
    router.push('/squads' as never);
  };

  return <PendingInvitationNoticeDialog notice={notice} onDismiss={dismiss} onView={view} />;
}

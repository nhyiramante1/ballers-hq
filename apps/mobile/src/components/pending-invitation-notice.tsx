import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { AlertDialog } from '@/components/ui/alert-dialog';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTourStore } from '@/hooks/use-tour-store';
import { dismissedInvitationsStore } from '@/lib/dismissed-invitations-store';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import {
  pendingInvitationNoticeAccountReady,
  pendingInvitationNoticeCopy,
  pendingInvitationNoticeMayProbe,
  invitationsToAnnounce,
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
        { label: 'View', emphasis: 'preferred', onPress: onView },
      ]}
    />
  );
}

/**
 * Announces unanswered squad invitations when the app opens — each invitation once per device
 * (Claude OG review: the brief was a notice that never nags). Either answer records every pending
 * invitation as announced; a new invitation is announced on the next launch. The Squads screen
 * remains the single place that accepts or declines, and its list is always there.
 */
export function PendingInvitationNotice() {
  const api = useMatchApi();
  const pathname = usePathname();
  const { mode } = useExperienceMode();
  const tourStore = useTourStore();
  const probe = useRef<'idle' | 'checking' | 'done'>('idle');
  const [notice, setNotice] = useState<(PendingInvitationNoticeCopy & { ids: string[] }) | null>(null);

  useEffect(() => {
    let active = true;

    const run = () => {
      if (probe.current !== 'idle' || !pendingInvitationNoticeMayProbe(mode, pathname)) return;

      probe.current = 'checking';
      let announced: readonly string[] = [];
      Promise.all([api.me(), tourStore.read(), dismissedInvitationsStore().read()])
        .then(async ([profile, seenTourVersion, alreadyAnnounced]) => {
          announced = alreadyAnnounced;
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
          const copy = pendingInvitationNoticeCopy(invitationsToAnnounce(invitations, announced));
          setNotice(copy ? { ...copy, ids: invitations.map((invitation) => invitation.id) } : null);
        })
        .catch(() => {
          if (active) probe.current = 'done';
          // Best effort: offline and signed-out surfaces already explain their own failures.
        });
    };

    run();

    /**
     * **And again whenever the app comes back to the foreground — owner, 2026-09-28.** Kwesi signed
     * up, finished setup, and was invited six minutes later: the launch probe had already found
     * nothing, so the invitation waited unseen. Returning to the app looks again; announce-once
     * (`invitationsToAnnounce`) still keeps an invitation from being raised twice.
     */
    const subscription = AppState.addEventListener?.('change', (next) => {
      if (next !== 'active' || probe.current !== 'done') return;
      probe.current = 'idle';
      run();
    });

    return () => {
      active = false;
      subscription?.remove();
      if (probe.current === 'checking') probe.current = 'idle';
    };
  }, [api, mode, pathname, tourStore]);

  if (!notice) return null;

  // The current pending list replaces the stored one, so answered invitations fall out of it.
  const remember = () => { void dismissedInvitationsStore().write(notice.ids); };
  const dismiss = () => {
    remember();
    setNotice(null);
  };
  const view = () => {
    remember();
    setNotice(null);
    router.push('/squads' as never);
  };

  return <PendingInvitationNoticeDialog notice={notice} onDismiss={dismiss} onView={view} />;
}

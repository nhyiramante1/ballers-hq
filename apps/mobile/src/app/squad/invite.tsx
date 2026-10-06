import type { PlayerSummary, Squad, SquadMember, SquadPendingInvitation } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Share, StyleSheet, TextInput, View } from 'react-native';

import { BlockedMark } from '@/components/player/blocked-mark';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { BackButton } from '@/components/ui/back-button';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useBlockedIds } from '@/hooks/use-blocked-ids';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { readSelectedSquad } from '@/lib/selected-squad-store';
import { canShareSquadLink, squadSharePayload } from '@/lib/share-squad';
import { resolveSelectedSquad } from '@/view-models/selected-squad';

/**
 * **Inviting, as a screen of its own — owner 2026-09-25.** The Squad tab's Invite and Manage buttons
 * both opened Manage, one with this panel already open: two doors to one room, which read as the same
 * button twice. CV-128 put Invite in the header because the one action that grows a squad was filed
 * under administration; this finishes that thought by giving it a place that is only about inviting.
 * Manage is now settings, and links here.
 *
 * Behaviour is Manage's, moved rather than rewritten: every member can invite; search by display name
 * or handle; the blocked mark replaces the button (CV-165) because an invite there cannot succeed.
 */
export default function InviteToSquadScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const blocked = useBlockedIds();
  const [squad, setSquad] = useState<Squad | null>(null);
  const [members, setMembers] = useState<SquadMember[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<SquadPendingInvitation[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlayerSummary[]>([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  /** Shown when the system share sheet is unavailable (the web demo), so the link can still be copied. */
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const selected = resolveSelectedSquad(await api.listMySquads(), await readSelectedSquad());
      setSquad(selected);
      if (!selected) return;
      const [roster, invitations] = await Promise.all([
        api.listSquadMembers(selected.id),
        api.listSquadPendingInvitations(selected.id),
      ]);
      setMembers(roster);
      setPendingInvitations(invitations);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not load your squad.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const memberIds = useMemo(() => new Set(members.map((member) => member.player.id)), [members]);
  const invitedIds = useMemo(
    () => new Set(pendingInvitations.map((invitation) => invitation.invitee.id)),
    [pendingInvitations],
  );

  if (loading && squad === null) {
    return <CenteredLoadingScreen label="Loading squad…" />;
  }

  async function search() {
    const term = query.trim();
    setSearched(true); setNotice(null); setError(null);
    if (term.length < 2) { setResults([]); return; }
    setSearching(true);
    try { setResults(await api.searchPlayers(term)); }
    catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not search for players.');
    } finally { setSearching(false); }
  }

  async function shareLink() {
    if (!squad) return;
    const payload = squadSharePayload(squad);
    setSharing(true);
    setFallbackUrl(null);
    try {
      // The link travels inside the message only: a separate `url` makes iOS hand the share sheet two items,
      // so Copy put the link on the clipboard twice and a paste showed both (owner, 2026-10-05).
      await Share.share({ title: payload.title, message: payload.message });
    } catch {
      setFallbackUrl(payload.url);
    } finally {
      setSharing(false);
    }
  }

  async function invite(player: PlayerSummary) {
    if (!squad) return;
    setPending(true); setError(null); setNotice(null);
    try {
      await api.inviteToSquad(squad.id, player.id);
      setPendingInvitations(await api.listSquadPendingInvitations(squad.id));
      setNotice(`Invitation sent to ${player.displayName}.`);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not send that invitation.');
    } finally { setPending(false); }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <BackButton />
        <ThemedText type="caption" themeColor="primary">INVITE</ThemedText>
      </View>
      <View style={styles.copy}>
        <ThemedText type="title">Invite players</ThemedText>
        {squad && (
          <ThemedText themeColor="textSecondary">
            {`To ${squad.name}. Every squad member can invite; invitations wait for the player to accept.`}
          </ThemedText>
        )}
      </View>

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}
      {notice && <ThemedText themeColor="primary">{notice}</ThemedText>}
      {!squad && !error && (
        <ThemedText themeColor="textSecondary">Join or start a squad first.</ThemedText>
      )}

      {/*
        **Share a link — owner 2026-09-25: invite people who are not on the app yet.** Search only finds
        somebody with an account; a link reaches anyone. Public squads only (see `canShareSquadLink`).
        A private squad says why there is no link, and where that is decided, rather than hiding it.
      */}
      {squad && canShareSquadLink(squad) && (
        <View style={styles.linkBlock}>
          <ActionButton
            label={sharing ? 'Opening share…' : 'Share invite link'}
            icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
            disabled={sharing}
            onPress={() => { void shareLink(); }}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {`Anyone with the link can join ${squad.name}, even if they are not on the app yet.`}
          </ThemedText>
          {fallbackUrl && <ThemedText selectable type="small">{fallbackUrl}</ThemedText>}
        </View>
      )}
      {squad && squad.visibility === 'private' && !squad.isArchived && (
        <ThemedText type="small" themeColor="textSecondary">
          Private squads are invite only, so there is no link to share. An owner or manager can make the squad
          public in Manage.
        </ThemedText>
      )}

      {squad && (
        <>
          {canShareSquadLink(squad) && (
            <ThemedText type="caption" themeColor="textSecondary">OR FIND THEM ON THE APP</ThemedText>
          )}
          <View style={styles.searchRow}>
            <TextInput
              accessibilityLabel="Search players"
              autoCapitalize="none"
              autoCorrect={false}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => { void search(); }}
              returnKeyType="search"
              placeholder="Name or @handle"
              placeholderTextColor={theme.textSecondary}
              style={[styles.searchField, {
                color: theme.text,
                borderColor: theme.border,
                backgroundColor: theme.backgroundElement,
              }]}
            />
            <ActionButton label={searching ? 'Searching…' : 'Search'} disabled={searching} onPress={() => { void search(); }} />
          </View>

          {searched && query.trim().length < 2 && (
            <ThemedText type="small" themeColor="textSecondary">Enter at least two characters.</ThemedText>
          )}
          {searched && query.trim().length >= 2 && !searching && results.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">No players found for “{query.trim()}”.</ThemedText>
          )}
          {results.length > 0 && (
            <View style={[styles.panel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              {results.map((player) => {
                const isMember = memberIds.has(player.id);
                const isInvited = invitedIds.has(player.id);
                const isBlocked = blocked.ids.has(player.id);
                const detail = [
                  player.snapHandle ? `@${player.snapHandle}` : null,
                  player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : null,
                ].filter(Boolean).join('  ·  ');
                return (
                  <View key={player.id} style={[styles.row, { borderColor: theme.border }]}>
                    <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="md" />
                    <View style={styles.copy}>
                      <ThemedText type="smallBold">{player.displayName}</ThemedText>
                      {detail !== '' && <ThemedText type="caption" themeColor="textSecondary">{detail}</ThemedText>}
                    </View>
                    {isBlocked
                      ? <BlockedMark />
                      : isMember
                        ? <ThemedText type="caption" themeColor="primary">MEMBER</ThemedText>
                        : isInvited
                          ? <ThemedText type="caption" themeColor="warning">PENDING</ThemedText>
                          : <ActionButton label="Invite" disabled={pending} onPress={() => { void invite(player); }} />}
                  </View>
                );
              })}
            </View>
          )}

          {pendingInvitations.length > 0 && (
            <View style={styles.pendingBlock}>
              <ThemedText type="caption" themeColor="textSecondary">WAITING FOR A RESPONSE</ThemedText>
              <View style={[styles.panel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                {pendingInvitations.map((invitation) => (
                  <View key={invitation.id} style={[styles.pendingRow, { borderColor: theme.border }]}>
                    <Avatar displayName={invitation.invitee.displayName} avatarUrl={invitation.invitee.avatarUrl} size="sm" />
                    <ThemedText type="smallBold" numberOfLines={1} style={styles.copy}>
                      {invitation.invitee.displayName}
                    </ThemedText>
                    <ThemedText type="caption" themeColor="warning">PENDING</ThemedText>
                  </View>
                ))}
              </View>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  copy: { flex: 1, minWidth: 0, gap: Spacing.half },
  linkBlock: { gap: Spacing.one },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  searchField: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two },
  panel: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: 1, paddingVertical: Spacing.one },
  pendingBlock: { gap: Spacing.one },
  pendingRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Spacing.one, borderBottomWidth: 1, paddingVertical: Spacing.half },
});

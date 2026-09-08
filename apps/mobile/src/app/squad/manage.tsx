import type { PlayerSummary, Squad, SquadMember, SquadPendingInvitation } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SquadSelector } from '@/components/squad/squad-selector';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Avatar } from '@/components/ui/avatar';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { BlockedMark } from '@/components/player/blocked-mark';
import { PlayerBadge } from '@/components/player/player-badge';
import { showsFoundingBadge } from '@/view-models/founding-member';
import { SquadRoleMark } from '@/components/player/squad-role-mark';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useBlockedIds } from '@/hooks/use-blocked-ids';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { readSelectedSquad, writeSelectedSquad } from '@/lib/selected-squad-store';
import { resolveSelectedSquad, showsSquadSwitcher } from '@/view-models/selected-squad';
import { tabScreenState } from '@/view-models/tab-screen-state';
import { squadNameRefusal } from '@campus-ball/shared/squad';
import type { SquadCrestChoice } from '@campus-ball/shared/contract';
import { SquadCrestPicker } from '@/components/squad/squad-crest';

export function manageSquadForegroundState({
  loading,
  hasSquad,
  hasError,
}: {
  loading: boolean;
  hasSquad: boolean;
  hasError: boolean;
}) {
  return tabScreenState({
    // Keep a settled roster visible while a focus refresh runs. Only an unresolved screen needs
    // the loading foreground; otherwise every tab return would flash back to an empty page.
    loading: loading && !hasSquad,
    signedOut: false,
    hasError,
  });
}

/**
 * Keep one membership total on screen, always from the squad membership query.
 *
 * The maintenance roster is privacy-filtered: a block hides both people from each other's
 * roster, even though both remain squad members. Its array length therefore cannot describe the
 * squad total. With multiple squads the selector already renders `Squad.memberCount`; with one
 * squad the selector is hidden, so this line carries that same authoritative count instead.
 */
export function manageSquadMembershipSummary({
  memberCount,
  viewerRole,
  switcherVisible,
}: {
  memberCount: number;
  viewerRole: Squad['viewerRole'];
  switcherVisible: boolean;
}): string {
  const role = `You are ${viewerRole}`;
  if (switcherVisible) return role;
  return `${memberCount} ${memberCount === 1 ? 'member' : 'members'} · ${role}`;
}

export function ManageProfileButton({ displayName, onPress }: {
  displayName: string;
  onPress: () => void;
}) {
  return (
    <ActionButton
      label="View profile"
      accessibilityLabel={`View ${displayName}'s profile`}
      tone="secondary"
      onPress={onPress}
      style={styles.memberControlButton}
    />
  );
}

export function RemoveMemberButton({ confirming, disabled, onPress }: {
  confirming: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <ActionButton
      label={confirming ? 'Tap again to remove' : 'Remove member'}
      // Owner-reported 2026-08-24: the confirmation step should read red like this app's other
      // red tones, not amber. `dangerSoft` rather than `danger` — CV-118's own reasoning still
      // holds for the first tap (removal is recoverable by re-invite, so the full irreversible
      // tier would overstate it), but the owner asked specifically for the *second*, committing
      // tap to carry the stronger colour. `warning` stays on the first tap, which is the state
      // CV-118's test still pins.
      tone={confirming ? 'dangerSoft' : 'warning'}
      disabled={disabled}
      onPress={onPress}
      style={styles.memberControlButton}
    />
  );
}

/** Two crests are the same when the shape and both colours are. Null equals null. */
function sameCrest(a: SquadCrestChoice | null, b: SquadCrestChoice | null): boolean {
  if (a === null || b === null) return a === b;
  return a.id === b.id && a.primary === b.primary && a.secondary === b.secondary;
}

export default function ManageSquadScreen() {
  const api = useMatchApi();
  /** CV-165. Blocked people are searchable and listed again; the mark says why an invite will not go. */
  const blocked = useBlockedIds();
  const theme = useTheme();
  const [squad, setSquad] = useState<Squad | null>(null);
  const [mine, setMine] = useState<Squad[]>([]);
  const [members, setMembers] = useState<SquadMember[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlayerSummary[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<SquadPendingInvitation[]>([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  /**
   * **Opened directly by the squad tab's Invite action — CV-128.** Inviting lived only inside
   * this screen, behind a button labelled Manage, so the one action that grows a squad was
   * filed under administration. The `invite=1` parameter lets that entry point land on the
   * panel itself rather than on a screen where it still has to be found.
   *
   * Initial state only. `chooseSquad` still closes it when the viewer switches squads, which is
   * right — the panel would otherwise be open against a different roster than the one it opened
   * for.
   */
  const { invite: inviteParam } = useLocalSearchParams<{ invite?: string }>();
  const [showInvites, setShowInvites] = useState(inviteParam === '1');
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [squadName, setSquadName] = useState('');
  const [crestDraft, setCrestDraft] = useState<SquadCrestChoice | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveAcknowledged, setArchiveAcknowledged] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSquad = useCallback(async (selected: Squad) => {
    const [roster, invitations] = await Promise.all([
      api.listSquadMembers(selected.id),
      api.listSquadPendingInvitations(selected.id),
    ]);
    setSquad(selected);
    setSquadName(selected.name);
    setCrestDraft(selected.crest);
    setMembers(roster);
    setPendingInvitations(invitations);
  }, [api]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const mine = await api.listMySquads();
      const selected = resolveSelectedSquad(mine, await readSelectedSquad());
      setMine(mine);
      if (!selected) { setSquad(null); return; }
      await loadSquad(selected);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not load squad management.');
    } finally {
      setLoading(false);
    }
  }, [api, loadSquad]);

  async function chooseSquad(squadId: string) {
    const selected = mine.find((candidate) => candidate.id === squadId);
    if (!selected) return;
    setNotice(null); setError(null); setShowInvites(false); setConfirmRemove(null);
    setShowAllMembers(false);
    setShowArchive(false); setArchiveAcknowledged(false);
    setQuery(''); setResults([]); setSearched(false);
    await writeSelectedSquad(squadId);
    try { await loadSquad(selected); }
    catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not load that squad.');
    }
  }

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const memberIds = useMemo(() => new Set(members.map((member) => member.player.id)), [members]);
  const invitedIds = useMemo(
    () => new Set(pendingInvitations.map((invitation) => invitation.invitee.id)),
    [pendingInvitations],
  );
  const foregroundState = manageSquadForegroundState({
    loading,
    hasSquad: squad !== null,
    hasError: error !== null,
  });

  if (foregroundState === 'loading') {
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

  async function changeRole(member: SquadMember) {
    if (!squad) return;
    setPending(true); setError(null);
    try {
      setMembers(await api.updateSquadMemberRole(
        squad.id,
        member.player.id,
        member.role === 'manager' ? 'member' : 'manager',
      ));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not change that role.');
    } finally { setPending(false); }
  }

  async function remove(member: SquadMember) {
    if (!squad) return;
    if (confirmRemove !== member.player.id) { setConfirmRemove(member.player.id); return; }
    setPending(true); setError(null);
    try {
      setMembers(await api.removeSquadMember(squad.id, member.player.id));
      setConfirmRemove(null);
      setNotice(`${member.player.displayName} was removed from future squad activity.`);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not remove that member.');
    } finally { setPending(false); }
  }

  /**

   * Saves the crest through the same PATCH the rename uses — see `renameSquadInput`. The name is

   * sent unchanged because the route owns both halves of the squad's identity; sending the crest

   * alone would have meant a second route with an identical permission rule.

   */

  async function saveCrest() {

    if (!squad) return;

    setNotice(null); setError(null); setPending(true);

    try {

      const updated = await api.renameSquad(squad.id, { name: squad.name, crest: crestDraft });

      setSquad(updated);

      // The selector at the top of this screen reads `mine`, not `squad`. Updating only the
      // latter left the old crest on screen until something else refetched — the save had worked
      // and looked like it had not. `rename` below already did this; this did not.
      setMine((current) => current.map((candidate) => candidate.id === updated.id ? updated : candidate));

      setCrestDraft(updated.crest);

      setNotice(updated.crest === null ? 'Crest removed.' : 'Crest saved.');

    } catch (caught) {

      setError(caught instanceof ApiClientError ? caught.message : 'Could not save the crest.');

    } finally {

      setPending(false);

    }

  }


  async function rename() {
    if (!squad || !squad.isOwner) return;
    const refusal = squadNameRefusal(squadName);
    if (refusal) { setError(refusal); return; }
    if (squadName.trim() === squad.name) return;
    setPending(true); setError(null); setNotice(null);
    try {
      const updated = await api.renameSquad(squad.id, { name: squadName.trim() });
      setSquad(updated);
      setSquadName(updated.name);
      setCrestDraft(updated.crest);
      setMine((current) => current.map((candidate) => candidate.id === updated.id ? updated : candidate));
      setNotice(`Squad renamed to ${updated.name}.`);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not rename this squad.');
    } finally { setPending(false); }
  }

  async function archive() {
    if (!squad || !squad.isOwner || !archiveAcknowledged) return;
    setPending(true); setError(null); setNotice(null);
    try {
      const updated = await api.archiveSquad(squad.id);
      setSquad(updated);
      setMine((current) => current.map((candidate) => candidate.id === updated.id ? updated : candidate));
      setShowArchive(false);
      setArchiveAcknowledged(false);
      setNotice(`${updated.name} was archived. Its match history remains available.`);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not archive this squad.');
    } finally { setPending(false); }
  }

  async function changeVisibility() {
    if (!squad || (squad.viewerRole !== 'owner' && squad.viewerRole !== 'manager')) return;
    const visibility = squad.visibility === 'public' ? 'private' : 'public';
    setPending(true); setError(null); setNotice(null);
    try {
      const updated = await api.updateSquadVisibility(squad.id, { visibility });
      setSquad(updated);
      setMine((current) => current.map((candidate) => candidate.id === updated.id ? updated : candidate));
      setNotice(visibility === 'private'
        ? `${updated.name} is now invite only and hidden from squad search.`
        : `${updated.name} is now searchable and open to immediate joins.`);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not change squad visibility.');
    } finally { setPending(false); }
  }

  const viewerRole = squad?.viewerRole ?? (squad?.isOwner ? 'owner' : 'member');
  const canManageVisibility = viewerRole === 'owner' || viewerRole === 'manager';
  const visibleMembers = showAllMembers ? members : members.slice(0, 4);
  const switcherVisible = showsSquadSwitcher(mine);

  return (
    <Screen>
      <View style={styles.header}>
        <BackButton />
        <ThemedText type="caption" themeColor="primary">SQUAD MANAGEMENT</ThemedText>
      </View>
      <ThemedText type="title">Manage squad</ThemedText>
      {squad && (
        <>
          {/* Hidden at one squad — CV-79. */}
          {switcherVisible && (
            <SquadSelector squads={mine} selectedId={squad.id} onSelect={(id) => { void chooseSquad(id); }} />
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {manageSquadMembershipSummary({
              memberCount: squad.memberCount,
              viewerRole,
              switcherVisible,
            })}
          </ThemedText>
        </>
      )}

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}
      {notice && <ThemedText themeColor="primary">{notice}</ThemedText>}
      {foregroundState === 'ready' && !squad && (
        <ThemedText themeColor="textSecondary">Choose a squad first.</ThemedText>
      )}

      {squad && (
        <>
          <View style={styles.sectionHeading}>
            <View style={styles.copy}>
              <ThemedText type="section">Invite members</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Every squad member can invite.</ThemedText>
            </View>
            <ActionButton
              label={showInvites ? 'Close' : 'Invite'}
              tone="secondary"
              onPress={() => setShowInvites((shown) => !shown)}
            />
          </View>
          {showInvites && (
            <View style={[styles.invitePanel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              <View style={styles.copy}>
                <ThemedText type="smallBold">Find a player</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Search by display name or Snapchat handle. Invitations wait for the player to accept.
                </ThemedText>
              </View>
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
                    backgroundColor: theme.background,
                  }]}
                />
                <ActionButton label={searching ? 'Searching…' : 'Search'} disabled={searching} onPress={() => { void search(); }} />
              </View>

              {pendingInvitations.length > 0 && (
                <View style={styles.pendingBlock}>
                  <ThemedText type="caption" themeColor="textSecondary">WAITING FOR A RESPONSE</ThemedText>
                  <View style={styles.pendingPeople}>
                    {pendingInvitations.map((invitation) => (
                      <View key={invitation.id} style={[styles.pendingPerson, { borderColor: theme.border }]}>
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

              {searched && query.trim().length < 2 && (
                <ThemedText type="small" themeColor="textSecondary">Enter at least two characters.</ThemedText>
              )}
              {searched && query.trim().length >= 2 && !searching && results.length === 0 && (
                <ThemedText type="small" themeColor="textSecondary">No players found for “{query.trim()}”.</ThemedText>
              )}
              {results.map((player) => {
                const isMember = memberIds.has(player.id);
                const isInvited = invitedIds.has(player.id);
                /**
                 * **CV-165. This is the row the badge exists for.** Before un-excluding, a blocked
                 * person simply was not in these results; now they are, and without a mark the
                 * only feedback would be tapping Invite and getting *"This interaction is not
                 * available"* from `assertDirectInteractionAllowed`. The mark replaces the button
                 * rather than sitting beside it, because an invite here cannot succeed.
                 */
                const isBlocked = blocked.ids.has(player.id);
                const detail = [
                  player.snapHandle ? `@${player.snapHandle}` : null,
                  player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : null,
                ].filter(Boolean).join('  ·  ');
                return (
                  <View key={player.id} style={[styles.inviteRow, { borderColor: theme.border }]}>
                    <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="md" />
                    <View style={styles.copy}>
                      <ThemedText type="smallBold">{player.displayName}</ThemedText>
                      {detail && <ThemedText type="caption" themeColor="textSecondary">{detail}</ThemedText>}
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

          <View style={styles.sectionHeading}>
            <View style={styles.copy}>
              <ThemedText type="section">Members</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Managers can remove members. Only the owner can appoint managers.
              </ThemedText>
            </View>
          </View>
          <View style={styles.list}>
            {visibleMembers.map((member) => {
              const canChangeRole = viewerRole === 'owner' && member.role !== 'owner';
              const canRemove = member.role !== 'owner' && (
                viewerRole === 'owner' || (viewerRole === 'manager' && member.role === 'member')
              );
              return (
                <View key={member.player.id} style={[styles.memberCard, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                  {/*
                    CV-116's placement, applied here — the owner asked for the founding mark on
                    the manage tab's cards too. Same corner, same inset, from the same primitive,
                    so the two member lists cannot drift apart.
                  */}
                  {showsFoundingBadge(member.player) && (
                    <View style={styles.founderCorner} pointerEvents="none">
                      <PlayerBadge kind="founder" />
                    </View>
                  )}
                  <Avatar displayName={member.player.displayName} avatarUrl={member.player.avatarUrl} size="lg" />
                  <View style={[styles.copy, styles.memberCopy]}>
                    {/*
                      **CV-165. Same marks row as `PlayerRow`, same reason.** This card and the
                      squad tab's are the two member lists CV-116 warned must not drift apart, so
                      the block mark goes where the role mark already sits rather than finding its
                      own corner here.
                    */}
                    <View style={styles.nameRow}>
                      <ThemedText style={styles.name}>{member.player.displayName}</ThemedText>
                      {blocked.ids.has(member.player.id) && <BlockedMark />}
                      <SquadRoleMark role={member.role} />
                    </View>
                    <ThemedText type="small" themeColor="textSecondary">
                      {member.player.positions.length > 0 ? member.player.positions.join(' · ').toUpperCase() : 'No position'}
                      {member.player.jerseyNo === null ? '' : ` · #${member.player.jerseyNo}`}
                    </ThemedText>
                    <ManageProfileButton
                      displayName={member.player.displayName}
                      onPress={() => router.push(`/player/${member.player.id}` as never)}
                    />
                  </View>
                  <View style={styles.memberActions}>
                    {member.role === 'member' && (
                      <ThemedText type="caption" themeColor="textSecondary">MEMBER</ThemedText>
                    )}
                    {/*
                      **The way out of the confirmation — owner-reported 2026-08-24: once the
                      button turned red there was no way back to amber.** A two-tap confirm with
                      no cancel is a trap: the only exits were completing a removal you may have
                      opened by accident, or leaving the screen.

                      It takes the role control's slot rather than adding a third row, so the
                      card does not change height while confirming. Offering "Make manager" and
                      "Tap again to remove" simultaneously would also be offering two opposite
                      decisions about one person at the same moment.
                    */}
                    {canRemove && confirmRemove === member.player.id ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Cancel removing ${member.player.displayName}`}
                        accessibilityState={{ disabled: pending }}
                        disabled={pending}
                        onPress={() => setConfirmRemove(null)}
                        style={styles.memberInlineAction}>
                        <ThemedText type="caption" themeColor="primary">Cancel</ThemedText>
                      </Pressable>
                    ) : canChangeRole && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ disabled: pending }}
                        disabled={pending}
                        onPress={() => { void changeRole(member); }}
                        style={styles.memberInlineAction}>
                        <ThemedText type="caption" themeColor="primary">
                          {member.role === 'manager' ? 'Remove manager' : 'Make manager'}
                        </ThemedText>
                      </Pressable>
                    )}
                    {canRemove && (
                      <RemoveMemberButton
                        confirming={confirmRemove === member.player.id}
                        disabled={pending}
                        onPress={() => { void remove(member); }}
                      />
                    )}
                  </View>
                </View>
              );
            })}
          </View>

          {members.length > 4 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowAllMembers((shown) => !shown)}
              style={[styles.memberToggle, { borderColor: theme.border }]}>
              <ThemedText type="smallBold" themeColor="primary">
                {showAllMembers ? 'View less' : `View more · ${members.length - 4} remaining`}
              </ThemedText>
            </Pressable>
          )}

          {canManageVisibility && (
            <View style={[styles.settingsPanel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              <View style={styles.settingsCopy}>
                <ThemedText type="section">Squad visibility</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {squad.visibility === 'private'
                    ? 'Private squads stay out of search. New members must accept an invitation.'
                    : 'Public squads appear in search and players can join immediately.'}
                </ThemedText>
              </View>
              <ThemedText type="caption" themeColor={squad.visibility === 'private' ? 'warning' : 'primary'}>
                {squad.visibility.toUpperCase()}
              </ThemedText>
              <ActionButton
                label={pending
                  ? 'Saving…'
                  : squad.visibility === 'private'
                    ? 'Make squad public'
                    : 'Make squad private'}
                tone="warning"
                disabled={pending || squad.isArchived}
                onPress={() => { void changeVisibility(); }}
              />
            </View>
          )}

          {squad.isOwner && (
            <View style={[styles.settingsPanel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              <View style={styles.settingsCopy}>
                <ThemedText type="section">Owner settings</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.ownerDescription}>
                  Renaming changes the display name. The searchable squad handle stays the same.
                </ThemedText>
              </View>
              <TextInput
                accessibilityLabel="Squad name"
                value={squadName}
                editable={!pending && !squad.isArchived}
                onChangeText={setSquadName}
                placeholder="Squad name"
                placeholderTextColor={theme.textSecondary}
                style={[styles.searchField, {
                  color: theme.text,
                  borderColor: theme.border,
                  backgroundColor: theme.background,
                }]}
              />
              {/*
                **Beside the name, because a crest is identity in the same sense.** Both are
                owner-only, both are what a squadmate sees before anything else, and both go
                through the same PATCH — so putting the crest anywhere else on this screen would
                have implied a different permission than it has.
              */}
              <SquadCrestPicker
                name={squad.name}
                value={crestDraft}
                onChange={setCrestDraft}
                disabled={pending || squad.isArchived}
              />
              <ActionButton
                label={pending ? 'Saving…' : 'Save crest'}
                tone="secondary"
                disabled={pending || squad.isArchived || sameCrest(crestDraft, squad.crest)}
                onPress={() => { void saveCrest(); }}
              />
              <ActionButton
                label={pending ? 'Saving…' : 'Save squad name'}
                disabled={pending || squad.isArchived || squadName.trim() === squad.name}
                onPress={() => { void rename(); }}
              />
              {!squad.isArchived && !showArchive && (
                <ActionButton
                  label="Archive squad"
                  tone="dangerSoft"
                  disabled={pending}
                  onPress={() => setShowArchive(true)}
                />
              )}
              {showArchive && (
                <View style={styles.archiveConfirm}>
                  <ThemedText type="smallBold">Archive {squad.name}?</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    This closes the squad to new matches, members, and invitations. Existing history remains.
                  </ThemedText>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: archiveAcknowledged }}
                    accessibilityLabel="I understand this squad cannot be reopened"
                    onPress={() => setArchiveAcknowledged((current) => !current)}
                    style={[styles.acknowledge, { borderColor: archiveAcknowledged ? theme.primary : theme.border }]}>
                    <ThemedText themeColor={archiveAcknowledged ? 'primary' : 'textSecondary'}>
                      {archiveAcknowledged ? '✓  ' : '    '}I understand this squad cannot be reopened.
                    </ThemedText>
                  </Pressable>
                  <ActionButton
                    label={pending ? 'Archiving…' : 'Archive this squad'}
                    tone="dangerSoft"
                    disabled={pending || !archiveAcknowledged}
                    onPress={() => { void archive(); }}
                  />
                  <ActionButton
                    label="Keep squad active"
                    tone="secondary"
                    disabled={pending}
                    onPress={() => { setShowArchive(false); setArchiveAcknowledged(false); }}
                  />
                </View>
              )}
            </View>
          )}

          <View style={[styles.settingsPanel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
            <View style={styles.settingsCopy}>
              <ThemedText type="section">Your membership</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Leaving removes this squad from your app. Hosted matches may be transferred or cancelled.
              </ThemedText>
            </View>
            <ActionButton
              label="Leave squad"
              tone="warning"
              onPress={() => router.push(`/squad/leave/${squad.id}` as never)}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  copy: { flex: 1, minWidth: 0, gap: Spacing.half },
  // **`minWidth: 0` is what stops the role mark escaping the column.** Owner-reported
  // 2026-08-25: with a long name ("Jeremy Vince Antwi-Dadzie") the manager icon rode out of the
  // middle column and sat on top of REMOVE MANAGER. A flex row's default `min-width: auto` lets
  // it grow past its parent to fit its children, so the name pushed rather than wrapped.
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, minWidth: 0 },
  sectionHeading: { marginTop: Spacing.two, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  list: { gap: Spacing.two },
  invitePanel: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  searchField: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two },
  pendingBlock: { gap: Spacing.one },
  pendingPeople: { gap: Spacing.one },
  pendingPerson: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Spacing.one, borderBottomWidth: 1, paddingVertical: Spacing.half },
  inviteRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: 1, paddingVertical: Spacing.one },
  founderCorner: { position: 'absolute', top: 5, left: 5, zIndex: 1 },
  memberCard: { minHeight: 126, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.compact },
  name: { flexShrink: 1, minWidth: 0, fontSize: 18, lineHeight: 22, fontWeight: '800' },
  /**
   * Owner-reported 2026-08-24: "View profile" and "Remove member" didn't line up. Both columns
   * were centred as independent blocks, so a column with a "MEMBER" caption and a "Make manager"
   * line above its button (2 extra lines) centred differently from one with neither (0 lines) or
   * just "Remove manager" (1 line) — the button drifted with however much text happened to
   * precede it. `alignSelf: 'stretch'` gives each column the card's full height instead of just
   * its own content height, so `justifyContent: 'space-between'` — already set below, previously
   * inert because there was no extra height to distribute — can actually pin the trailing button
   * to the bottom of both columns, regardless of what stacks above it.
   */
  memberCopy: { justifyContent: 'space-between', alignSelf: 'stretch' },
  memberActions: { maxWidth: 128, alignItems: 'flex-end', justifyContent: 'space-between', alignSelf: 'stretch', gap: Spacing.one },
  memberControlButton: { width: 128, paddingHorizontal: Spacing.one },
  memberInlineAction: { minHeight: 48, justifyContent: 'center' },
  memberToggle: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: Radius.md },
  settingsPanel: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
  settingsCopy: { minWidth: 0, gap: Spacing.half },
  ownerDescription: { lineHeight: 20 },
  archiveConfirm: { gap: Spacing.one },
  acknowledge: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
});

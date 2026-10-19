import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE = (...parts: string[]) => join(process.cwd(), 'apps', 'mobile', 'src', ...parts);
const read = (...parts: string[]) => readFileSync(MOBILE(...parts), 'utf8');

/**
 * Owner, 2026-09-29, after the first real match: check-in is asked first while it is open, on Home and
 * the match screen, one tap from the call; and Call a match requires no role unless the organiser picks one.
 * The rule is proved in `check-in-prompt.test.ts`; these guard that the screens reach it.
 */
describe('the check-in call is wired into the screens', () => {
  it('leads the match screen and Home, and one tap starts the check-in', () => {
    const match = read('app', 'match', '[id].tsx');
    expect(match).toMatch(/const wideContext = wideWeb \? \([\s\S]*?\{checkInCall && \(\s*<CheckInCallout/);
    expect(match).toMatch(/<Screen pinnedHeader=\{pinnedHeader\} wideLayout wideContext=\{wideContext\}>[\s\S]*?\{!wideWeb && checkInCall && \(\s*<CheckInCallout/);
    expect(match).toContain('/check-in/${match.id}?start=1');
    // One way in at each width while the call shows: the ordinary section stands aside, and
    // the focused screen-composition test proves the narrow and rail owners never mount together.
    expect(match).toContain('const checkInPanel = !live || checkInCall ? null : (');
    expect(match).toContain('{!wideWeb && checkInPanel}');
    const home = read('app', '(tabs)', 'index.tsx');
    // #268 (owner option B): the check-in call heads the shared prompts block, which sits above the
    // current match on phones and leads the wide context rail, where the rail card hides its own copy.
    expect(home).toMatch(/const prompts = <View style=\{styles\.hero\}>\s*\{next && <HomeCheckInCall match=\{next\} \/>\}/);
    expect(home).toMatch(/\{!wideWeb && prompts\}\s*\{next \? <View testID="home-current-match"[\s\S]*?<SquadNextMatch/);
    // #279 fix 1: the rail card takes the next match's full detail (it counts the side and bench
    // from `players`), looked up by id as `nextDetail`. Same match, same place, same showCheckIn.
    expect(home).toMatch(/wideContext=\{state === 'ready' \? <View style=\{styles\.hero\}>\s*\{prompts\}\s*\{nextDetail && <HomeWideContext match=\{nextDetail\}[^>]*showCheckIn=\{false\}/);
    expect(home).toContain('const nextDetail = next ? details.get(next.id) ?? null : null;');
    expect(read('components', 'home', 'home-wide-context.tsx')).toContain('<HomeCheckInCall match={match} />');
    expect(read('components', 'match', 'home-check-in-call.tsx')).toContain('?start=1');
    const checkIn = read('app', 'check-in', '[id].tsx');
    expect(checkIn).toContain("start !== '1'");
    expect(checkIn).toContain('autoStarted.current = true');
  });

  it('does not pre-select the ball on Call a match', () => {
    expect(read('app', 'create.tsx')).toContain('useState<RoleKind[]>([])');
  });

  it('offers auto-balance (the default) and picking sides, and no draft', () => {
    const create = read('app', 'create.tsx');
    expect(create).toContain("useState<TeamMode>('auto')");
    expect(create).toMatch(/TEAM_CHOICES[^=]*= \[\s*\{ mode: 'auto', label: 'Auto-balance' \},\s*\{ mode: 'none', label: 'Pick sides myself' \},\s*\]/);
    expect(create).not.toContain("'draft'");
    const web = readFileSync(join(process.cwd(), 'apps', 'web', 'src', 'components', 'create', 'create-match-form.tsx'), 'utf8');
    expect(web).toContain('const TEAM_OPTIONS: TeamMode[] = ["auto", "none"];');
    expect(web).toContain('useState<TeamMode>("auto")');
    expect(web).toContain('useState<RoleKind[]>([])');
  });
});

describe('Home draws the same one-side pitch as the match screen (owner, 2026-09-30)', () => {
  it('uses the angled own-side pitch whenever the lineup view is own-side-only, off-app opponents included', () => {
    const card = read('components', 'squad', 'squad-next-match.tsx');
    expect(card).toContain("{lineupView(match, viewerId) === 'own-side-only' ? (");
    expect(card).not.toContain("match.awaySquad && lineupView(match, viewerId) === 'own-side-only'");
    expect(card).toContain('opponentName={match.awaySquad == null ? match.opponentName ?? null : null}');
  });
});

describe('one-side pitch style (owner, 2026-09-30)', () => {
  it('offers the angled/flat switch on the match screen and follows the choice on Home', () => {
    expect(read('app', 'match', '[id].tsx')).toMatch(/lineupView\(match, viewerId\) === 'own-side-only' \? \([\s\S]*?<OneSidePitch/);
    expect(read('components', 'squad', 'squad-next-match.tsx')).toMatch(/<OneSidePitch\s+showToggle=\{false\}/);
    expect(read('components', 'lineup', 'one-side-pitch.tsx')).toContain("flat={style === 'flat'}");
  });

  it('keeps both pitch choices at the shared minimum touch-target height', () => {
    const toggle = read('components', 'lineup', 'one-side-pitch.tsx');
    expect(toggle).toContain("import { MinTouchTarget, Radius, Spacing } from '@/constants/theme'");
    expect(toggle).toMatch(/option:\s*\{[\s\S]*?minHeight:\s*MinTouchTarget/);
  });
});

/**
 * Off-app overflow went to the bench on 2026-09-30; on 2026-10-01 the owner gave every squad in a
 * squad-v-squad match its own bench too. No match offers a waitlist or refuses a guest at the cap.
 */
describe('overflow goes to the bench in every match (owner, 2026-09-30 and 2026-10-01)', () => {
  it('predicts the bench for the viewed squad, half the match cap, and never a waitlist', () => {
    const detail = read('app', 'match', '[id].tsx');
    expect(detail).not.toContain('usesWaitlist: match.awaySquad != null');
    expect(detail).toContain('Math.floor(match.maxPlayers / 2)');
    expect(detail).toMatch(/addPlayerAvailability\(\{[\s\S]*?maxPlayers: pitchCapacity,[\s\S]*?confirmed: squadSideConfirmed,/);
    expect(detail).toMatch(/canApproveGuest\(match\.status, viewerCanManageGuests\(match\.viewer\),[\s\S]*?usesWaitlist: false/);
    expect(detail).toContain("canRejectGuest(match.status, viewerCanManageGuests(match.viewer)");
  });
});

describe('the lineup editor cannot be frozen by an interrupted drag (owner, 2026-09-30)', () => {
  const editor = () => read('app', 'lineup', '[id].tsx');

  it('cancels a drag when the app leaves the foreground, and a stray touch ends a stale one', () => {
    expect(editor()).toMatch(/AppState\.addEventListener\('change', \(next\) => \{\s*if \(next !== 'active' && draggingPlayerIdRef\.current !== null\) endDragRef\.current\(\);/);
    expect(editor()).toContain('<DragPreviewLayer visible={dragGhost !== null} onStrayTouch={endDrag}>');
  });

  it('ignores Gesture Handler onEnd when the drag was already cancelled', () => {
    expect(editor()).toMatch(/function dropPlayer\(playerId:[\s\S]*?if \(draggingPlayerIdRef\.current !== playerId\) return;/);
  });

  it('shows the bench directly under the pitch, before the lists of players on it', () => {
    const source = editor();
    const bench = source.indexOf('<ThemedText type="section">Bench</ThemedText>');
    expect(bench).toBeGreaterThan(source.indexOf('<FormationPitch'));
    expect(bench).toBeLessThan(source.indexOf('<View style={styles.teams}>'));
  });
});

describe('one launch screen (owner, 2026-10-02)', () => {
  it('keeps the native splash up from the first import and holds it while any loader shows', () => {
    const layout = read('app', '_layout.tsx');
    expect(layout.indexOf("import { launchSplash } from '@/lib/launch-splash';")).toBeLessThan(layout.indexOf("from 'expo-font'"));
    expect(layout).toContain('launchSplash.start();');
    expect(read('lib', 'launch-splash.ts')).toContain('SplashScreen.preventAutoHideAsync()');
    expect(read('components', 'ui', 'loading-ball.tsx')).toMatch(/export function LoadingBall\([^)]*\) \{\s*(\/\/[^\n]*\n\s*)?useLaunchHold\(\);/);
  });
});

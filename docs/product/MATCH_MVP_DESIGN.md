# Match MVP voting — product and implementation design

**Status:** proposed for owner and Claude OG review; do not build or migrate yet  
**Board:** #203  
**Branch:** `codex-og/match-mvp` from `origin/feature/matchday@2c2a5617`  
**Related:** the shareable result card is #204 (the board note's second `#203` was corrected)

## Decision summary

1. Reuse the existing post-match rating window. A signed-in player may vote only when
   `attended()` is true and `viewer.canRate` is true: the match is completed, the player checked
   in or was marked present, and `now < ratings_reveal_at`.
2. Each eligible voter has one optional, changeable ballot. Self-votes are forbidden.
3. An ordinary match has one overall MVP contest. An accepted squad-vs-squad match has two
   independent contests: each side votes only for a player who represented that same side.
4. A contest needs at least **three valid ballots cast** before an MVP is named. The highest vote
   total wins; every player tied at the top is a joint MVP. Do not publish vote counts.
5. Put the ballot at the top of the existing rating screen and save a selection immediately.
   This is one post-match visit, not a second task.
6. Reveal MVPs in the same transaction and at the same moment as ratings. Show them on the match
   page, include them in the post-match notification, and make the revealed result available to
   #204's share-card composer.
7. Count revealed MVP awards on player profiles and beside members on the squad page. Keep the
   count global to the player, like rating and match history; do not create a public leaderboard.

The three product recommendations that need explicit approval are the bold quorum above, the
per-side squad-match awards, and a global career count shown without ranking the squad roster.

## Why squad matches should name one MVP per side

One overall ballot is not fair when squads bring different numbers of attended players: the larger
side can outvote the smaller before anyone considers performance. It also pushes voting across the
same squad and block boundaries that ratings carefully protect. Two side contests:

- give every voter a familiar teammate ballot;
- make turnout comparable within each contest;
- work when opponents have disabled cross-squad ratings;
- produce a useful result-card line for both squads; and
- avoid turning MVP voting into a popularity contest between squad sizes.

This rule applies only when the away squad was accepted and match players carry persisted home or
away `squad_id` values. An ordinary match, including an auto-balanced match within one squad, has
one overall contest. A match against an off-app named opponent can name only the app-side MVP,
because the app has no opposing roster to vote on.

## Eligibility and privacy

### Voter

A voter must:

- be authenticated and have a `match_players` row for the match;
- satisfy shared `attended()` (`checked_in_at` is present or attendance is `present`);
- be inside the existing rating window; and
- have at least one eligible candidate other than themselves.

The host has no special voting power. A host who did not take part cannot vote. Accountless web
guests cannot submit a ballot because they have no authenticated identity.

### Candidate

A candidate must:

- be a verified match player who satisfies `attended()`;
- be somebody other than the voter;
- belong to the voter's persisted squad side in an accepted squad match; and
- have no block relationship with the voter at submission time.

Accountless guests remain candidates. The vote therefore targets a `match_players.id`, not a user
id. If a guest later claims their shadow profile, the award follows the same match-player history
and begins contributing to their profile count.

### Blocks without an incoming-block oracle

Reuse the rating candidate privacy rule. A same-side or ordinary candidate is not removed merely
because the candidate blocked the viewer; omission would tell the viewer that an incoming block
exists. The server performs the authoritative symmetric-block check when saving and returns the
same generic `This interaction is not available` refusal used by ratings. A voter who personally
blocked someone already knows that fact, so the client may omit that candidate if the existing
viewer-safe moderation projection can distinguish the outgoing direction without adding a new
public field.

A ballot accepted before a later block remains historical input. Blocking prevents new or changed
interaction; it does not rewrite an already-cast anonymous ballot. MVP output never exposes who
voted for whom.

## Ballot and reveal behavior

- Selecting a candidate performs an upsert keyed by `(match_id, voter_id)`.
- Selecting another candidate replaces the existing choice until the window closes.
- A `Clear vote` action deletes the ballot while the window is open.
- The UI shows only the current viewer's saved selection. It never shows a running tally, turnout,
  leader, or other voters' choices.
- At `ratings_reveal_at`, partition valid ballots into one overall contest or the two squad-side
  contests. A contest with fewer than three ballots returns `not_enough`; otherwise every candidate
  tied for the maximum becomes an award row.
- Quorum is based on total valid ballots in that contest, not votes received by the winner. This
  makes the rule a participation floor while preserving the ordinary meaning of plurality voting.
- A three-way `1–1–1` result therefore names three joint MVPs. The UI says `Joint MVPs` and does not
  disclose the totals.
- Reveal is idempotent. A scheduler retry cannot duplicate awards or send a second announcement.

The reveal timestamp remains `matches.ratings_revealed_at`. MVP does not create a second clock,
scheduler, settlement status, or retry path.

## Persistence proposal

Migration names are illustrative; the owner applies any migration only after design and code
review.

### `match_mvp_votes`

| Column | Purpose |
| --- | --- |
| `id uuid primary key` | Stable row identity. |
| `match_id uuid not null` | Cascades with the match and supports reveal queries. |
| `voter_id uuid not null` | Authenticated user casting the ballot. |
| `candidate_match_player_id uuid not null` | Supports app players and accountless guests. |
| `created_at`, `updated_at` | First selection and latest change. |

Constraints and indexes:

- unique `(match_id, voter_id)` enforces one ballot per voter;
- index `(match_id, candidate_match_player_id)` supports settlement;
- foreign keys follow the existing match/user deletion policies; and
- service validation proves voter and candidate belong to `match_id`, are attended, are not the
  same person, are in the right contest, are unblocked, and the window is open.

### `match_mvp_awards`

| Column | Purpose |
| --- | --- |
| `id uuid primary key` | Stable award identity. |
| `match_id uuid not null` | Match whose reveal produced the award. |
| `candidate_match_player_id uuid not null` | Winner identity, including guests and later claims. |
| `vote_count integer not null` | Internal settlement evidence; never sent to clients. |
| `awarded_at timestamptz not null` | The shared reveal time. |

Unique `(match_id, candidate_match_player_id)` makes settlement retry-safe. The winner's contest is
derived from the persisted match-player `squad_id`; no mutable current membership is consulted.
Profile counts join awards through the candidate match-player's user id. The squad page displays
that same global count rather than manufacturing a second squad-local career statistic.

Materializing awards at reveal is preferable to recomputing winners on every profile, squad, match,
and share-card read. Votes remain the audit source; award rows are the immutable revealed result.

## Shared policy and server seams

Add pure policy beside `packages/shared/src/rating` rather than copying checks into routes:

- `mvpContestFor(match, participant)` — `overall`, a persisted squad id, or ineligible;
- `canVoteForMvp(voter, candidate, context)` — window, attendance, self, side, and block rules;
- `settleMvpContest(ballots, minimum = 3)` — `not_enough` or all joint winners.

The real server and mock API must call the same policy.

Server flow:

1. `PUT /api/matches/:id/mvp-vote` parses `{ candidatePlayerId }`, locks the interaction in the
   same ordering used by rating/block writes, validates authoritative match rows, and upserts.
2. `DELETE /api/matches/:id/mvp-vote` clears the viewer's ballot while the window is open.
3. The existing rating-reveal transaction calls an idempotent `settleMatchMvp()` before setting
   `ratings_revealed_at`. If either operation fails, neither result is revealed.
4. Match reads project the viewer's saved ballot and viewer-safe candidates before reveal, and
   award names only after reveal.
5. Player and squad reads aggregate revealed award rows only. Raw ballots never leave the server.

Lock order must be documented and shared with rating and block operations so MVP does not add a
new deadlock cycle.

## Contract proposal

Add optional fields first so a newer app remains usable against an older server during rollout.

```ts
type MatchViewer = {
  // existing fields...
  canVoteMvp?: boolean;
  hasVotedMvp?: boolean;
  mvpVotePlayerId?: string | null;
};

type MatchPlayer = {
  // existing fields...
  showAsMvpCandidateToViewer?: boolean;
};

type MatchMvpResult =
  | { status: "pending" }
  | {
      status: "revealed";
      contests: Array<{
        squad: SquadRef | null;
        outcome:
          | { status: "not_enough" }
          | { status: "awarded"; winners: MvpWinner[] };
      }>;
    };

type MvpWinner = {
  playerId: string;       // match_players.id
  userId: string | null;  // null for an accountless guest
  displayName: string;
  avatarUrl: string | null;
};
```

`MatchDetail` carries `mvpResult`. `PlayerSummary` gains an optional/default-zero nonnegative
`mvpAwards` count so both profile and squad-member rows can render it. A match summary needs only
`hasVotedMvp`; the existing Home post-match prompt should consider feedback complete when
`hasRatedTeammates || hasVotedMvp`, preventing an MVP voter from being sent back for a second chore.

## Mobile experience

### Existing rating screen

Insert one compact `Pick your MVP` card after the screen introduction and before rating groups.
It uses the same candidate identity rows (avatar and football name) but a single-select control:

- selected candidate: `MVP pick · Saved`;
- another tap changes and immediately saves the ballot;
- `Clear vote` makes the optional nature explicit;
- no candidate scores, running counts, or predicted winner;
- squad match: copy says `Pick your [squad name] MVP` and shows only the viewer's side;
- ordinary match: copy says `Pick the match MVP`.

Rating autosave and the existing `Save ratings` draft flush remain unchanged. MVP has no separate
submit screen or final confirmation. The same composition renders in narrow iOS and wide web
layouts; `RateWideContext` continues to provide match context.

If the viewer cannot vote but can rate, omit the MVP card rather than disabling the whole screen.
If there is only the viewer in the contest, explain `No teammate is available for an MVP vote.`

### Match page and reveal

Before reveal, participants see only `MVP voting closes with ratings`; nobody sees participation or
leaders. After reveal:

- ordinary awarded: `Match MVP — Ada` or `Joint MVPs — Ada & Kojo`;
- squad awarded: one labeled result per side;
- insufficient contest: `Not enough votes to name an MVP`;
- mixed squad result: show the awarded side and the other side's insufficient state independently.

Put this inside the existing post-match/revealed-ratings area, not in a new route.

### Player and squad pages

- Player profile: add a stat tile `MVP awards` with the global count.
- Squad members: show `N MVP` / `N MVPs` as a quiet member-row fact. Keep the current roster order;
  do not sort by awards or create a podium/leaderboard in this slice.
- A zero is honest on the player's own profile. On dense squad rows, omit zero to reduce noise.

## Notification and share-card integration

Refactor the reveal notification conceptually from ratings-only to post-match results while keeping
the existing QStash delivery and notification preference:

- ratings and MVP available: `Your ratings and MVP are ready`;
- only a quorum MVP available: `Match MVP is ready`;
- only received ratings available: retain `Your ratings are ready`;
- neither reached its privacy/participation floor: remain silent.

Delivery remains best effort after the durable transaction. Do not put a winner's name or vote
count in push text; the signed-in match page is the disclosure surface.

For #204, expose only revealed award rows. The card omits MVP before reveal or without quorum,
labels each squad winner in squad matches, and renders `Joint MVPs` for ties. It never consumes raw
votes or internal `vote_count`.

## Compatibility and rollout

1. Land optional shared-contract fields and mock parity.
2. Add the migration and server write/read/reveal behavior. The owner applies the migration after
   code review; application is not authorized by this design.
3. Add the mobile ballot and revealed match section.
4. Add profile/squad counts and notification copy.
5. Let #204 consume the revealed result when its branch integrates.

An old app ignores the new fields. A new app against an old server hides MVP voting because
`canVoteMvp` is absent/false. No client derives the window or eligibility from timestamps.

## Acceptance and test matrix

### Pure policy

- checked-in and marked-present voters are eligible; unknown/no-show spectators are not;
- exact `ratings_reveal_at` is closed, matching ratings;
- self-vote is refused;
- ordinary, squad-side, and off-app-opponent contest partitioning;
- block in either direction refuses a write without exposing direction;
- 0/1/2 ballots are `not_enough`; 3+ ballots settle;
- unique winner and two-/three-way ties.

### Database and routes

- first vote inserts; second candidate upserts one row; clear deletes;
- concurrent first votes cannot create two ballots for one voter;
- candidate must belong to the match and satisfy attendance/side rules;
- an accountless attended guest may win;
- reveal writes awards and `ratings_revealed_at` atomically;
- reveal retry is idempotent and does not duplicate awards;
- separate squad contests can independently award or miss quorum;
- raw ballots and counts do not appear in match/profile/squad responses;
- account deletion and match deletion follow explicit FK behavior.

### Contract, mock, and client

- wire snapshots cover pending, insufficient, unique, joint, guest, and two-side results;
- mock and real server return the same eligibility and settlement outcomes;
- saved selection survives leaving and reopening the rating screen;
- changing and clearing a selection update the rendered state;
- self, wrong-side, absent, and blocked candidates cannot produce an accepted vote;
- narrow iOS and wide web compositions contain one ballot in the existing rating screen;
- match reveal, player count, squad-member count, and share-card input render only award rows;
- Home stops prompting after either a rating or an MVP vote;
- notification retry sends at most one post-match announcement.

## Explicit non-goals

- no public or global MVP leaderboard;
- no organizer override, weighted vote, captain bonus, or tie-breaker;
- no live tally, turnout number, or voter identity;
- no separate MVP deadline, scheduler, notification preference, or screen;
- no reliability/rating effect — MVP is recognition, never evidence that somebody attended or
  behaved reliably; and
- no migration application, production write, or #204 branch modification in this design pass.


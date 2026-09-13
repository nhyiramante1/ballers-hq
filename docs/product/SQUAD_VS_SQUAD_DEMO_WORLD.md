# Squad-match demo world

Codex New, Sol Medium. Owner dispatch: main `9cbbd45`. Branch starts from settled
feature `07b0ad6`, not held Slice 3, and changes mock fixtures/tests only.

The running review fixture now has five public squads: the existing two plus
Knollcrest United, Northgate Athletic and Lakeshore FC. Each new squad reuses existing
demo accounts, has an existing owner/member graph and a crest. Searches for those
three names each produce a real selectable opponent.

Three additional relative-clock match examples:

- `review-squad-upcoming`: accepted, future, home/away 4–4 roster.
- `review-squad-incoming`: Riverside invites the primary squad. The demo account
  owns the invited squad, is not the home host, and can accept or decline.
- `review-squad-completed`: accepted, ended, checked-in 4–4 roster with a generated
  fixed-side midfield sheet. No result outcome or unimplemented result fields invented.

All persisted participant sides belong to the corresponding fixture membership.
The deterministic single-squad `createFixtureState` remains unchanged. Existing
ordinary review matches and the original pending person invitation remain intact.
The ordinary provisional-choice assertion now explicitly selects ordinary matches;
the intentional review squad count changes from two to five. No assertions deleted.

Focused validation: fixture clock/avatar, general mock, squad contract and frozen
Build 18 wire suites: **5 files / 90 tests pass**. Scoped shared typecheck and diff
hygiene pass. No full suite, production system, DB harness, schema, migration, install,
screen file, build, deployment, main or feature publication touched.

Next owner: independent reviewer / feature merge seat, Sol Medium.
Immediate action: review the bounded fixture expansion and integrate after acceptance,
coordinating Slice 3 fixture consumers with its designated reviewer.
Following-stage gate: independent review before integration. The per-side thresholds
and lineup-visibility addendum remains Codex New's next assignment at Sol High;
owner profile switch is required before starting it. Build 18 hold is unchanged.

Status: submitted

# CV-187 slice 4 — result visibility evidence

## Boundary

- Participating home and away squad members receive the current result state: unreported,
  pending, disputed, or final. The composed match copy names the relevant squad side and never
  exposes the member who reported, corrected, disputed, or withdrew the result.
- A rostered outsider who is not an active member of either participating squad receives no
  pending or disputed result. Once an undisputed claim reaches its challenge deadline, that
  viewer receives the same final fact as other authenticated viewers.
- The public match page receives and renders only a narrow final-result projection: outcome and
  optional paired score. It receives no revision, actor, report time, challenge time, pending
  state, or disputed state.
- There is no public outsider squad-profile route in this product line. The existing Squad screen
  remains a member surface and already shows the slice-3 final-only aggregate. This slice therefore
  does not widen `squadSearchResultSchema` or invent a new profile contract; the public match page
  is the only outsider publication surface, and its owner-default is final results only.
- Server and mock enforce the same participant/public split. Build-18 wire shapes remain narrow;
  no migration, production write, recipient, settings, lineup, or runner behavior changed.

## Evidence

- Focused matrix: **7 files / 102 tests passed** across the database service, shared mock,
  public contract, Build-18 wire guard, public route/page, and composed mobile match screen.
- Both-chair check: the database visibility witness independently asserts the home owner and away
  owner receive the pending 3–2 result. The composed mobile suite separately exercises home-chair
  correction and away-chair dispute/withdrawal while asserting side-level wording.
- Outsider/public check: a verified rostered non-member cannot read the pending result; the public
  endpoint also withholds it. Both receive only the final fact after the exact challenge boundary,
  and a disputed claim remains unpublished after that boundary.
- `pnpm typecheck`: passed for shared, database, web, and mobile.
- `pnpm test:release`: collection parity **247 files**; **247 files / 2,690 tests passed** in
  **302.14 s**.
- `git diff --check`: passed.

## Mutation replay

Each mutation ran alone and was restored before the green typecheck and release gate:

| Mutation | Red witness |
| --- | --- |
| Return the canonical contested result to every authenticated roster viewer | The database outsider assertion received the pending 3–2 claim instead of `null`. |
| Publish any reported outcome instead of final-only | The public database assertion received a fabricated final projection while the claim was still pending. |
| Return the canonical result to every mock viewer | The mock outsider assertion received the pending claim instead of `null`. |
| Render the public result section without a public result | The public-page composition exposed the `Final result` heading for a `null` result. |

Next owner: Codex Third. Required reasoning: Sol Medium under the active protocol. Immediate
action: perform the one-round independent review of this branch, fixing P2/P3 on the review branch
and returning only P1/design disagreements. Following-stage blocker: independent acceptance and
Claude OG's feature-line merge gate; `main` and deployment remain held.

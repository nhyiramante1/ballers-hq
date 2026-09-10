# Safe development while iOS build 18 is in review

**Status:** active until the release owner records otherwise on current `main`.

**Build 18 source:** `df5bce1`. The submitted binary is immutable, but its backend is not:
`main` deploys automatically, so a server merge changes the service that build 18 calls.

Read this before changing mobile, shared contracts, server behaviour, database code, migrations,
or the isolated squad-vs-squad work. This document consolidates the temporary rules previously
spread across `WORKPLAN.md`; the current board still owns assignments and explicit exceptions.

## The non-negotiable invariant

> No production response may require a value or shape that build 18 rejects, and no production
> match may carry `teamMode: "squads"` until the release owner clears the build-18 compatibility
> gate.

Build 18 parses API responses with Zod `safeParse`. One incompatible match in the match-list array
fails the entire list, not only that row.

## What may change

| Change | Rule while this document is active |
|---|---|
| Mobile-only implementation | May follow the normal lane. It cannot alter the already-submitted binary. |
| Documentation and tests | May follow the normal lane if they do not change collection, runner, deployment, or production state without their own approval. |
| New server route build 18 never calls | Normally compatible, but review its shared dependencies and side effects. |
| Existing server route | Only if its status, authentication behaviour, side effects, and every response remain compatible with build 18. |
| Additive response field | Compatible when optional from build 18's perspective. Its non-strict object schemas discard unknown keys. |
| Future incompatible work | Develop only on its declared isolated branch. Do not merge it to `main` or exercise it against production. |

"Additive" describes the old client's observable contract, not the size of a diff. A change is not
safe merely because it adds code or widens a current validator.

## What must not reach `main`

- Removing, renaming, or retyping a response field parsed by build 18.
- Changing required/optional/null/default behaviour that can make an old parse fail.
- Widening bounds, formats, literals, unions, enums, or custom refinement partitions if the server
  can then emit a value rejected by build 18.
- Adding an enum member to a build-18 response contract on `main`. Merely defining a future value
  is less dangerous than emitting it, but the temporary guard intentionally blocks both so the
  unsafe second step cannot arrive unnoticed.
- Changing an existing route, method, status-code meaning, or authentication/session behaviour in
  a way build 18 does not understand.
- `packages/shared/src/contract.ts`, `packages/db/src/schema.ts`, or
  `packages/db/migrations/**` changes without an explicit current-board exception. These paths
  remain frozen.
- A production migration, live-database test, production write, or manually created future-mode
  record. In particular, never create a `teamMode: "squads"` match in production.

If a server change cannot meet these rules, keep it on its scoped branch and record the hold on the
board. Do not merge it and depend on a quick build-19 release to hide the incompatibility.

## The squad-vs-squad boundary

All squad-vs-squad work starts from and merges back into `feature/squad-vs-squad`, with current
`main` merged into that branch regularly. Nothing from the feature branch reaches `main` before its
release gate.

A Git branch prevents the production deployment triggered by a `main` merge. It does **not** make a
Vercel preview safe: previews currently inherit production environment variables, including
`DATABASE_URL`. Do not create a squads-mode match or exercise database-writing feature flows on a
preview. If the backing database is uncertain, do not run the flow.

Do not apply the squad-vs-squad migration to production while this gate is active. Use PGlite for
database behaviour tests.

## What is mechanical and what is trust

Three protections are mechanical, within the limits stated here:

| Mechanical protection | What it guarantees | What it does not guarantee |
|---|---|---|
| Submitted binary immutability | Mobile-only source changes cannot alter build 18. | It does not isolate server or production-data changes. |
| Branch isolation | Work kept off `main` does not enter the automatic production deployment from `main`. | Preview deployments may still point at production data. |
| `build-18-wire.test.ts` | When the packages tests run, it pins all 18 shipped response roots recursively, including field presence, types, enum/literal values, constraints, collection checks, union content, and the two reachable custom-refinement partitions. Additive fields remain allowed. | It does not inspect route availability, status codes, authentication, side effects, database state, deployment configuration, or code that bypasses the shared response schemas. |

Four protections remain conventions enforced by authors and reviewers:

1. Keep `packages/shared/src/contract.ts`, `packages/db/src/schema.ts`, and
   `packages/db/migrations/**` frozen unless the current board explicitly grants a narrow
   exception.
2. Keep `main` server changes backward compatible and label every review `mobile only`,
   `server, additive`, or `server, compatibility reviewed`.
3. Do not run production migrations, live-database tests/writes, or database-writing preview flows.
4. Keep squad-vs-squad work isolated and keep `teamMode: "squads"` out of production data until the
   release owner clears the invariant.

The guard makes schema drift harder; it does not turn any of those four conventions into a
sandbox. Reviewers must still trace the live route and response construction.

## Required checks for a compatible server change

1. Identify every build-18 route and response schema the change can reach.
2. State the side of the boundary in the review: `mobile only`, `server, additive`, or
   `server, compatibility reviewed`.
3. Run the focused tests and scoped typecheck owned by the change.
4. If shared response contracts are involved under an explicit exception, run:

   ```sh
   pnpm exec vitest run packages/shared/src/build-18-wire.test.ts --project packages --no-file-parallelism
   pnpm --filter @campus-ball/shared typecheck
   ```

5. Use an adversarial mutation for any claim the guard is meant to enforce. Confirm the mutation
   was applied, confirm the expected failure, then restore it and rerun clean.
6. The author does not run the complete release suite. The designated merger runs it once at the
   release gate.

## When these rules lapse

Do not infer expiry from elapsed time, an App Store estimate, or a new branch existing. The release
owner must record the build-18 review outcome and the next release state on current `main`.

For squad-vs-squad after that explicit clearance, follow the recorded sequence: integrate the
isolated branch through independent review, apply the authorised migration, run one full suite plus
all three typechecks against the resulting schema, produce build 19, and release manually.

Delete the temporary wire guard only when the release owner records that build 18 is superseded and
no longer needs backend compatibility. Approval by itself is not proof that installed or TestFlight
binaries have disappeared.

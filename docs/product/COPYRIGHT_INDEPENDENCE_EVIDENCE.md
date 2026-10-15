Status: submitted

# Copyright independence copy evidence

## Boundary

- Retitles the public copyright-page affiliation section to **Independence**.
- States plainly that Ballers HQ is an independent app made by a student and is not affiliated with, endorsed by, or sponsored by Calvin University or any other school.
- States that university names, trademarks and logos belong to their owners and are not used as the app's name, branding or artwork.
- Removes `name` from the copyright claim for the app itself.
- Adds direct rendering coverage for the settled copy.

This is a web-copy-only change. It does not alter the mobile app, server behavior, contracts, schemas, migrations, native configuration or Build 20 binary.

## Mutation evidence

- Replacing the `Independence` heading with the previous `Not affiliated with Calvin University` heading fails the focused policy-page test.
- Restoring `name` to the app-ownership list fails the focused policy-page test independently.

## Verification

- `apps/web/src/components/legal/policy-pages.test.tsx`: 1 file / 5 tests passed after both mutations were restored.
- Repository typecheck: all four workspaces passed.
- Release gate: collection parity passed at 315 files; 315 files / 3,270 tests passed.
- Home/away chair verification is not applicable to static public legal copy.

Reviewer: Claude OG

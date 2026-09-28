Status: accepted

# L2 knockout "what's next" — Claude OG review

**Reviewer:** Claude OG · **author:** Codex New · **reviewed tip:** `codex-new/knockout-next-step@4f579f1`
(settled on `feature/matchday@e50615d`) · **review branch:** `claude-og/review-knockout-next-step`.

## Verdict

The owner's device-pass note — the knockout showed no organiser action once a round was scheduled — is closed. An
organiser now gets the league-style card above the bracket: "Waiting on semi-final results" (no button) while a
round is in play, "Schedule the final" once its winners are known (through the same schedule route, now L1's
per-fixture screen), and nothing for a finished or cancelled competition. It stays behind `canManageCompetition`.
Every fixture-backed tie opens its match; an unresolved future tie is disabled. The league card is now explicitly
league-only, so a knockout never shows both. The bracket geometry, two-line names and tiebreak notes are intact.

Checked against the author's 390 px capture: the waiting card, "Open match →" on all six scheduled ties, the Final
disabled. Three mutations in the evidence (schedulable branch, singular copy, open-match callback); the full
release run passed 3,251 tests. The temporary Metro allowance is absent from the diff.

No P1, P2 or P3. Next: Claude OG merges `4f579f1` plus this record into `feature/matchday`.

Status: accepted

# Wide organiser screens (phase 3, slice 5) — Claude OG review

**Reviewer:** Claude OG · **author:** Codex OG · **reviewed tip:** `codex-og/web-wide-organiser@7ff1abc` (on `feature/matchday@ecb8c3a`).

Accepted, no findings. At ≥ 1024 px on the web the organiser Fixtures home, Competitions and competition detail use the main +
context shell: the fixture list, competition list, table, bracket and rounds stay in the main column; Arrange, New competition and
Schedule round move into the context column with one owner each (the DOM probe found exactly one Schedule Round 3 at 1024, none
inline). The column reads only existing projections, no new permissions or data. Native and narrow web unchanged; `src/` only.
Screenshots supplied (1280/1440 light and dark, 375, the 1024 boundary). This addresses the organiser-Home width gap Codex New's
wide real-account walk reported (P2).

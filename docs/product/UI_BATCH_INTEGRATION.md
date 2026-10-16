# UI batch #247 / #249 / #250 integration

Codex OG, 2026-10-16. Owner authorized main merge after validation and reserves app publication.

Accepted source tips: New's #247 `f4140b5f`, New's #249 correction `9ec93092`, Third's #250
`7a2a6dc1` (independently accepted by OG). Integration `54283d1c` was conflict-free.

Gate: collection parity 422 files; full Vitest 422 files / 4,059 tests passed, including
database and concurrency; shared/db/mobile/web typechecks passed; diff hygiene passed.
Windows sandbox initially blocked temporary-file renames before assertions; the permitted
rerun passed. Subsequent integration-record changes are documentation/screenshots only.

Actual compiled Expo preview: http://127.0.0.1:8123. Reloaded into guest fictional-data mode.
At 360 x 852, inspected flat and angled 14-player formations with five midfielders, NO PREF
and rating 100. Read-only DOM check confirms final 14-point rating inset (scaled in angled
view), 8-point base font and no horizontal rating overflow. Home preserves rating action,
filling match, finished timeline/result order. Both timelines have exactly Answer, Lock,
Check-in, Full time and Ratings. Fresh screenshots in `assets/ui-batch-integration`:

- `home-360-light.png`
- `flat-360-light.png`
- `angled-360-light.png`
- `timeline-360-light.png`

Preview adapters are outside product source. Fictional result-image URLs are not production
poster validation; accepted #247 renderer screenshots/tests cover those images. No native
device was used: owner must still check iPhone digit ink and accessibility scaling after
publication. No EAS update, binary build, schema/dependency change or production data write.

Next owner: owner. Required reasoning: normal. Immediate next action: publish the accepted
app code and verify the iPhone. Blocker: publication is owner-controlled; no further review
or code gate is outstanding for this batch.

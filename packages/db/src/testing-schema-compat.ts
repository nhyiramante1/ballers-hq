/**
 * Branch-only compatibility for accepted schema work whose migration is owned by the merge seat.
 * Remove this file when that generated migration lands.
 */
export const FORFEITS_TEST_SCHEMA_SQL = `
  alter table matches add column if not exists result_forfeited_side text;
  alter table matches drop constraint if exists matches_result_core_complete;
  alter table matches add constraint matches_result_core_complete check (
    (result_revision = 0 and result_outcome is null and result_reported_at is null and
     result_challenge_closes_at is null and result_disputed_at is null and
     result_home_score is null and result_away_score is null and result_forfeited_side is null) or
    (result_revision > 0 and (result_outcome is not null or result_forfeited_side = 'both') and
     result_reported_at is not null and result_challenge_closes_at is not null)
  );
  alter table matches drop constraint if exists matches_result_forfeit_valid;
  alter table matches add constraint matches_result_forfeit_valid check (coalesce((
    (result_forfeited_side is null and (result_revision = 0 or result_outcome is not null)) or
    (result_forfeited_side = 'home' and result_outcome = 'away_win' and result_home_score is null and result_away_score is null) or
    (result_forfeited_side = 'away' and result_outcome = 'home_win' and result_home_score is null and result_away_score is null) or
    (result_forfeited_side = 'both' and result_outcome is null and result_home_score is null and result_away_score is null)
  ), false));
`;

/**
 * Branch-only compatibility for schema work whose migration is owned by the merge seat.
 * Remove this file when that generated migration lands.
 */
export const ORGANIZER_TEST_SCHEMA_SQL = `
  alter table matches add column if not exists organizer_user_id uuid references users(id);
  alter table matches add column if not exists home_squad_accepted_at timestamptz;
  alter table matches add column if not exists home_squad_declined_at timestamptz;
  alter table matches add column if not exists result_reported_by uuid references users(id);
  alter table matches add column if not exists result_disputed_by_squad_id uuid references squads(id);
  alter table matches drop constraint if exists matches_result_dispute_owner_complete;
  alter table matches add constraint matches_result_dispute_owner_complete check (
    (result_disputed_at is null and result_disputed_by_squad_id is null) or
    (result_disputed_at is not null and result_disputed_by_squad_id is not null and
     (result_disputed_by_squad_id = squad_id or result_disputed_by_squad_id = away_squad_id))
  );
  alter table matches drop constraint if exists matches_home_squad_response_exclusive;
  alter table matches add constraint matches_home_squad_response_exclusive
    check (home_squad_accepted_at is null or home_squad_declined_at is null);
  alter table matches drop constraint if exists matches_squad_settings_shape;
  alter table matches add constraint matches_squad_settings_shape check (
    (home_min_players is null and away_min_players is null and
     home_shares_lineup is null and away_shares_lineup is null and
     home_lineup_source is null and away_lineup_source is null) or
    (away_squad_id is not null and organizer_user_id is null and
     home_min_players is not null and home_min_players between 2 and 30 and
     home_shares_lineup is not null and away_shares_lineup is not null and
     ((away_squad_accepted_at is null and away_min_players is null) or
      (away_squad_accepted_at is not null and away_min_players is not null and away_min_players between 2 and 30))) or
    (away_squad_id is not null and organizer_user_id is not null and
     ((home_squad_accepted_at is null and home_min_players is null and home_shares_lineup is null) or
      (home_squad_accepted_at is not null and home_min_players between 2 and 30 and home_shares_lineup is not null)) and
     ((away_squad_accepted_at is null and away_min_players is null and away_shares_lineup is null) or
      (away_squad_accepted_at is not null and away_min_players between 2 and 30 and away_shares_lineup is not null)))
  );
`;

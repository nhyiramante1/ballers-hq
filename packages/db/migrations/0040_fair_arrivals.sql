ALTER TABLE match_players ADD COLUMN first_committed_at timestamptz;
--> statement-breakpoint
ALTER TABLE match_players ADD COLUMN commitment_tracked boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE match_players ADD COLUMN arranged_arrival_at timestamptz;
--> statement-breakpoint
ALTER TABLE match_players ADD COLUMN added_after_full_time_at timestamptz;
--> statement-breakpoint
-- Reconstruct only immutable first-answer events; never infer a pledge from mutable rsvp_at.
UPDATE match_players p SET first_committed_at = e.first_at, commitment_tracked = true
FROM (SELECT match_id, user_id, min(created_at) AS first_at FROM events
      WHERE kind IN ('rsvp.in','rsvp.conditional') AND user_id IS NOT NULL
      GROUP BY match_id, user_id) e WHERE p.match_id=e.match_id AND p.user_id=e.user_id;

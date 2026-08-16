-- CB-27 — squads, and the legacy backfill onto one canonical squad.
--
-- HAND-EDITED after `drizzle-kit generate`. The generated form ended with
--   ALTER TABLE "matches" ADD COLUMN "squad_id" uuid NOT NULL;
-- which fails on the first existing row, and this database has real ones. The brief's
-- "required after backfill" is three steps, and that sentence is its entire content:
-- add the column nullable, backfill every row, then add the constraint.
--
-- Written to be re-runnable after a partial failure: every statement is guarded, so a
-- controlled retry converges rather than erroring on work already done.
--
-- NOT YET RUN AGAINST NEON. Running it needs fresh owner approval, separately.

CREATE TABLE IF NOT EXISTS "squads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"normalized_handle" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "squads_normalized_handle_unique" UNIQUE("normalized_handle")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "squad_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"squad_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "squad_members" ADD CONSTRAINT "squad_members_squad_id_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."squads"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "squad_members" ADD CONSTRAINT "squad_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "squads" ADD CONSTRAINT "squads_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "squad_members_squad_user_idx" ON "squad_members" USING btree ("squad_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "squad_members_user_idx" ON "squad_members" USING btree ("user_id");--> statement-breakpoint

-- Step 1 of 3 — nullable, so existing rows survive the add.
ALTER TABLE "matches" ADD COLUMN IF NOT EXISTS "squad_id" uuid;--> statement-breakpoint

-- Step 2 of 3 — the backfill.
--
-- The canonical legacy squad is created only when there is a user to own it. `created_by`
-- is NOT NULL, and on an empty database (a fresh environment running migrations from
-- scratch) there is nobody to attribute it to — so this inserts nothing, backfills nothing,
-- and step 3 succeeds trivially because there are no rows to constrain.
--
-- The owner is taken as the earliest account rather than a hardcoded id: this repo has been
-- bitten by literals that had to be right in two places, and the first account on this
-- database is the owner's by construction.
INSERT INTO "squads" ("name", "normalized_handle", "created_by")
SELECT 'Calvin Ballers', 'calvin-ballers', u."id"
FROM "users" u
ORDER BY u."created_at" ASC
LIMIT 1
ON CONFLICT ("normalized_handle") DO NOTHING;
--> statement-breakpoint

-- Everyone with a profile becomes a member. Profiles exist for every real account (CB-9
-- made creation atomic with the user), so this is "every player", expressed against the
-- table that guarantees it.
--
-- The demo host is deliberately NOT excluded here, and the reason is worth stating: demo
-- isolation is keyed on `hostId` at service.ts:344 via `excludeDemoMatches`, not on squad
-- membership. Adding a second isolation mechanism that has to agree with the first is how
-- this codebase has been bitten five times. One rule, in one place.
INSERT INTO "squad_members" ("squad_id", "user_id")
SELECT s."id", p."user_id"
FROM "profiles" p
CROSS JOIN "squads" s
WHERE s."normalized_handle" = 'calvin-ballers'
ON CONFLICT ("squad_id", "user_id") DO NOTHING;
--> statement-breakpoint

-- Every existing match joins the canonical squad. `WHERE squad_id IS NULL` makes a retry a
-- no-op rather than a rewrite, and means a second run cannot move a match that a later
-- migration or a human has already reassigned.
UPDATE "matches" m
SET "squad_id" = s."id"
FROM "squads" s
WHERE s."normalized_handle" = 'calvin-ballers'
  AND m."squad_id" IS NULL;
--> statement-breakpoint

-- Step 3 of 3 — the constraint, now that nothing violates it.
--
-- This is the statement that must be allowed to fail loudly. If any match still has no
-- squad, the backfill above did not cover it, and the right outcome is a refused migration
-- rather than a silently relaxed rule.
ALTER TABLE "matches" ALTER COLUMN "squad_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "matches" ADD CONSTRAINT "matches_squad_id_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."squads"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "matches_squad_idx" ON "matches" USING btree ("squad_id");

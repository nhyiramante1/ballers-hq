ALTER TABLE "squad_members" ADD COLUMN "role" text DEFAULT 'member' NOT NULL;--> statement-breakpoint
UPDATE "squad_members" AS membership
SET "role" = 'owner'
FROM "squads" AS squad
WHERE membership."squad_id" = squad."id"
  AND membership."user_id" = squad."created_by";

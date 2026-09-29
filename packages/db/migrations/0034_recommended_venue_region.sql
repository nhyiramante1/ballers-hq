ALTER TABLE "venues" ADD COLUMN "timezone" text;--> statement-breakpoint
UPDATE "venues" SET "timezone" = 'America/Detroit' WHERE "squad_id" IS NULL;

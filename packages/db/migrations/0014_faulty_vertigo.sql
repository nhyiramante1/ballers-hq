ALTER TABLE "squads" ADD COLUMN "visibility" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "squads" ADD COLUMN "visibility_changed_by" uuid;--> statement-breakpoint
ALTER TABLE "squads" ADD COLUMN "visibility_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "squads" ADD CONSTRAINT "squads_visibility_changed_by_users_id_fk" FOREIGN KEY ("visibility_changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
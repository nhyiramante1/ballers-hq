CREATE TABLE "pending_mode_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"match_id" uuid,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pending_mode_notifications_mode" CHECK ("pending_mode_notifications"."mode" in ('playing', 'organizing'))
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "app_mode" text DEFAULT 'playing' NOT NULL;--> statement-breakpoint
ALTER TABLE "push_tokens" ADD COLUMN "client_build" text;--> statement-breakpoint
ALTER TABLE "pending_mode_notifications" ADD CONSTRAINT "pending_mode_notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_mode_notifications" ADD CONSTRAINT "pending_mode_notifications_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pending_mode_notifications_user_mode_idx" ON "pending_mode_notifications" USING btree ("user_id","mode","created_at");
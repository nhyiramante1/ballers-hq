ALTER TABLE "pending_mode_notifications" ADD COLUMN "category" text DEFAULT 'match_calls' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "match_calls_notifications_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "check_in_notifications_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "squad_reach_notifications_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "results_notifications_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "squad_admin_notifications_enabled" boolean DEFAULT true NOT NULL;
CREATE TABLE "web_push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"expiration_time" timestamp with time zone,
	"vapid_key_id" text NOT NULL,
	"user_agent_family" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "web_push_subscriptions_endpoint_unique" UNIQUE("endpoint"),
	CONSTRAINT "web_push_subscriptions_endpoint_length" CHECK (length("web_push_subscriptions"."endpoint") between 1 and 2048),
	CONSTRAINT "web_push_subscriptions_p256dh_length" CHECK (length("web_push_subscriptions"."p256dh") between 40 and 256),
	CONSTRAINT "web_push_subscriptions_auth_length" CHECK (length("web_push_subscriptions"."auth") between 16 and 128),
	CONSTRAINT "web_push_subscriptions_vapid_key_id_length" CHECK (length("web_push_subscriptions"."vapid_key_id") between 1 and 128),
	CONSTRAINT "web_push_subscriptions_user_agent_family" CHECK ("web_push_subscriptions"."user_agent_family" is null or "web_push_subscriptions"."user_agent_family" in ('chrome', 'edge', 'firefox', 'safari', 'other'))
);
--> statement-breakpoint
ALTER TABLE "web_push_subscriptions" ADD CONSTRAINT "web_push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "web_push_subscriptions_user_idx" ON "web_push_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "web_push_subscriptions_expiry_idx" ON "web_push_subscriptions" USING btree ("expiration_time");
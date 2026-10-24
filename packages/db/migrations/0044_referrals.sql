ALTER TABLE profiles ADD COLUMN referral_code text;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN referral_attempts integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN referral_window_at timestamptz;
--> statement-breakpoint
CREATE UNIQUE INDEX profiles_referral_code_unique ON profiles(referral_code);
--> statement-breakpoint
ALTER TABLE profiles ADD CONSTRAINT profiles_referral_code_valid
  CHECK (referral_code IS NULL OR referral_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$');
--> statement-breakpoint
CREATE TABLE referrals (
  referred_user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  referrer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  qualified_at timestamptz,
  CONSTRAINT referrals_not_self CHECK (referred_user_id <> referrer_user_id)
);
--> statement-breakpoint
CREATE INDEX referrals_referrer_qualified_idx ON referrals(referrer_user_id) WHERE qualified_at IS NOT NULL;
--> statement-breakpoint
-- A per-profile lock serializes attribution and every squad-join path. Qualification
-- is sticky: joining another squad or leaving one cannot award a second recruit.
CREATE FUNCTION qualify_squad_referral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM profiles WHERE user_id = NEW.user_id FOR UPDATE;
  UPDATE referrals SET qualified_at = coalesce(qualified_at, now())
    WHERE referred_user_id = NEW.user_id AND qualified_at IS NULL;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER squad_referral_qualification AFTER INSERT ON squad_members
  FOR EACH ROW EXECUTE FUNCTION qualify_squad_referral();
--> statement-breakpoint
-- A collision rolls back only this block, not the caller's transaction.
CREATE FUNCTION allocate_referral_code(p_user uuid, p_candidate text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE existing text;
BEGIN
  SELECT referral_code INTO existing FROM profiles WHERE user_id = p_user FOR UPDATE;
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  UPDATE profiles SET referral_code = p_candidate WHERE user_id = p_user;
  RETURN p_candidate;
EXCEPTION WHEN unique_violation THEN RETURN NULL;
END;
$$;
--> statement-breakpoint
-- Return refusals rather than raising: failed code guesses must commit the rate limit.
-- These functions are internal SQL helpers, never SECURITY DEFINER/public API endpoints.
CREATE FUNCTION apply_referral(p_user uuid, p_code text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE target uuid; attempts integer; window_at timestamptz; born timestamptz;
BEGIN
  SELECT p.referral_attempts, p.referral_window_at, u.created_at
    INTO attempts, window_at, born FROM profiles p JOIN users u ON u.id = p.user_id
    WHERE p.user_id = p_user FOR UPDATE OF p;
  IF born IS NULL THEN RETURN 'invalid'; END IF;
  IF EXISTS (SELECT 1 FROM referrals WHERE referred_user_id = p_user) THEN RETURN 'already_set'; END IF;
  IF born < now() - interval '7 days' OR born > now() THEN RETURN 'expired'; END IF;
  IF window_at IS NULL OR window_at <= now() - interval '20 minutes' THEN
    attempts := 0; window_at := now();
  END IF;
  IF attempts >= 5 THEN RETURN 'rate_limited'; END IF;
  UPDATE profiles SET referral_attempts = attempts + 1, referral_window_at = window_at WHERE user_id = p_user;
  SELECT p.user_id INTO target FROM profiles p WHERE p.referral_code = p_code
    AND p.suspended_at IS NULL AND EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = p.user_id);
  IF target = p_user THEN RETURN 'self'; END IF;
  IF target IS NULL THEN RETURN 'invalid'; END IF;
  INSERT INTO referrals(referred_user_id, referrer_user_id, qualified_at)
    VALUES (p_user, target, CASE WHEN EXISTS (SELECT 1 FROM squad_members WHERE user_id = p_user) THEN now() END);
  RETURN 'ok';
END;
$$;

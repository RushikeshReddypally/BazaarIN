-- BazaarTrade listing moderation. Run once in Supabase > SQL Editor, AFTER the
-- site update that calls /api/moderate-listing is live (otherwise listings with
-- photos wait in review because nothing checks them). Safe to run again.
--
-- What it does
--   * Every listing gets a moderation_status:
--       approved  shown on the site
--       checking  photos are being checked by AI (hidden, usually a few seconds)
--       pending   held for the admin to review (hidden)
--       blocked   removed for adult content (hidden, seller banned)
--   * Text with adult terms: listing blocked, the seller's account banned for
--     good, the email added to blocked_emails, evidence kept.
--   * Text with known scam terms: listing held for review.
--   * New photos: listing hidden until the AI check approves it.
--   * New accounts (under 7 days) can post at most 3 ads a day; everyone 10.
--   * 3 reports from different users: listing hidden for review.
--   * Sellers cannot approve their own listings; only the admin and the server can.
--   * The public sees approved listings only; sellers still see their own.
-- Admin: rushikesh.reddypally@gmail.com (change everywhere below if different).

BEGIN;

-- ── Private tables (RLS on, no policies: dashboard/server only) ──────────────
CREATE TABLE IF NOT EXISTS public.moderation_archive (
  id          bigserial PRIMARY KEY,
  archived_at timestamptz NOT NULL DEFAULT now(),
  reason      text NOT NULL,
  user_id     uuid,
  email       text,
  evidence    jsonb
);
ALTER TABLE public.moderation_archive ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.blocked_emails (
  email      text PRIMARY KEY,
  reason     text,
  blocked_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.blocked_emails ENABLE ROW LEVEL SECURITY;

-- ── Listing status ───────────────────────────────────────────────────────────
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS moderation_reason text;

DO $$ BEGIN
  ALTER TABLE public.listings ADD CONSTRAINT listings_moderation_status_check
    CHECK (moderation_status IN ('approved', 'checking', 'pending', 'blocked'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS listings_moderation_status_idx
  ON public.listings (moderation_status) WHERE moderation_status <> 'approved';

-- ── Helpers ──────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(lower(auth.jwt() ->> 'email'), '') = 'rushikesh.reddypally@gmail.com';
$$;

CREATE OR REPLACE FUNCTION public.is_email_blocked(addr text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.blocked_emails WHERE email = lower(addr));
$$;

-- Lower-case, undo look-alike tricks (p0rn, s3x, $ex), turn punctuation into
-- spaces (sex-video, sex.video), squeeze spaces.
CREATE OR REPLACE FUNCTION public.moderation_normalise(t text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT trim(regexp_replace(
           translate(lower(coalesce(t, '')), '0134@$', 'oieaas'),
           '[^a-z0-9]+', ' ', 'g'));
$$;

-- Adult terms: listing blocked and seller banned. Kept to unambiguous phrases
-- ("escort" alone would hit the Ford Escort, "nude" alone nude lipstick).
CREATE OR REPLACE FUNCTION public.moderation_adult_hit(t text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT (regexp_match(public.moderation_normalise(t),
    '\m(porn|porno|pornography|xxx|nsfw|onlyfans|blowjob|handjob|sexting'
    || '|sex (video|videos|chat|service|services|worker|workers|toy|toys|racket)'
    || '|nudes|nude (photo|photos|pic|pics|video|videos|girl|girls|call|calls)'
    || '|naked (photo|photos|pic|pics|video|videos|girl|girls)'
    || '|call ?girls?|escort (service|services|girl|girls|agency)|female escorts?'
    || '|happy ending massage|body ?to ?body massage|b2b massage|erotic|dildos?'
    || '|prostitut[a-z]*|adult (video|videos|chat|service|services|content|entertainment)'
    || '|hot (girls|aunties|bhabhi)|video call service|live cam|cam girls?)\M'))[1];
$$;

-- Scam terms: listing held for review (not banned; some sellers mention these innocently).
CREATE OR REPLACE FUNCTION public.moderation_scam_hit(t text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT (regexp_match(public.moderation_normalise(t),
    '\m(ssd (chemical|solution)|black (money|notes?|dollars?)|activation powder'
    || '|defaced (notes?|currency|bank notes?)|(clean|cleaning) (of )?(black|defaced|tainted)'
    || '|counterfeit|fake (notes?|currency|money)|money doubl[a-z]*|doubl[a-z]* (your|the) money'
    || '|red mercury|rice puller|leftover notes?|western union|moneygram'
    || '|processing fee|loan without (documents?|cibil)|guaranteed (returns?|profit|income)'
    || '|telegram task|kbc lottery|lottery winner|army officer|bitcoin doubl[a-z]*)\M'))[1];
$$;

-- Who may skip the checks: the admin, the server (service role), the SQL
-- editor (no request token), and the trusted functions below, which set
-- bazaar.moderation_bypass for their own transaction. Sellers can't set it:
-- the API only exposes functions in the public schema.
CREATE OR REPLACE FUNCTION public.moderation_privileged()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT public.is_admin()
      OR coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      OR auth.jwt() IS NULL
      OR coalesce(current_setting('bazaar.moderation_bypass', true), '') = 'on';
$$;

-- Bans for good: evidence saved, email blocked, account banned and signed out,
-- all the seller's listings hidden. Not callable by sellers or buyers: only the
-- listing trigger, admin_moderate and the server (service role) use it.
CREATE OR REPLACE FUNCTION public.moderation_ban_internal(target uuid, why text, listing jsonb DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u auth.users%ROWTYPE;
BEGIN
  SELECT * INTO u FROM auth.users WHERE id = target;
  IF NOT FOUND THEN RETURN; END IF;
  IF lower(u.email) = 'rushikesh.reddypally@gmail.com' THEN RETURN; END IF; -- never ban the admin
  PERFORM set_config('bazaar.moderation_bypass', 'on', true);

  INSERT INTO public.moderation_archive (reason, user_id, email, evidence)
  VALUES (why, u.id, u.email, jsonb_build_object(
    'trigger_listing', listing,
    'account',  to_jsonb(u) - 'encrypted_password' - 'confirmation_token' - 'recovery_token'
                            - 'email_change_token_new' - 'email_change_token_current'
                            - 'phone_change_token' - 'reauthentication_token',
    'listings', (SELECT jsonb_agg(to_jsonb(l)) FROM public.listings l WHERE l.user_id = u.id),
    'messages', (SELECT jsonb_agg(to_jsonb(m)) FROM public.messages m WHERE m.sender_id = u.id),
    'sessions', (SELECT jsonb_agg(to_jsonb(s)) FROM auth.sessions s WHERE s.user_id = u.id),
    'sign_in_log', (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at) FROM auth.audit_log_entries a
                     WHERE a.payload ->> 'actor_id' = u.id::text)));

  IF u.email IS NOT NULL THEN
    INSERT INTO public.blocked_emails (email, reason) VALUES (lower(u.email), why)
    ON CONFLICT (email) DO NOTHING;
  END IF;
  UPDATE auth.users SET banned_until = '2999-12-31 00:00:00+00' WHERE id = u.id;
  DELETE FROM auth.sessions WHERE user_id = u.id;
  -- The listing that triggered this (if any) is being written right now; the
  -- trigger marks it itself, so leave it out here.
  UPDATE public.listings SET moderation_status = 'blocked', moderation_reason = why
  WHERE user_id = u.id AND moderation_status <> 'blocked'
    AND id IS DISTINCT FROM (listing ->> 'id')::uuid;
END $$;
REVOKE ALL ON FUNCTION public.moderation_ban_internal(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.moderation_ban_internal(uuid, text, jsonb) TO service_role;
DROP FUNCTION IF EXISTS public.moderation_ban_user(uuid, text, jsonb);

-- How many ads this seller posted in the last day, and how old the account is.
CREATE OR REPLACE FUNCTION public.moderation_post_limit_hit(target uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE age interval; n int;
BEGIN
  SELECT now() - created_at INTO age FROM auth.users WHERE id = target;
  SELECT count(*) INTO n FROM public.listings WHERE user_id = target AND created_at > now() - interval '1 day';
  IF age < interval '7 days' AND n >= 3 THEN
    RETURN 'New accounts can post up to 3 ads a day. Please try again tomorrow.';
  ELSIF n >= 10 THEN
    RETURN 'You can post up to 10 ads a day. Please try again tomorrow.';
  END IF;
  RETURN NULL;
END $$;

-- ── The check on every new or edited listing ─────────────────────────────────
-- Runs as its owner so it can ban; who is writing is told by the request
-- token (moderation_privileged), not by the database role.
CREATE OR REPLACE FUNCTION public.moderate_listing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  privileged boolean := public.moderation_privileged();
  -- Read through jsonb so this works whether tags/images/extras are arrays or jsonb.
  row_json jsonb := to_jsonb(NEW);
  body text := coalesce(NEW.title, '') || ' ' || coalesce(NEW.description, '') || ' '
               || coalesce(row_json ->> 'tags', '') || ' ' || coalesce(row_json ->> 'extras', '');
  photo_count int := CASE WHEN jsonb_typeof(row_json -> 'images') = 'array'
                          THEN jsonb_array_length(row_json -> 'images') ELSE 0 END;
  text_changed boolean;
  photos_changed boolean;
  hit text;
  limit_msg text;
BEGIN
  IF privileged THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    limit_msg := public.moderation_post_limit_hit(NEW.user_id);
    IF limit_msg IS NOT NULL THEN RAISE EXCEPTION '%', limit_msg; END IF;
    text_changed := true;
    photos_changed := photo_count > 0;
    NEW.moderation_status := 'approved';
    NEW.moderation_reason := NULL;
  ELSE
    -- Sellers can't change the status themselves; a removed listing stays removed.
    NEW.moderation_status := OLD.moderation_status;
    NEW.moderation_reason := OLD.moderation_reason;
    IF OLD.moderation_status = 'blocked' THEN RETURN NEW; END IF;
    text_changed := NEW.title IS DISTINCT FROM OLD.title
                 OR NEW.description IS DISTINCT FROM OLD.description
                 OR NEW.tags IS DISTINCT FROM OLD.tags
                 OR NEW.extras IS DISTINCT FROM OLD.extras;
    photos_changed := NEW.images IS DISTINCT FROM OLD.images AND photo_count > 0;
  END IF;

  IF text_changed THEN
    hit := public.moderation_adult_hit(body);
    IF hit IS NOT NULL THEN
      NEW.moderation_status := 'blocked';
      NEW.moderation_reason := 'Adult content in text: "' || hit || '"';
      PERFORM public.moderation_ban_internal(NEW.user_id, NEW.moderation_reason, to_jsonb(NEW));
      RETURN NEW;
    END IF;
    hit := public.moderation_scam_hit(body);
    IF hit IS NOT NULL THEN
      NEW.moderation_status := 'pending';
      NEW.moderation_reason := 'Possible scam: "' || hit || '"';
      RETURN NEW;
    END IF;
  END IF;

  -- New photos wait for the AI check (/api/moderate-listing), unless already held.
  IF photos_changed AND NEW.moderation_status = 'approved' THEN
    NEW.moderation_status := 'checking';
    NEW.moderation_reason := 'Checking photos';
  END IF;
  RETURN NEW;
END $$;

DROP FUNCTION IF EXISTS public.moderation_ban_user_from_trigger(uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.moderate_listing_ban(uuid, text, jsonb);

DROP TRIGGER IF EXISTS moderate_listing ON public.listings;
CREATE TRIGGER moderate_listing
  BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.moderate_listing();

-- ── Who sees what ────────────────────────────────────────────────────────────
-- RESTRICTIVE policies only ever narrow existing access.
DROP POLICY IF EXISTS "public sees approved listings" ON public.listings;
CREATE POLICY "public sees approved listings" ON public.listings AS RESTRICTIVE
  FOR SELECT
  USING (moderation_status = 'approved' OR auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "blocked emails cannot post" ON public.listings;
CREATE POLICY "blocked emails cannot post" ON public.listings AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (NOT public.is_email_blocked(auth.jwt() ->> 'email'));

DROP POLICY IF EXISTS "blocked emails cannot message" ON public.messages;
CREATE POLICY "blocked emails cannot message" ON public.messages AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (NOT public.is_email_blocked(auth.jwt() ->> 'email'));

-- Blocked emails can never sign up again (also covers Google sign-in).
CREATE OR REPLACE FUNCTION public.reject_blocked_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS NOT NULL AND public.is_email_blocked(NEW.email) THEN
    RAISE EXCEPTION 'This account has been blocked.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS reject_blocked_email ON auth.users;
CREATE TRIGGER reject_blocked_email
  BEFORE INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.reject_blocked_email();

-- ── Reports from buyers ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.listing_reports (
  id          bigserial PRIMARY KEY,
  listing_id  uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL DEFAULT auth.uid(),
  reason      text NOT NULL CHECK (reason IN ('scam', 'adult', 'prohibited', 'wrong_category', 'other')),
  details     text CHECK (char_length(details) <= 500),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, reporter_id)
);
ALTER TABLE public.listing_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users report listings" ON public.listing_reports;
CREATE POLICY "users report listings" ON public.listing_reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid() AND NOT public.is_email_blocked(auth.jwt() ->> 'email'));

DROP POLICY IF EXISTS "admin reads reports" ON public.listing_reports;
CREATE POLICY "admin reads reports" ON public.listing_reports FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.hide_reported_listing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM set_config('bazaar.moderation_bypass', 'on', true);
  IF (SELECT count(*) FROM public.listing_reports WHERE listing_id = NEW.listing_id) >= 3 THEN
    UPDATE public.listings
       SET moderation_status = 'pending', moderation_reason = 'Reported by 3 or more users'
     WHERE id = NEW.listing_id AND moderation_status = 'approved';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS hide_reported_listing ON public.listing_reports;
CREATE TRIGGER hide_reported_listing
  AFTER INSERT ON public.listing_reports
  FOR EACH ROW EXECUTE FUNCTION public.hide_reported_listing();

-- ── Admin actions (Admin Panel > Review) ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_moderate(target_listing uuid, action text, note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l public.listings%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT * INTO l FROM public.listings WHERE id = target_listing;
  IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found'; END IF;
  PERFORM set_config('bazaar.moderation_bypass', 'on', true);
  IF action = 'approve' THEN
    UPDATE public.listings SET moderation_status = 'approved', moderation_reason = NULL WHERE id = l.id;
    DELETE FROM public.listing_reports WHERE listing_id = l.id;
  ELSIF action = 'reject' THEN
    UPDATE public.listings SET moderation_status = 'blocked',
           moderation_reason = coalesce(note, 'Removed by admin') WHERE id = l.id;
  ELSIF action = 'ban' THEN
    PERFORM public.moderation_ban_internal(l.user_id, coalesce(note, 'Banned by admin: ' || coalesce(l.moderation_reason, 'listing ' || l.title)), to_jsonb(l));
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_moderate(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate(uuid, text, text) TO authenticated;

-- Report counts for the review list (admin only).
CREATE OR REPLACE FUNCTION public.admin_review_queue()
RETURNS TABLE (listing jsonb, reports bigint, report_reasons text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN QUERY
    SELECT to_jsonb(l), count(r.id), array_remove(array_agg(DISTINCT r.reason), NULL)
    FROM public.listings l
    LEFT JOIN public.listing_reports r ON r.listing_id = l.id
    WHERE l.moderation_status <> 'approved' OR r.id IS NOT NULL
    GROUP BY l.id
    ORDER BY (l.moderation_status = 'blocked'), l.created_at DESC
    LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION public.admin_review_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_queue() TO authenticated;

COMMIT;

-- Check: this row only appears when the whole script ran.
SELECT 'Moderation installed' AS result,
       count(*) AS listings,
       count(*) FILTER (WHERE moderation_status = 'approved') AS approved
FROM public.listings;

-- ============================================================================
-- Migration 008 : centre de notifications + disponibilités d'animation
--   • notifications (cloche avec compteur) pour les comptes apiculteurs
--   • abonnements push (notifications sur téléphone)
--   • disponibilités (jour + matin / après-midi) pour planifier les animations
--
-- À coller (le CONTENU du fichier) dans Supabase > SQL Editor > Run,
-- après la migration 007. Relançable sans risque.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Notifications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link text,
  hive_id uuid,
  dedupe_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  pushed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_dedupe
  ON public.notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

-- Abonnements push (un par téléphone / navigateur)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_select_own" ON public.push_subscriptions;
CREATE POLICY "push_select_own" ON public.push_subscriptions
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "push_insert_own" ON public.push_subscriptions;
CREATE POLICY "push_insert_own" ON public.push_subscriptions
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "push_update_own" ON public.push_subscriptions;
CREATE POLICY "push_update_own" ON public.push_subscriptions
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "push_delete_own" ON public.push_subscriptions;
CREATE POLICY "push_delete_own" ON public.push_subscriptions
  FOR DELETE TO authenticated USING (user_id = auth.uid());

REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Création d'une notification pour l'apiculteur lié à un compte
--    (jamais pour la personne qui a fait la modification elle-même)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._notify_beekeeper(
  p_beekeeper_id uuid, p_kind text, p_title text, p_body text, p_link text, p_hive_id uuid, p_dedupe text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid;
BEGIN
  IF p_beekeeper_id IS NULL THEN RETURN; END IF;
  SELECT user_id INTO v_user FROM public.beekeepers WHERE id = p_beekeeper_id;
  IF v_user IS NULL OR v_user = auth.uid() THEN RETURN; END IF;
  INSERT INTO public.notifications (user_id, kind, title, body, link, hive_id, dedupe_key)
  VALUES (v_user, p_kind, p_title, p_body, p_link, p_hive_id, p_dedupe)
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public._notify_beekeeper(uuid, text, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;

-- 2a. Rucher assigné / retiré / fiche modifiée
CREATE OR REPLACE FUNCTION public.trg_notify_hives() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public._notify_beekeeper(NEW.beekeeper_id, 'hive_assigned', 'Nouveau rucher assigné',
      NEW.name || ' · ' || NEW.client, '/mes-ruches', NEW.id);
    RETURN NEW;
  END IF;

  IF NEW.beekeeper_id IS DISTINCT FROM OLD.beekeeper_id THEN
    PERFORM public._notify_beekeeper(OLD.beekeeper_id, 'hive_unassigned', 'Rucher retiré',
      OLD.name || ' ne fait plus partie de tes ruchers.', '/mes-ruches', OLD.id);
    PERFORM public._notify_beekeeper(NEW.beekeeper_id, 'hive_assigned', 'Nouveau rucher assigné',
      NEW.name || ' · ' || NEW.client, '/mes-ruches', NEW.id);
  ELSIF NEW.beekeeper_id IS NOT NULL AND (
      NEW.contact_name IS DISTINCT FROM OLD.contact_name OR
      NEW.contact_phone IS DISTINCT FROM OLD.contact_phone OR
      NEW.contact_email IS DISTINCT FROM OLD.contact_email OR
      NEW.access_notes IS DISTINCT FROM OLD.access_notes OR
      NEW.placement_detail IS DISTINCT FROM OLD.placement_detail) THEN
    PERFORM public._notify_beekeeper(NEW.beekeeper_id, 'hive_info', 'Fiche client mise à jour',
      NEW.name || ' : contact, accès ou adresse modifiés.', '/ruchers', NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_hives ON public.hives;
CREATE TRIGGER trg_notify_hives
  AFTER INSERT OR UPDATE ON public.hives
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_hives();

-- 2b. Animations : nouvelle / modifiée / annulée
CREATE OR REPLACE FUNCTION public.trg_notify_animations() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r public.animations%ROWTYPE;
  v_hive public.hives%ROWTYPE;
  v_kind text; v_title text;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  SELECT * INTO v_hive FROM public.hives WHERE id = r.hive_id;
  IF NOT FOUND THEN RETURN COALESCE(NEW, OLD); END IF;

  IF TG_OP = 'INSERT' THEN v_kind := 'animation_new'; v_title := 'Nouvelle animation';
  ELSIF TG_OP = 'UPDATE' THEN v_kind := 'animation_changed'; v_title := 'Animation modifiée';
  ELSE v_kind := 'animation_cancelled'; v_title := 'Animation annulée';
  END IF;

  PERFORM public._notify_beekeeper(v_hive.beekeeper_id, v_kind, v_title,
    to_char(r.animation_date, 'DD/MM/YYYY') || ' · ' || v_hive.name, '/animations', v_hive.id);
  IF r.beekeeper_id IS NOT NULL AND r.beekeeper_id IS DISTINCT FROM v_hive.beekeeper_id THEN
    PERFORM public._notify_beekeeper(r.beekeeper_id, v_kind, v_title,
      to_char(r.animation_date, 'DD/MM/YYYY') || ' · ' || v_hive.name, '/animations', v_hive.id);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_animations ON public.animations;
CREATE TRIGGER trg_notify_animations
  AFTER INSERT OR UPDATE OR DELETE ON public.animations
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_animations();

-- 2c. Un passage validé éteint les rappels « à faire » de ce rucher
CREATE OR REPLACE FUNCTION public.trg_visit_clears_notifications() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.notifications SET read_at = now()
  WHERE hive_id = NEW.hive_id AND kind IN ('visit_due', 'visit_late', 'visit_planned') AND read_at IS NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_visit_clears_notifications ON public.hive_visits;
CREATE TRIGGER trg_visit_clears_notifications
  AFTER INSERT ON public.hive_visits
  FOR EACH ROW EXECUTE FUNCTION public.trg_visit_clears_notifications();

-- ----------------------------------------------------------------------------
-- 3. Rappels liés au temps : passage ≤ 10 jours / en retard, date prévue demain
--    Idempotent (une notification par échéance, relance hebdomadaire si retard).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._gen_visit_notifications(p_user uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Europe/Paris')::date;
  n1 integer; n2 integer;
BEGIN
  WITH base AS (
    SELECT h.id AS hive_id, h.name, b.user_id,
           ((COALESCE((SELECT max(v.visited_at) FROM public.hive_visits v WHERE v.hive_id = h.id), h.start_date::timestamptz)
             AT TIME ZONE 'Europe/Paris')::date + INTERVAL '1 month')::date AS due_date
    FROM public.hives h
    JOIN public.beekeepers b ON b.id = h.beekeeper_id
    WHERE b.user_id IS NOT NULL
      AND (p_user IS NULL OR b.user_id = p_user)
      AND h.start_date <= v_today
  ), ins AS (
    INSERT INTO public.notifications (user_id, kind, title, body, link, hive_id, dedupe_key)
    SELECT user_id,
      CASE WHEN due_date < v_today THEN 'visit_late' ELSE 'visit_due' END,
      CASE WHEN due_date < v_today THEN 'Passage en retard' ELSE 'Passage à faire bientôt' END,
      CASE WHEN due_date < v_today
        THEN name || ' : en retard de ' || (v_today - due_date) || ' jour' || CASE WHEN v_today - due_date > 1 THEN 's' ELSE '' END
        WHEN due_date = v_today THEN name || ' : à faire aujourd''hui'
        ELSE name || ' : à faire d''ici ' || (due_date - v_today) || ' jour' || CASE WHEN due_date - v_today > 1 THEN 's' ELSE '' END
      END,
      '/mes-ruches', hive_id,
      CASE WHEN due_date < v_today
        THEN 'late:' || hive_id || ':' || due_date || ':' || ((v_today - due_date) / 7)
        ELSE 'due:' || hive_id || ':' || due_date END
    FROM base
    WHERE due_date - v_today <= 10
    ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING 1
  ) SELECT count(*) INTO n1 FROM ins;

  WITH ins AS (
    INSERT INTO public.notifications (user_id, kind, title, body, link, hive_id, dedupe_key)
    SELECT b.user_id, 'visit_planned', 'Passage prévu demain',
           h.name || ' · ' || h.client, '/mes-ruches', h.id,
           'plan:' || h.id || ':' || p.planned_date
    FROM public.visit_plans p
    JOIN public.hives h ON h.id = p.hive_id
    JOIN public.beekeepers b ON b.id = h.beekeeper_id
    WHERE b.user_id IS NOT NULL
      AND (p_user IS NULL OR b.user_id = p_user)
      AND p.planned_date = v_today + 1
    ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING 1
  ) SELECT count(*) INTO n2 FROM ins;

  RETURN COALESCE(n1, 0) + COALESCE(n2, 0);
END;
$$;
REVOKE ALL ON FUNCTION public._gen_visit_notifications(uuid) FROM PUBLIC, anon, authenticated;

-- Appelée par l'appli à l'ouverture : met à jour les rappels du compte connecté
CREATE OR REPLACE FUNCTION public.refresh_my_notifications() RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ SELECT public._gen_visit_notifications(auth.uid()) $$;
REVOKE ALL ON FUNCTION public.refresh_my_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_my_notifications() TO authenticated;

-- Appelée par la fonction planifiée Netlify (clé service_role) pour tous les comptes
CREATE OR REPLACE FUNCTION public.generate_all_visit_notifications() RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ SELECT public._gen_visit_notifications(NULL) $$;
REVOKE ALL ON FUNCTION public.generate_all_visit_notifications() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_all_visit_notifications() TO service_role;

-- ----------------------------------------------------------------------------
-- 4. Disponibilités d'animation (jour + matin / après-midi)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.availabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  beekeeper_id uuid NOT NULL REFERENCES public.beekeepers(id) ON DELETE CASCADE,
  day date NOT NULL,
  slot text NOT NULL CHECK (slot IN ('matin', 'apres_midi')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (beekeeper_id, day, slot)
);
CREATE INDEX IF NOT EXISTS idx_availabilities_day ON public.availabilities(day);
ALTER TABLE public.availabilities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "avail_select" ON public.availabilities;
CREATE POLICY "avail_select" ON public.availabilities
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin') OR beekeeper_id = public.my_beekeeper_id());
DROP POLICY IF EXISTS "avail_insert" ON public.availabilities;
CREATE POLICY "avail_insert" ON public.availabilities
  FOR INSERT TO authenticated WITH CHECK (
    public.has_role(auth.uid(), 'admin') OR beekeeper_id = public.my_beekeeper_id());
DROP POLICY IF EXISTS "avail_delete" ON public.availabilities;
CREATE POLICY "avail_delete" ON public.availabilities
  FOR DELETE TO authenticated USING (
    public.has_role(auth.uid(), 'admin') OR beekeeper_id = public.my_beekeeper_id());

REVOKE ALL ON public.availabilities FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.availabilities TO authenticated;
GRANT ALL ON public.availabilities TO service_role;

-- ============================================================================
-- Fin. Aucune donnée existante n'est modifiée ou supprimée.
-- ============================================================================

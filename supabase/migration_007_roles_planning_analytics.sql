-- ============================================================================
-- Migration 007 : refonte des accès apiculteurs / admin
--   • Apiculteur : modifie les passages, les animations et les fiches de SES
--     ruchers (jamais les prix, le CA, le nombre de ruches, la date de contrat)
--   • Planification de la date du prochain passage
--   • Fiche client enrichie (contact + consignes d'accès)
--   • Panneau admin "Comptes & accès" : lier un compte à un apiculteur,
--     donner / retirer le rôle admin, sans passer par du SQL
--
-- À coller dans Supabase > SQL Editor > New query > Run
-- (après les migrations 002 à 006). Relançable sans risque.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Un compte ne peut être lié qu'à UN apiculteur
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_beekeepers_user
  ON public.beekeepers(user_id) WHERE user_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 1. Fonctions d'aide (security definer : lisibles dans les policies)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_beekeeper_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT id FROM public.beekeepers WHERE user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_my_hive(_hive_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.hives h
    WHERE h.id = _hive_id AND h.beekeeper_id IS NOT NULL AND h.beekeeper_id = public.my_beekeeper_id()
  )
$$;

REVOKE ALL ON FUNCTION public.my_beekeeper_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_my_hive(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_beekeeper_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_my_hive(uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Fiche client enrichie
-- ----------------------------------------------------------------------------
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS contact_name  text NOT NULL DEFAULT '';
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS contact_phone text NOT NULL DEFAULT '';
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS contact_email text NOT NULL DEFAULT '';
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS access_notes  text NOT NULL DEFAULT '';

DROP VIEW IF EXISTS public.v_hives;
CREATE VIEW public.v_hives AS
SELECT
  h.id,
  h.name,
  h.client,
  h.site,
  h.region,
  h.start_date,
  h.hive_count,
  h.placement,
  h.placement_detail,
  h.beekeeper_id,
  b.name AS beekeeper_name,
  h.share_role,
  h.host_hive_id,
  h.latitude,
  h.longitude,
  h.contact_name,
  h.contact_phone,
  h.contact_email,
  h.access_notes,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN h.price ELSE NULL END AS price,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN h.hive_count * 1440 ELSE NULL END AS base_revenue,
  CASE
    WHEN h.start_date > CURRENT_DATE THEN 'pending'
    WHEN CURRENT_DATE >= (h.start_date + INTERVAL '3 years') THEN 'renewal'
    ELSE 'active'
  END AS status,
  EXTRACT(YEAR FROM h.start_date)::int AS start_year,
  h.created_at,
  h.updated_at
FROM public.hives h
LEFT JOIN public.beekeepers b ON b.id = h.beekeeper_id;

GRANT SELECT ON public.v_hives TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Un apiculteur met à jour la fiche de SES ruchers (hors prix / contrat)
--    Champs autorisés : nom du rucher, client, commune, région, adresse,
--    GPS, contact, consignes d'accès. Rien d'autre n'est modifiable ici.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_hive_info(
  p_id uuid,
  p_name text,
  p_client text,
  p_site text,
  p_region text,
  p_placement_detail text,
  p_latitude double precision,
  p_longitude double precision,
  p_contact_name text,
  p_contact_phone text,
  p_contact_email text,
  p_access_notes text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(p_id)) THEN
    RAISE EXCEPTION 'Accès refusé : ce rucher ne t''est pas assigné.' USING ERRCODE = '42501';
  END IF;
  IF length(trim(coalesce(p_name, ''))) < 2 OR length(trim(coalesce(p_client, ''))) < 2 THEN
    RAISE EXCEPTION 'Le nom du rucher et le client sont obligatoires.';
  END IF;

  UPDATE public.hives SET
    name = trim(p_name),
    client = trim(p_client),
    site = trim(coalesce(p_site, '')),
    region = coalesce(p_region, region),
    placement_detail = CASE
      WHEN placement = 'friche' THEN trim(coalesce(p_placement_detail, ''))
      WHEN length(trim(coalesce(p_placement_detail, ''))) > 0 THEN trim(p_placement_detail)
      ELSE placement_detail END,
    latitude = p_latitude,
    longitude = p_longitude,
    contact_name = trim(coalesce(p_contact_name, '')),
    contact_phone = trim(coalesce(p_contact_phone, '')),
    contact_email = trim(coalesce(p_contact_email, '')),
    access_notes = trim(coalesce(p_access_notes, ''))
  WHERE id = p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_hive_info(uuid, text, text, text, text, text, double precision, double precision, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_hive_info(uuid, text, text, text, text, text, double precision, double precision, text, text, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Planification du prochain passage (une date prévue par rucher)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visit_plans (
  hive_id uuid PRIMARY KEY REFERENCES public.hives(id) ON DELETE CASCADE,
  planned_date date NOT NULL,
  planned_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.visit_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plans_read_all" ON public.visit_plans;
CREATE POLICY "plans_read_all" ON public.visit_plans
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "plans_insert_own_or_admin" ON public.visit_plans;
CREATE POLICY "plans_insert_own_or_admin" ON public.visit_plans
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id));

DROP POLICY IF EXISTS "plans_update_own_or_admin" ON public.visit_plans;
CREATE POLICY "plans_update_own_or_admin" ON public.visit_plans
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id));

DROP POLICY IF EXISTS "plans_delete_own_or_admin" ON public.visit_plans;
CREATE POLICY "plans_delete_own_or_admin" ON public.visit_plans
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.visit_plans TO authenticated;
GRANT ALL ON public.visit_plans TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Passages : un apiculteur peut corriger le commentaire / la photo de ses
--    passages (jamais la date, le rucher ou l'auteur : droits limités aux
--    colonnes note et photo_path).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "visits_update_own_or_admin" ON public.hive_visits;
CREATE POLICY "visits_update_own_or_admin" ON public.hive_visits
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id));

GRANT UPDATE (note, photo_path) ON public.hive_visits TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Animations ouvertes aux apiculteurs (sur leurs ruchers ou comme intervenant)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "animations_admin_select" ON public.animations;
DROP POLICY IF EXISTS "animations_admin_insert" ON public.animations;
DROP POLICY IF EXISTS "animations_admin_delete" ON public.animations;
DROP POLICY IF EXISTS "animations_select" ON public.animations;
DROP POLICY IF EXISTS "animations_insert" ON public.animations;
DROP POLICY IF EXISTS "animations_update" ON public.animations;
DROP POLICY IF EXISTS "animations_delete" ON public.animations;

CREATE POLICY "animations_select" ON public.animations
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin')
    OR public.is_my_hive(hive_id)
    OR (beekeeper_id IS NOT NULL AND beekeeper_id = public.my_beekeeper_id())
  );
CREATE POLICY "animations_insert" ON public.animations
  FOR INSERT TO authenticated WITH CHECK (
    public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id)
  );
CREATE POLICY "animations_update" ON public.animations
  FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.is_my_hive(hive_id)
    OR (beekeeper_id IS NOT NULL AND beekeeper_id = public.my_beekeeper_id())
  )
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_my_hive(hive_id));
CREATE POLICY "animations_delete" ON public.animations
  FOR DELETE TO authenticated USING (
    public.has_role(auth.uid(), 'admin') OR created_by = auth.uid()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.animations TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. Panneau admin "Comptes & accès"
-- ----------------------------------------------------------------------------
-- Liste de tous les comptes (email, rôle, apiculteur lié). Admin uniquement.
CREATE OR REPLACE FUNCTION public.admin_list_accounts()
RETURNS TABLE (
  user_id uuid,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  is_admin boolean,
  beekeeper_id uuid,
  beekeeper_name text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Réservé aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, u.created_at, u.last_sign_in_at,
         public.has_role(u.id, 'admin'),
         b.id, b.name
  FROM auth.users u
  LEFT JOIN public.beekeepers b ON b.user_id = u.id
  ORDER BY u.created_at DESC;
END;
$$;

-- Lie (ou délie, si p_user_id est null) un compte à un apiculteur.
CREATE OR REPLACE FUNCTION public.admin_link_beekeeper(p_beekeeper_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Réservé aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NOT NULL THEN
    -- libère le compte s'il était déjà lié à un autre apiculteur
    UPDATE public.beekeepers SET user_id = NULL WHERE user_id = p_user_id AND id <> p_beekeeper_id;
  END IF;
  UPDATE public.beekeepers SET user_id = p_user_id WHERE id = p_beekeeper_id;
END;
$$;

-- Donne ou retire le rôle admin. Garde-fous : on ne peut pas se retirer soi-même
-- ni retirer le dernier admin.
CREATE OR REPLACE FUNCTION public.admin_set_admin(p_user_id uuid, p_is_admin boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Réservé aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  IF p_is_admin THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    IF p_user_id = auth.uid() THEN
      RAISE EXCEPTION 'Tu ne peux pas retirer ton propre rôle admin.';
    END IF;
    IF (SELECT count(*) FROM public.user_roles WHERE role = 'admin') <= 1 THEN
      RAISE EXCEPTION 'Il doit rester au moins un administrateur.';
    END IF;
    DELETE FROM public.user_roles WHERE user_id = p_user_id AND role = 'admin';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_accounts() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_link_beekeeper(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_admin(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_accounts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_link_beekeeper(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_admin(uuid, boolean) TO authenticated;

-- ============================================================================
-- Fin. Aucune donnée existante n'est modifiée ou supprimée.
-- ============================================================================

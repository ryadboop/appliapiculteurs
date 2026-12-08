-- ============================================================================
-- Migration 009 — Contrats multiples par fiche, arrêt de contrat, facturation
-- À exécuter UNE fois dans le SQL Editor du projet Supabase "Appli apiculteurs".
-- Aucune donnée existante n'est modifiée : chaque rucher actuel reste une fiche
-- avec un seul contrat (le « Contrat 1 »).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Arrêt de contrat sur le contrat principal (la ligne de la table hives)
-- ----------------------------------------------------------------------------
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS termination_requested_on date;
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS service_end_date date;
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS termination_balance integer;
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS termination_balance_due date;
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS termination_reason text NOT NULL DEFAULT '';

-- ----------------------------------------------------------------------------
-- 2. Contrats supplémentaires d'une même fiche (ex. ruche ajoutée en cours de route)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hive_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hive_id uuid NOT NULL REFERENCES public.hives(id) ON DELETE CASCADE,
  hive_count integer NOT NULL DEFAULT 1 CHECK (hive_count > 0),
  start_date date NOT NULL,
  price integer,
  termination_requested_on date,
  service_end_date date,
  termination_balance integer,
  termination_balance_due date,
  termination_reason text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hive_contracts_hive ON public.hive_contracts(hive_id);

ALTER TABLE public.hive_contracts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hive_contracts_admin_all" ON public.hive_contracts;
CREATE POLICY "hive_contracts_admin_all" ON public.hive_contracts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Vue lisible par tous les comptes, prix et soldes masqués pour les non-admins
DROP VIEW IF EXISTS public.v_hive_contracts;
CREATE VIEW public.v_hive_contracts AS
SELECT
  c.id,
  c.hive_id,
  c.hive_count,
  c.start_date,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN c.price ELSE NULL END AS price,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN c.hive_count * 1440 ELSE NULL END AS base_revenue,
  c.service_end_date,
  c.termination_requested_on,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN c.termination_balance ELSE NULL END AS termination_balance,
  c.termination_balance_due,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN c.termination_reason ELSE '' END AS termination_reason,
  c.created_at
FROM public.hive_contracts c;
GRANT SELECT ON public.v_hive_contracts TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Vue des ruchers : ajoute les champs d'arrêt du contrat principal
-- ----------------------------------------------------------------------------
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
  h.updated_at,
  h.service_end_date,
  h.termination_requested_on,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN h.termination_balance ELSE NULL END AS termination_balance,
  h.termination_balance_due,
  CASE WHEN public.has_role(auth.uid(), 'admin') THEN h.termination_reason ELSE '' END AS termination_reason
FROM public.hives h
LEFT JOIN public.beekeepers b ON b.id = h.beekeeper_id;
GRANT SELECT ON public.v_hives TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Facturation : une ligne par échéance validée (annulable, jamais supprimée)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.billing_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hive_id uuid NOT NULL REFERENCES public.hives(id) ON DELETE CASCADE,
  contract_id uuid REFERENCES public.hive_contracts(id) ON DELETE CASCADE,
  due_date date NOT NULL,
  kind text NOT NULL DEFAULT 'annual' CHECK (kind IN ('annual', 'termination')),
  amount integer NOT NULL,
  validated_at timestamptz NOT NULL DEFAULT now(),
  validated_by uuid REFERENCES auth.users(id) DEFAULT auth.uid(),
  validated_by_label text NOT NULL DEFAULT '',
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES auth.users(id),
  cancelled_by_label text NOT NULL DEFAULT ''
);
-- Une seule validation active par échéance
CREATE UNIQUE INDEX IF NOT EXISTS uq_billing_events_active
  ON public.billing_events (hive_id, COALESCE(contract_id, '00000000-0000-0000-0000-000000000000'::uuid), due_date, kind)
  WHERE cancelled_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_billing_events_due ON public.billing_events(due_date);

ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "billing_events_admin_select" ON public.billing_events;
DROP POLICY IF EXISTS "billing_events_admin_insert" ON public.billing_events;
DROP POLICY IF EXISTS "billing_events_admin_update" ON public.billing_events;
CREATE POLICY "billing_events_admin_select" ON public.billing_events
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "billing_events_admin_insert" ON public.billing_events
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "billing_events_admin_update" ON public.billing_events
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ----------------------------------------------------------------------------
-- 5. Les rappels de passage s'arrêtent quand tous les contrats d'une fiche sont terminés
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.hive_is_active(p_hive uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.hives h
    WHERE h.id = p_hive AND (h.service_end_date IS NULL OR h.service_end_date > (now() AT TIME ZONE 'Europe/Paris')::date)
  ) OR EXISTS (
    SELECT 1 FROM public.hive_contracts c
    WHERE c.hive_id = p_hive AND (c.service_end_date IS NULL OR c.service_end_date > (now() AT TIME ZONE 'Europe/Paris')::date)
  )
$$;
REVOKE ALL ON FUNCTION public.hive_is_active(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hive_is_active(uuid) TO authenticated, service_role;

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
      AND public.hive_is_active(h.id)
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
      AND public.hive_is_active(h.id)
    ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING 1
  ) SELECT count(*) INTO n2 FROM ins;

  RETURN COALESCE(n1, 0) + COALESCE(n2, 0);
END;
$$;
REVOKE ALL ON FUNCTION public._gen_visit_notifications(uuid) FROM PUBLIC, anon, authenticated;

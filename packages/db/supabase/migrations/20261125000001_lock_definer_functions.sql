-- ============================================================================
-- Sellio — Cerrar funciones SECURITY DEFINER expuestas
-- ============================================================================
-- Postgres concede EXECUTE a PUBLIC por defecto, así que anon y authenticated
-- podían llamar estas funciones, que saltan RLS:
--   · get_cohort_retention(p_org_id): retención de cualquier org.
--   · get_m3_kpis(): MRR, churn y NPS de todos los comercios.
--   · check_rls_status(): lista de tablas y su estado de RLS.
-- Además get_cohort_retention usaba memberships.created_at, que no existe:
-- la cohorte es el mes de alta (joined_at).

-- ── get_cohort_retention: exige ser owner/admin de la org ───────────────────
CREATE OR REPLACE FUNCTION public.get_cohort_retention(p_org_id uuid)
RETURNS TABLE (
  cohort_month text,
  new_users bigint,
  m1_retention numeric,
  m2_retention numeric,
  m3_retention numeric
)
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Solo quien administra el negocio (owner/admin). La función salta RLS,
  -- así que sin este control cualquiera con sesión leería cualquier org.
  -- service_role (auth.uid() nulo) sigue pudiendo llamarla.
  IF auth.uid() IS NOT NULL
     AND coalesce(public.org_role_of(p_org_id, auth.uid())::text, '') NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH first_visits AS (
    SELECT
      m.id AS membership_id,
      date_trunc('month', m.joined_at) AS c_month
    FROM public.memberships m
    JOIN public.cards c ON m.card_id = c.id
    WHERE c.org_id = p_org_id
  ),
  subsequent_visits AS (
    SELECT DISTINCT
      t.membership_id,
      date_trunc('month', t.created_at) AS v_month
    FROM public.point_transactions t
    JOIN public.memberships m ON t.membership_id = m.id
    JOIN public.cards c ON m.card_id = c.id
    WHERE c.org_id = p_org_id AND t.type = 'earn'
  ),
  visit_offsets AS (
    SELECT
      fv.c_month,
      fv.membership_id,
      ((extract(year from sv.v_month) - extract(year from fv.c_month)) * 12 +
       (extract(month from sv.v_month) - extract(month from fv.c_month)))::int AS months_after
    FROM first_visits fv
    LEFT JOIN subsequent_visits sv ON fv.membership_id = sv.membership_id
  ),
  cohort_sizes AS (
    SELECT
      c_month,
      count(distinct membership_id) AS total_users
    FROM first_visits
    GROUP BY c_month
  ),
  retention_counts AS (
    SELECT
      c_month,
      count(distinct CASE WHEN months_after = 1 THEN membership_id END) AS m1_users,
      count(distinct CASE WHEN months_after = 2 THEN membership_id END) AS m2_users,
      count(distinct CASE WHEN months_after = 3 THEN membership_id END) AS m3_users
    FROM visit_offsets
    GROUP BY c_month
  )
  SELECT
    to_char(cs.c_month, 'YYYY-MM') AS cohort_month,
    cs.total_users AS new_users,
    round(coalesce(rc.m1_users::numeric / nullif(cs.total_users, 0), 0) * 100, 1) AS m1_retention,
    round(coalesce(rc.m2_users::numeric / nullif(cs.total_users, 0), 0) * 100, 1) AS m2_retention,
    round(coalesce(rc.m3_users::numeric / nullif(cs.total_users, 0), 0) * 100, 1) AS m3_retention
  FROM cohort_sizes cs
  LEFT JOIN retention_counts rc ON cs.c_month = rc.c_month
  ORDER BY cs.c_month DESC;
END;
$$ LANGUAGE plpgsql;

REVOKE EXECUTE ON FUNCTION public.get_cohort_retention(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cohort_retention(uuid) TO authenticated, service_role;

-- ── Solo service_role (panel /admin y scripts) ──────────────────────────────
REVOKE EXECUTE ON FUNCTION public.get_m3_kpis() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_m3_kpis() TO service_role;
ALTER FUNCTION public.get_m3_kpis() SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.check_rls_status() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rls_status() TO service_role;

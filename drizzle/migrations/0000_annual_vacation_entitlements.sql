ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS vacation_entitlements jsonb NOT NULL DEFAULT '{}'::jsonb;
UPDATE public.employees SET vacation_entitlements = jsonb_build_object('2026', vacation_days) WHERE vacation_entitlements = '{}'::jsonb;
CREATE OR REPLACE FUNCTION public.record_vacation_entitlement() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE y text := EXTRACT(YEAR FROM now() AT TIME ZONE 'Europe/Madrid')::integer::text;
BEGIN
 IF TG_OP = 'INSERT' OR NEW.vacation_days IS DISTINCT FROM OLD.vacation_days THEN
  NEW.vacation_entitlements := NEW.vacation_entitlements || jsonb_build_object(y, NEW.vacation_days);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER employees_record_vacation_entitlement BEFORE INSERT OR UPDATE OF vacation_days ON public.employees FOR EACH ROW EXECUTE FUNCTION public.record_vacation_entitlement();
CREATE OR REPLACE FUNCTION public.vacation_balances(_location_id text, _year integer)
RETURNS TABLE(employee_id uuid, year integer, total integer, used integer, remaining integer, previous_remaining integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 WITH entitlement AS (
 SELECT e.id, CASE WHEN EXTRACT(YEAR FROM e.created_at AT TIME ZONE 'Europe/Madrid') > _year THEN 0 ELSE COALESCE((e.vacation_entitlements ->> _year::text)::integer, 22) END AS total,
 CASE WHEN EXTRACT(YEAR FROM e.created_at AT TIME ZONE 'Europe/Madrid') > _year - 1 THEN 0 ELSE COALESCE((e.vacation_entitlements ->> (_year-1)::text)::integer, 22) END AS previous_total
 FROM public.employees e WHERE e.location_id = _location_id
 ), usage AS (
 SELECT a.employee_id, COALESCE(SUM(a.days) FILTER (WHERE EXTRACT(YEAR FROM a.start_date) = _year),0)::integer AS used,
 COALESCE(SUM(a.days) FILTER (WHERE EXTRACT(YEAR FROM a.start_date) = _year-1),0)::integer AS previous_used
 FROM public.absences a WHERE a.location_id = _location_id AND a.type = 'vacation' AND a.status = 'approved'
 AND a.start_date >= make_date(_year-1,1,1) AND a.start_date < make_date(_year+1,1,1) GROUP BY a.employee_id
 ) SELECT e.id, _year, e.total, COALESCE(u.used,0), GREATEST(e.total-COALESCE(u.used,0),0), GREATEST(e.previous_total-COALESCE(u.previous_used,0),0)
 FROM entitlement e LEFT JOIN usage u ON u.employee_id=e.id;
$$;
GRANT EXECUTE ON FUNCTION public.vacation_balances(text, integer) TO anon, authenticated, service_role;
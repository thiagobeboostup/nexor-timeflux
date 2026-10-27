CREATE OR REPLACE FUNCTION public.record_vacation_entitlement() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE y text := EXTRACT(YEAR FROM now() AT TIME ZONE 'Europe/Madrid')::integer::text;
BEGIN
 NEW.vacation_entitlements := NEW.vacation_entitlements || jsonb_build_object(y, NEW.vacation_days);
 RETURN NEW;
END $$;
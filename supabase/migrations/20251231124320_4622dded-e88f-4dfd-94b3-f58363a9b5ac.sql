-- Update the default value of vacation_days_default in settings table to 22
ALTER TABLE public.settings ALTER COLUMN vacation_days_default SET DEFAULT 22;
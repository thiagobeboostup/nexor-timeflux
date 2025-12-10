-- Update all existing employees to have 23 vacation days
UPDATE public.employees SET vacation_days = 23 WHERE vacation_days = 30;
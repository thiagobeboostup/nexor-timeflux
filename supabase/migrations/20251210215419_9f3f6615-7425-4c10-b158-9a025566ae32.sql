-- Update absence_type enum to include new types
ALTER TYPE public.absence_type ADD VALUE IF NOT EXISTS 'remote';
ALTER TYPE public.absence_type ADD VALUE IF NOT EXISTS 'medical';

-- Add columns for medical absence hours
ALTER TABLE public.absences 
ADD COLUMN IF NOT EXISTS start_time TIME,
ADD COLUMN IF NOT EXISTS end_time TIME,
ADD COLUMN IF NOT EXISTS hours_absent NUMERIC(4,2);

-- Update default vacation days in settings
UPDATE public.settings SET vacation_days_default = 23;

-- Update default vacation days for employees
ALTER TABLE public.employees ALTER COLUMN vacation_days SET DEFAULT 23;
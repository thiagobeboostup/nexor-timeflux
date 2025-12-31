-- Update the default value of vacation_days in employees table from 23 to 22
ALTER TABLE public.employees ALTER COLUMN vacation_days SET DEFAULT 22;
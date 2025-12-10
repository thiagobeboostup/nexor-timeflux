-- Enable realtime for absences table
ALTER TABLE public.absences REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.absences;
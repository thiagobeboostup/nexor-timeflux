-- Create storage bucket for medical certificates
INSERT INTO storage.buckets (id, name, public)
VALUES ('medical-certificates', 'medical-certificates', false)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload files to their own folder
CREATE POLICY "Users can upload medical certificates"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'medical-certificates' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow authenticated users to view their own files
CREATE POLICY "Users can view their own medical certificates"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'medical-certificates' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow admins to view all medical certificates
CREATE POLICY "Admins can view all medical certificates"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'medical-certificates' AND
  EXISTS (
    SELECT 1 FROM employees
    WHERE gh_user_id = auth.uid()::text
    AND role = 'admin'
  )
);

-- Add column to absences table for medical certificate URL
ALTER TABLE public.absences
ADD COLUMN IF NOT EXISTS medical_certificate_url TEXT DEFAULT NULL;
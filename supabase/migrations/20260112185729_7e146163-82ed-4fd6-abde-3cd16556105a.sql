-- Drop existing policies
DROP POLICY IF EXISTS "Users can upload medical certificates" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own medical certificates" ON storage.objects;
DROP POLICY IF EXISTS "Admins can view all medical certificates" ON storage.objects;

-- Create new policies that allow all authenticated users to upload/view
-- Since this app uses GHL OAuth (not Supabase Auth), we make the bucket public for uploads
-- and rely on the application logic for access control

CREATE POLICY "Allow authenticated uploads to medical-certificates"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'medical-certificates');

CREATE POLICY "Allow authenticated reads from medical-certificates"
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'medical-certificates');

-- Also allow public access since this app doesn't use standard Supabase Auth
CREATE POLICY "Allow anon uploads to medical-certificates"
ON storage.objects
FOR INSERT
TO anon
WITH CHECK (bucket_id = 'medical-certificates');

CREATE POLICY "Allow anon reads from medical-certificates"
ON storage.objects
FOR SELECT
TO anon
USING (bucket_id = 'medical-certificates');
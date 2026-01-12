-- Make the medical-certificates bucket private again
UPDATE storage.buckets 
SET public = false 
WHERE id = 'medical-certificates';
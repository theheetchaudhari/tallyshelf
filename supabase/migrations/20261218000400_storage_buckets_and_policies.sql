-- =============================================================================
-- Migration 000400: Private Storage Buckets & Tenant-Isolated Policies
-- Target Engine: PostgreSQL 17 on Hosted Supabase
-- Buckets:
--   1. product-images (private, 5 MiB, JPEG/PNG/WebP; staff+ write, member read)
--   2. invoice-assets (private, 5 MiB, JPEG/PNG/WebP; owner/admin write, member read)
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'product-images',
    'product-images',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'invoice-assets',
    'invoice-assets',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE
  SET public             = EXCLUDED.public,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- Shared Authenticated Read Policy (Signed URLs & Member Reads)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Workspace members can read product and invoice assets" ON storage.objects;
CREATE POLICY "Workspace members can read product and invoice assets"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id IN ('product-images', 'invoice-assets')
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.is_business_member(split_part(name, '/', 1)::uuid)
      ELSE false
    END
  );

-- ---------------------------------------------------------------------------
-- product-images Write Policies (owner, admin, staff)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Workspace staff can upload product images" ON storage.objects;
CREATE POLICY "Workspace staff can upload product images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin', 'staff'])
      ELSE false
    END
  );

DROP POLICY IF EXISTS "Workspace staff can update product images" ON storage.objects;
CREATE POLICY "Workspace staff can update product images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin', 'staff'])
      ELSE false
    END
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin', 'staff'])
      ELSE false
    END
  );

DROP POLICY IF EXISTS "Workspace staff can delete product images" ON storage.objects;
CREATE POLICY "Workspace staff can delete product images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin', 'staff'])
      ELSE false
    END
  );

-- ---------------------------------------------------------------------------
-- invoice-assets Write Policies (owner, admin only)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Workspace admins can upload invoice assets" ON storage.objects;
CREATE POLICY "Workspace admins can upload invoice assets"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'invoice-assets'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin'])
      ELSE false
    END
  );

DROP POLICY IF EXISTS "Workspace admins can update invoice assets" ON storage.objects;
CREATE POLICY "Workspace admins can update invoice assets"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'invoice-assets'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin'])
      ELSE false
    END
  )
  WITH CHECK (
    bucket_id = 'invoice-assets'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin'])
      ELSE false
    END
  );

DROP POLICY IF EXISTS "Workspace admins can delete invoice assets" ON storage.objects;
CREATE POLICY "Workspace admins can delete invoice assets"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'invoice-assets'
    AND CASE
      WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
           AND name !~ '(^|/)\.\.(/|$)'
      THEN public.has_business_role(split_part(name, '/', 1)::uuid, ARRAY['owner', 'admin'])
      ELSE false
    END
  );

-- Migración: Garantizar bucket público product_images y políticas RLS de escritura para administradores
-- Elimina la necesidad de crear el bucket manualmente en entornos DEV/Staging/PROD y evita políticas SELECT abiertas innecesarias.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product_images', 'product_images', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Admin Insert Product Images" ON storage.objects;
CREATE POLICY "Admin Insert Product Images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'product_images' AND public.is_admin());

DROP POLICY IF EXISTS "Admin Update Product Images" ON storage.objects;
CREATE POLICY "Admin Update Product Images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'product_images' AND public.is_admin())
  WITH CHECK (bucket_id = 'product_images' AND public.is_admin());

DROP POLICY IF EXISTS "Admin Delete Product Images" ON storage.objects;
CREATE POLICY "Admin Delete Product Images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'product_images' AND public.is_admin());

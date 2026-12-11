-- Migración: Agrupación de Productos Padre y Variantes de Presentación (ej. Caja x25, Caja x50, Caja x100)
-- Mantiene cada presentación como un product_id independiente para preservar recetas, empaques, Kardex y KDS.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS parent_product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS variant_label VARCHAR(80);

CREATE INDEX IF NOT EXISTS idx_products_parent_product_id
  ON public.products(parent_product_id)
  WHERE parent_product_id IS NOT NULL;

-- Backfill seguro e idempotente para presentaciones existentes con formato "<Nombre Base> (<Presentación>)"
-- donde la presentación base es Caja x25 o la primera variante por id/precio.
DO $$
DECLARE
  rec RECORD;
  base_id BIGINT;
  base_name TEXT;
  label_txt TEXT;
BEGIN
  FOR rec IN
    SELECT id, name
    FROM public.products
    WHERE variant_label IS NULL
      AND name ~ '^.+\s+\((Caja\s+x\d+|x\d+|\d+\s*porc\.?)\)$'
    ORDER BY id ASC
  LOOP
    base_name := regexp_replace(rec.name, '\s+\(([^()]+)\)$', '');
    label_txt := substring(rec.name FROM '\(([^()]+)\)$');

    SELECT id INTO base_id
    FROM public.products
    WHERE regexp_replace(name, '\s+\(([^()]+)\)$', '') = base_name
      AND name ~ '^.+\s+\((Caja\s+x\d+|x\d+|\d+\s*porc\.?)\)$'
    ORDER BY
      CASE WHEN name ~* '\(Caja\s+x25\)' THEN 0 ELSE 1 END,
      price ASC,
      id ASC
    LIMIT 1;

    IF base_id IS NOT NULL THEN
      IF rec.id = base_id THEN
        UPDATE public.products
        SET variant_label = label_txt
        WHERE id = rec.id AND variant_label IS NULL;
      ELSE
        UPDATE public.products
        SET parent_product_id = base_id,
            variant_label = label_txt
        WHERE id = rec.id AND parent_product_id IS NULL;
      END IF;
    END IF;
  END LOOP;
END $$;

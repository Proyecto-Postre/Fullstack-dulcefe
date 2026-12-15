-- Migracion: Eliminar columna obsoleta stock en products (modelo 100% a pedido)
-- Fecha: 2026-12-15
-- Descripcion: Los postres se preparan a pedido y su disponibilidad comercial se controla
-- con is_available / is_visible, mientras el inventario real vive en raw_materials.stock.

ALTER TABLE public.products
  DROP COLUMN IF EXISTS stock;

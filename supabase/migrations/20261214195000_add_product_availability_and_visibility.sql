-- Migración: Control de Disponibilidad Temporal (is_available) y Visibilidad Pública (is_visible) en Productos
-- Permite pausar un producto ("No disponible por el momento") u ocultarlo del público sin eliminarlo ni perder recetas/historial.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_visible BOOLEAN NOT NULL DEFAULT true;

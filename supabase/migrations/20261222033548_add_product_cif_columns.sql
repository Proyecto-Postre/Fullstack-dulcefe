-- Migración #25: Persistencia de Costos Indirectos (CIF) por producto comercial
-- Permite guardar servicios (gas/luz) y mano de obra por minutos directamente al fijar el precio en vitrina.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS utilities_cost NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (utilities_cost >= 0),
  ADD COLUMN IF NOT EXISTS labor_minutes INT NOT NULL DEFAULT 0 CHECK (labor_minutes >= 0),
  ADD COLUMN IF NOT EXISTS labor_rate_per_minute NUMERIC(10, 4) NOT NULL DEFAULT 0.1500 CHECK (labor_rate_per_minute >= 0);

COMMENT ON COLUMN public.products.utilities_cost IS 'Costo de servicios indirectos (gas, luz, horno) asignado al producto en soles.';
COMMENT ON COLUMN public.products.labor_minutes IS 'Tiempo estimado de mano de obra en minutos para elaborar/armar el producto.';
COMMENT ON COLUMN public.products.labor_rate_per_minute IS 'Tarifa de mano de obra por minuto en soles (por defecto S/ 0.15/min = S/ 9.00/h).';

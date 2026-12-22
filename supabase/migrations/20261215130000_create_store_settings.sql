-- Migración 24: Tabla Singleton de Configuración Comercial y Operativa (store_settings)
-- Almacena reglas dinámicas de tienda, entregas, horarios, pagos, límites comerciales y operaciones ERP.

CREATE TABLE IF NOT EXISTS public.store_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery JSONB NOT NULL DEFAULT '{}'::jsonb,
  payments JSONB NOT NULL DEFAULT '{}'::jsonb,
  commerce JSONB NOT NULL DEFAULT '{}'::jsonb,
  operations JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

-- Solo administradores autenticados pueden leer o mutar directamente la fila completa (que contiene parámetros internos del ERP).
-- El storefront público consume exclusivamente la proyección segura expuesta en GET /api/settings.
DROP POLICY IF EXISTS "admin_select_store_settings" ON public.store_settings;
CREATE POLICY "admin_select_store_settings"
  ON public.store_settings
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "admin_insert_store_settings" ON public.store_settings;
CREATE POLICY "admin_insert_store_settings"
  ON public.store_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_update_store_settings" ON public.store_settings;
CREATE POLICY "admin_update_store_settings"
  ON public.store_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE ALL ON TABLE public.store_settings FROM anon;

INSERT INTO public.store_settings (id, store, delivery, payments, commerce, operations)
VALUES (
  1,
  '{
    "is_store_open": true,
    "store_closed_message": "Por el momento hemos pausado la recepcion de pedidos web. Escribenos por WhatsApp para consultas.",
    "announcement_enabled": false,
    "announcement_text": "",
    "whatsapp_number": "51998265700",
    "whatsapp_default_greeting": "¡Hola Dulce Fe! Deseo realizar una consulta.",
    "instagram_url": "",
    "tiktok_url": "",
    "facebook_url": "",
    "default_shelf_life_text": "3-4 días"
  }'::jsonb,
  '{
    "enable_delivery": true,
    "enable_meeting_point": true,
    "enable_whatsapp_chat": true,
    "require_phone_in_chat_mode": false,
    "shipping_fee_mode": "coordinate",
    "flat_shipping_fee": 10,
    "free_shipping_min_amount": 120,
    "allowed_meeting_points": [],
    "allow_custom_meeting_point": true,
    "delivery_info_notice": "Entregas de lunes a viernes se pueden coordinar vía motorizado por WhatsApp según disponibilidad.",
    "meeting_point_notice": "Sin costo previa coordinación para pedidos de fácil transporte. Pedidos grandes requieren un costo de envío y se coordinan por WhatsApp.",
    "cutoff_time": "16:30",
    "lead_days_before_cutoff": 2,
    "lead_days_after_cutoff": 3,
    "slots": {
      "morning": {
        "enabled": true,
        "label": "Mañana: 08:00 AM - 10:00 AM",
        "time_range": "08:00 - 10:00",
        "sublabel": "Antes de oficina / entrega matutina"
      },
      "night": {
        "enabled": true,
        "label": "Noche: 07:00 PM - 10:00 PM",
        "time_range": "19:00 - 22:00",
        "sublabel": "Retorno a casa / motorizado nocturno"
      },
      "special": {
        "enabled": true,
        "label": "En el día: Previa coordinación por WhatsApp",
        "time_range": "Por coordinar",
        "sublabel": "Entrega en ruta o despacho desde taller"
      }
    },
    "allow_custom_schedule": true,
    "disabled_weekdays": [],
    "blocked_dates": [],
    "max_daily_orders": 0
  }'::jsonb,
  '{
    "enable_cash": true,
    "enable_yape": true,
    "enable_plin": true,
    "enable_card": false,
    "card_payment_instructions": "Solicita el enlace de pago con tarjeta al finalizar o por WhatsApp.",
    "cash_max_order_amount": 0,
    "require_payment_receipt": false,
    "require_payment_reference": false,
    "yape_phone": "998 265 700",
    "yape_holder": "Jafeth Worren Ynga Amado",
    "yape_qr_url": "/images/payments/qr_yape.png",
    "plin_phone": "998 265 700",
    "plin_holder": "Jafeth Worren Ynga",
    "plin_qr_url": "/images/payments/qr_plin.png"
  }'::jsonb,
  '{
    "min_order_amount": 0,
    "max_quantity_per_item": 50,
    "max_items_per_order": 30,
    "auto_disable_without_materials": false,
    "low_capacity_threshold_units": 2,
    "target_profit_margin_percent": 30,
    "default_packaging_cost": 0,
    "default_utilities_cost": 0,
    "default_labor_cost": 0
  }'::jsonb,
  '{
    "kds_urgent_minutes": 120,
    "kds_warning_minutes": 240,
    "kds_default_delivery_time": "18:00",
    "loyalty_enabled": true,
    "loyalty_points_per_sol": 1,
    "notify_email_enabled": true,
    "admin_notification_email": "",
    "notify_webhook_enabled": true
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

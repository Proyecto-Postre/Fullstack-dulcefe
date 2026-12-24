export type ShippingFeeMode = 'coordinate' | 'flat' | 'free_threshold'

export interface DeliverySlotSetting {
  enabled: boolean
  label: string
  time_range: string
  sublabel: string
}

export interface StoreGeneralSettings {
  is_store_open: boolean
  store_closed_message: string
  announcement_enabled: boolean
  announcement_text: string
  whatsapp_number: string
  whatsapp_default_greeting: string
  instagram_url: string
  tiktok_url: string
  facebook_url: string
  default_shelf_life_text: string
  login_gallery_urls: string[]
}

export interface StoreDeliverySettings {
  enable_delivery: boolean
  enable_meeting_point: boolean
  enable_whatsapp_chat: boolean
  require_phone_in_chat_mode: boolean
  shipping_fee_mode: ShippingFeeMode
  flat_shipping_fee: number
  free_shipping_min_amount: number
  allowed_meeting_points: string[]
  allow_custom_meeting_point: boolean
  delivery_info_notice: string
  meeting_point_notice: string
  cutoff_time: string
  lead_days_before_cutoff: number
  lead_days_after_cutoff: number
  slots: {
    morning: DeliverySlotSetting
    night: DeliverySlotSetting
    special: DeliverySlotSetting
  }
  allow_custom_schedule: boolean
  disabled_weekdays: number[]
  blocked_dates: string[]
  max_daily_orders: number
}

export interface StorePaymentSettings {
  enable_cash: boolean
  enable_yape: boolean
  enable_plin: boolean
  enable_card: boolean
  card_payment_instructions: string
  cash_max_order_amount: number
  require_payment_receipt: boolean
  require_payment_reference: boolean
  yape_phone: string
  yape_holder: string
  yape_qr_url: string
  plin_phone: string
  plin_holder: string
  plin_qr_url: string
}

export interface StoreCommerceSettings {
  min_order_amount: number
  max_quantity_per_item: number
  max_items_per_order: number
  auto_disable_without_materials: boolean
  low_capacity_threshold_units: number
  target_profit_margin_percent: number
  default_packaging_cost: number
  default_utilities_cost: number
  default_labor_cost: number
}

export interface StoreOperationsSettings {
  kds_urgent_minutes: number
  kds_warning_minutes: number
  kds_default_delivery_time: string
  loyalty_enabled: boolean
  loyalty_points_per_sol: number
  notify_email_enabled: boolean
  admin_notification_email: string
  notify_webhook_enabled: boolean
  strict_inventory_deduction: boolean
}

export interface StoreSettings {
  store: StoreGeneralSettings
  delivery: StoreDeliverySettings
  payments: StorePaymentSettings
  commerce: StoreCommerceSettings
  operations: StoreOperationsSettings
  updated_at?: string
}

export interface PublicStoreCommerceSettings {
  min_order_amount: number
  max_quantity_per_item: number
  max_items_per_order: number
  auto_disable_without_materials: boolean
}

export interface PublicStoreLoyaltySettings {
  loyalty_enabled: boolean
  loyalty_points_per_sol: number
}

export interface PublicStoreSettings {
  store: StoreGeneralSettings
  delivery: StoreDeliverySettings
  payments: StorePaymentSettings
  commerce: PublicStoreCommerceSettings
  loyalty: PublicStoreLoyaltySettings
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  store: {
    is_store_open: true,
    store_closed_message:
      'Por el momento hemos pausado la recepción de pedidos web. Escríbenos por WhatsApp para consultas.',
    announcement_enabled: false,
    announcement_text: '',
    whatsapp_number: '51998265700',
    whatsapp_default_greeting: '¡Hola Dulce Fe! Deseo realizar una consulta.',
    instagram_url: '',
    tiktok_url: '',
    facebook_url: '',
    default_shelf_life_text: '3-4 días',
    login_gallery_urls: []
  },
  delivery: {
    enable_delivery: true,
    enable_meeting_point: true,
    enable_whatsapp_chat: true,
    require_phone_in_chat_mode: false,
    shipping_fee_mode: 'coordinate',
    flat_shipping_fee: 10,
    free_shipping_min_amount: 120,
    allowed_meeting_points: [],
    allow_custom_meeting_point: true,
    delivery_info_notice:
      'Entregas de lunes a viernes se pueden coordinar vía motorizado por WhatsApp según disponibilidad.',
    meeting_point_notice:
      'Sin costo previa coordinación para pedidos de fácil transporte. Pedidos grandes requieren un costo de envío y se coordinan por WhatsApp.',
    cutoff_time: '16:30',
    lead_days_before_cutoff: 2,
    lead_days_after_cutoff: 3,
    slots: {
      morning: {
        enabled: true,
        label: 'Mañana: 08:00 AM - 10:00 AM',
        time_range: '08:00 - 10:00',
        sublabel: 'Antes de oficina / entrega matutina'
      },
      night: {
        enabled: true,
        label: 'Noche: 07:00 PM - 10:00 PM',
        time_range: '19:00 - 22:00',
        sublabel: 'Retorno a casa / motorizado nocturno'
      },
      special: {
        enabled: true,
        label: 'En el día: Previa coordinación por WhatsApp',
        time_range: 'Por coordinar',
        sublabel: 'Entrega en ruta o despacho desde taller'
      }
    },
    allow_custom_schedule: true,
    disabled_weekdays: [],
    blocked_dates: [],
    max_daily_orders: 0
  },
  payments: {
    enable_cash: true,
    enable_yape: true,
    enable_plin: true,
    enable_card: false,
    card_payment_instructions: 'Solicita el enlace de pago con tarjeta al finalizar o por WhatsApp.',
    cash_max_order_amount: 0,
    require_payment_receipt: false,
    require_payment_reference: false,
    yape_phone: '998 265 700',
    yape_holder: 'Jafeth Worren Ynga Amado',
    yape_qr_url: '/images/payments/qr_yape.png',
    plin_phone: '998 265 700',
    plin_holder: 'Jafeth Worren Ynga',
    plin_qr_url: '/images/payments/qr_plin.png'
  },
  commerce: {
    min_order_amount: 0,
    max_quantity_per_item: 50,
    max_items_per_order: 30,
    auto_disable_without_materials: false,
    low_capacity_threshold_units: 2,
    target_profit_margin_percent: 30,
    default_packaging_cost: 0,
    default_utilities_cost: 0,
    default_labor_cost: 0
  },
  operations: {
    kds_urgent_minutes: 120,
    kds_warning_minutes: 240,
    kds_default_delivery_time: '18:00',
    loyalty_enabled: true,
    loyalty_points_per_sol: 1,
    notify_email_enabled: true,
    admin_notification_email: '',
    notify_webhook_enabled: true,
    strict_inventory_deduction: false
  }
}

export function mergeStoreSettings(partial?: Partial<Record<string, unknown>> | null): StoreSettings {
  const raw = (partial || {}) as Partial<StoreSettings>
  const rawDelivery = (raw.delivery || {}) as Partial<StoreDeliverySettings>
  const rawSlots = (rawDelivery.slots || {}) as Partial<StoreDeliverySettings['slots']>

  return {
    store: {
      ...DEFAULT_STORE_SETTINGS.store,
      ...(raw.store || {}),
      login_gallery_urls: Array.isArray((raw.store as Partial<StoreGeneralSettings> | undefined)?.login_gallery_urls)
        ? ((raw.store as Partial<StoreGeneralSettings>).login_gallery_urls || [])
            .map((u) => String(u || '').trim())
            .filter(Boolean)
        : [...DEFAULT_STORE_SETTINGS.store.login_gallery_urls]
    },
    delivery: {
      ...DEFAULT_STORE_SETTINGS.delivery,
      ...rawDelivery,
      allowed_meeting_points: Array.isArray(rawDelivery.allowed_meeting_points)
        ? rawDelivery.allowed_meeting_points.map(String)
        : [...DEFAULT_STORE_SETTINGS.delivery.allowed_meeting_points],
      disabled_weekdays: Array.isArray(rawDelivery.disabled_weekdays)
        ? rawDelivery.disabled_weekdays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
        : [...DEFAULT_STORE_SETTINGS.delivery.disabled_weekdays],
      blocked_dates: Array.isArray(rawDelivery.blocked_dates)
        ? rawDelivery.blocked_dates.map(String)
        : [...DEFAULT_STORE_SETTINGS.delivery.blocked_dates],
      slots: {
        morning: {
          ...DEFAULT_STORE_SETTINGS.delivery.slots.morning,
          ...(rawSlots.morning || {})
        },
        night: {
          ...DEFAULT_STORE_SETTINGS.delivery.slots.night,
          ...(rawSlots.night || {})
        },
        special: {
          ...DEFAULT_STORE_SETTINGS.delivery.slots.special,
          ...(rawSlots.special || {})
        }
      }
    },
    payments: {
      ...DEFAULT_STORE_SETTINGS.payments,
      ...(raw.payments || {})
    },
    commerce: {
      ...DEFAULT_STORE_SETTINGS.commerce,
      ...(raw.commerce || {})
    },
    operations: {
      ...DEFAULT_STORE_SETTINGS.operations,
      ...(raw.operations || {})
    },
    ...(typeof raw.updated_at === 'string' ? { updated_at: raw.updated_at } : {})
  }
}

export function toPublicStoreSettings(settings: StoreSettings): PublicStoreSettings {
  return {
    store: {
      ...settings.store,
      login_gallery_urls: [...settings.store.login_gallery_urls]
    },
    delivery: {
      ...settings.delivery,
      allowed_meeting_points: [...settings.delivery.allowed_meeting_points],
      disabled_weekdays: [...settings.delivery.disabled_weekdays],
      blocked_dates: [...settings.delivery.blocked_dates],
      slots: {
        morning: { ...settings.delivery.slots.morning },
        night: { ...settings.delivery.slots.night },
        special: { ...settings.delivery.slots.special }
      }
    },
    payments: { ...settings.payments },
    commerce: {
      min_order_amount: settings.commerce.min_order_amount,
      max_quantity_per_item: settings.commerce.max_quantity_per_item,
      max_items_per_order: settings.commerce.max_items_per_order,
      auto_disable_without_materials: settings.commerce.auto_disable_without_materials
    },
    loyalty: {
      loyalty_enabled: settings.operations.loyalty_enabled,
      loyalty_points_per_sol: settings.operations.loyalty_points_per_sol
    }
  }
}

/**
 * Calcula el costo de envío en céntimos según la configuración activa y la modalidad seleccionada.
 */
export function calculateShippingFeeCents(
  deliverySettings: Pick<StoreDeliverySettings, 'shipping_fee_mode' | 'flat_shipping_fee' | 'free_shipping_min_amount'>,
  subtotalCents: number,
  channel: 'direct' | 'whatsapp_chat',
  deliveryMode: 'delivery' | 'meeting_point'
): number {
  if (channel !== 'direct' || deliveryMode !== 'delivery') {
    return 0
  }
  if (deliverySettings.shipping_fee_mode === 'coordinate') {
    return 0
  }
  const flatCents = Math.max(0, Math.round(Number(deliverySettings.flat_shipping_fee || 0) * 100))
  if (deliverySettings.shipping_fee_mode === 'flat') {
    return flatCents
  }
  if (deliverySettings.shipping_fee_mode === 'free_threshold') {
    const thresholdCents = Math.max(0, Math.round(Number(deliverySettings.free_shipping_min_amount || 0) * 100))
    return subtotalCents >= thresholdCents ? 0 : flatCents
  }
  return 0
}

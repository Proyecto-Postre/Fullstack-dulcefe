import { z } from 'zod'

const TIME_24H_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const TIME_RANGE_24H_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d\s*-\s*(?:[01]\d|2[0-3]):[0-5]\d$/
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/
const PERU_MOBILE_MASK_REGEX = /^9\d{2}\s?\d{3}\s?\d{3}$/

function isOptionalHttpsUrl(val: string): boolean {
  if (!val) return true
  try {
    const parsed = new URL(val)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export const DeliverySlotSettingSchema = z.object({
  enabled: z.boolean(),
  label: z.string().trim().min(1, 'La etiqueta de la franja es obligatoria').max(100),
  time_range: z.string().trim().min(1, 'El rango horario es obligatorio').max(60),
  sublabel: z.string().trim().max(140).default('')
})

function normalizePeruWhatsApp(val: unknown): string {
  const digits = String(val ?? '').replace(/\D/g, '')
  if (digits.length === 9 && digits.startsWith('9')) {
    return `51${digits}`
  }
  if (digits.length === 11 && digits.startsWith('519')) {
    return digits
  }
  return digits
}

export const StoreGeneralSettingsSchema = z.object({
  is_store_open: z.boolean(),
  store_closed_message: z.string().trim().min(3, 'Ingresa un mensaje de tienda pausada').max(300),
  announcement_enabled: z.boolean(),
  announcement_text: z.string().trim().max(220).default(''),
  whatsapp_number: z.preprocess(
    normalizePeruWhatsApp,
    z.string().regex(/^519\d{8}$/, 'Ingresa un celular peruano válido de 9 dígitos (empieza con 9)')
  ),
  whatsapp_default_greeting: z.string().trim().min(1).max(250),
  instagram_url: z.string().trim().max(250).default('').refine(isOptionalHttpsUrl, { message: 'URL de Instagram inválida' }),
  tiktok_url: z.string().trim().max(250).default('').refine(isOptionalHttpsUrl, { message: 'URL de TikTok inválida' }),
  facebook_url: z.string().trim().max(250).default('').refine(isOptionalHttpsUrl, { message: 'URL de Facebook inválida' }),
  default_shelf_life_text: z.string().trim().min(1).max(80),
  login_gallery_urls: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(500)
        .refine(isOptionalHttpsUrl, { message: 'URL de imagen de login inválida' })
    )
    .max(10)
    .default([])
})

export const StoreDeliverySettingsSchema = z
  .object({
    enable_delivery: z.boolean(),
    enable_meeting_point: z.boolean(),
    enable_whatsapp_chat: z.boolean(),
    require_phone_in_chat_mode: z.boolean(),
    shipping_fee_mode: z.enum(['coordinate', 'flat', 'free_threshold']),
    flat_shipping_fee: z.coerce.number().min(0).max(500),
    free_shipping_min_amount: z.coerce.number().min(0).max(5000),
    allowed_meeting_points: z.array(z.string().trim().min(1).max(140)).max(30),
    allow_custom_meeting_point: z.boolean(),
    delivery_info_notice: z.string().trim().max(300),
    meeting_point_notice: z.string().trim().max(300),
    cutoff_time: z.string().trim().regex(TIME_24H_REGEX, 'La hora de corte debe tener formato HH:mm (ej. 16:30)'),
    lead_days_before_cutoff: z.coerce.number().int().min(0).max(30),
    lead_days_after_cutoff: z.coerce.number().int().min(0).max(30),
    slots: z.object({
      morning: DeliverySlotSettingSchema,
      night: DeliverySlotSettingSchema,
      special: DeliverySlotSettingSchema
    }),
    allow_custom_schedule: z.boolean(),
    disabled_weekdays: z.array(z.coerce.number().int().min(0).max(6)).max(7),
    blocked_dates: z.array(z.string().trim().regex(ISO_DATE_REGEX, 'Fecha bloqueada inválida (YYYY-MM-DD)')).max(120),
    max_daily_orders: z.coerce.number().int().min(0).max(1000)
  })
  .superRefine((data, ctx) => {
    if (!data.enable_delivery && !data.enable_meeting_point && !data.enable_whatsapp_chat) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['enable_delivery'],
        message: 'Debes mantener al menos una modalidad de pedido habilitada.'
      })
    }
    if (
      (data.enable_delivery || data.enable_meeting_point) &&
      !data.slots.morning.enabled &&
      !data.slots.night.enabled &&
      !data.slots.special.enabled &&
      !data.allow_custom_schedule
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['slots'],
        message: 'Debes mantener al menos una franja horaria activa o permitir horario especial.'
      })
    }
    if (data.enable_meeting_point && !data.allow_custom_meeting_point && data.allowed_meeting_points.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['allowed_meeting_points'],
        message: 'Si desactivas el punto de encuentro libre, agrega al menos un punto de encuentro permitido.'
      })
    }
    for (const slotKey of ['morning', 'night'] as const) {
      const range = data.slots[slotKey].time_range
      if (!TIME_RANGE_24H_REGEX.test(range)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['slots', slotKey, 'time_range'],
          message: `El rango horario de ${slotKey === 'morning' ? 'Mañana' : 'Noche'} debe tener formato HH:mm - HH:mm.`
        })
      } else {
        const [start, end] = range.split('-').map((s) => s.trim())
        if (start && end && start >= end) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['slots', slotKey, 'time_range'],
            message: `La hora de fin debe ser posterior a la hora de inicio en la franja ${slotKey === 'morning' ? 'Mañana' : 'Noche'}.`
          })
        }
      }
    }
  })

export const StorePaymentSettingsSchema = z
  .object({
    enable_cash: z.boolean(),
    enable_yape: z.boolean(),
    enable_plin: z.boolean(),
    enable_card: z.boolean(),
    card_payment_instructions: z.string().trim().max(300).default(''),
    cash_max_order_amount: z.coerce.number().min(0).max(50000),
    require_payment_receipt: z.boolean(),
    require_payment_reference: z.boolean(),
    yape_phone: z.string().trim().regex(PERU_MOBILE_MASK_REGEX, 'El número Yape debe tener 9 dígitos y empezar con 9 (ej. 998 265 700)'),
    yape_holder: z.string().trim().min(2).max(120),
    yape_qr_url: z.string().trim().min(1).max(500),
    plin_phone: z.string().trim().regex(PERU_MOBILE_MASK_REGEX, 'El número Plin debe tener 9 dígitos y empezar con 9 (ej. 998 265 700)'),
    plin_holder: z.string().trim().min(2).max(120),
    plin_qr_url: z.string().trim().min(1).max(500)
  })
  .superRefine((data, ctx) => {
    if (!data.enable_cash && !data.enable_yape && !data.enable_plin && !data.enable_card) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['enable_yape'],
        message: 'Debes mantener al menos un método de pago habilitado.'
      })
    }
  })

export const StoreCommerceSettingsSchema = z.object({
  min_order_amount: z.coerce.number().min(0).max(10000),
  max_quantity_per_item: z.coerce.number().int().min(1).max(50),
  max_items_per_order: z.coerce.number().int().min(1).max(30),
  auto_disable_without_materials: z.boolean(),
  low_capacity_threshold_units: z.coerce.number().int().min(1).max(100),
  target_profit_margin_percent: z.coerce.number().min(1).max(95),
  default_packaging_cost: z.coerce.number().min(0).max(1000),
  default_utilities_cost: z.coerce.number().min(0).max(1000),
  default_labor_cost: z.coerce.number().min(0).max(1000)
})

export const StoreOperationsSettingsSchema = z
  .object({
    kds_urgent_minutes: z.coerce.number().int().min(15).max(1440),
    kds_warning_minutes: z.coerce.number().int().min(30).max(2880),
    kds_default_delivery_time: z.string().trim().regex(TIME_24H_REGEX, 'Formato de hora inválido (HH:mm)'),
    loyalty_enabled: z.boolean(),
    loyalty_points_per_sol: z.coerce.number().min(0).max(50),
    notify_email_enabled: z.boolean(),
    admin_notification_email: z
      .string()
      .trim()
      .max(160)
      .refine((val) => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
        message: 'El correo de notificación debe tener un formato válido'
      }),
    notify_webhook_enabled: z.boolean(),
    strict_inventory_deduction: z.boolean().default(false)
  })
  .superRefine((data, ctx) => {
    if (data.kds_warning_minutes <= data.kds_urgent_minutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['kds_warning_minutes'],
        message: 'El umbral de Atención debe ser mayor que el umbral de Urgente en KDS.'
      })
    }
  })

export const StoreSettingsUpdateSchema = z.object({
  store: StoreGeneralSettingsSchema,
  delivery: StoreDeliverySettingsSchema,
  payments: StorePaymentSettingsSchema,
  commerce: StoreCommerceSettingsSchema,
  operations: StoreOperationsSettingsSchema
})

export type StoreSettingsUpdateDTO = z.infer<typeof StoreSettingsUpdateSchema>

import { describe, it, expect } from 'vitest'
import { DEFAULT_STORE_SETTINGS, mergeStoreSettings } from '../../app/types/settings'
import { validateCheckoutAgainstSettings } from '../../server/utils/checkout-settings-guard'
import type { CheckoutBodyDTO } from '../../server/utils/schemas/checkout'

const baseDto: CheckoutBodyDTO = {
  channel: 'direct',
  customer_name: 'Lucía Benavides',
  customer_phone: '987654321',
  delivery_mode: 'delivery',
  meeting_point_details: null,
  address: 'Av. Larco 450, Miraflores',
  delivery_date: '2026-12-20',
  delivery_slot: 'morning',
  delivery_time: '08:00 - 10:00',
  is_custom_schedule: false,
  notes: null,
  payment_method: 'yape',
  payment_reference: null,
  payment_receipt_url: null,
  items: [{ product_id: 1, quantity: 2 }]
}

describe('Checkout Settings Enforcement Guard', () => {
  it('permite un pedido válido con la configuración por defecto', () => {
    const res = validateCheckoutAgainstSettings(baseDto, DEFAULT_STORE_SETTINGS, 5000, 0)
    expect(res).toEqual({ ok: true, shippingFeeCents: 0 })
  })

  it('bloquea pedidos con 409 STORE_CLOSED cuando la tienda está pausada', () => {
    const settings = mergeStoreSettings({
      store: { ...DEFAULT_STORE_SETTINGS.store, is_store_open: false, store_closed_message: 'Cerrado por campaña.' }
    })
    const res = validateCheckoutAgainstSettings(baseDto, settings, 5000, 0)
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error.statusCode).toBe(409)
      expect(res.error.code).toBe('STORE_CLOSED')
      expect(res.error.message).toBe('Cerrado por campaña.')
    }
  })

  it('rechaza modalidad de entrega o método de pago deshabilitados', () => {
    const noDelivery = mergeStoreSettings({
      delivery: { ...DEFAULT_STORE_SETTINGS.delivery, enable_delivery: false }
    })
    const r1 = validateCheckoutAgainstSettings(baseDto, noDelivery, 5000, 0)
    expect(r1.ok).toBe(false)
    if (!r1.ok) expect(r1.error.code).toBe('DELIVERY_MODE_DISABLED')

    const noYape = mergeStoreSettings({
      payments: { ...DEFAULT_STORE_SETTINGS.payments, enable_yape: false }
    })
    const r2 = validateCheckoutAgainstSettings(baseDto, noYape, 5000, 0)
    expect(r2.ok).toBe(false)
    if (!r2.ok) expect(r2.error.code).toBe('PAYMENT_METHOD_DISABLED')
  })

  it('aplica tope de efectivo, monto mínimo y voucher obligatorio', () => {
    const cashLimit = mergeStoreSettings({
      payments: { ...DEFAULT_STORE_SETTINGS.payments, cash_max_order_amount: 40 }
    })
    const rCash = validateCheckoutAgainstSettings({ ...baseDto, payment_method: 'cash' }, cashLimit, 5000, 0)
    expect(rCash.ok).toBe(false)
    if (!rCash.ok) expect(rCash.error.code).toBe('CASH_LIMIT_EXCEEDED')

    const minOrder = mergeStoreSettings({
      commerce: { ...DEFAULT_STORE_SETTINGS.commerce, min_order_amount: 60 }
    })
    const rMin = validateCheckoutAgainstSettings(baseDto, minOrder, 5000, 0)
    expect(rMin.ok).toBe(false)
    if (!rMin.ok) expect(rMin.error.code).toBe('MIN_ORDER_AMOUNT')

    const reqReceipt = mergeStoreSettings({
      payments: { ...DEFAULT_STORE_SETTINGS.payments, require_payment_receipt: true }
    })
    const rReceipt = validateCheckoutAgainstSettings(baseDto, reqReceipt, 5000, 0)
    expect(rReceipt.ok).toBe(false)
    if (!rReceipt.ok) expect(rReceipt.error.code).toBe('PAYMENT_RECEIPT_REQUIRED')
  })

  it('bloquea fechas cerradas, días de semana inhabilitados, horario especial apagado y cupo diario lleno', () => {
    // 2026-12-20 es domingo (weekday = 0)
    const blockedSunday = mergeStoreSettings({
      delivery: { ...DEFAULT_STORE_SETTINGS.delivery, disabled_weekdays: [0] }
    })
    const rSun = validateCheckoutAgainstSettings(baseDto, blockedSunday, 5000, 0)
    expect(rSun.ok).toBe(false)
    if (!rSun.ok) expect(rSun.error.code).toBe('DELIVERY_DATE_BLOCKED')

    const blockedDate = mergeStoreSettings({
      delivery: { ...DEFAULT_STORE_SETTINGS.delivery, blocked_dates: ['2026-12-20'] }
    })
    const rDate = validateCheckoutAgainstSettings(baseDto, blockedDate, 5000, 0)
    expect(rDate.ok).toBe(false)
    if (!rDate.ok) expect(rDate.error.code).toBe('DELIVERY_DATE_BLOCKED')

    const noCustom = mergeStoreSettings({
      delivery: { ...DEFAULT_STORE_SETTINGS.delivery, allow_custom_schedule: false }
    })
    const rCustom = validateCheckoutAgainstSettings({ ...baseDto, is_custom_schedule: true }, noCustom, 5000, 0)
    expect(rCustom.ok).toBe(false)
    if (!rCustom.ok) expect(rCustom.error.code).toBe('CUSTOM_SCHEDULE_DISABLED')

    const capped = mergeStoreSettings({
      delivery: { ...DEFAULT_STORE_SETTINGS.delivery, max_daily_orders: 10 }
    })
    const rCap = validateCheckoutAgainstSettings(baseDto, capped, 5000, 10)
    expect(rCap.ok).toBe(false)
    if (!rCap.ok) {
      expect(rCap.error.statusCode).toBe(409)
      expect(rCap.error.code).toBe('DAILY_CAPACITY_REACHED')
    }
  })
})

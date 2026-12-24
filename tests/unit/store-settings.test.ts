import { describe, it, expect } from 'vitest'
import {
  DEFAULT_STORE_SETTINGS,
  mergeStoreSettings,
  toPublicStoreSettings,
  calculateShippingFeeCents
} from '../../app/types/settings'
import { StoreSettingsUpdateSchema } from '../../server/utils/schemas/settings'

describe('Store Settings — Contratos, Proyección Pública y Validación Zod', () => {
  it('mezcla configuraciones parciales manteniendo todos los defaults seguros', () => {
    const merged = mergeStoreSettings({
      store: { is_store_open: false },
      payments: { enable_cash: false }
    })

    expect(merged.store.is_store_open).toBe(false)
    expect(merged.store.whatsapp_number).toBe(DEFAULT_STORE_SETTINGS.store.whatsapp_number)
    expect(merged.payments.enable_cash).toBe(false)
    expect(merged.payments.enable_yape).toBe(true)
    expect(merged.delivery.slots.morning.enabled).toBe(true)
  })

  it('proyección pública excluye datos internos del ERP (correo admin, márgenes, CIF y KDS)', () => {
    const full = mergeStoreSettings({
      operations: {
        ...DEFAULT_STORE_SETTINGS.operations,
        admin_notification_email: 'secreto@dulcefe.pe',
        kds_urgent_minutes: 90,
        loyalty_enabled: true,
        loyalty_points_per_sol: 2
      },
      commerce: {
        ...DEFAULT_STORE_SETTINGS.commerce,
        target_profit_margin_percent: 45,
        default_labor_cost: 12
      }
    })

    const pub = toPublicStoreSettings(full) as unknown as Record<string, Record<string, unknown>>
    expect(pub.operations).toBeUndefined()
    expect(pub.commerce.target_profit_margin_percent).toBeUndefined()
    expect(pub.commerce.default_labor_cost).toBeUndefined()
    expect(pub.loyalty).toEqual({ loyalty_enabled: true, loyalty_points_per_sol: 2 })
  })

  it('calcula correctamente el costo de envío en las 3 modalidades (coordinate, flat, free_threshold)', () => {
    expect(
      calculateShippingFeeCents(
        { shipping_fee_mode: 'coordinate', flat_shipping_fee: 12, free_shipping_min_amount: 100 },
        5000,
        'direct',
        'delivery'
      )
    ).toBe(0)

    expect(
      calculateShippingFeeCents(
        { shipping_fee_mode: 'flat', flat_shipping_fee: 12.5, free_shipping_min_amount: 100 },
        5000,
        'direct',
        'delivery'
      )
    ).toBe(1250)

    expect(
      calculateShippingFeeCents(
        { shipping_fee_mode: 'flat', flat_shipping_fee: 12.5, free_shipping_min_amount: 100 },
        5000,
        'direct',
        'meeting_point'
      )
    ).toBe(0)

    expect(
      calculateShippingFeeCents(
        { shipping_fee_mode: 'free_threshold', flat_shipping_fee: 10, free_shipping_min_amount: 100 },
        8000,
        'direct',
        'delivery'
      )
    ).toBe(1000)

    expect(
      calculateShippingFeeCents(
        { shipping_fee_mode: 'free_threshold', flat_shipping_fee: 10, free_shipping_min_amount: 100 },
        10000,
        'direct',
        'delivery'
      )
    ).toBe(0)
  })

  it('valida con Zod el payload completo por defecto y rechaza configuraciones inválidas', () => {
    expect(StoreSettingsUpdateSchema.safeParse(DEFAULT_STORE_SETTINGS).success).toBe(true)

    const noPayments = mergeStoreSettings({
      payments: {
        ...DEFAULT_STORE_SETTINGS.payments,
        enable_cash: false,
        enable_yape: false,
        enable_plin: false,
        enable_card: false
      }
    })
    expect(StoreSettingsUpdateSchema.safeParse(noPayments).success).toBe(false)

    const noModes = mergeStoreSettings({
      delivery: {
        ...DEFAULT_STORE_SETTINGS.delivery,
        enable_delivery: false,
        enable_meeting_point: false,
        enable_whatsapp_chat: false
      }
    })
    expect(StoreSettingsUpdateSchema.safeParse(noModes).success).toBe(false)

    const invalidKds = mergeStoreSettings({
      operations: {
        ...DEFAULT_STORE_SETTINGS.operations,
        kds_urgent_minutes: 240,
        kds_warning_minutes: 120
      }
    })
    expect(StoreSettingsUpdateSchema.safeParse(invalidKds).success).toBe(false)

    const invalidSlotRange = mergeStoreSettings({
      delivery: {
        ...DEFAULT_STORE_SETTINGS.delivery,
        slots: {
          ...DEFAULT_STORE_SETTINGS.delivery.slots,
          morning: { ...DEFAULT_STORE_SETTINGS.delivery.slots.morning, time_range: '3546345737' }
        }
      }
    })
    expect(StoreSettingsUpdateSchema.safeParse(invalidSlotRange).success).toBe(false)

    const invalidYapePhone = mergeStoreSettings({
      payments: {
        ...DEFAULT_STORE_SETTINGS.payments,
        yape_phone: 'abc123'
      }
    })
    expect(StoreSettingsUpdateSchema.safeParse(invalidYapePhone).success).toBe(false)
  })

  it('preserva y valida login_gallery_urls en proyección pública y Zod', () => {
    const validGallery = mergeStoreSettings({
      store: {
        ...DEFAULT_STORE_SETTINGS.store,
        login_gallery_urls: [
          'https://example.com/storage/v1/object/public/product_images/login/a.jpg',
          'https://example.com/storage/v1/object/public/product_images/login/b.jpg'
        ]
      }
    })

    expect(StoreSettingsUpdateSchema.safeParse(validGallery).success).toBe(true)
    const pub = toPublicStoreSettings(validGallery)
    expect(pub.store.login_gallery_urls).toHaveLength(2)

    const invalidGallery = mergeStoreSettings({
      store: {
        ...DEFAULT_STORE_SETTINGS.store,
        login_gallery_urls: ['javascript:alert(1)']
      }
    })
    expect(StoreSettingsUpdateSchema.safeParse(invalidGallery).success).toBe(false)
  })
})

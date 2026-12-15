import type { CheckoutBodyDTO } from './schemas/checkout'
import type { StoreSettings } from '../../app/types/settings'
import { calculateShippingFeeCents } from '../../app/types/settings'
import { solesToCents } from './money'

export interface CheckoutSettingsViolation {
  statusCode: 409 | 422
  code:
    | 'STORE_CLOSED'
    | 'CHANNEL_DISABLED'
    | 'DELIVERY_MODE_DISABLED'
    | 'PHONE_REQUIRED'
    | 'INVALID_MEETING_POINT'
    | 'PAYMENT_METHOD_DISABLED'
    | 'CASH_LIMIT_EXCEEDED'
    | 'PAYMENT_RECEIPT_REQUIRED'
    | 'PAYMENT_REFERENCE_REQUIRED'
    | 'MIN_ORDER_AMOUNT'
    | 'QUANTITY_LIMIT_EXCEEDED'
    | 'CUSTOM_SCHEDULE_DISABLED'
    | 'DELIVERY_SLOT_DISABLED'
    | 'DELIVERY_DATE_BLOCKED'
    | 'DAILY_CAPACITY_REACHED'
  message: string
}

export type CheckoutSettingsGuardResult =
  | { ok: true; shippingFeeCents: number }
  | { ok: false; error: CheckoutSettingsViolation }

/**
 * Valida en servidor que un pedido de checkout cumpla todas las reglas activas de store_settings.
 */
export function validateCheckoutAgainstSettings(
  dto: CheckoutBodyDTO,
  settings: StoreSettings,
  subtotalCents: number,
  dailyOrdersCount: number = 0
): CheckoutSettingsGuardResult {
  // 1. Tienda abierta / pausada
  if (!settings.store.is_store_open) {
    return {
      ok: false,
      error: {
        statusCode: 409,
        code: 'STORE_CLOSED',
        message:
          settings.store.store_closed_message ||
          'Por el momento hemos pausado la recepción de pedidos web.'
      }
    }
  }

  // 2. Canal y modalidad de entrega
  const deliveryMode = dto.delivery_mode || 'delivery'
  if (dto.channel === 'whatsapp_chat') {
    if (!settings.delivery.enable_whatsapp_chat) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'CHANNEL_DISABLED',
          message: 'La modalidad de pedido por chat de WhatsApp se encuentra deshabilitada temporalmente.'
        }
      }
    }
    if (settings.delivery.require_phone_in_chat_mode && (!dto.customer_phone || !dto.customer_phone.trim())) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'PHONE_REQUIRED',
          message: 'El número de teléfono es obligatorio para registrar tu pedido.'
        }
      }
    }
  } else {
    if (deliveryMode === 'delivery' && !settings.delivery.enable_delivery) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'DELIVERY_MODE_DISABLED',
          message: 'El envío a domicilio no se encuentra disponible en este momento.'
        }
      }
    }
    if (deliveryMode === 'meeting_point' && !settings.delivery.enable_meeting_point) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'DELIVERY_MODE_DISABLED',
          message: 'La entrega en punto de encuentro no se encuentra disponible en este momento.'
        }
      }
    }

    if (
      deliveryMode === 'meeting_point' &&
      !settings.delivery.allow_custom_meeting_point &&
      settings.delivery.allowed_meeting_points.length > 0
    ) {
      const chosen = (dto.meeting_point_details || dto.address || '').trim().toLowerCase()
      const allowed = settings.delivery.allowed_meeting_points.some(
        (pt) => pt.trim().toLowerCase() === chosen
      )
      if (!allowed) {
        return {
          ok: false,
          error: {
            statusCode: 422,
            code: 'INVALID_MEETING_POINT',
            message: 'Selecciona uno de los puntos de encuentro habilitados.'
          }
        }
      }
    }
  }

  // 3. Límites comerciales de líneas, cantidades y monto mínimo
  if (dto.items.length > settings.commerce.max_items_per_order) {
    return {
      ok: false,
      error: {
        statusCode: 422,
        code: 'QUANTITY_LIMIT_EXCEEDED',
        message: `El pedido supera el máximo de ${settings.commerce.max_items_per_order} productos distintos.`
      }
    }
  }

  for (const item of dto.items) {
    if (item.quantity > settings.commerce.max_quantity_per_item) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'QUANTITY_LIMIT_EXCEEDED',
          message: `La cantidad máxima permitida por producto en web es de ${settings.commerce.max_quantity_per_item} unidades.`
        }
      }
    }
  }

  if (settings.commerce.min_order_amount > 0) {
    const minCents = solesToCents(settings.commerce.min_order_amount)
    if (subtotalCents < minCents) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'MIN_ORDER_AMOUNT',
          message: `El monto mínimo de pedido es S/ ${Number(settings.commerce.min_order_amount).toFixed(2)}.`
        }
      }
    }
  }

  // 4. Costo de envío oficial
  const shippingFeeCents = calculateShippingFeeCents(
    settings.delivery,
    subtotalCents,
    dto.channel,
    deliveryMode
  )
  const grandTotalCents = subtotalCents + shippingFeeCents

  // 5. Método de pago y restricciones en modo directo
  if (dto.channel === 'direct') {
    const method = dto.payment_method || 'cash'
    const methodEnabledMap: Record<string, boolean> = {
      cash: settings.payments.enable_cash,
      yape: settings.payments.enable_yape,
      plin: settings.payments.enable_plin,
      card: settings.payments.enable_card
    }

    if (!methodEnabledMap[method]) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'PAYMENT_METHOD_DISABLED',
          message: 'El método de pago seleccionado no está habilitado actualmente.'
        }
      }
    }

    if (method === 'cash' && settings.payments.cash_max_order_amount > 0) {
      const maxCashCents = solesToCents(settings.payments.cash_max_order_amount)
      if (grandTotalCents > maxCashCents) {
        return {
          ok: false,
          error: {
            statusCode: 422,
            code: 'CASH_LIMIT_EXCEEDED',
            message: `El pago en efectivo solo está habilitado hasta S/ ${Number(settings.payments.cash_max_order_amount).toFixed(2)}. Elige Yape o Plin.`
          }
        }
      }
    }

    if (method === 'yape' || method === 'plin') {
      if (settings.payments.require_payment_receipt && (!dto.payment_receipt_url || !dto.payment_receipt_url.trim())) {
        return {
          ok: false,
          error: {
            statusCode: 422,
            code: 'PAYMENT_RECEIPT_REQUIRED',
            message: 'Debes adjuntar la captura del comprobante de pago para confirmar tu pedido.'
          }
        }
      }
      if (settings.payments.require_payment_reference && (!dto.payment_reference || !dto.payment_reference.trim())) {
        return {
          ok: false,
          error: {
            statusCode: 422,
            code: 'PAYMENT_REFERENCE_REQUIRED',
            message: 'Ingresa el número de operación de tu pago para continuar.'
          }
        }
      }
    }

    // 6. Horario especial, franjas y fechas bloqueadas
    if (dto.is_custom_schedule && !settings.delivery.allow_custom_schedule) {
      return {
        ok: false,
        error: {
          statusCode: 422,
          code: 'CUSTOM_SCHEDULE_DISABLED',
          message: 'Las entregas con horario especial o anticipado están deshabilitadas temporalmente.'
        }
      }
    }

    if (!dto.is_custom_schedule && dto.delivery_slot) {
      const slotCfg = settings.delivery.slots[dto.delivery_slot]
      if (slotCfg && !slotCfg.enabled) {
        return {
          ok: false,
          error: {
            statusCode: 422,
            code: 'DELIVERY_SLOT_DISABLED',
            message: 'La franja horaria seleccionada no se encuentra habilitada.'
          }
        }
      }
    }

    if (dto.delivery_date) {
      if (settings.delivery.blocked_dates.includes(dto.delivery_date)) {
        return {
          ok: false,
          error: {
            statusCode: 422,
            code: 'DELIVERY_DATE_BLOCKED',
            message: 'La fecha seleccionada no cuenta con despacho disponible. Elige otra fecha.'
          }
        }
      }

      const [y, m, d] = dto.delivery_date.split('-').map(Number)
      if (y && m && d) {
        const dateUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
        const weekday = dateUtc.getUTCDay()
        if (settings.delivery.disabled_weekdays.includes(weekday)) {
          return {
            ok: false,
            error: {
              statusCode: 422,
              code: 'DELIVERY_DATE_BLOCKED',
              message: 'No realizamos entregas en el día de la semana seleccionado.'
            }
          }
        }
      }

      if (settings.delivery.max_daily_orders > 0 && dailyOrdersCount >= settings.delivery.max_daily_orders) {
        return {
          ok: false,
          error: {
            statusCode: 409,
            code: 'DAILY_CAPACITY_REACHED',
            message: 'La fecha seleccionada ya alcanzó el cupo máximo de pedidos del taller. Por favor elige otro día.'
          }
        }
      }
    }
  }

  return { ok: true, shippingFeeCents }
}

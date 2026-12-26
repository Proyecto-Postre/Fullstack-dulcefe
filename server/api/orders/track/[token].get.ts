import { defineEventHandler, getRouterParam, createError } from 'h3'
import { isValidTrackingTokenFormat } from '../../../utils/crypto'
import type { PublicOrderTrackingDTO, PublicTrackingItem, PublicTimelineStep } from '~/types/tracking'

export type { PublicOrderTrackingDTO, PublicTrackingItem, PublicTimelineStep }

export default defineEventHandler(async (event): Promise<PublicOrderTrackingDTO> => {
  const token = getRouterParam(event, 'token')

  // 1. Validar formato estricto del token HMAC-SHA256 (64 hex lowercase)
  if (!token || !isValidTrackingTokenFormat(token)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'INVALID_TRACKING_TOKEN',
      data: {
        error: {
          code: 'INVALID_TRACKING_TOKEN',
          message: 'El token de seguimiento proporcionado tiene un formato inválido.'
        }
      }
    })
  }

  const supabase = await getAdminSupabaseClient(event)

  // 2. Consultar la orden por token único usando Service Role
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('id, status, customer_name, delivery_date, delivery_time, created_at, tracking_token, address, notes, total_amount, payment_method, payment_status, payment_reference, payment_receipt_url')
    .eq('tracking_token', token)
    .maybeSingle()

  if (orderError || !order) {
    throw createError({
      statusCode: 404,
      statusMessage: 'ORDER_NOT_FOUND',
      data: {
        error: {
          code: 'ORDER_NOT_FOUND',
          message: 'No se encontró ningún pedido asociado al enlace proporcionado.'
        }
      }
    })
  }

  // 3. Consultar los ítems de la orden y sus nombres de producto
  const { data: itemsData, error: itemsError } = await supabase
    .from('order_items')
    .select('quantity, price_at_time, products(name, image_url)')
    .eq('order_id', order.id)

  if (itemsError) {
    throw createError({
      statusCode: 500,
      statusMessage: 'INTERNAL_ERROR',
      data: {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Error al consultar los ítems del pedido.'
        }
      }
    })
  }

  const items: PublicTrackingItem[] = (itemsData || []).map((it) => {
    // Type-safe mapping without 'any'
    const prod = it.products as { name?: string; image_url?: string | null } | null
    return {
      name: prod?.name || 'Producto artesanal',
      quantity: it.quantity,
      price_at_time: Number(it.price_at_time) || 0,
      image_url: prod?.image_url || null
    }
  })

  // 4. Sanitización de datos personales (Ley 29733 de Protección de Datos Personales)
  // Extrae únicamente el primer nombre para saludo personalizado, protegiendo apellidos, teléfono y dirección
  const fullName = order.customer_name ? order.customer_name.trim() : 'Cliente'
  const firstName = fullName.split(/\s+/)[0] || 'Cliente'

  // 5. Construcción de la línea de tiempo operativa
  const currentStatus = order.status || 'pending'
  const isCancelled = currentStatus === 'cancelled'
  const isCompletedOrDelivered = currentStatus === 'completed' || currentStatus === 'delivered'
  const isWhatsAppCoordination = !order.address || (order.notes ? order.notes.toLowerCase().includes('whatsapp') : false)

  const timeline: PublicTimelineStep[] = [
    {
      status: 'pending',
      label: isWhatsAppCoordination ? 'Solicitud Recibida' : 'Pedido Registrado',
      description: isWhatsAppCoordination
        ? 'Tu solicitud fue recibida. Estamos coordinando la confirmación y detalles de tu pedido por WhatsApp.'
        : 'Tu orden fue recibida y registrada por nuestro taller para su preparación.',
      completed: true,
      current: currentStatus === 'pending',
      icon: isWhatsAppCoordination ? 'lucide:message-square' : 'lucide:clipboard-check'
    },
    {
      status: 'processing',
      label: 'En Taller / Horneado',
      description: 'Nuestro equipo está elaborando y preparando tus postres con dedicación artesanal.',
      completed: ['processing', 'ready', 'completed', 'delivered'].includes(currentStatus),
      current: currentStatus === 'processing',
      icon: 'lucide:chef-hat'
    },
    {
      status: 'ready',
      label: 'Listo para Entrega',
      description: 'Tus postres están listos, empacados con cuidado y preparados para despacho o entrega acordada.',
      completed: ['ready', 'completed', 'delivered'].includes(currentStatus),
      current: currentStatus === 'ready',
      icon: 'lucide:package-check'
    },
    {
      status: 'delivered',
      label: 'Entregado',
      description: '¡El pedido fue entregado! Disfruta tus postres Dulce Fe.',
      completed: isCompletedOrDelivered,
      current: isCompletedOrDelivered,
      icon: 'lucide:heart-handshake'
    }
  ]

  return {
    short_id: `#${order.id.slice(0, 8)}`,
    status: currentStatus,
    customer_first_name: firstName,
    channel: isWhatsAppCoordination ? 'whatsapp_chat' : 'direct',
    delivery_date: order.delivery_date,
    delivery_time: order.delivery_time,
    address: order.address || null,
    total_amount: Number(order.total_amount) || 0,
    created_at: order.created_at,
    items,
    timeline,
    is_cancelled: isCancelled,
    payment_method: order.payment_method || 'cash',
    payment_status: order.payment_status || 'pending',
    payment_reference: order.payment_reference || null,
    payment_receipt_url: order.payment_receipt_url || null
  }
})

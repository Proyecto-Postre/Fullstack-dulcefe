import type { H3Event } from 'h3'
import { createError, getHeader, getRequestIP, setResponseHeader } from 'h3'
import { serverSupabaseUser } from '#supabase/server'
import { getAdminSupabaseClient } from '../utils/server-supabase'
import { validateCheckoutProducts } from '../utils/checkout-product-guard'
import { evaluateInventoryDeduction, type InventoryShortageWarning } from '../utils/inventory-deduction'
import crypto from 'node:crypto'
import type { Database } from '~/types/database.types'
import type { CheckoutBodyDTO } from '../utils/schemas/checkout'
import type { AdminCreateOrderInput } from '../utils/schemas/admin-order'
import { solesToCents, centsToSoles, calculateLoyaltyPoints } from '../utils/money'
import { requireAdmin } from '../utils/require-admin'
import { generateOrderTrackingToken } from '../utils/crypto'
import { InventoryService } from './inventory.service'
import { WebhookService } from './webhook.service'
import { EmailNotificationService } from './email-notification.service'
import { notifyOrderUpdated } from '../utils/order-events'
import { getCanonicalSiteUrl } from '../utils/environment'
import { validateCheckoutAgainstSettings } from '../utils/checkout-settings-guard'
import { SettingsService } from './settings.service'
import type { OrderCostSnapshot, CostSnapshotItem, CostSnapshotIngredient } from '~/types/cost-snapshot'

export interface OrderResponseItem {
  product_id: number
  name: string
  quantity: number
  price_at_time: string
}

export interface CheckoutResponseOrder {
  id: string
  status: string
  profile_id: string | null
  customer_name: string
  customer_phone: string | null
  address: string | null
  total_amount: string
  delivery_date: string | null
  delivery_time: string | null
  notes: string | null
  payment_method?: string | null
  payment_reference?: string | null
  payment_receipt_url?: string | null
  payment_status?: string | null
  items: OrderResponseItem[]
  tracking_token?: string | null
  tracking_url?: string | null
}

export interface CheckoutResult {
  request_id: string
  order: CheckoutResponseOrder
}

/**
 * Servicio transaccional de órdenes de Dulce Fe.
 * Ejecuta con credenciales privilegiadas (Service Role) en el servidor Nitro.
 */
export class OrderService {
  /**
   * Crea un pedido público de checkout asegurando idempotencia, rate limit y precios del servidor.
   */
  static async createOrderFromCheckout(
    event: H3Event,
    dto: CheckoutBodyDTO,
    idempotencyKey: string,
    requestId: string
  ): Promise<CheckoutResult> {
    const supabase = await getAdminSupabaseClient(event)

    // 1. Detección de sesión y vinculación inteligente de perfil
    let user = null
    try {
      const userPromise = serverSupabaseUser(event)
      const timeoutPromise = new Promise<null>((_, reject) =>
        setTimeout(() => reject(new Error('Auth detection timeout')), 2500)
      )
      user = await Promise.race([userPromise, timeoutPromise])
    } catch {
      user = null
    }

    let resolvedUserId: string | null = null
    if (user) {
      resolvedUserId = (user as unknown as { id?: string; sub?: string }).id || (user as unknown as { sub?: string }).sub || null
    }

    // Fallback 1: cabecera Authorization (Bearer <token>) si el cliente envía token JWT
    if (!resolvedUserId) {
      try {
        const authHeader = getHeader(event, 'authorization')
        if (authHeader && authHeader.startsWith('Bearer ')) {
          const token = authHeader.slice(7).trim()
          if (token) {
            const { data: tokenData } = await supabase.auth.getUser(token)
            if (tokenData?.user) {
              user = tokenData.user
              resolvedUserId = tokenData.user.id
            }
          }
        }
      } catch {
        // Silencioso
      }
    }

    // Fallback 2: vinculación inteligente por teléfono si el usuario compra como invitado en móvil/web
    if (!resolvedUserId && dto.customer_phone) {
      try {
        const cleanDigits = dto.customer_phone.replace(/\D/g, '')
        const phone9 = (cleanDigits.startsWith('51') && cleanDigits.length === 11) ? cleanDigits.slice(2) : cleanDigits
        if (phone9 && phone9.length === 9) {
          const { data: matchedProfile } = await supabase
            .from('profiles')
            .select('id')
            .or(`phone.eq.${phone9},phone.eq.+51${phone9}`)
            .maybeSingle()

          if (matchedProfile?.id) {
            resolvedUserId = matchedProfile.id
          }
        }
      } catch {
        // Silencioso
      }
    }

    const principalScope = resolvedUserId ? `user:${resolvedUserId}` : 'guest'

    // 2. Rate Limit por IP (10 peticiones / 15 min)
    const clientIp = getRequestIP(event, { xForwardedFor: true }) || '0.0.0.0'
    const now = new Date()
    const windowStart = new Date(Math.floor(now.getTime() / (15 * 60 * 1000)) * (15 * 60 * 1000)).toISOString()

    try {
      const { data: rateRow, error: rateError } = await supabase
        .from('checkout_rate_windows')
        .select('hit_count')
        .eq('ip', clientIp)
        .eq('window_start', windowStart)
        .maybeSingle()

      if (!rateError && rateRow && rateRow.hit_count >= 10) {
        throw createError({
          statusCode: 429,
          statusMessage: 'RATE_LIMITED',
          data: {
            error: {
              code: 'RATE_LIMITED',
              message: 'Límite de solicitudes de checkout excedido. Intenta más tarde.',
              request_id: requestId
            }
          }
        })
      }

      // Incrementar o insertar ventana de rate limit
      if (rateRow) {
        await supabase
          .from('checkout_rate_windows')
          .update({ hit_count: rateRow.hit_count + 1 })
          .eq('ip', clientIp)
          .eq('window_start', windowStart)
      } else {
        await supabase
          .from('checkout_rate_windows')
          .insert({ ip: clientIp, window_start: windowStart, hit_count: 1 })
      }
    } catch (err: unknown) {
      if ((err as { statusCode?: number })?.statusCode === 429) throw err
      // Si la tabla no está creada aún o falla la lectura de rate limit, continuamos de forma segura
    }

    // 3. Generar hash determinista del cuerpo validado
    const canonicalBody = JSON.stringify({
      channel: dto.channel,
      customer_name: dto.customer_name,
      customer_phone: dto.customer_phone || null,
      address: dto.address || null,
      delivery_date: dto.delivery_date || null,
      delivery_time: dto.delivery_time || null,
      items: [...dto.items].sort((a, b) => a.product_id - b.product_id)
    })
    const requestHash = crypto.createHash('sha256').update(canonicalBody).digest('hex')

    // 4. Reclamo de Idempotencia
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()
    const { data: existingKey } = await supabase
      .from('checkout_idempotency_keys')
      .select('*')
      .eq('operation', 'checkout.create')
      .eq('principal_scope', principalScope)
      .eq('key', idempotencyKey)
      .maybeSingle()

    if (existingKey) {
      const row = existingKey
      if (row.request_hash !== requestHash) {
        throw createError({
          statusCode: 409,
          statusMessage: 'IDEMPOTENCY_KEY_REUSED',
          data: {
            error: {
              code: 'IDEMPOTENCY_KEY_REUSED',
              message: 'La llave de idempotencia ya fue utilizada con un contenido diferente.',
              request_id: requestId
            }
          }
        })
      }

      if (row.lifecycle === 'processing') {
        setResponseHeader(event, 'Retry-After', 2)
        throw createError({
          statusCode: 409,
          statusMessage: 'IDEMPOTENCY_IN_PROGRESS',
          data: {
            error: {
              code: 'IDEMPOTENCY_IN_PROGRESS',
              message: 'La orden se encuentra en proceso de creación. Reintente en unos segundos.',
              request_id: requestId
            }
          }
        })
      }

      if (row.lifecycle === 'completed' && row.response_payload) {
        return {
          request_id: requestId,
          order: row.response_payload as unknown as CheckoutResponseOrder
        }
      }
    }

    // Registrar reclamo de la llave en estado 'processing'
    try {
      await supabase
        .from('checkout_idempotency_keys')
        .insert({
          operation: 'checkout.create',
          principal_scope: principalScope,
          key: idempotencyKey,
          request_hash: requestHash,
          lifecycle: 'processing',
          status_code: 201,
          expires_at: expiresAt
        })
    } catch {
      // Conflicto de inserción simultánea concurrente
      setResponseHeader(event, 'Retry-After', 2)
      throw createError({
        statusCode: 409,
        statusMessage: 'IDEMPOTENCY_IN_PROGRESS',
        data: {
          error: {
            code: 'IDEMPOTENCY_IN_PROGRESS',
            message: 'Operación concurrente detectada en curso.',
            request_id: requestId
          }
        }
      })
    }

    // 5. Resolver productos oficiales desde la base de datos (protegido para liberar la llave de idempotencia ante cualquier error)
    try {
      const productIds = dto.items.map(item => item.product_id)
      const { data: dbProducts, error: prodError } = await supabase
        .from('products')
        .select('id, name, price, is_available, is_visible')
        .in('id', productIds)

      if (prodError) {
        throw createError({
          statusCode: 422,
          statusMessage: 'PRODUCT_NOT_FOUND',
          data: {
            error: {
              code: 'PRODUCT_NOT_FOUND',
              message: 'Uno o más productos no fueron encontrados.',
              request_id: requestId
            }
          }
        })
      }

      const validation = validateCheckoutProducts(dbProducts, productIds)
      if (!validation.ok) {
        throw createError({
          statusCode: 422,
          statusMessage: validation.error.code,
          data: {
            error: {
              code: validation.error.code,
              message: validation.error.message,
              request_id: requestId
            }
          }
        })
      }

      const { productMap } = validation

      // 5.1 Reglas comerciales configurables (tienda, modalidad, pagos, límites, calendario)
      const storeSettings = await SettingsService.getFullSettingsServer(event)
      let preSubtotalCents = 0
      for (const item of dto.items) {
        const p = productMap.get(item.product_id)
        if (p) preSubtotalCents += solesToCents(p.price) * item.quantity
      }

      let dailyOrdersCount = 0
      if (dto.delivery_date && storeSettings.delivery.max_daily_orders > 0) {
        const { count } = await supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('delivery_date', dto.delivery_date)
          .neq('status', 'cancelled')
        dailyOrdersCount = count || 0
      }

      const settingsCheck = validateCheckoutAgainstSettings(dto, storeSettings, preSubtotalCents, dailyOrdersCount)
      if (!settingsCheck.ok) {
        throw createError({
          statusCode: settingsCheck.error.statusCode,
          statusMessage: settingsCheck.error.code,
          data: {
            error: {
              code: settingsCheck.error.code,
              message: settingsCheck.error.message,
              request_id: requestId
            }
          }
        })
      }
      const shippingFeeCents = settingsCheck.shippingFeeCents

      if (storeSettings.commerce.auto_disable_without_materials) {
        const { BatchRecipeService } = await import('./batch-recipe.service')
        const capacity = await BatchRecipeService.computeCatalogCapacityInternal(event)
        for (const item of dto.items) {
          const cap = capacity.data[item.product_id]
          if (cap && cap.status === 'out_of_materials') {
            const pName = productMap.get(item.product_id)?.name || `#${item.product_id}`
            throw createError({
              statusCode: 422,
              statusMessage: 'PRODUCT_UNAVAILABLE',
              data: {
                error: {
                  code: 'PRODUCT_UNAVAILABLE',
                  message: `El producto "${pName}" no está disponible por falta de insumos.`,
                  request_id: requestId
                }
              }
            })
          }
        }
      }
      // 6. Aritmética monetaria exacta en céntimos (cero flotantes)
      let orderTotalCents = 0
      const orderItemsToInsert: {
        product_id: number
        quantity: number
        price_at_time: number
        name: string
        priceString: string
      }[] = []

      for (const item of dto.items) {
        const dbProduct = productMap.get(item.product_id)
        if (!dbProduct) {
          throw createError({
            statusCode: 422,
            statusMessage: 'PRODUCT_NOT_FOUND',
            data: {
              error: {
                code: 'PRODUCT_NOT_FOUND',
                message: `El producto con ID ${item.product_id} no existe.`,
                request_id: requestId
              }
            }
          })
        }

        const unitPriceCents = solesToCents(dbProduct.price)
        const lineTotalCents = unitPriceCents * item.quantity
        orderTotalCents += lineTotalCents

        orderItemsToInsert.push({
          product_id: dbProduct.id,
          quantity: item.quantity,
          price_at_time: parseFloat(centsToSoles(unitPriceCents)),
          name: dbProduct.name,
          priceString: centsToSoles(unitPriceCents)
        })
      }

      orderTotalCents += shippingFeeCents
      const totalAmountString = centsToSoles(orderTotalCents)
      const trackingToken = generateOrderTrackingToken(crypto.randomUUID(), now.toISOString())

      // Resolver direccion efectiva en caso de punto de encuentro
      const isMeetingPoint = dto.delivery_mode === 'meeting_point'
      const effectiveAddress = isMeetingPoint
        ? (dto.meeting_point_details ? `Punto de encuentro: ${dto.meeting_point_details}` : (dto.address || 'Punto de encuentro acordado'))
        : (dto.address || null)

      // Resolver horario efectivo: si viene delivery_slot y delivery_time vacio, asignar descripcion amigable
      let effectiveDeliveryTime = dto.delivery_time || null
      if (!effectiveDeliveryTime && dto.delivery_slot) {
        effectiveDeliveryTime = storeSettings.delivery.slots[dto.delivery_slot]?.time_range || null
      }

      const shippingNote = shippingFeeCents > 0 ? `Costo de envío incluido: S/ ${centsToSoles(shippingFeeCents)}` : null
      const effectiveNotes = [dto.notes || null, shippingNote].filter(Boolean).join(' | ') || null

      // 7. Inserción de orden y detalle
      const { data: createdOrder, error: orderInsertError } = await supabase
        .from('orders')
        .insert({
          profile_id: resolvedUserId,
          customer_name: dto.customer_name,
          customer_phone: dto.customer_phone || null,
          delivery_mode: dto.delivery_mode || 'delivery',
          meeting_point_details: dto.meeting_point_details || null,
          delivery_slot: dto.delivery_slot || null,
          address: effectiveAddress,
          total_amount: parseFloat(totalAmountString),
          status: 'pending',
          delivery_date: dto.delivery_date || null,
          delivery_time: effectiveDeliveryTime,
          notes: effectiveNotes,
          tracking_token: trackingToken,
          payment_method: dto.payment_method || 'cash',
          payment_reference: dto.payment_reference || null,
          payment_receipt_url: dto.payment_receipt_url || null,
          payment_status: 'pending'
        })
        .select()
        .single()

      if (orderInsertError || !createdOrder) {
        throw orderInsertError || new Error('No se pudo crear la cabecera de la orden')
      }

      const itemsPayload = orderItemsToInsert.map(it => ({
        order_id: createdOrder.id,
        product_id: it.product_id,
        quantity: it.quantity,
        price_at_time: it.price_at_time
      }))

      const { error: itemsInsertError } = await supabase
        .from('order_items')
        .insert(itemsPayload)

      if (itemsInsertError) {
        // En caso de fallo, intentamos limpiar la orden huérfana
        await supabase.from('orders').delete().eq('id', createdOrder.id)
        throw itemsInsertError
      }

      // Si el cliente tiene un perfil resuelto y envió teléfono, actualizar el perfil si no tenía teléfono
      if (resolvedUserId && dto.customer_phone) {
        const cleanDigits = dto.customer_phone.replace(/\D/g, '')
        const phone9 = (cleanDigits.startsWith('51') && cleanDigits.length === 11) ? cleanDigits.slice(2) : cleanDigits
        if (phone9 && phone9.length === 9) {
          await supabase
            .from('profiles')
            .update({ phone: phone9 })
            .eq('id', resolvedUserId)
            .is('phone', null)
        }
      }

      const responseOrder: CheckoutResponseOrder = {
        id: createdOrder.id,
        status: createdOrder.status || 'pending',
        profile_id: createdOrder.profile_id,
        customer_name: createdOrder.customer_name || dto.customer_name,
        customer_phone: createdOrder.customer_phone,
        address: createdOrder.address,
        total_amount: totalAmountString,
        delivery_date: createdOrder.delivery_date,
        delivery_time: createdOrder.delivery_time,
        notes: createdOrder.notes,
        payment_method: createdOrder.payment_method || dto.payment_method || 'cash',
        payment_reference: createdOrder.payment_reference || dto.payment_reference || null,
        payment_receipt_url: createdOrder.payment_receipt_url || dto.payment_receipt_url || null,
        payment_status: createdOrder.payment_status || 'pending',
        items: orderItemsToInsert.map(it => ({
          product_id: it.product_id,
          name: it.name,
          quantity: it.quantity,
          price_at_time: it.priceString
        })),
        tracking_token: trackingToken,
        tracking_url: `/pedido/${trackingToken}`
      }

      // 8. Marcar la llave de idempotencia como completada
      await supabase
        .from('checkout_idempotency_keys')
        .update({
          lifecycle: 'completed',
          order_id: createdOrder.id,
          response_payload: responseOrder as unknown as Database['public']['Tables']['checkout_idempotency_keys']['Update']['response_payload']
        })
        .eq('operation', 'checkout.create')
        .eq('principal_scope', principalScope)
        .eq('key', idempotencyKey)

      // 9. Registrar auditoría sin PII
      await supabase
        .from('audit_events')
        .insert({
          actor_id: user ? user.id : null,
          action: 'checkout.create',
          entity: 'orders',
          entity_id: createdOrder.id,
          result: 'ok',
          request_id: requestId
        })

      // 10. Despachar webhook asíncrono a n8n (ADR-006 / D6)
      const fullTrackingUrl = `${getCanonicalSiteUrl()}/pedido/${trackingToken}`
      if (storeSettings.operations.notify_webhook_enabled) WebhookService.dispatch(
        'order.created',
        {
          order_id: responseOrder.id,
          customer_name: responseOrder.customer_name,
          customer_phone: responseOrder.customer_phone,
          total_amount: responseOrder.total_amount,
          tracking_url: fullTrackingUrl,
          payment_method: dto.payment_method || 'cash',
          payment_status: 'pending'
        },
        requestId
      ).catch(() => {})

      // 11. Despachar notificación de correo al administrador (tolerante a fallos)
      if (storeSettings.operations.notify_email_enabled) EmailNotificationService.sendNewOrderNotification({
        orderId: responseOrder.id,
        trackingToken: trackingToken,
        customerName: responseOrder.customer_name,
        customerPhone: responseOrder.customer_phone,
        deliveryMode: dto.delivery_mode || 'delivery',
        meetingPointDetails: dto.meeting_point_details,
        address: effectiveAddress,
        deliveryDate: responseOrder.delivery_date,
        deliveryTime: responseOrder.delivery_time,
        paymentMethod: responseOrder.payment_method || 'cash',
        paymentReference: responseOrder.payment_reference,
        totalAmount: responseOrder.total_amount,
        notes: responseOrder.notes,
        items: responseOrder.items.map(it => ({
          name: it.name,
          quantity: it.quantity,
          price_at_time: it.price_at_time
        }))
      }, storeSettings.operations.admin_notification_email).catch(() => {})

      return {
        request_id: requestId,
        order: responseOrder
      }
    } catch (dbErr: unknown) {
      // Si falló, eliminar la llave en estado 'processing' para permitir reintento limpio
      await supabase
        .from('checkout_idempotency_keys')
        .delete()
        .eq('operation', 'checkout.create')
        .eq('principal_scope', principalScope)
        .eq('key', idempotencyKey)
        .eq('lifecycle', 'processing')

      // Si es un error HTTP tipado (ej. 422 PRODUCT_NOT_FOUND), relanzarlo directamente
      if (dbErr && typeof dbErr === 'object' && 'statusCode' in dbErr) {
        throw dbErr
      }

      const msg = dbErr instanceof Error
        ? dbErr.message
        : (dbErr && typeof dbErr === 'object' && 'message' in dbErr)
          ? String((dbErr as { message: unknown }).message)
          : 'Error inesperado al persistir orden'
      console.error('[OrderService.createOrderFromCheckout] Error al persistir orden:', dbErr)
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: msg,
            request_id: requestId
          }
        }
      })
    }
  }

  /**
   * Actualiza el estado de una orden aplicando matriz de transiciones permitidas,
   * quiebre de stock al pasar a 'processing' y acumulación de puntos al pasar a 'completed'.
   */
  static async updateOrderStatus(
    event: H3Event,
    orderId: string,
    newStatus: string,
    requestId: string,
    options?: { cancellation_reason?: string; restore_stock?: boolean }
  ) {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    // 1. Consultar orden existente junto a sus ítems
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .maybeSingle()

    if (orderErr || !order) {
      throw createError({
        statusCode: 404,
        statusMessage: 'NOT_FOUND',
        data: {
          error: {
            code: 'NOT_FOUND',
            message: `La orden con ID '${orderId}' no fue encontrada.`,
            request_id: requestId
          }
        }
      })
    }

    const oldStatus = order.status || 'pending'

    // Si el estado es idéntico, es un no-op idempotente
    if (oldStatus === newStatus) {
      return {
        request_id: requestId,
        order_id: orderId,
        from: oldStatus,
        to: newStatus,
        inventory_processed: order.inventory_processed ?? false,
        points_awarded: order.points_awarded ?? false
      }
    }

    // 2. Validar matriz de transiciones (§7.3)
    const allowedTransitions: Record<string, string[]> = {
      pending: ['processing', 'cancelled'],
      processing: ['ready', 'cancelled'],
      ready: ['completed', 'cancelled'],
      completed: [], // terminal
      cancelled: []  // terminal
    }

    const allowedNext = allowedTransitions[oldStatus] || []
    if (!allowedNext.includes(newStatus)) {
      throw createError({
        statusCode: 409,
        statusMessage: 'FORBIDDEN_TRANSITION',
        data: {
          error: {
            code: 'FORBIDDEN_TRANSITION',
            message: `Transición no permitida: no se puede cambiar una orden de '${oldStatus}' a '${newStatus}'.`,
            request_id: requestId
          }
        }
      })
    }

    let inventoryProcessed = order.inventory_processed ?? false
    let pointsAwarded = order.points_awarded ?? false
    let inventoryWarnings: InventoryShortageWarning[] = []

    // 3. Transición a 'processing': Quiebre y descuento de insumos
    if (newStatus === 'processing' && !inventoryProcessed) {
      const orderItems = (order.order_items as Array<{ product_id: number; quantity: number }>) || []

      if (orderItems.length > 0) {
        const productIds = orderItems.map(it => it.product_id)

        // 1. Consultar recetas directas vigentes
        const { data: recipeItems, error: recipeErr } = await supabase
          .from('recipe_items')
          .select('product_id, raw_material_id, quantity_used')
          .in('product_id', productIds)

        if (recipeErr) {
          throw createError({
            statusCode: 500,
            statusMessage: 'INTERNAL_ERROR',
            data: {
              error: {
                code: 'INTERNAL_ERROR',
                message: 'Error al consultar recetas para descontar insumos.',
                request_id: requestId
              }
            }
          })
        }

        // 2. Consultar mapeos de tandas porcionadas vigentes
        const { data: batchMappings } = await supabase
          .from('product_recipe_mappings')
          .select(`
            product_id,
            units_contained,
            recipe_yields (
              yield_units,
              base_recipes (
                base_recipe_items (
                  raw_material_id,
                  quantity_used
                )
              )
            )
          `)
          .in('product_id', productIds)

        // 3. Consultar empaques directos de producto
        const { data: packagingItems } = await supabase
          .from('product_packaging_items')
          .select('product_id, raw_material_id, quantity_used')
          .in('product_id', productIds)

        // Calcular insumos necesarios agrupados (receta directa + tanda porcionada + empaques)
        const neededMap = new Map<number, number>()
        for (const item of orderItems) {
          // A. Recetas directas tradicionales
          const directRecipes = (recipeItems || []).filter(r => r.product_id === item.product_id)
          for (const rec of directRecipes) {
            const qtyPerUnit = Number(rec.quantity_used ?? 0)
            const current = neededMap.get(rec.raw_material_id) || 0
            neededMap.set(rec.raw_material_id, current + (qtyPerUnit * item.quantity))
          }

          // B. Tandas porcionadas (masa por piezas de rendimiento)
          const mappings = (batchMappings || []).filter(m => m.product_id === item.product_id)
          for (const map of mappings) {
            const yld = map.recipe_yields as {
              yield_units?: number
              base_recipes?: {
                base_recipe_items?: Array<{ raw_material_id: number; quantity_used: number }>
              } | null
            } | null
            const yieldUnits = Math.max(1, Number(yld?.yield_units || 1))
            const unitsContained = Number(map.units_contained || 1)
            const fraction = unitsContained / yieldUnits
            const bItems = yld?.base_recipes?.base_recipe_items || []

            for (const bi of bItems) {
              const qtyPerProduct = Number(bi.quantity_used || 0) * fraction
              const current = neededMap.get(bi.raw_material_id) || 0
              neededMap.set(bi.raw_material_id, current + (qtyPerProduct * item.quantity))
            }
          }

          // C. Empaques directos del producto
          const pkgs = (packagingItems || []).filter(p => p.product_id === item.product_id)
          for (const pkg of pkgs) {
            const pkgQty = Number(pkg.quantity_used || 0)
            const current = neededMap.get(pkg.raw_material_id) || 0
            neededMap.set(pkg.raw_material_id, current + (pkgQty * item.quantity))
          }
        }

        if (neededMap.size > 0) {
            const materialIds = Array.from(neededMap.keys())
            const { data: materials, error: matErr } = await supabase
              .from('raw_materials')
              .select('id, name, stock, unit')
              .in('id', materialIds)

            if (matErr || !materials) {
              throw createError({
                statusCode: 500,
                statusMessage: 'INTERNAL_ERROR',
                data: {
                  error: {
                    code: 'INTERNAL_ERROR',
                    message: 'Error al consultar stock de materias primas.',
                    request_id: requestId
                  }
                }
              })
            }

            // Evaluar suficiencia de stock según configuración (estricto vs. saldo negativo permitido)
            const opsSettings = (await SettingsService.getFullSettingsServer(event)).operations
            const strictInventory = Boolean(opsSettings.strict_inventory_deduction)
            const evalResult = evaluateInventoryDeduction(materials, neededMap, strictInventory)

            if (!evalResult.ok) {
              const s = evalResult.blockingShortage
              throw createError({
                statusCode: 409,
                statusMessage: 'INSUFFICIENT_STOCK',
                data: {
                  error: {
                    code: 'INSUFFICIENT_STOCK',
                    message: `Stock insuficiente del insumo '${s.name}'. Disponible: ${s.have} ${s.unit}, Requerido: ${s.need} ${s.unit}.`,
                    request_id: requestId,
                    details: {
                      material_id: s.material_id,
                      name: s.name,
                      have: s.have,
                      need: s.need,
                      unit: s.unit
                    }
                  }
                }
              })
            }

            inventoryWarnings = evalResult.warnings

            // Descontar insumos y registrar en el libro de inventario (soporta saldo negativo en modo flexible)
            for (const item of evalResult.deductions) {
              await supabase
                .from('inventory_movements')
                .insert({
                  raw_material_id: item.material_id,
                  order_id: orderId,
                  type: 'order_consumption',
                  quantity_delta: -item.needed,
                  stock_before: item.stock_before,
                  stock_after: item.stock_after,
                  reason: `Consumo por orden ${orderId}`,
                  actor_id: adminUser.user.id,
                  request_id: requestId
                })

              await supabase
                .from('raw_materials')
                .update({ stock: item.stock_after })
                .eq('id', item.material_id)
            }

            inventoryProcessed = true
          } else {
            // Si los productos no consumen insumos registrados, no bloquean la orden
            inventoryProcessed = true
          }
        }
      }

    // Congelar snapshot inmutable de escandallo al entrar a producción (ADR-008 / D8)
    if (newStatus === 'processing') {
      await this.freezeOrderCostSnapshot(event, orderId, requestId).catch(() => {})
    }

    // 4. Transición a 'cancelled': Reversión de stock o declaración de merma (ADR-001 / D1)
    if (newStatus === 'cancelled' && (order.inventory_processed ?? false)) {
      const restoreStock = options?.restore_stock ?? true
      const reason = options?.cancellation_reason || 'Cancelación de pedido en administración'
      await InventoryService.revertOrderInventory(event, orderId, reason, restoreStock, requestId)
      inventoryProcessed = false
    }

    // 5. Transición a 'completed': Otorgamiento de puntos de lealtad
    if (newStatus === 'completed' && !pointsAwarded && order.profile_id) {
      const loyaltyCfg = (await SettingsService.getFullSettingsServer(event)).operations
      const orderTotalCents = solesToCents(order.total_amount ?? 0)
      const pointsToAward = loyaltyCfg.loyalty_enabled
        ? calculateLoyaltyPoints(orderTotalCents, loyaltyCfg.loyalty_points_per_sol)
        : 0

      if (pointsToAward > 0) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('points')
          .eq('id', order.profile_id)
          .maybeSingle()

        const currentPoints = profile?.points ? Number(profile.points) : 0
        await supabase
          .from('profiles')
          .update({ points: currentPoints + pointsToAward })
          .eq('id', order.profile_id)

        pointsAwarded = true
      }
    }

    // 5. Actualizar orden
    const updateFields: Database['public']['Tables']['orders']['Update'] = { status: newStatus }
    if (inventoryProcessed !== (order.inventory_processed ?? false)) {
      updateFields.inventory_processed = inventoryProcessed
    }
    if (pointsAwarded !== (order.points_awarded ?? false)) {
      updateFields.points_awarded = pointsAwarded
    }

    const { error: updateErr } = await supabase
      .from('orders')
      .update(updateFields)
      .eq('id', orderId)

    if (updateErr) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Error al actualizar el estado de la orden en base de datos.',
            request_id: requestId
          }
        }
      })
    }

    // 6. Registrar en auditoría inmutable
    await supabase
      .from('audit_events')
      .insert({
        actor_id: adminUser.user.id,
        action: 'order.status',
        entity: 'orders',
        entity_id: orderId,
        result: 'ok',
        request_id: requestId
      })

    // Notificar en tiempo real vía Server-Sent Events (SSE)
    notifyOrderUpdated({
      order_id: orderId,
      tracking_token: order.tracking_token,
      status: newStatus,
      timestamp: new Date().toISOString()
    })

    // 7. Despachar webhook asíncrono a n8n (ADR-006 / D6)
    WebhookService.dispatch(
      newStatus === 'cancelled' ? 'order.cancelled' : 'order.status_updated',
      {
        order_id: orderId,
        from_status: oldStatus,
        to_status: newStatus,
        customer_name: order.customer_name
      },
      requestId
    ).catch(() => {})

    return {
      request_id: requestId,
      order_id: orderId,
      from: oldStatus,
      to: newStatus,
      inventory_processed: inventoryProcessed,
      inventory_warnings: inventoryWarnings,
      points_awarded: pointsAwarded
    }
  }

  /**
   * Crea una orden manual de mostrador por parte del administrador.
   * Calcula precios oficiales del servidor y no crea perfiles fantasma.
   */
  static async createAdminOrder(
    event: H3Event,
    dto: AdminCreateOrderInput,
    idempotencyKey: string,
    requestId: string
  ): Promise<CheckoutResult> {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    // 1. Validar profile_id si viene especificado
    if (dto.profile_id) {
      const { data: prof, error: profErr } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', dto.profile_id)
        .maybeSingle()

      if (profErr || !prof) {
        throw createError({
          statusCode: 422,
          statusMessage: 'PROFILE_NOT_FOUND',
          data: {
            error: {
              code: 'PROFILE_NOT_FOUND',
              message: `El perfil con ID '${dto.profile_id}' no existe.`,
              request_id: requestId
            }
          }
        })
      }
    }

    // 2. Gestión de Idempotencia para Admin
    const principalScope = `admin:${adminUser.user.id}`
    const canonicalPayload = JSON.stringify({
      channel: dto.channel,
      customer_name: dto.customer_name,
      customer_phone: dto.customer_phone || '',
      address: dto.address || '',
      delivery_date: dto.delivery_date || '',
      delivery_time: dto.delivery_time || '',
      profile_id: dto.profile_id || null,
      items: dto.items
        .map(i => ({ product_id: i.product_id, quantity: i.quantity }))
        .sort((a, b) => a.product_id - b.product_id)
    })
    const requestHash = crypto.createHash('sha256').update(canonicalPayload).digest('hex')

    const { data: existingKey } = await supabase
      .from('checkout_idempotency_keys')
      .select('*')
      .eq('operation', 'admin.order.create')
      .eq('principal_scope', principalScope)
      .eq('key', idempotencyKey)
      .maybeSingle()

    if (existingKey) {
      const keyRow = existingKey
      if (keyRow.request_hash !== requestHash) {
        throw createError({
          statusCode: 409,
          statusMessage: 'IDEMPOTENCY_KEY_REUSED',
          data: {
            error: {
              code: 'IDEMPOTENCY_KEY_REUSED',
              message: 'La clave de idempotencia ya fue utilizada con un pedido diferente.',
              request_id: requestId
            }
          }
        })
      }

      if (keyRow.lifecycle === 'processing') {
        setResponseHeader(event, 'Retry-After', 2)
        throw createError({
          statusCode: 409,
          statusMessage: 'IDEMPOTENCY_IN_PROGRESS',
          data: {
            error: {
              code: 'IDEMPOTENCY_IN_PROGRESS',
              message: 'El pedido aún se está procesando. Reintenta en unos segundos.',
              request_id: requestId
            }
          }
        })
      }

      if (keyRow.lifecycle === 'completed' && keyRow.response_payload) {
        return {
          request_id: requestId,
          order: keyRow.response_payload as unknown as CheckoutResponseOrder
        }
      }
    }

    // Registrar clave en 'processing'
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    await supabase
      .from('checkout_idempotency_keys')
      .insert({
        operation: 'admin.order.create',
        principal_scope: principalScope,
        key: idempotencyKey,
        request_hash: requestHash,
        lifecycle: 'processing',
        expires_at: expiresAt
      })

    try {
      // 3. Consultar precios oficiales del catálogo
      const productIds = dto.items.map(i => i.product_id)
      const { data: products, error: prodError } = await supabase
        .from('products')
        .select('id, name, price')
        .in('id', productIds)

      if (prodError || !products) {
        throw createError({
          statusCode: 500,
          statusMessage: 'INTERNAL_ERROR',
          data: {
            error: {
              code: 'INTERNAL_ERROR',
              message: 'Error al consultar productos del catálogo.',
              request_id: requestId
            }
          }
        })
      }

      const productMap = new Map(products.map(p => [p.id, p]))
      for (const item of dto.items) {
        if (!productMap.has(item.product_id)) {
          throw createError({
            statusCode: 422,
            statusMessage: 'PRODUCT_NOT_FOUND',
            data: {
              error: {
                code: 'PRODUCT_NOT_FOUND',
                message: `El producto con ID ${item.product_id} no existe en el catálogo.`,
                request_id: requestId
              }
            }
          })
        }
      }

      // 4. Calcular importes exactos en céntimos
      let totalCents = 0
      const orderItemsToInsert: Array<{
        product_id: number
        name: string
        quantity: number
        priceCents: number
        priceString: string
      }> = []

      for (const item of dto.items) {
        const prod = productMap.get(item.product_id)!
        const unitPriceCents = solesToCents(prod.price ?? 0)
        const lineTotalCents = unitPriceCents * item.quantity
        totalCents += lineTotalCents

        orderItemsToInsert.push({
          product_id: item.product_id,
          name: prod.name,
          quantity: item.quantity,
          priceCents: unitPriceCents,
          priceString: centsToSoles(unitPriceCents)
        })
      }

      const totalAmountString = centsToSoles(totalCents)
      const trackingToken = generateOrderTrackingToken(crypto.randomUUID(), new Date().toISOString())

      // 5. Insertar cabecera de orden
      const { data: createdOrder, error: orderInsertError } = await supabase
        .from('orders')
        .insert({
          profile_id: dto.profile_id || null,
          customer_name: dto.customer_name,
          customer_phone: dto.customer_phone || null,
          address: dto.address || null,
          total_amount: Number(totalAmountString),
          status: 'pending',
          delivery_date: dto.delivery_date || null,
          delivery_time: dto.delivery_time || null,
          notes: dto.notes || null,
          inventory_processed: false,
          points_awarded: false,
          tracking_token: trackingToken
        })
        .select()
        .single()

      if (orderInsertError || !createdOrder) {
        throw new Error(orderInsertError?.message || 'Fallo al insertar cabecera de la orden')
      }

      // 6. Insertar ítems
      const itemsPayload = orderItemsToInsert.map(it => ({
        order_id: createdOrder.id,
        product_id: it.product_id,
        quantity: it.quantity,
        price_at_time: Number(it.priceString)
      }))

      const { error: itemsInsertError } = await supabase
        .from('order_items')
        .insert(itemsPayload)

      if (itemsInsertError) {
        await supabase.from('orders').delete().eq('id', createdOrder.id)
        throw new Error(itemsInsertError.message || 'Fallo al insertar líneas de orden')
      }

      const responseOrder: CheckoutResponseOrder = {
        id: createdOrder.id,
        status: createdOrder.status || 'pending',
        profile_id: createdOrder.profile_id,
        customer_name: createdOrder.customer_name || dto.customer_name,
        customer_phone: createdOrder.customer_phone,
        address: createdOrder.address,
        total_amount: totalAmountString,
        delivery_date: createdOrder.delivery_date,
        delivery_time: createdOrder.delivery_time,
        notes: createdOrder.notes,
        items: orderItemsToInsert.map(it => ({
          product_id: it.product_id,
          name: it.name,
          quantity: it.quantity,
          price_at_time: it.priceString
        })),
        tracking_token: trackingToken,
        tracking_url: `/pedido/${trackingToken}`
      }

      // 7. Marcar idempotencia completada
      await supabase
        .from('checkout_idempotency_keys')
        .update({
          lifecycle: 'completed',
          order_id: createdOrder.id,
          response_payload: responseOrder as unknown as Database['public']['Tables']['checkout_idempotency_keys']['Update']['response_payload']
        })
        .eq('operation', 'admin.order.create')
        .eq('principal_scope', principalScope)
        .eq('key', idempotencyKey)

      // 8. Auditoría
      await supabase
        .from('audit_events')
        .insert({
          actor_id: adminUser.user.id,
          action: 'order.create_admin',
          entity: 'orders',
          entity_id: createdOrder.id,
          result: 'ok',
          request_id: requestId
        })

      return {
        request_id: requestId,
        order: responseOrder
      }
    } catch (dbErr: unknown) {
      await supabase
        .from('checkout_idempotency_keys')
        .delete()
        .eq('operation', 'admin.order.create')
        .eq('principal_scope', principalScope)
        .eq('key', idempotencyKey)
        .eq('lifecycle', 'processing')

      const msg = dbErr instanceof Error ? dbErr.message : 'Error inesperado al crear orden admin'
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: msg,
            request_id: requestId
          }
        }
      })
    }
  }

  /**
   * Verifica o rechaza el pago de una orden (ADR-005 / D5).
   */
  static async verifyPayment(
    event: H3Event,
    orderId: string,
    action: 'verify' | 'reject',
    notes: string | undefined,
    requestId: string
  ): Promise<{
    success: boolean
    data: {
      order_id: string
      payment_status: 'verified' | 'rejected'
      payment_verified_at: string | null
      payment_verified_by: string | null
    }
  }> {
    const adminCtx = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    const { data: order, error: findError } = await supabase
      .from('orders')
      .select('id, payment_status, payment_method')
      .eq('id', orderId)
      .maybeSingle()

    if (findError || !order) {
      throw createError({
        statusCode: 404,
        statusMessage: 'ORDER_NOT_FOUND',
        data: {
          error: {
            code: 'ORDER_NOT_FOUND',
            message: `La orden con ID ${orderId} no existe.`,
            request_id: requestId
          }
        }
      })
    }

    const newPaymentStatus = action === 'verify' ? 'verified' : 'rejected'
    const nowIso = new Date().toISOString()
    const verifiedBy = action === 'verify' ? adminCtx.user.id : null
    const verifiedAt = action === 'verify' ? nowIso : null

    const { error: updateError } = await supabase
      .from('orders')
      .update({
        payment_status: newPaymentStatus,
        payment_verified_at: verifiedAt,
        payment_verified_by: verifiedBy
      })
      .eq('id', orderId)

    if (updateError) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: `Error al actualizar estado de pago: ${updateError.message}`,
            request_id: requestId
          }
        }
      })
    }

    // Registro de auditoría
    try {
      await supabase.from('audit_events').insert({
        actor_id: adminCtx.user.id,
        action: action === 'verify' ? 'payment.verified' : 'payment.rejected',
        entity: 'orders',
        entity_id: orderId,
        result: 'ok',
        request_id: requestId
      })
    } catch {
      // Ignorar fallos no críticos de auditoría secundaria
    }

    // Despachar webhook asíncrono a n8n (ADR-006 / D6)
    WebhookService.dispatch(
      action === 'verify' ? 'payment.verified' : 'payment.rejected',
      {
        order_id: orderId,
        payment_status: newPaymentStatus,
        payment_method: order.payment_method
      },
      requestId
    ).catch(() => {})

    return {
      success: true,
      data: {
        order_id: orderId,
        payment_status: newPaymentStatus,
        payment_verified_at: verifiedAt,
        payment_verified_by: verifiedBy
      }
    }
  }

  /**
   * Congela de forma inmutable el escandallo y costo de insumos (COGS) de una orden (ADR-008 / D8).
   * Si ya existe un snapshot previo, no se sobreescribe para preservar la verdad histórica contable.
   */
  static async freezeOrderCostSnapshot(
    event: H3Event,
    orderId: string,
    _requestId: string
  ): Promise<OrderCostSnapshot | null> {
    const supabase = await getAdminSupabaseClient(event)

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select(`
        id,
        total_amount,
        cost_snapshot,
        total_cost_cents,
        gross_margin_cents,
        order_items (
          id,
          product_id,
          quantity,
          products ( id, name )
        )
      `)
      .eq('id', orderId)
      .maybeSingle()

    if (orderErr || !order) {
      return null
    }

    if (order.cost_snapshot) {
      return order.cost_snapshot as unknown as OrderCostSnapshot
    }

    const orderItems = (order.order_items || []) as Array<{
      id: string
      product_id: number | null
      quantity: number
      products: { id: number; name: string } | null
    }>

    const productIds = orderItems
      .map((it) => it.product_id)
      .filter((id): id is number => id !== null)

    let recipeItems: Array<{
      product_id: number
      raw_material_id: number
      quantity_used: number | null
      raw_materials: {
        id: number
        name: string | null
        unit: string | null
        purchase_price: number | null
        purchase_quantity: number | null
      } | null
    }> = []

    interface BatchMappingItem {
      product_id: number
      units_contained: number | null
      recipe_yields: {
        yield_units: number | null
        base_recipes: {
          base_recipe_items: Array<{
            raw_material_id: number
            quantity_used: number | null
            raw_materials: {
              id: number
              name: string | null
              unit: string | null
              purchase_price: number | null
              purchase_quantity: number | null
            } | null
          }>
        } | null
      } | null
    }

    interface PackagingItemRecord {
      product_id: number
      raw_material_id: number
      quantity_used: number | null
      raw_materials: {
        id: number
        name: string | null
        unit: string | null
        purchase_price: number | null
        purchase_quantity: number | null
      } | null
    }

    let batchMappings: BatchMappingItem[] = []
    let packagingItems: PackagingItemRecord[] = []

    if (productIds.length > 0) {
      const { data: recipes } = await supabase
        .from('recipe_items')
        .select(`
          product_id,
          raw_material_id,
          quantity_used,
          raw_materials ( id, name, unit, purchase_price, purchase_quantity )
        `)
        .in('product_id', productIds)

      recipeItems = (recipes || []) as unknown as typeof recipeItems

      const { data: bMappings } = await supabase
        .from('product_recipe_mappings')
        .select(`
          product_id,
          units_contained,
          recipe_yields (
            yield_units,
            base_recipes (
              base_recipe_items (
                raw_material_id,
                quantity_used,
                raw_materials ( id, name, unit, purchase_price, purchase_quantity )
              )
            )
          )
        `)
        .in('product_id', productIds)

      batchMappings = (bMappings || []) as unknown as BatchMappingItem[]

      const { data: pkgs } = await supabase
        .from('product_packaging_items')
        .select(`
          product_id,
          raw_material_id,
          quantity_used,
          raw_materials ( id, name, unit, purchase_price, purchase_quantity )
        `)
        .in('product_id', productIds)

      packagingItems = (pkgs || []) as unknown as PackagingItemRecord[]
    }

    let totalOrderCostCents = 0
    const snapshotItems: CostSnapshotItem[] = []

    for (const item of orderItems) {
      if (!item.product_id) continue

      let productUnitCostCents = 0
      const ingredientSnapshots: CostSnapshotIngredient[] = []

      // A. Recetas directas tradicionales
      const productRecipes = recipeItems.filter((r) => r.product_id === item.product_id)
      for (const rec of productRecipes) {
        const mat = rec.raw_materials
        const purchasePriceCents = solesToCents(mat?.purchase_price ?? 0)
        const purchaseQty = Number(mat?.purchase_quantity ?? 1)
        const costPerUnitCents = purchaseQty > 0 ? purchasePriceCents / purchaseQty : 0
        const qtyUsed = Number(rec.quantity_used ?? 0)
        const ingredientTotalCostCents = Math.round(costPerUnitCents * qtyUsed)

        productUnitCostCents += ingredientTotalCostCents

        ingredientSnapshots.push({
          material_id: rec.raw_material_id,
          material_name: mat?.name ?? 'Insumo',
          unit: mat?.unit ?? 'g',
          quantity_used: qtyUsed,
          cost_per_unit_cents: Math.round(costPerUnitCents),
          total_cost_cents: ingredientTotalCostCents
        })
      }

      // B. Tandas porcionadas
      const mappings = batchMappings.filter((m) => m.product_id === item.product_id)
      for (const map of mappings) {
        const yld = map.recipe_yields
        const yieldUnits = Math.max(1, Number(yld?.yield_units || 1))
        const unitsContained = Number(map.units_contained || 1)
        const fraction = unitsContained / yieldUnits
        const bItems = yld?.base_recipes?.base_recipe_items || []

        for (const bi of bItems) {
          const mat = bi.raw_materials
          const purchasePriceCents = solesToCents(mat?.purchase_price ?? 0)
          const purchaseQty = Number(mat?.purchase_quantity ?? 1)
          const costPerUnitCents = purchaseQty > 0 ? purchasePriceCents / purchaseQty : 0
          const qtyUsed = Number((Number(bi.quantity_used || 0) * fraction).toFixed(4))
          const ingredientTotalCostCents = Math.round(costPerUnitCents * qtyUsed)

          productUnitCostCents += ingredientTotalCostCents

          ingredientSnapshots.push({
            material_id: bi.raw_material_id,
            material_name: mat?.name ? `${mat.name} (Porción masa)` : 'Insumo Tanda',
            unit: mat?.unit ?? 'g',
            quantity_used: qtyUsed,
            cost_per_unit_cents: Math.round(costPerUnitCents),
            total_cost_cents: ingredientTotalCostCents
          })
        }
      }

      // C. Empaques directos
      const pkgs = packagingItems.filter((p) => p.product_id === item.product_id)
      for (const pkg of pkgs) {
        const mat = pkg.raw_materials
        const purchasePriceCents = solesToCents(mat?.purchase_price ?? 0)
        const purchaseQty = Number(mat?.purchase_quantity ?? 1)
        const costPerUnitCents = purchaseQty > 0 ? purchasePriceCents / purchaseQty : 0
        const qtyUsed = Number(pkg.quantity_used || 0)
        const ingredientTotalCostCents = Math.round(costPerUnitCents * qtyUsed)

        productUnitCostCents += ingredientTotalCostCents

        ingredientSnapshots.push({
          material_id: pkg.raw_material_id,
          material_name: mat?.name ? `${mat.name} (Empaque)` : 'Empaque',
          unit: mat?.unit ?? 'und',
          quantity_used: qtyUsed,
          cost_per_unit_cents: Math.round(costPerUnitCents),
          total_cost_cents: ingredientTotalCostCents
        })
      }

      const itemTotalCostCents = productUnitCostCents * item.quantity
      totalOrderCostCents += itemTotalCostCents

      snapshotItems.push({
        product_id: item.product_id,
        product_name: item.products?.name ?? 'Producto',
        quantity: item.quantity,
        unit_cost_cents: productUnitCostCents,
        total_cost_cents: itemTotalCostCents,
        ingredients: ingredientSnapshots
      })
    }

    const totalAmountCents = solesToCents(order.total_amount ?? 0)
    const grossMarginCents = totalAmountCents - totalOrderCostCents
    const grossMarginPercentage = totalAmountCents > 0 ? (grossMarginCents / totalAmountCents) * 100 : 0

    const snapshot: OrderCostSnapshot = {
      order_id: order.id,
      calculated_at: new Date().toISOString(),
      total_amount_cents: totalAmountCents,
      total_cost_cents: totalOrderCostCents,
      gross_margin_cents: grossMarginCents,
      gross_margin_percentage: Math.round(grossMarginPercentage * 10) / 10,
      items: snapshotItems
    }

    await supabase
      .from('orders')
      .update({
        cost_snapshot: snapshot as unknown as Database['public']['Tables']['orders']['Insert']['cost_snapshot'],
        total_cost_cents: totalOrderCostCents,
        gross_margin_cents: grossMarginCents
      })
      .eq('id', orderId)

    return snapshot
  }
}



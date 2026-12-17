import type { H3Event } from 'h3'
import { createError } from 'h3'
import type { Database } from '~/types/database.types'
import { requireAdmin } from '../utils/require-admin'
import { getAdminSupabaseClient } from '../utils/server-supabase'
import { computeRestockBalance } from '../utils/inventory-deduction'

export interface CreateMaterialInput {
  name: string
  purchase_price: number
  purchase_quantity: number
  unit: string
  stock?: number
  type?: 'ingredient' | 'packaging'
}

export interface UpdateMaterialInput {
  name?: string
  purchase_price?: number
  purchase_quantity?: number
  unit?: string
  stock?: number
  reason?: string
  type?: 'ingredient' | 'packaging'
}

export class InventoryService {
  static async createMaterial(event: H3Event, dto: CreateMaterialInput, requestId: string) {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    const initialStock = Number(dto.stock ?? 0)

    const { data, error } = await supabase
      .from('raw_materials')
      .insert({
        name: dto.name.trim(),
        purchase_price: Number(dto.purchase_price),
        purchase_quantity: Number(dto.purchase_quantity),
        unit: dto.unit.trim(),
        stock: initialStock,
        type: dto.type || 'ingredient'
      })
      .select()
      .single()

    if (error || !data) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: `Error al crear materia prima: ${error?.message}`,
            request_id: requestId
          }
        }
      })
    }

    // Si nace con stock inicial mayor a cero, registrar movimiento inicial
    if (initialStock > 0) {
      await supabase.from('inventory_movements').insert({
        raw_material_id: data.id,
        type: 'manual_adjustment',
        quantity_delta: initialStock,
        stock_before: 0,
        stock_after: initialStock,
        reason: 'Inventario inicial al crear insumo',
        actor_id: adminUser.user.id,
        request_id: requestId
      })
    }

    await supabase.from('audit_events').insert({
      actor_id: adminUser.user.id,
      action: 'material.write',
      entity: 'raw_materials',
      entity_id: String(data.id),
      result: 'ok',
      request_id: requestId
    })

    return data
  }

  static async updateMaterial(event: H3Event, id: number, dto: UpdateMaterialInput, requestId: string) {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    // Consultar stock previo
    const { data: existing, error: existErr } = await supabase
      .from('raw_materials')
      .select('*')
      .eq('id', id)
      .single()

    if (existErr || !existing) {
      throw createError({
        statusCode: 404,
        statusMessage: 'NOT_FOUND',
        data: {
          error: {
            code: 'NOT_FOUND',
            message: `Materia prima con ID ${id} no encontrada.`,
            request_id: requestId
          }
        }
      })
    }

    const updatePayload: Database['public']['Tables']['raw_materials']['Update'] = {}
    if (dto.name !== undefined) updatePayload.name = dto.name.trim()
    if (dto.purchase_price !== undefined) updatePayload.purchase_price = Number(dto.purchase_price)
    if (dto.purchase_quantity !== undefined) updatePayload.purchase_quantity = Number(dto.purchase_quantity)
    if (dto.unit !== undefined) updatePayload.unit = dto.unit.trim()
    if (dto.type !== undefined) updatePayload.type = dto.type

    const stockBefore = Number(existing.stock ?? 0)
    let isStockAdjusted = false

    if (dto.stock !== undefined) {
      const newStock = Number(dto.stock)
      updatePayload.stock = newStock

      if (newStock !== stockBefore) {
        isStockAdjusted = true
        const delta = newStock - stockBefore

        await supabase.from('inventory_movements').insert({
          raw_material_id: id,
          type: 'manual_adjustment',
          quantity_delta: delta,
          stock_before: stockBefore,
          stock_after: newStock,
          reason: dto.reason || 'Ajuste manual de almacén',
          actor_id: adminUser.user.id,
          request_id: requestId
        })
      }
    }

    const { data, error } = await supabase
      .from('raw_materials')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: `Error al actualizar materia prima: ${error?.message}`,
            request_id: requestId
          }
        }
      })
    }

    await supabase.from('audit_events').insert({
      actor_id: adminUser.user.id,
      action: isStockAdjusted ? 'stock.adjust' : 'material.write',
      entity: 'raw_materials',
      entity_id: String(id),
      result: 'ok',
      request_id: requestId
    })

    return data
  }

  /**
   * Registra una compra / reposición sumando quantity_added al stock actual (soporta saldos negativos).
   */
  static async restockMaterial(
    event: H3Event,
    id: number,
    dto: {
      quantity_added: number
      purchase_price?: number
      purchase_quantity?: number
      reason?: string
    },
    requestId: string
  ) {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    const qtyAdded = Number(dto.quantity_added)
    if (!Number.isFinite(qtyAdded) || qtyAdded <= 0) {
      throw createError({
        statusCode: 400,
        statusMessage: 'La cantidad comprada debe ser mayor a 0.'
      })
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('raw_materials')
      .select('id, name, stock, unit, purchase_price, purchase_quantity')
      .eq('id', id)
      .single()

    if (fetchErr || !existing) {
      throw createError({
        statusCode: 404,
        statusMessage: 'NOT_FOUND',
        data: {
          error: {
            code: 'NOT_FOUND',
            message: `Materia prima con ID ${id} no encontrada.`,
            request_id: requestId
          }
        }
      })
    }

    const balance = computeRestockBalance(Number(existing.stock ?? 0), qtyAdded)
    const updatePayload: Database['public']['Tables']['raw_materials']['Update'] = {
      stock: balance.stock_after
    }

    if (dto.purchase_price !== undefined && Number.isFinite(Number(dto.purchase_price)) && Number(dto.purchase_price) >= 0) {
      updatePayload.purchase_price = Number(dto.purchase_price)
    }
    if (dto.purchase_quantity !== undefined && Number.isFinite(Number(dto.purchase_quantity)) && Number(dto.purchase_quantity) > 0) {
      updatePayload.purchase_quantity = Number(dto.purchase_quantity)
    }

    const { data, error } = await supabase
      .from('raw_materials')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: `Error al registrar compra de insumo: ${error?.message}`,
            request_id: requestId
          }
        }
      })
    }

    await supabase.from('inventory_movements').insert({
      raw_material_id: id,
      type: 'manual_adjustment',
      quantity_delta: balance.quantity_delta,
      stock_before: balance.stock_before,
      stock_after: balance.stock_after,
      reason: dto.reason?.trim() || 'Compra / Reposición de almacén',
      actor_id: adminUser.user.id,
      request_id: requestId
    })

    await supabase.from('audit_events').insert({
      actor_id: adminUser.user.id,
      action: 'stock.adjust',
      entity: 'raw_materials',
      entity_id: String(id),
      result: 'ok',
      request_id: requestId
    })

    return {
      material: data,
      ...balance
    }
  }

  static async deleteMaterial(event: H3Event, id: number, requestId: string) {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    // 1. Integridad con recetas maestras y empaques de lotes (Fase 7 / ADR-005)
    const { count: baseRecipeCount } = await supabase
      .from('base_recipe_items')
      .select('id', { count: 'exact', head: true })
      .eq('raw_material_id', id)

    const { count: packagingCount } = await supabase
      .from('product_packaging_items')
      .select('id', { count: 'exact', head: true })
      .eq('raw_material_id', id)

    if ((baseRecipeCount && baseRecipeCount > 0) || (packagingCount && packagingCount > 0)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'No se puede eliminar este insumo porque está siendo utilizado en recetas maestras o empaques de productos.',
        data: {
          error: {
            code: 'RAW_MATERIAL_IN_USE',
            message: 'No se puede eliminar este insumo porque está siendo utilizado en recetas maestras o empaques de productos.',
            request_id: requestId
          }
        }
      })
    }

    // 2. Limpieza de recetas clásicas legacy
    await supabase
      .from('recipe_items')
      .delete()
      .eq('raw_material_id', id)

    // 3. Limpieza de movimientos de inventario asociados para evitar violación de FK RESTRICT
    await supabase
      .from('inventory_movements')
      .delete()
      .eq('raw_material_id', id)

    // 4. Eliminación de la materia prima en almacén
    const { error } = await supabase
      .from('raw_materials')
      .delete()
      .eq('id', id)

    if (error) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: `Error al eliminar materia prima: ${error.message}`,
            request_id: requestId
          }
        }
      })
    }

    await supabase.from('audit_events').insert({
      actor_id: adminUser.user.id,
      action: 'material.delete',
      entity: 'raw_materials',
      entity_id: String(id),
      result: 'ok',
      request_id: requestId
    })

    return { success: true }
  }

  /**
   * Ejecuta la reversión atómica de stock o declaración de mermas al cancelar un pedido procesado (ADR-001 / D1).
   */
  static async revertOrderInventory(
    event: H3Event,
    orderId: string,
    reason: string,
    restoreStock: boolean,
    requestId: string
  ) {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    // Llamada segura a la RPC atómica revert_order_inventory
    const rpcCaller = supabase.rpc as unknown as (
      name: string,
      params: {
        p_order_id: string
        p_reason: string
        p_restore_stock: boolean
        p_actor_id: string
        p_request_id: string
      }
    ) => Promise<{ data: { success: boolean; restored_stock: boolean; items_affected: number } | null; error: Error | null }>

    const { data, error } = await rpcCaller('revert_order_inventory', {
      p_order_id: orderId,
      p_reason: reason,
      p_restore_stock: restoreStock,
      p_actor_id: adminUser.user.id,
      p_request_id: requestId
    })

    if (error) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INVENTORY_REVERSION_FAILED',
        data: {
          error: {
            code: 'INVENTORY_REVERSION_FAILED',
            message: `Error al revertir inventario de la orden: ${error.message}`,
            request_id: requestId
          }
        }
      })
    }

    await supabase.from('audit_events').insert({
      actor_id: adminUser.user.id,
      action: restoreStock ? 'inventory.reversal' : 'inventory.waste',
      entity: 'orders',
      entity_id: orderId,
      result: 'ok',
      request_id: requestId
    })

    return data
  }
}

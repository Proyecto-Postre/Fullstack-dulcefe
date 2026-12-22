import type { H3Event } from 'h3'
import { createError } from 'h3'
import { requireAdmin } from '../utils/require-admin'
import { SettingsService } from './settings.service'
import { getAdminSupabaseClient } from '../utils/server-supabase'
import { computeProductCapacity, mergeMaterialRequirements, type MaterialRequirement, type ProductCapacityResult } from '../utils/production-capacity'
import { solesToCents, centsToSoles } from '../utils/money'
import type {
  BaseRecipeInput,
  BaseRecipeDetail,
  BaseRecipeItemDetail,
  RecipeYieldDetail,
  ProductRecipeMappingInput,
  ProductPackagingItemInput,
  ProductBatchMappingItem,
  ProductBatchComposition,
  ProratedIngredientItem,
  QuickPieceDeductionInput,
  QuickPieceDeductionResult
} from '../../app/types/batch-recipe'

interface BaseRecipeQueryRecord {
  id: number
  name: string
  description: string | null
  labor_cost: number | null
  utilities_cost: number | null
  created_at: string
  updated_at: string
  base_recipe_items?: Array<{
    id: number
    raw_material_id: number
    quantity_used: number | null
    raw_materials?: {
      id: number
      name: string | null
      unit: string | null
      purchase_price: number | null
      purchase_quantity: number | null
    } | null
  }> | null
  recipe_yields?: Array<{
    id: number
    size_name: string
    yield_units: number
  }> | null
}

export class BatchRecipeService {
  /**
   * Obtiene todas las tandas registradas con sus insumos, rendimientos y costos calculados en céntimos y soles.
   */
  static async getBatchRecipes(event: H3Event, requestId: string): Promise<BaseRecipeDetail[]> {
    await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    const { data: recipes, error: err } = await supabase
      .from('base_recipes')
      .select(`
        id,
        name,
        description,
        labor_cost,
        utilities_cost,
        created_at,
        updated_at,
        base_recipe_items (
          id,
          raw_material_id,
          quantity_used,
          raw_materials ( id, name, unit, purchase_price, purchase_quantity, stock )
        ),
        recipe_yields (
          id,
          size_name,
          yield_units
        )
      `)
      .order('id', { ascending: true })

    if (err) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: { error: { code: 'INTERNAL_ERROR', message: `Error al obtener tandas: ${err.message}`, request_id: requestId } }
      })
    }

    return (recipes || []).map((rec) => this.calculateBatchCostDetail(rec))
  }

  /**
   * Obtiene una tanda específica por su ID con todo el detalle de escandallo.
   */
  static async getBatchRecipeById(event: H3Event, id: number, requestId: string): Promise<BaseRecipeDetail> {
    await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    const { data: rec, error: err } = await supabase
      .from('base_recipes')
      .select(`
        id,
        name,
        description,
        labor_cost,
        utilities_cost,
        created_at,
        updated_at,
        base_recipe_items (
          id,
          raw_material_id,
          quantity_used,
          raw_materials ( id, name, unit, purchase_price, purchase_quantity, stock )
        ),
        recipe_yields (
          id,
          size_name,
          yield_units
        )
      `)
      .eq('id', id)
      .single()

    if (err || !rec) {
      throw createError({
        statusCode: 404,
        statusMessage: 'NOT_FOUND',
        data: { error: { code: 'NOT_FOUND', message: 'Tanda no encontrada.', request_id: requestId } }
      })
    }

    return this.calculateBatchCostDetail(rec)
  }

  /**
   * Crea una nueva tanda con sus ingredientes y variantes de rendimiento.
   */
  static async createBatchRecipe(event: H3Event, dto: BaseRecipeInput, requestId: string): Promise<BaseRecipeDetail> {
    await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    if (!dto.name?.trim()) {
      throw createError({ statusCode: 400, statusMessage: 'El nombre de la tanda es obligatorio.' })
    }
    if (!dto.items || dto.items.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'La tanda debe tener al menos un ingrediente.' })
    }
    if (!dto.yields || dto.yields.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'Debes definir al menos un rendimiento/tamaño para la tanda.' })
    }

    // 1. Insertar cabecera de tanda
    const { data: batch, error: batchErr } = await supabase
      .from('base_recipes')
      .insert({
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        labor_cost: Number(dto.labor_cost) || 0,
        utilities_cost: Number(dto.utilities_cost) || 0
      })
      .select()
      .single()

    if (batchErr || !batch) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: { error: { code: 'INTERNAL_ERROR', message: `Error al crear tanda: ${batchErr?.message}`, request_id: requestId } }
      })
    }

    // 2. Insertar ingredientes
    const itemsToInsert = dto.items.map((it) => ({
      base_recipe_id: batch.id,
      raw_material_id: Number(it.raw_material_id),
      quantity_used: Number(it.quantity_used)
    }))

    const { error: itemsErr } = await supabase.from('base_recipe_items').insert(itemsToInsert)
    if (itemsErr) {
      await supabase.from('base_recipes').delete().eq('id', batch.id)
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: { error: { code: 'INTERNAL_ERROR', message: `Error al registrar ingredientes: ${itemsErr.message}`, request_id: requestId } }
      })
    }

    // 3. Insertar variantes de rendimiento
    const yieldsToInsert = dto.yields.map((y) => ({
      base_recipe_id: batch.id,
      size_name: y.size_name.trim(),
      yield_units: Math.max(1, Number(y.yield_units))
    }))

    const { error: yieldsErr } = await supabase.from('recipe_yields').insert(yieldsToInsert)
    if (yieldsErr) {
      await supabase.from('base_recipes').delete().eq('id', batch.id)
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: { error: { code: 'INTERNAL_ERROR', message: `Error al registrar rendimientos: ${yieldsErr.message}`, request_id: requestId } }
      })
    }

    return this.getBatchRecipeById(event, batch.id, requestId)
  }

  /**
   * Actualiza una tanda existente, sus ingredientes y sus rendimientos.
   */
  static async updateBatchRecipe(event: H3Event, id: number, dto: BaseRecipeInput, requestId: string): Promise<BaseRecipeDetail> {
    await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    if (!dto.name?.trim()) {
      throw createError({ statusCode: 400, statusMessage: 'El nombre de la tanda es obligatorio.' })
    }

    // 1. Actualizar cabecera
    const { error: updateErr } = await supabase
      .from('base_recipes')
      .update({
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        labor_cost: Number(dto.labor_cost) || 0,
        utilities_cost: Number(dto.utilities_cost) || 0,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)

    if (updateErr) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: { error: { code: 'INTERNAL_ERROR', message: `Error al actualizar tanda: ${updateErr.message}`, request_id: requestId } }
      })
    }

    // 2. Si vienen items nuevos, reemplazar
    if (dto.items && dto.items.length > 0) {
      await supabase.from('base_recipe_items').delete().eq('base_recipe_id', id)
      const itemsToInsert = dto.items.map((it) => ({
        base_recipe_id: id,
        raw_material_id: Number(it.raw_material_id),
        quantity_used: Number(it.quantity_used)
      }))
      await supabase.from('base_recipe_items').insert(itemsToInsert)
    }

    // 3. Si vienen rendimientos nuevos, reemplazar
    if (dto.yields && dto.yields.length > 0) {
      await supabase.from('recipe_yields').delete().eq('base_recipe_id', id)
      const yieldsToInsert = dto.yields.map((y) => ({
        base_recipe_id: id,
        size_name: y.size_name.trim(),
        yield_units: Math.max(1, Number(y.yield_units))
      }))
      await supabase.from('recipe_yields').insert(yieldsToInsert)
    }

    return this.getBatchRecipeById(event, id, requestId)
  }

  /**
   * Elimina una tanda. Principio SSOT: NUNCA toca ni elimina materias primas del almacén.
   */
  static async deleteBatchRecipe(event: H3Event, id: number, requestId: string): Promise<boolean> {
    await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    // Validar si algún producto comercial depende de sus rendimientos
    const { data: yields } = await supabase.from('recipe_yields').select('id').eq('base_recipe_id', id)
    const yieldIds = (yields || []).map((y) => y.id)

    if (yieldIds.length > 0) {
      const { data: mappings } = await supabase
        .from('product_recipe_mappings')
        .select('id, product_id, products(name)')
        .in('recipe_yield_id', yieldIds)

      if (mappings && mappings.length > 0) {
        const productNames = mappings.map((m) => (m.products as { name?: string })?.name || `Producto #${m.product_id}`).join(', ')
        throw createError({
          statusCode: 409,
          statusMessage: 'CONFLICT',
          data: {
            error: {
              code: 'RECIPE_IN_USE',
              message: `No se puede eliminar esta tanda porque está asignada a los productos: ${productNames}. Quita la asignación primero.`,
              request_id: requestId
            }
          }
        })
      }
    }

    const { error: delErr } = await supabase.from('base_recipes').delete().eq('id', id)
    if (delErr) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: { error: { code: 'INTERNAL_ERROR', message: `Error al eliminar tanda: ${delErr.message}`, request_id: requestId } }
      })
    }

    return true
  }

  /**
   * Obtiene la composición completa de porciones y empaques de un producto comercial.
   */
  static async getProductBatchComposition(event: H3Event, productId: number, requestId: string): Promise<ProductBatchComposition> {
    await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    // 1. Consultar todos los mapeos de tandas (soporta Composición Multi-Tanda)
    const { data: mappingRows } = await supabase
      .from('product_recipe_mappings')
      .select(`
        id,
        recipe_yield_id,
        units_contained,
        recipe_yields (
          id,
          size_name,
          yield_units,
          base_recipes ( id, name, labor_cost, utilities_cost )
        )
      `)
      .eq('product_id', productId)
      .order('id', { ascending: true })

    // 2. Consultar empaques directos
    const { data: packagingData } = await supabase
      .from('product_packaging_items')
      .select(`
        id,
        raw_material_id,
        quantity_used,
        raw_materials ( id, name, unit, purchase_price, purchase_quantity, stock )
      `)
      .eq('product_id', productId)

    const mappingsResult: ProductBatchMappingItem[] = []
    let doughTotalCost = 0
    const batchCache = new Map<number, BaseRecipeDetail>()
    const proratedMap = new Map<
      number,
      {
        raw_material_id: number
        material_name: string
        unit: string
        quantity_used: number
        cost_per_unit: number
        total_cost: number
        sources: Set<string>
      }
    >()

    for (const mappingData of mappingRows || []) {
      if (!mappingData.recipe_yields) continue
      const yld = mappingData.recipe_yields as {
        id: number
        size_name: string
        yield_units: number
        base_recipes: { id: number; name: string; labor_cost: number; utilities_cost: number } | null
      }
      const baseRec = yld.base_recipes
      if (!baseRec?.id) continue

      let fullBatch = batchCache.get(baseRec.id)
      if (!fullBatch) {
        fullBatch = await this.getBatchRecipeById(event, baseRec.id, requestId)
        batchCache.set(baseRec.id, fullBatch)
      }

      const matchedYield = fullBatch.yields.find((y) => y.id === yld.id)
      const unitPieceCost = matchedYield ? matchedYield.unit_cost : 0
      const unitsContained = Number(mappingData.units_contained) || 1
      const exactFraction = matchedYield?.yield_units ? unitsContained / matchedYield.yield_units : 0
      const portionFraction = Number(exactFraction.toFixed(4))
      const rowDoughCost = Number((unitsContained * unitPieceCost).toFixed(2))

      // Acumular insumos porcionados proporcionalmente a la fracción de tanda
      for (const item of fullBatch.items) {
        const proratedQty = item.quantity_used * exactFraction
        const proratedCost = item.item_total_cost * exactFraction
        const existing = proratedMap.get(item.raw_material_id)
        if (existing) {
          existing.quantity_used += proratedQty
          existing.total_cost += proratedCost
          existing.sources.add(baseRec.name)
        } else {
          proratedMap.set(item.raw_material_id, {
            raw_material_id: item.raw_material_id,
            material_name: item.material_name,
            unit: item.unit,
            quantity_used: proratedQty,
            cost_per_unit: item.cost_per_unit,
            total_cost: proratedCost,
            sources: new Set([baseRec.name])
          })
        }
      }

      doughTotalCost = Number((doughTotalCost + rowDoughCost).toFixed(2))
      mappingsResult.push({
        id: mappingData.id,
        recipe_yield_id: mappingData.recipe_yield_id,
        size_name: yld.size_name,
        yield_units: yld.yield_units,
        units_contained: unitsContained,
        unit_piece_cost: unitPieceCost,
        base_recipe_id: baseRec.id,
        base_recipe_name: baseRec.name,
        portion_fraction: portionFraction,
        dough_cost: rowDoughCost
      })
    }

    const proratedIngredients: ProratedIngredientItem[] = Array.from(proratedMap.values())
      .map((entry) => ({
        raw_material_id: entry.raw_material_id,
        material_name: entry.material_name,
        unit: entry.unit,
        quantity_used: Number(entry.quantity_used.toFixed(2)),
        cost_per_unit: entry.cost_per_unit,
        total_cost: Number(entry.total_cost.toFixed(2)),
        sources: Array.from(entry.sources)
      }))
      .sort((a, b) => a.material_name.localeCompare(b.material_name))

    const mappingResult: ProductBatchMappingItem | null = mappingsResult[0] ?? null

    let packagingTotalCost = 0
    const packagingItems = (packagingData || []).map((pkg) => {
      const mat = pkg.raw_materials as {
        id: number
        name: string | null
        unit: string | null
        purchase_price: number | null
        purchase_quantity: number | null
      } | null

      const priceCents = solesToCents(mat?.purchase_price ?? 0)
      const purchaseQty = Number(mat?.purchase_quantity ?? 1)
      const costPerUnitCents = purchaseQty > 0 ? priceCents / purchaseQty : 0
      const qtyUsed = Number(pkg.quantity_used ?? 0)
      const itemCostCents = Math.round(costPerUnitCents * qtyUsed)
      const itemTotalCost = Number(centsToSoles(itemCostCents))

      packagingTotalCost += itemTotalCost

      return {
        id: pkg.id,
        raw_material_id: pkg.raw_material_id,
        material_name: mat?.name ?? 'Empaque',
        unit: mat?.unit ?? 'und',
        quantity_used: qtyUsed,
        unit_cost: Number(centsToSoles(Math.round(costPerUnitCents))),
        total_cost: itemTotalCost
      }
    })

    const totalProductCost = Number((doughTotalCost + packagingTotalCost).toFixed(2))

    return {
      product_id: productId,
      mapping: mappingResult,
      mappings: mappingsResult,
      dough_total_cost: doughTotalCost,
      prorated_ingredients: proratedIngredients,
      packaging_items: packagingItems,
      total_product_cost: totalProductCost
    }
  }

  /**
   * Asigna o actualiza una o varias porciones de tandas (Multi-Tanda) y los empaques directos a un producto comercial.
   */
  static async saveProductBatchMapping(
    event: H3Event,
    dto: {
      product_id: number
      mapping?: ProductRecipeMappingInput | null
      mappings?: ProductRecipeMappingInput[]
      packaging_items?: ProductPackagingItemInput[]
    },
    requestId: string
  ): Promise<ProductBatchComposition> {
    await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    const productId = Number(dto.product_id)
    if (!productId) {
      throw createError({ statusCode: 400, statusMessage: 'El ID del producto es obligatorio.' })
    }

    // 1. Guardar o limpiar porciones de tandas (soporta array `mappings` o `mapping` individual por compatibilidad)
    await supabase.from('product_recipe_mappings').delete().eq('product_id', productId)

    const rawMappings: ProductRecipeMappingInput[] = Array.isArray(dto.mappings)
      ? dto.mappings
      : (dto.mapping ? [dto.mapping] : [])

    // Deduplicar por recipe_yield_id acumulando piezas si se repitiera
    const dedupMap = new Map<number, number>()
    for (const m of rawMappings) {
      const yId = Number(m?.recipe_yield_id)
      const units = Number(m?.units_contained)
      if (!yId || !Number.isFinite(units) || units <= 0) continue
      dedupMap.set(yId, (dedupMap.get(yId) || 0) + Math.round(units))
    }

    if (dedupMap.size > 0) {
      const rowsToInsert = Array.from(dedupMap.entries()).map(([recipe_yield_id, units_contained]) => ({
        product_id: productId,
        recipe_yield_id,
        units_contained
      }))

      const { error: mapErr } = await supabase.from('product_recipe_mappings').insert(rowsToInsert)

      if (mapErr) {
        throw createError({
          statusCode: 500,
          statusMessage: 'INTERNAL_ERROR',
          data: { error: { code: 'INTERNAL_ERROR', message: `Error al guardar porciones de tanda: ${mapErr.message}`, request_id: requestId } }
        })
      }
    }

    // 2. Guardar empaques directos
    await supabase.from('product_packaging_items').delete().eq('product_id', productId)

    if (dto.packaging_items && dto.packaging_items.length > 0) {
      const pkgsToInsert = dto.packaging_items.map((pkg) => ({
        product_id: productId,
        raw_material_id: Number(pkg.raw_material_id),
        quantity_used: Number(pkg.quantity_used)
      }))

      const { error: pkgErr } = await supabase.from('product_packaging_items').insert(pkgsToInsert)
      if (pkgErr) {
        throw createError({
          statusCode: 500,
          statusMessage: 'INTERNAL_ERROR',
          data: { error: { code: 'INTERNAL_ERROR', message: `Error al guardar empaques: ${pkgErr.message}`, request_id: requestId } }
        })
      }
    }

    return this.getProductBatchComposition(event, productId, requestId)
  }

  /**
   * Ejecuta el descargo rápido de piezas sueltas (consumo personal, regalo, merma o venta externa).
   * Calcula automáticamente la fracción de tanda consumida (piezas / rendimiento) y descuenta
   * las materias primas del almacén físico sin que el usuario haga cálculos manuales.
   */
  static async quickDeductPieces(
    event: H3Event,
    dto: QuickPieceDeductionInput,
    requestId: string
  ): Promise<QuickPieceDeductionResult> {
    const adminUser = await requireAdmin(event)
    const supabase = await getAdminSupabaseClient(event)

    const piecesCount = Number(dto.pieces_count)
    if (!dto.recipe_yield_id || piecesCount <= 0) {
      throw createError({ statusCode: 400, statusMessage: 'Debes seleccionar un tamaño y especificar al menos 1 pieza.' })
    }

    // 1. Consultar rendimiento y su tanda
    const { data: yld, error: yldErr } = await supabase
      .from('recipe_yields')
      .select(`
        id,
        size_name,
        yield_units,
        base_recipe_id,
        base_recipes ( id, name )
      `)
      .eq('id', dto.recipe_yield_id)
      .single()

    if (yldErr || !yld) {
      throw createError({ statusCode: 404, statusMessage: 'Variante de rendimiento no encontrada.' })
    }

    const baseRec = yld.base_recipes as { id: number; name: string } | null
    if (!baseRec) {
      throw createError({ statusCode: 404, statusMessage: 'Tanda base no encontrada.' })
    }

    // 2. Consultar insumos de la tanda
    const { data: batchItems, error: itemsErr } = await supabase
      .from('base_recipe_items')
      .select(`
        raw_material_id,
        quantity_used,
        raw_materials ( id, name, unit, stock )
      `)
      .eq('base_recipe_id', baseRec.id)

    if (itemsErr || !batchItems || batchItems.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'La tanda no tiene insumos configurados para descontar.' })
    }

    // 3. Fracción consumida de la tanda
    const portionFraction = piecesCount / Number(yld.yield_units)

    // 4. Registrar en piece_waste_logs
    const { data: logEntry, error: logErr } = await supabase
      .from('piece_waste_logs')
      .insert({
        recipe_yield_id: yld.id,
        pieces_count: piecesCount,
        reason: dto.reason,
        notes: dto.notes || `Descargo rápido de ${piecesCount} ${yld.size_name}`,
        profile_id: adminUser.user.id
      })
      .select('id')
      .single()

    if (logErr || !logEntry) {
      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: { error: { code: 'INTERNAL_ERROR', message: `Error al registrar bitácora: ${logErr?.message}`, request_id: requestId } }
      })
    }

    // 5. Descontar cada insumo en almacén y registrar en inventory_movements
    const deductedMaterials: Array<{ material_id: number; material_name: string; unit: string; quantity_deducted: number }> = []

    for (const item of batchItems) {
      const mat = item.raw_materials as { id: number; name: string | null; unit: string | null; stock: number | null } | null
      if (!mat) continue

      const currentStock = Number(mat.stock ?? 0)
      const qtyToDeduct = Number((Number(item.quantity_used) * portionFraction).toFixed(4))
      const newStock = Math.max(0, Number((currentStock - qtyToDeduct).toFixed(4)))

      // Actualizar stock físico en raw_materials
      await supabase.from('raw_materials').update({ stock: newStock }).eq('id', mat.id)

      // Registrar movimiento inmutable en kardex
      await supabase.from('inventory_movements').insert({
        raw_material_id: mat.id,
        order_id: null,
        type: 'waste_declaration',
        quantity_delta: -qtyToDeduct,
        stock_before: currentStock,
        stock_after: newStock,
        reason: `Descargo rápido: ${piecesCount} piezas de ${baseRec.name} (${yld.size_name}) - Motivo: ${dto.reason}`
      })

      deductedMaterials.push({
        material_id: mat.id,
        material_name: mat.name || `Insumo #${mat.id}`,
        unit: mat.unit || 'g',
        quantity_deducted: qtyToDeduct
      })
    }

    return {
      success: true,
      log_id: logEntry.id,
      pieces_deducted: piecesCount,
      yield_name: yld.size_name,
      base_recipe_name: baseRec.name,
      deducted_materials: deductedMaterials
    }
  }

  static computeProductCapacity(requirements: MaterialRequirement[], lowThreshold: number = 2): ProductCapacityResult {
    return computeProductCapacity(requirements, lowThreshold)
  }

  /**
   * Calcula en lote la capacidad de producción por insumos para todos los productos del catálogo.
   */
  static async getProductsProductionCapacity(event: H3Event, _requestId?: string) {
    await requireAdmin(event)
    return this.computeCatalogCapacityInternal(event)
  }

  /**
   * Cálculo interno de capacidad sin verificación de rol (uso exclusivo en servidor, ej. catálogo público con modo estricto).
   */
  static async computeCatalogCapacityInternal(event: H3Event) {
    const supabase = await getAdminSupabaseClient(event)
    const lowThreshold = (await SettingsService.getFullSettingsServer(event)).commerce.low_capacity_threshold_units

    const [
      { data: products },
      { data: mappings },
      { data: packagings },
      { data: directRecipes }
    ] = await Promise.all([
      supabase.from('products').select('id, name, price, image_url'),
      supabase.from('product_recipe_mappings').select(`
        product_id,
        units_contained,
        recipe_yields (
          yield_units,
          base_recipes (
            base_recipe_items (
              quantity_used,
              raw_materials ( id, name, unit, stock )
            )
          )
        )
      `),
      supabase.from('product_packaging_items').select(`
        product_id,
        quantity_used,
        raw_materials ( id, name, unit, stock )
      `),
      supabase.from('recipe_items').select(`
        product_id,
        quantity_used,
        raw_materials ( id, name, unit, stock )
      `)
    ])

    if (!products || products.length === 0) {
      return { success: true, data: {} as Record<number, {
        product_id: number
        status: 'out_of_materials' | 'low_materials' | 'ok' | 'no_recipe'
        producible_units: number | null
        limiting_material: { material_name: string; unit: string; required: number; available: number } | null
        critical_materials: Array<{ material_name: string; unit: string; required: number; available: number }>
      }>, items: [] }
    }

    type MaterialRef = { id: number; name: string | null; unit: string | null; stock: number | null } | null

    type MappingRow = typeof mappings extends Array<infer T> | null ? T : never
    const mappingsByProduct = new Map<number, MappingRow[]>()
    for (const m of mappings || []) {
      const pid = Number(m.product_id)
      const list = mappingsByProduct.get(pid) || []
      list.push(m)
      mappingsByProduct.set(pid, list)
    }

    const packagingsByProduct = new Map<number, Array<{ quantity_used: number; raw_materials: MaterialRef }>>()
    for (const pkg of packagings || []) {
      const pid = Number(pkg.product_id)
      const list = packagingsByProduct.get(pid) || []
      list.push({
        quantity_used: Number(pkg.quantity_used ?? 0),
        raw_materials: pkg.raw_materials as MaterialRef
      })
      packagingsByProduct.set(pid, list)
    }

    const directByProduct = new Map<number, Array<{ quantity_used: number; raw_materials: MaterialRef }>>()
    for (const dr of directRecipes || []) {
      const pid = Number(dr.product_id)
      const list = directByProduct.get(pid) || []
      list.push({
        quantity_used: Number(dr.quantity_used ?? 0),
        raw_materials: dr.raw_materials as MaterialRef
      })
      directByProduct.set(pid, list)
    }

    const capacityMap: Record<number, {
      product_id: number
      status: 'out_of_materials' | 'low_materials' | 'ok' | 'no_recipe'
      producible_units: number | null
      limiting_material: { material_name: string; unit: string; required: number; available: number } | null
      critical_materials: Array<{ material_name: string; unit: string; required: number; available: number }>
    }> = {}

    const detailedItems: Array<{
      product_id: number
      product_name: string
      price: number
      image_url: string | null
      status: 'out_of_materials' | 'low_materials' | 'ok' | 'no_recipe'
      producible_units: number | null
      limiting_material: { material_name: string; unit: string; required: number; available: number } | null
      critical_materials: Array<{ material_name: string; unit: string; required: number; available: number }>
    }> = []

    for (const prod of products) {
      const rawReqs: MaterialRequirement[] = []
      const prodMappings = mappingsByProduct.get(prod.id) || []

      for (const mapping of prodMappings) {
        if (!mapping.recipe_yields) continue
        const yld = mapping.recipe_yields as {
          yield_units: number
          base_recipes: {
            base_recipe_items: Array<{
              quantity_used: number
              raw_materials: MaterialRef
            }>
          } | null
        }

        const fraction = Number(mapping.units_contained) / Number(yld.yield_units || 1)
        const batchItems = yld.base_recipes?.base_recipe_items || []

        for (const it of batchItems) {
          const mat = it.raw_materials
          if (!mat) continue
          rawReqs.push({
            material_id: mat.id,
            material_name: mat.name || 'Insumo',
            unit: mat.unit || 'g',
            required: Number((Number(it.quantity_used) * fraction).toFixed(4)),
            available: Number(mat.stock ?? 0)
          })
        }
      }

      const prodPackagings = packagingsByProduct.get(prod.id) || []
      for (const pkg of prodPackagings) {
        const mat = pkg.raw_materials
        if (!mat) continue
        rawReqs.push({
          material_id: mat.id,
          material_name: mat.name || 'Empaque',
          unit: mat.unit || 'und',
          required: Number(pkg.quantity_used),
          available: Number(mat.stock ?? 0)
        })
      }

      if (prodMappings.length === 0 && prodPackagings.length === 0) {
        const prodDirect = directByProduct.get(prod.id) || []
        for (const dr of prodDirect) {
          const mat = dr.raw_materials
          if (!mat) continue
          rawReqs.push({
            material_id: mat.id,
            material_name: mat.name || 'Insumo directo',
            unit: mat.unit || 'g',
            required: Number(dr.quantity_used ?? 0),
            available: Number(mat.stock ?? 0)
          })
        }
      }

      const reqs = mergeMaterialRequirements(rawReqs)
      const computed = this.computeProductCapacity(reqs, lowThreshold)
      const entry = {
        product_id: prod.id,
        ...computed
      }
      capacityMap[prod.id] = entry
      detailedItems.push({
        product_id: prod.id,
        product_name: prod.name,
        price: Number(prod.price) || 0,
        image_url: prod.image_url,
        ...computed
      })
    }

    return {
      success: true,
      data: capacityMap,
      items: detailedItems
    }
  }

  /**
   * Evalúa qué productos comerciales están sin insumos (0) o por agotarse (1-2 unidades posibles).
   * Sirve para el panel del Dashboard Administrativo.
   */
  static async getAtRiskProducts(event: H3Event, requestId?: string) {
    const result = await this.getProductsProductionCapacity(event, requestId)
    const atRiskList = result.items
      .filter((item) => item.status === 'out_of_materials' || item.status === 'low_materials')
      .sort((a, b) => (a.producible_units ?? 0) - (b.producible_units ?? 0))

    return {
      success: true,
      data: atRiskList
    }
  }
  /**
   * Helper aritmético interno para calcular costos de tanda y rendimientos sin desbordamiento de punto flotante.
   */
  private static calculateBatchCostDetail(rec: BaseRecipeQueryRecord): BaseRecipeDetail {
    const laborCostCents = solesToCents(rec.labor_cost || 0)
    const utilitiesCostCents = solesToCents(rec.utilities_cost || 0)
    const cifCents = laborCostCents + utilitiesCostCents

    let materialsTotalCents = 0
    const calculatedItems: BaseRecipeItemDetail[] = (rec.base_recipe_items || []).map((it) => {
      const mat = it.raw_materials
      const purchasePriceCents = solesToCents(mat?.purchase_price ?? 0)
      const purchaseQty = Number(mat?.purchase_quantity ?? 1)
      const costPerUnitCents = purchaseQty > 0 ? purchasePriceCents / purchaseQty : 0
      const quantityUsed = Number(it.quantity_used ?? 0)
      const itemCostCents = Math.round(costPerUnitCents * quantityUsed)
      materialsTotalCents += itemCostCents

      return {
        id: it.id,
        base_recipe_id: rec.id,
        raw_material_id: it.raw_material_id,
        material_name: mat?.name ?? 'Desconocido',
        unit: mat?.unit ?? 'g',
        purchase_price: Number(mat?.purchase_price ?? 0),
        purchase_quantity: purchaseQty,
        quantity_used: quantityUsed,
        cost_per_unit: Number((costPerUnitCents / 100).toFixed(4)),
        item_total_cost: Number(centsToSoles(itemCostCents))
      }
    })

    const totalBatchCostCents = materialsTotalCents + cifCents

    const calculatedYields: RecipeYieldDetail[] = (rec.recipe_yields || []).map((y) => {
      const units = Math.max(1, Number(y.yield_units || 1))
      const unitCostCents = Math.round(totalBatchCostCents / units)
      return {
        id: y.id,
        base_recipe_id: rec.id,
        size_name: y.size_name,
        yield_units: units,
        unit_cost: Number(centsToSoles(unitCostCents))
      }
    })

    return {
      id: rec.id,
      name: rec.name,
      description: rec.description,
      labor_cost: Number(centsToSoles(laborCostCents)),
      utilities_cost: Number(centsToSoles(utilitiesCostCents)),
      cif_total: Number(centsToSoles(cifCents)),
      materials_total_cost: Number(centsToSoles(materialsTotalCents)),
      total_batch_cost: Number(centsToSoles(totalBatchCostCents)),
      created_at: rec.created_at,
      updated_at: rec.updated_at,
      items: calculatedItems,
      yields: calculatedYields
    }
  }
}

export interface MaterialStockRow {
  id: number
  name: string | null
  stock: number | null
  unit: string | null
}

export interface InventoryShortageWarning {
  material_id: number
  name: string
  unit: string
  have: number
  need: number
  after: number
}

export interface InventoryDeductionPlanItem {
  material_id: number
  name: string
  unit: string
  needed: number
  stock_before: number
  stock_after: number
}

export type InventoryDeductionEvaluation =
  | {
      ok: true
      deductions: InventoryDeductionPlanItem[]
      warnings: InventoryShortageWarning[]
    }
  | {
      ok: false
      blockingShortage: InventoryShortageWarning
    }

/**
 * Evalúa el descuento de insumos al pasar un pedido a producción.
 * - Si strict === true: bloquea en el primer insumo con stock insuficiente.
 * - Si strict === false (Opción 2 por defecto): permite saldo negativo (stock_before - needed)
 *   y retorna advertencias informativas sin bloquear la orden.
 */
export function evaluateInventoryDeduction(
  materials: MaterialStockRow[],
  neededMap: Map<number, number>,
  strict: boolean
): InventoryDeductionEvaluation {
  const deductions: InventoryDeductionPlanItem[] = []
  const warnings: InventoryShortageWarning[] = []

  for (const mat of materials) {
    const needed = Number((neededMap.get(mat.id) || 0).toFixed(4))
    const stockBefore = Number(mat.stock ?? 0)
    const stockAfter = Number((stockBefore - needed).toFixed(4))
    const materialName = mat.name ?? `Insumo #${mat.id}`
    const materialUnit = mat.unit ?? 'und'

    if (stockBefore < needed) {
      const shortage: InventoryShortageWarning = {
        material_id: mat.id,
        name: materialName,
        unit: materialUnit,
        have: stockBefore,
        need: needed,
        after: stockAfter
      }
      if (strict) {
        return { ok: false, blockingShortage: shortage }
      }
      warnings.push(shortage)
    }

    deductions.push({
      material_id: mat.id,
      name: materialName,
      unit: materialUnit,
      needed,
      stock_before: stockBefore,
      stock_after: stockAfter
    })
  }

  return { ok: true, deductions, warnings }
}

/**
 * Calcula el nuevo saldo de almacén al registrar una compra/reposición (+ Compra).
 * Ejemplo: stock actual -500 g + compra 1000 g = +500 g.
 */
export function computeRestockBalance(currentStock: number, quantityAdded: number): {
  stock_before: number
  quantity_delta: number
  stock_after: number
} {
  const before = Number(currentStock || 0)
  const delta = Number(quantityAdded || 0)
  const after = Number((before + delta).toFixed(4))
  return {
    stock_before: before,
    quantity_delta: delta,
    stock_after: after
  }
}

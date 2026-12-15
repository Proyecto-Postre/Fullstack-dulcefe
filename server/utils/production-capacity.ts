export type ProductionCapacityStatus = 'out_of_materials' | 'low_materials' | 'ok' | 'no_recipe'

export interface MaterialRequirement {
  material_name: string
  unit: string
  required: number
  available: number
}

export interface ProductCapacityResult {
  status: ProductionCapacityStatus
  producible_units: number | null
  limiting_material: MaterialRequirement | null
  critical_materials: MaterialRequirement[]
}

/**
 * Calcula la capacidad estimada de producción de un producto a partir de sus requerimientos de insumos/empaques.
 * - 0 unidades -> out_of_materials (Sin insumos)
 * - 1 a 2 unidades -> low_materials (Por agotarse)
 * - >= 3 unidades -> ok
 * - Sin requerimientos -> no_recipe
 */
export function computeProductCapacity(
  requirements: MaterialRequirement[],
  lowCapacityThreshold: number = 2
): ProductCapacityResult {
  const validReqs = requirements.filter((r) => Number(r.required) > 0)
  if (validReqs.length === 0) {
    return {
      status: 'no_recipe',
      producible_units: null,
      limiting_material: null,
      critical_materials: []
    }
  }

  let minUnits = Infinity
  let limiting: MaterialRequirement | null = null
  const critical: MaterialRequirement[] = []

  for (const req of validReqs) {
    const available = Math.max(0, Number(req.available ?? 0))
    const required = Number(req.required)
    const possible = Math.floor(available / required)

    if (possible < minUnits) {
      minUnits = possible
      limiting = {
        material_name: req.material_name,
        unit: req.unit,
        required: Number(required.toFixed(4)),
        available: Number(available.toFixed(4))
      }
    }

    if (available < required) {
      critical.push({
        material_name: req.material_name,
        unit: req.unit,
        required: Number(required.toFixed(4)),
        available: Number(available.toFixed(4))
      })
    }
  }

  const producibleUnits = Number.isFinite(minUnits) ? minUnits : 0
  if (producibleUnits === 0) {
    return {
      status: 'out_of_materials',
      producible_units: 0,
      limiting_material: limiting,
      critical_materials: critical
    }
  }

  const safeLowThreshold = Math.max(1, Math.floor(Number(lowCapacityThreshold) || 2))
  if (producibleUnits <= safeLowThreshold) {
    return {
      status: 'low_materials',
      producible_units: producibleUnits,
      limiting_material: limiting,
      critical_materials: limiting ? [limiting] : []
    }
  }

  return {
    status: 'ok',
    producible_units: producibleUnits,
    limiting_material: limiting,
    critical_materials: []
  }
}

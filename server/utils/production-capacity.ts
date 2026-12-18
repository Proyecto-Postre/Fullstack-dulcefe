export type ProductionCapacityStatus = 'out_of_materials' | 'low_materials' | 'ok' | 'no_recipe'

export interface MaterialRequirement {
  material_id?: number
  material_name: string
  unit: string
  required: number
  available: number
}

/**
 * Agrupa requerimientos de insumos repetidos entre múltiples tandas/empaques de un mismo producto
 * (ej. huevo usado tanto en Masa Sablée como en Crema Pastelera) sumando su `required` total.
 */
export function mergeMaterialRequirements(requirements: MaterialRequirement[]): MaterialRequirement[] {
  const merged = new Map<string, MaterialRequirement>()

  for (const req of requirements) {
    const required = Number(req.required)
    if (!Number.isFinite(required) || required <= 0) continue

    const key = req.material_id !== undefined
      ? `id:${req.material_id}`
      : `name:${req.material_name.trim().toLowerCase()}|${req.unit.trim().toLowerCase()}`

    const existing = merged.get(key)
    if (existing) {
      existing.required = Number((existing.required + required).toFixed(4))
    } else {
      merged.set(key, {
        material_id: req.material_id,
        material_name: req.material_name,
        unit: req.unit,
        required: Number(required.toFixed(4)),
        available: Number(req.available ?? 0)
      })
    }
  }

  return Array.from(merged.values())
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

import { describe, it, expect } from 'vitest'
import {
  mergeMaterialRequirements,
  computeProductCapacity,
  type MaterialRequirement
} from '../../server/utils/production-capacity'

describe('Composición Multi-Tanda y Capacidad de Producción', () => {
  it('agrupa insumos repetidos entre múltiples bases compartidas (ej. Masa Sablée + Crema Pastelera)', () => {
    // Mini Tartaletas de Maracuyá x30 (1 tanda completa):
    // - Masa Sablée: 1 huevo, 125g margarina, 250g harina
    // - Crema Pastelera: 3 huevos, 60g margarina, 50g maicena
    // - Cobertura Maracuyá: 10g maicena, 150g maracuyá
    const rawReqs: MaterialRequirement[] = [
      { material_id: 20, material_name: 'Huevo', unit: 'und', required: 1, available: 3 },
      { material_id: 12, material_name: 'Margarina', unit: 'g', required: 125, available: 1000 },
      { material_id: 10, material_name: 'Harina', unit: 'g', required: 250, available: 2000 },
      { material_id: 20, material_name: 'Huevo', unit: 'und', required: 3, available: 3 },
      { material_id: 12, material_name: 'Margarina', unit: 'g', required: 60, available: 1000 },
      { material_id: 11, material_name: 'Maicena', unit: 'g', required: 50, available: 1000 },
      { material_id: 11, material_name: 'Maicena', unit: 'g', required: 10, available: 1000 },
      { material_id: 63, material_name: 'Maracuyá', unit: 'g', required: 150, available: 1000 }
    ]

    const merged = mergeMaterialRequirements(rawReqs)

    const egg = merged.find((r) => r.material_id === 20)
    const marg = merged.find((r) => r.material_id === 12)
    const maicena = merged.find((r) => r.material_id === 11)

    expect(egg?.required).toBe(4)
    expect(marg?.required).toBe(185)
    expect(maicena?.required).toBe(60)
    expect(merged).toHaveLength(5)

    // Con 3 huevos disponibles y 4 requeridos en total (1 + 3), debe reportar 0 producibles (out_of_materials)
    const capacity = computeProductCapacity(merged, 2)
    expect(capacity.status).toBe('out_of_materials')
    expect(capacity.producible_units).toBe(0)
    expect(capacity.limiting_material?.material_name).toBe('Huevo')
    expect(capacity.limiting_material?.required).toBe(4)
  })

  it('calcula correctamente unidades producibles cuando hay stock suficiente para todas las bases combinadas', () => {
    const rawReqs: MaterialRequirement[] = [
      { material_id: 20, material_name: 'Huevo', unit: 'und', required: 1, available: 12 },
      { material_id: 20, material_name: 'Huevo', unit: 'und', required: 3, available: 12 },
      { material_id: 42, material_name: 'Caja de bocaditos', unit: 'und', required: 2, available: 10 }
    ]

    const merged = mergeMaterialRequirements(rawReqs)
    const capacity = computeProductCapacity(merged, 2)

    // 12 / 4 = 3 unidades por huevo; 10 / 2 = 5 unidades por caja -> mínimo = 3 -> status ok
    expect(capacity.status).toBe('ok')
    expect(capacity.producible_units).toBe(3)
    expect(capacity.limiting_material?.material_name).toBe('Huevo')
  })

  it('normaliza stock negativo de ERP Opción 2 a 0 producibles sin valores negativos', () => {
    const merged = mergeMaterialRequirements([
      { material_id: 33, material_name: 'Margarina para hojaldre', unit: 'g', required: 200, available: -400 }
    ])
    const capacity = computeProductCapacity(merged, 2)
    expect(capacity.status).toBe('out_of_materials')
    expect(capacity.producible_units).toBe(0)
  })
})

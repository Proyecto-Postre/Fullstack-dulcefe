import { describe, it, expect } from 'vitest'
import {
  evaluateInventoryDeduction,
  computeRestockBalance,
  type MaterialStockRow
} from '../../server/utils/inventory-deduction'

describe('ERP Opción 2: Inventario Flexible con Stock Negativo y + Compra', () => {
  const baseMaterials: MaterialStockRow[] = [
    { id: 1, name: 'Harina sin preparar', stock: 1000, unit: 'g' },
    { id: 2, name: 'Margarina', stock: 100, unit: 'g' },
    { id: 3, name: 'Huevo', stock: 0, unit: 'und' }
  ]

  describe('evaluateInventoryDeduction', () => {
    it('descuenta sin advertencias cuando hay stock suficiente (modo flexible o estricto)', () => {
      const needed = new Map<number, number>([
        [1, 310],
        [2, 80]
      ])

      const flexRes = evaluateInventoryDeduction(baseMaterials.slice(0, 2), needed, false)
      expect(flexRes.ok).toBe(true)
      if (flexRes.ok) {
        expect(flexRes.warnings).toHaveLength(0)
        expect(flexRes.deductions).toEqual([
          { material_id: 1, name: 'Harina sin preparar', unit: 'g', needed: 310, stock_before: 1000, stock_after: 690 },
          { material_id: 2, name: 'Margarina', unit: 'g', needed: 80, stock_before: 100, stock_after: 20 }
        ])
      }

      const strictRes = evaluateInventoryDeduction(baseMaterials.slice(0, 2), needed, true)
      expect(strictRes.ok).toBe(true)
    })

    it('en modo flexible (strict = false) permite saldo negativo y retorna advertencias informativas', () => {
      const needed = new Map<number, number>([
        [1, 500],
        [2, 250],
        [3, 4]
      ])

      const res = evaluateInventoryDeduction(baseMaterials, needed, false)
      expect(res.ok).toBe(true)
      if (res.ok) {
        expect(res.deductions.find((d) => d.material_id === 1)?.stock_after).toBe(500)
        expect(res.deductions.find((d) => d.material_id === 2)?.stock_after).toBe(-150)
        expect(res.deductions.find((d) => d.material_id === 3)?.stock_after).toBe(-4)

        expect(res.warnings).toHaveLength(2)
        expect(res.warnings[0]).toEqual({
          material_id: 2,
          name: 'Margarina',
          unit: 'g',
          have: 100,
          need: 250,
          after: -150
        })
        expect(res.warnings[1]).toEqual({
          material_id: 3,
          name: 'Huevo',
          unit: 'und',
          have: 0,
          need: 4,
          after: -4
        })
      }
    })

    it('en modo estricto (strict = true) bloquea en el primer insumo con faltante', () => {
      const needed = new Map<number, number>([
        [1, 500],
        [2, 250],
        [3, 4]
      ])

      const res = evaluateInventoryDeduction(baseMaterials, needed, true)
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.blockingShortage).toEqual({
          material_id: 2,
          name: 'Margarina',
          unit: 'g',
          have: 100,
          need: 250,
          after: -150
        })
      }
    })

    it('maneja stock inicial negativo acumulado correctamente en modo flexible', () => {
      const negativeMaterials: MaterialStockRow[] = [
        { id: 2, name: 'Margarina', stock: -150, unit: 'g' }
      ]
      const needed = new Map<number, number>([[2, 200]])

      const res = evaluateInventoryDeduction(negativeMaterials, needed, false)
      expect(res.ok).toBe(true)
      if (res.ok) {
        expect(res.deductions[0]?.stock_after).toBe(-350)
        expect(res.warnings[0]?.after).toBe(-350)
      }
    })
  })

  describe('computeRestockBalance (+ Compra)', () => {
    it('compensa automáticamente el saldo negativo al registrar una compra (-500 + 1000 = +500)', () => {
      const result = computeRestockBalance(-500, 1000)
      expect(result).toEqual({
        stock_before: -500,
        quantity_delta: 1000,
        stock_after: 500
      })
    })

    it('suma correctamente sobre stock cero o positivo', () => {
      expect(computeRestockBalance(0, 250)).toEqual({
        stock_before: 0,
        quantity_delta: 250,
        stock_after: 250
      })
      expect(computeRestockBalance(320, 1000)).toEqual({
        stock_before: 320,
        quantity_delta: 1000,
        stock_after: 1320
      })
    })

    it('mantiene saldo negativo parcial si la compra es menor al déficit acumulado', () => {
      expect(computeRestockBalance(-800, 500)).toEqual({
        stock_before: -800,
        quantity_delta: 500,
        stock_after: -300
      })
    })
  })
})

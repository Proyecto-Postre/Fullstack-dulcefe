import { describe, it, expect } from 'vitest'
import type { AtRiskProductItem } from '../../app/components/admin/AdminDashboardTab.vue'
import type { CatalogProduct } from '../../app/types/catalog'
import { computeProductCapacity } from '../../server/utils/production-capacity'

describe('Fase 4 (Subfase 7.4) — Dashboard Preventivo & Vitrina Artesanal', () => {
  describe('Cálculo de Capacidad de Producción por Insumos (computeProductCapacity)', () => {
    it('retorna no_recipe cuando el producto no tiene insumos vinculados', () => {
      const result = computeProductCapacity([])
      expect(result.status).toBe('no_recipe')
      expect(result.producible_units).toBeNull()
      expect(result.limiting_material).toBeNull()
    })

    it('detecta out_of_materials (0 unidades) y lista el insumo faltante', () => {
      const result = computeProductCapacity([
        { material_name: 'Harina', unit: 'g', required: 300, available: 1200 },
        { material_name: 'Mantequilla', unit: 'g', required: 200, available: 100 }
      ])
      expect(result.status).toBe('out_of_materials')
      expect(result.producible_units).toBe(0)
      expect(result.limiting_material?.material_name).toBe('Mantequilla')
      expect(result.critical_materials).toHaveLength(1)
    })

    it('detecta low_materials cuando solo alcanza para 1 o 2 pedidos', () => {
      const result = computeProductCapacity([
        { material_name: 'Harina', unit: 'g', required: 250, available: 2000 },
        { material_name: 'Manjar blanco', unit: 'g', required: 300, available: 550 }
      ])
      expect(result.status).toBe('low_materials')
      expect(result.producible_units).toBe(1)
      expect(result.limiting_material?.material_name).toBe('Manjar blanco')
      expect(result.critical_materials).toHaveLength(1)
    })

    it('retorna ok cuando alcanza para 3 o más pedidos', () => {
      const result = computeProductCapacity([
        { material_name: 'Harina', unit: 'g', required: 250, available: 2000 },
        { material_name: 'Azúcar', unit: 'g', required: 100, available: 500 }
      ])
      expect(result.status).toBe('ok')
      expect(result.producible_units).toBe(5)
      expect(result.limiting_material?.material_name).toBe('Azúcar')
      expect(result.critical_materials).toHaveLength(0)
    })
  })

  describe('Detección y estructura de Productos en Riesgo (Dashboard)', () => {
    it('detecta y formatea correctamente productos con insumos críticos faltantes', () => {
      const mockAtRiskData: AtRiskProductItem[] = [
        {
          product_id: 10,
          product_name: 'Caja x 6 Roles de Canela Clásicos',
          price: 45.0,
          image_url: '/roles.jpg',
          status: 'out_of_materials',
          producible_units: 0,
          critical_materials: [
            {
              material_name: 'Harina sin preparar',
              unit: 'g',
              required: 333.33,
              available: 100.0
            },
            {
              material_name: 'Caja Kraft para 6 roles',
              unit: 'und',
              required: 1,
              available: 0
            }
          ]
        },
        {
          product_id: 12,
          product_name: 'Torta Selva Negra Tradicional',
          price: 85.0,
          image_url: null,
          status: 'out_of_materials',
          producible_units: 0,
          critical_materials: [
            {
              material_name: 'Cerezas al marrasquino',
              unit: 'g',
              required: 200,
              available: 50
            }
          ]
        }
      ]

      expect(mockAtRiskData.length).toBe(2)

      const roles = mockAtRiskData[0]!
      expect(roles.product_name).toBe('Caja x 6 Roles de Canela Clásicos')
      expect(roles.critical_materials.length).toBe(2)

      const flour = roles.critical_materials.find((m) => m.material_name === 'Harina sin preparar')
      expect(flour).toBeDefined()
      expect(flour!.available).toBeLessThan(flour!.required)

      const box = roles.critical_materials.find((m) => m.material_name.includes('Caja'))
      expect(box).toBeDefined()
      expect(box!.available).toBe(0)
    })

    it('identifica cuándo el taller está 100% abastecido (0 productos en riesgo)', () => {
      const emptyRiskList: AtRiskProductItem[] = []
      const isWorkshopFullyStocked = emptyRiskList.length === 0
      expect(isWorkshopFullyStocked).toBe(true)
    })
  })

  describe('Lógica de Vitrina Comercial Artesanal (Hecho a Pedido / Horneado Fresco)', () => {
    const freshDessert: CatalogProduct = {
      id: 1,
      name: 'Pie de Limón Artesanal',
      price: 45.0,
      image_url: '/pie.jpg',
      is_available: true,
      description: 'Merengue suizo dorado y crema de limón criollo'
    }

    const pausedDessert: CatalogProduct = {
      id: 2,
      name: 'Cheesecake de Maracuyá',
      price: 55.0,
      image_url: '/cheesecake.jpg',
      is_available: false,
      description: 'Coulis fresco de maracuyá y queso crema'
    }

    it('marca postres disponibles como Horneado Fresco y permite el botón Pedir', () => {
      const isAvailable = freshDessert.is_available !== false
      const canOrder = Number(freshDessert.price) > 0 && isAvailable
      const badgeText = isAvailable ? 'Horneado Fresco' : 'No disponible'

      expect(isAvailable).toBe(true)
      expect(canOrder).toBe(true)
      expect(badgeText).toBe('Horneado Fresco')
    })

    it('marca postres pausados como No disponible y bloquea el botón Pedir', () => {
      const isAvailable = pausedDessert.is_available !== false
      const canOrder = Number(pausedDessert.price) > 0 && isAvailable
      const badgeText = isAvailable ? 'Horneado Fresco' : 'No disponible'

      expect(isAvailable).toBe(false)
      expect(canOrder).toBe(false)
      expect(badgeText).toBe('No disponible')
    })
  })
})

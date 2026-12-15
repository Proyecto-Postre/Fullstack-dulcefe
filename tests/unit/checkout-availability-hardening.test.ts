import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { validateCheckoutProducts } from '../../server/utils/checkout-product-guard'
import { useCartStore } from '../../app/stores/cart'

describe('Blindaje de Disponibilidad y Visibilidad — Checkout & Carrito', () => {
  describe('Servidor: validateCheckoutProducts', () => {
    it('rechaza con PRODUCT_NOT_FOUND cuando la BD no devuelve productos', () => {
      const res = validateCheckoutProducts([], [10])
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe('PRODUCT_NOT_FOUND')
      }
    })

    it('rechaza con PRODUCT_NOT_FOUND cuando falta uno de los IDs solicitados', () => {
      const res = validateCheckoutProducts(
        [{ id: 1, name: 'Keke de Zanahoria', price: 42, is_available: true, is_visible: true }],
        [1, 999]
      )
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe('PRODUCT_NOT_FOUND')
        expect(res.error.message).toContain('#999')
      }
    })

    it('rechaza con PRODUCT_UNAVAILABLE cuando el producto no tiene precio válido', () => {
      const res = validateCheckoutProducts(
        [{ id: 2, name: 'Borrador sin precio', price: 0, is_available: true, is_visible: true }],
        [2]
      )
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe('PRODUCT_UNAVAILABLE')
        expect(res.error.message).toContain('Borrador sin precio')
      }
    })

    it('rechaza con PRODUCT_UNAVAILABLE cuando el producto está oculto al público (is_visible: false)', () => {
      const res = validateCheckoutProducts(
        [{ id: 3, name: 'Mini Tartaletas de Fresa', price: 48, is_available: true, is_visible: false }],
        [3]
      )
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe('PRODUCT_UNAVAILABLE')
        expect(res.error.message).toContain('visible')
      }
    })

    it('rechaza con PRODUCT_UNAVAILABLE cuando el producto está pausado temporalmente (is_available: false)', () => {
      const res = validateCheckoutProducts(
        [{ id: 4, name: 'Mini Milhojas (Caja x12)', price: 26, is_available: false, is_visible: true }],
        [4]
      )
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe('PRODUCT_UNAVAILABLE')
        expect(res.error.message).toContain('no está disponible')
      }
    })

    it('acepta productos válidos con flags true o null por defecto', () => {
      const res = validateCheckoutProducts(
        [
          { id: 10, name: 'Keke de Chocolate', price: 42, is_available: true, is_visible: true },
          { id: 11, name: 'Keke de Naranja', price: 38, is_available: null, is_visible: null }
        ],
        [10, 11]
      )
      expect(res.ok).toBe(true)
      if (res.ok) {
        expect(res.productMap.size).toBe(2)
        expect(res.productMap.get(10)?.price).toBe(42)
        expect(res.productMap.get(11)?.price).toBe(38)
      }
    })
  })

  describe('Cliente: useCartStore (addToCart & reconcileWithCatalog)', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
    })

    it('bloquea agregar al carrito productos pausados, ocultos o con precio <= 0', () => {
      const cart = useCartStore()

      expect(cart.addToCart({ id: 1, name: 'Pausado', price: 30, is_available: false, is_visible: true })).toBe(false)
      expect(cart.addToCart({ id: 2, name: 'Oculto', price: 30, is_available: true, is_visible: false })).toBe(false)
      expect(cart.addToCart({ id: 3, name: 'Sin precio', price: 0, is_available: true, is_visible: true })).toBe(false)

      expect(cart.items).toHaveLength(0)
      expect(cart.isDrawerOpen).toBe(false)
    })

    it('agrega productos disponibles y acumula cantidades correctamente', () => {
      const cart = useCartStore()

      expect(cart.addToCart({ id: 10, name: 'Keke de Vainilla', price: 38, is_available: true, is_visible: true }, 2)).toBe(true)
      expect(cart.addToCart({ id: 10, name: 'Keke de Vainilla', price: 38, is_available: true, is_visible: true }, 1)).toBe(true)

      expect(cart.items).toHaveLength(1)
      expect(cart.items[0]?.quantity).toBe(3)
      expect(cart.cartTotal).toBe(114)
    })

    it('reconcileWithCatalog retira productos pausados, ocultos o eliminados y sincroniza precios actualizados', () => {
      const cart = useCartStore()

      cart.addToCart({ id: 1, name: 'Vigente con precio viejo', price: 20 }, 2)
      cart.addToCart({ id: 2, name: 'Pausado luego', price: 35 }, 1)
      cart.addToCart({ id: 3, name: 'Ocultado luego', price: 40 }, 1)
      cart.addToCart({ id: 4, name: 'Eliminado luego', price: 50 }, 1)

      const { removed, priceUpdated } = cart.reconcileWithCatalog([
        { id: 1, name: 'Vigente con precio nuevo', price: 25, is_available: true, is_visible: true },
        { id: 2, name: 'Pausado luego', price: 35, is_available: false, is_visible: true },
        { id: 3, name: 'Ocultado luego', price: 40, is_available: true, is_visible: false }
      ])

      expect(removed).toHaveLength(3)
      expect(removed.find((r) => r.product_id === 2)?.reason).toBe('paused')
      expect(removed.find((r) => r.product_id === 3)?.reason).toBe('hidden')
      expect(removed.find((r) => r.product_id === 4)?.reason).toBe('removed')

      expect(priceUpdated).toEqual(['Vigente con precio nuevo'])
      expect(cart.items).toHaveLength(1)
      expect(cart.items[0]?.name).toBe('Vigente con precio nuevo')
      expect(cart.items[0]?.price).toBe(25)
      expect(cart.items[0]?.quantity).toBe(2)
      expect(cart.cartTotal).toBe(50)
    })
  })
})

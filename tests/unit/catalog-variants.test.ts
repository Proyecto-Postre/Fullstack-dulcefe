import { describe, it, expect } from 'vitest'
import { groupCatalogProducts, extractVariantParts } from '../../app/composables/useCatalog'
import type { CatalogProduct } from '../../app/types/catalog'

describe('Catalog Variants Grouping — Dulce Fe', () => {
  it('extrae correctamente el nombre base y etiqueta de presentación', () => {
    expect(extractVariantParts('Mini Alfajores Clásicos (Caja x25)')).toEqual({
      baseName: 'Mini Alfajores Clásicos',
      label: 'Caja x25'
    })
    expect(extractVariantParts('Torta Tres Leches')).toEqual({
      baseName: 'Torta Tres Leches',
      label: null
    })
  })

  it('agrupa variantes por parent_product_id manteniendo precios independientes', () => {
    const products: CatalogProduct[] = [
      { id: 10, name: 'Mini Alfajores Clásicos (Caja x25)', price: 18, stock: 10, image_url: null, category_id: 'bocaditos', variant_label: 'Caja x25' },
      { id: 11, name: 'Mini Alfajores Clásicos (Caja x50)', price: 32, stock: 10, image_url: null, category_id: 'bocaditos', parent_product_id: 10, variant_label: 'Caja x50' },
      { id: 12, name: 'Mini Alfajores Clásicos (Caja x100)', price: 60, stock: 10, image_url: null, category_id: 'bocaditos', parent_product_id: 10, variant_label: 'Caja x100' }
    ]

    const groups = groupCatalogProducts(products)
    expect(groups).toHaveLength(1)
    expect(groups[0]?.displayName).toBe('Mini Alfajores Clásicos')
    expect(groups[0]?.variants.map(v => v.label)).toEqual(['Caja x25', 'Caja x50', 'Caja x100'])
    expect(groups[0]?.variants.map(v => v.product.price)).toEqual([18, 32, 60])
  })

  it('agrupa por patrón de nombre cuando aún no hay parent_product_id y no mezcla productos distintos', () => {
    const products: CatalogProduct[] = [
      { id: 1, name: 'Mini Alfajores Clásicos (Caja x50)', price: 32, stock: 5, image_url: null, category_id: 'bocaditos' },
      { id: 2, name: 'Mini Alfajores Clásicos (Caja x25)', price: 18, stock: 5, image_url: null, category_id: 'bocaditos' },
      { id: 3, name: 'Mini Alfajores Chocochip (Caja x25)', price: 23, stock: 5, image_url: null, category_id: 'bocaditos' },
      { id: 4, name: 'Mini Alfajores Chocochip (Caja x50)', price: 42, stock: 5, image_url: null, category_id: 'bocaditos' },
      { id: 5, name: 'Tarta de Frutos Rojos', price: 110, stock: 3, image_url: null, category_id: 'tartaletas', portions: 8 }
    ]

    const groups = groupCatalogProducts(products)
    expect(groups).toHaveLength(3)
    expect(groups[0]?.displayName).toBe('Mini Alfajores Clásicos')
    expect(groups[0]?.primaryProduct.price).toBe(18)
    expect(groups[0]?.variants).toHaveLength(2)
    expect(groups[1]?.displayName).toBe('Mini Alfajores Chocochip')
    expect(groups[1]?.primaryProduct.price).toBe(23)
    expect(groups[2]?.displayName).toBe('Tarta de Frutos Rojos')
    expect(groups[2]?.variants).toHaveLength(1)
  })

  it('oculta productos con is_visible = false pero mantiene los con is_available = false', () => {
    const products: CatalogProduct[] = [
      { id: 1, name: 'Postre Visible Disponible', price: 20, stock: 5, image_url: null, is_visible: true, is_available: true },
      { id: 2, name: 'Postre Pausado', price: 25, stock: 5, image_url: null, is_visible: true, is_available: false },
      { id: 3, name: 'Postre Oculto', price: 30, stock: 5, image_url: null, is_visible: false, is_available: true }
    ]

    const groups = groupCatalogProducts(products)
    expect(groups).toHaveLength(2)
    expect(groups.map(g => g.displayName)).toEqual(['Postre Visible Disponible', 'Postre Pausado'])
    expect(groups[1]?.primaryProduct.is_available).toBe(false)
  })
})

import { ref, computed, type ComputedRef } from 'vue'
import type { CatalogProduct, CatalogCategory } from '../types/catalog'
import { useCartStore } from '../stores/cart'
import { toast } from 'vue-sonner'

export function normalizeCatalogText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export interface CatalogSection {
  id: string
  name: string
  icon: string
  products: CatalogProduct[]
}

export interface CatalogProductVariant {
  label: string
  product: CatalogProduct
}

export interface CatalogProductGroup {
  id: string
  key: string
  displayName: string
  primaryProduct: CatalogProduct
  variants: CatalogProductVariant[]
}

const VARIANT_NAME_REGEX = /^(.+?)\s+\((Caja\s+x\d+|x\d+|\d+\s*(?:porc\.?|porciones))\)$/i

const EXACT_UNIT_CATEGORIES = new Set([
  'bocaditos-eventos',
  'bocaditos',
  'cajas-degustacion',
  'boxes',
  'cuchareables',
  'postres-individuales'
])

const APPROX_PORTION_CATEGORIES = new Set([
  'tortas-y-pies',
  'tortas',
  'tartaletas'
])

const EXACT_UNIT_PATTERN = /\b(caja\s*x\d+|pack\s*x\d+|x\d+|docena|ciento|unidad(?:es)?|vaso|mini)\b/i
const APPROX_PORTION_PATTERN = /\b(torta|keke|queque|pie|pai|tarta|tartaleta|cheesecake|budin|molde)\b/i

export interface ProductQuantityDisplay {
  isApproximate: boolean
  fieldLabel: 'Porciones' | 'Cantidad'
  valueLabel: string
  shortLabel: string
}

/**
 * Determina si el producto se mide en porciones aproximadas (tortas, kekes, pies)
 * o en unidades exactas (bocaditos, cajas, docenas, cientos, individuales).
 */
export function isApproximatePortionProduct(
  product?: Pick<CatalogProduct, 'category_id' | 'name' | 'variant_label'> | null
): boolean {
  if (!product) return false
  const cat = normalizeCatalogText(product.category_id || '')
  const nameNorm = normalizeCatalogText(product.name || '')
  const variantNorm = normalizeCatalogText(product.variant_label || '')
  const combined = `${nameNorm} ${variantNorm}`.trim()

  if (EXACT_UNIT_PATTERN.test(combined)) {
    return false
  }
  if (EXACT_UNIT_CATEGORIES.has(cat)) {
    return false
  }
  if (APPROX_PORTION_CATEGORIES.has(cat)) {
    return true
  }
  return APPROX_PORTION_PATTERN.test(nameNorm)
}

/**
 * Formatea la cantidad o porciones de un producto sin agregar "aprox." en productos de conteo exacto.
 */
export function formatProductQuantity(
  product?: Pick<CatalogProduct, 'portions' | 'category_id' | 'name' | 'variant_label'> | null
): ProductQuantityDisplay | null {
  if (!product || product.portions === null || product.portions === undefined) return null
  const amount = Number(product.portions)
  if (!Number.isFinite(amount) || amount <= 0) return null

  if (isApproximatePortionProduct(product)) {
    return {
      isApproximate: true,
      fieldLabel: 'Porciones',
      valueLabel: `${amount} ${amount === 1 ? 'porción aprox.' : 'porciones aprox.'}`,
      shortLabel: `${amount} aprox.`
    }
  }

  return {
    isApproximate: false,
    fieldLabel: 'Cantidad',
    valueLabel: `${amount} ${amount === 1 ? 'unidad' : 'unidades'}`,
    shortLabel: `${amount} ${amount === 1 ? 'unidad' : 'unidades'}`
  }
}

export function extractVariantParts(name: string): { baseName: string; label: string | null } {
  const trimmed = (name || '').trim()
  const match = trimmed.match(VARIANT_NAME_REGEX)
  if (!match || !match[1] || !match[2]) {
    return { baseName: trimmed, label: null }
  }
  return { baseName: match[1].trim(), label: match[2].trim() }
}

export function groupCatalogProducts(
  products: CatalogProduct[],
  options?: { includeHidden?: boolean }
): CatalogProductGroup[] {
  if (!Array.isArray(products) || products.length === 0) return []
  const includeHidden = Boolean(options?.includeHidden)

  const hasExplicitParent = new Set<number>()
  for (const p of products) {
    if (p.parent_product_id) {
      hasExplicitParent.add(Number(p.parent_product_id))
    }
  }

  const groupMap = new Map<string, { displayName: string; items: Array<{ label: string; product: CatalogProduct }> }>()
  const orderedKeys: string[] = []

  for (const product of products) {
    if (!product || !product.name) continue
    if (!includeHidden && product.is_visible === false) continue
    const parsed = extractVariantParts(product.name)
    let groupKey: string
    let displayName: string
    let variantLabel: string

    if (product.parent_product_id) {
      groupKey = `parent:${product.parent_product_id}`
      displayName = parsed.baseName
      variantLabel = product.variant_label?.trim() || parsed.label || `${product.portions || 1} u.`
    } else if (hasExplicitParent.has(product.id)) {
      groupKey = `parent:${product.id}`
      displayName = parsed.baseName
      variantLabel = product.variant_label?.trim() || parsed.label || `${product.portions || 1} u.`
    } else if (parsed.label) {
      groupKey = `name:${normalizeCatalogText(parsed.baseName)}:${product.category_id || ''}`
      displayName = parsed.baseName
      variantLabel = product.variant_label?.trim() || parsed.label
    } else {
      groupKey = `single:${product.id}`
      displayName = product.name
      variantLabel = product.variant_label?.trim() || (product.portions ? `${product.portions} porc.` : 'Estándar')
    }

    if (!groupMap.has(groupKey)) {
      groupMap.set(groupKey, { displayName, items: [] })
      orderedKeys.push(groupKey)
    }

    groupMap.get(groupKey)!.items.push({ label: variantLabel, product })
  }

  return orderedKeys.map((key) => {
    const entry = groupMap.get(key)!
    const sorted = [...entry.items].sort((a, b) => Number(a.product.price) - Number(b.product.price))
    const primary = sorted[0]!.product
    const finalName = sorted.length > 1 ? entry.displayName : primary.name

    return {
      id: key,
      key,
      displayName: finalName,
      primaryProduct: primary,
      variants: sorted
    }
  })
}

export function matchProductCategory(product: CatalogProduct, categoryId: string): boolean {
  if (!product) return false
  const pCat = String((product as { category_id?: string | number }).category_id || '')
  if (pCat.length > 0 && pCat === String(categoryId)) return true

  const nameNorm = normalizeCatalogText(product.name || '')
  const descNorm = normalizeCatalogText(product.description || '')
  const catLower = String(categoryId).toLowerCase()

  if (catLower === 'tortas' && (nameNorm.includes('torta') || descNorm.includes('torta') || nameNorm.includes('cake'))) return true
  if ((catLower === 'tartaletas' || catLower.includes('pie')) && (nameNorm.includes('tarta') || nameNorm.includes('pie') || descNorm.includes('tarta'))) return true
  if (catLower === 'boxes' && (nameNorm.includes('box') || descNorm.includes('box') || descNorm.includes('caja') || nameNorm.includes('regalo'))) return true
  if (catLower === 'bocaditos' && (nameNorm.includes('bocadito') || nameNorm.includes('alfajor') || nameNorm.includes('trufa') || nameNorm.includes('macaron') || descNorm.includes('bocadito'))) return true

  return false
}

export function useCatalog(
  rawProducts: ComputedRef<CatalogProduct[]>,
  rawCategories?: ComputedRef<CatalogCategory[]>
) {
  const cartStore = useCartStore()
  const searchQuery = ref<string>('')
  const selectedCategories = ref<string[]>(['todos'])
  const portionFilter = ref<string>('all')
  const priceRangeFilter = ref<string>('all')

  // Getter/Setter retrocompatible con selectedCategory (string)
  const selectedCategory = computed<string>({
    get() {
      if (selectedCategories.value.includes('todos') || selectedCategories.value.length === 0) {
        return 'todos'
      }
      if (selectedCategories.value.length === 1) {
        return selectedCategories.value[0] || 'todos'
      }
      return 'multiple'
    },
    set(val: string) {
      if (!val || val === 'todos') {
        selectedCategories.value = ['todos']
      } else if (val === 'multiple') {
        // Blindaje: 'multiple' es solo un indicador de lectura, no un ID de categoría
        return
      } else {
        selectedCategories.value = [val]
      }
    }
  })

  function toggleCategory(catId: string): void {
    if (catId === 'todos') {
      selectedCategories.value = ['todos']
      return
    }

    const current = selectedCategories.value.filter(id => id !== 'todos')
    const exists = current.includes(catId)

    if (exists) {
      const remaining = current.filter(id => id !== catId)
      selectedCategories.value = remaining.length === 0 ? ['todos'] : remaining
    } else {
      selectedCategories.value = [...current, catId]
    }
  }

  function setOnlyCategory(catId: string): void {
    if (!catId || catId === 'todos') {
      selectedCategories.value = ['todos']
    } else {
      selectedCategories.value = [catId]
    }
  }

  function isCategoryActive(catId: string): boolean {
    if (catId === 'todos') {
      return selectedCategories.value.includes('todos') || selectedCategories.value.length === 0
    }
    return selectedCategories.value.includes(catId)
  }

  const categories = computed<CatalogCategory[]>(() => {
    const list = rawCategories?.value
    // Si no se proporcionaron categorías o la tabla en BD está vacía, no mostrar filtros en duro
    if (!list || list.length === 0) {
      return []
    }
    return [
      { id: 'todos', name: 'Todos los Postres', icon: 'lucide:sparkles' },
      ...list
    ]
  })

  const isAllSelected = computed<boolean>(() => {
    return selectedCategories.value.includes('todos') || selectedCategories.value.length === 0
  })

  const filteredProducts = computed<CatalogProduct[]>(() => {
    const list = rawProducts.value || []
    if (!Array.isArray(list) || list.length === 0) return []

    const q = normalizeCatalogText(searchQuery.value)

    return list.filter((product: CatalogProduct) => {
      if (!product || !product.name || product.is_visible === false) return false
      const nameNorm = normalizeCatalogText(product.name)
      const descNorm = normalizeCatalogText(product.description || '')

      // 1. Filtro por búsqueda de texto
      if (q.length > 0) {
        const matchesSearch = nameNorm.includes(q) || descNorm.includes(q)
        if (!matchesSearch) return false
      }

      // 2. Filtro por categorías seleccionadas dinámicamente
      if (!isAllSelected.value) {
        const matchesCat = selectedCategories.value.some(catId => matchProductCategory(product, catId))
        if (!matchesCat) return false
      }

      // 3. Filtro por porciones
      if (portionFilter.value !== 'all') {
        const p = product.portions ?? null
        if (portionFilter.value === '1-4') {
          if (p === null || p < 1 || p > 4) return false
        } else if (portionFilter.value === '6-10') {
          if (p === null || p < 5 || p > 10) return false
        } else if (portionFilter.value === '12+') {
          if (p === null || p < 11) return false
        }
      }

      // 4. Filtro por presupuesto / precio
      if (priceRangeFilter.value !== 'all') {
        const price = Number(product.price)
        if (priceRangeFilter.value === 'under-30') {
          if (price > 30) return false
        } else if (priceRangeFilter.value === '30-60') {
          if (price < 30 || price > 60) return false
        } else if (priceRangeFilter.value === 'above-60') {
          if (price <= 60) return false
        }
      }

      return true
    })
  })

  // Agrupación de productos por secciones de categoría (respetando sort_order del admin)
  const groupedSections = computed<CatalogSection[]>(() => {
    const prods = filteredProducts.value || []
    if (prods.length === 0) return []

    const catsList = rawCategories?.value || []
    const sections: CatalogSection[] = []
    const assignedIds = new Set<string | number>()

    // Si hay una categoría única seleccionada distinta de 'todos'
    if (selectedCategories.value.length === 1 && selectedCategories.value[0] !== 'todos') {
      const singleId = selectedCategories.value[0] || 'todos'
      const activeCat = catsList.find(c => c.id === singleId)
      return [{
        id: singleId,
        name: activeCat?.name || 'Selección',
        icon: activeCat?.icon || 'lucide:sparkles',
        products: prods
      }]
    }

    // Filtrar lista de categorías si hay selección múltiple activa
    const visibleCats = isAllSelected.value
      ? catsList
      : catsList.filter(c => selectedCategories.value.includes(c.id))

    // Para cada categoría activa de la BD (en orden de prioridad del admin)
    for (const cat of visibleCats) {
      const sectionProducts = prods.filter(p => {
        const matches = matchProductCategory(p, cat.id)
        if (matches) assignedIds.add(p.id)
        return matches
      })

      if (sectionProducts.length > 0) {
        sections.push({
          id: cat.id,
          name: cat.name,
          icon: cat.icon || 'lucide:sparkles',
          products: sectionProducts
        })
      }
    }

    // Postres sin categoría asociada (sólo si se ve 'todos' o se seleccionó 'otras')
    if (isAllSelected.value || selectedCategories.value.includes('otras')) {
      const unassigned = prods.filter(p => !assignedIds.has(p.id))
      if (unassigned.length > 0) {
        sections.push({
          id: 'otras',
          name: 'Otras Creaciones del Taller',
          icon: 'lucide:sparkles',
          products: unassigned
        })
      }
    }

    return sections
  })

  const groupedProductList = computed<CatalogProductGroup[]>(() => {
    return groupCatalogProducts(filteredProducts.value || [])
  })

  const groupedProductSections = computed(() => {
    const groups = groupedProductList.value
    if (groups.length === 0) return []

    const catsList = rawCategories?.value || []
    const result: Array<{ id: string; name: string; icon: string; groups: CatalogProductGroup[] }> = []
    const assignedKeys = new Set<string>()

    if (selectedCategories.value.length === 1 && selectedCategories.value[0] !== 'todos') {
      const singleId = selectedCategories.value[0] || 'todos'
      const activeCat = catsList.find(c => c.id === singleId)
      return [{
        id: singleId,
        name: activeCat?.name || 'Selección',
        icon: activeCat?.icon || 'lucide:sparkles',
        groups
      }]
    }

    const visibleCats = isAllSelected.value
      ? catsList
      : catsList.filter(c => selectedCategories.value.includes(c.id))

    for (const cat of visibleCats) {
      const catGroups = groups.filter(g => {
        const matches = matchProductCategory(g.primaryProduct, cat.id)
        if (matches) assignedKeys.add(g.key)
        return matches
      })
      if (catGroups.length > 0) {
        result.push({
          id: cat.id,
          name: cat.name,
          icon: cat.icon || 'lucide:sparkles',
          groups: catGroups
        })
      }
    }

    if (isAllSelected.value || selectedCategories.value.includes('otras')) {
      const unassigned = groups.filter(g => !assignedKeys.has(g.key))
      if (unassigned.length > 0) {
        result.push({
          id: 'otras',
          name: 'Otras Creaciones del Taller',
          icon: 'lucide:sparkles',
          groups: unassigned
        })
      }
    }

    return result
  })

  function handleAddToCart(product: CatalogProduct, quantity: number = 1): void {
    const qty = Math.max(1, quantity)
    const added = cartStore.addToCart(product, qty)
    if (!added) {
      toast.error('Producto no disponible', {
        description: `${product.name} no está disponible por el momento.`
      })
      return
    }
    toast.success('¡Agregado al pedido!', {
      description: `${qty > 1 ? `${qty}x ` : ''}${product.name} — S/ ${(Number(product.price) * qty).toFixed(2)}`
    })
  }

  function getProductImage(product: CatalogProduct): string {
    if (product.image_url && product.image_url.trim() !== '') {
      return product.image_url
    }
    return ''
  }

  function resetFilters(): void {
    searchQuery.value = ''
    selectedCategories.value = ['todos']
    portionFilter.value = 'all'
    priceRangeFilter.value = 'all'
  }

  return {
    searchQuery,
    selectedCategory,
    selectedCategories,
    categories,
    portionFilter,
    priceRangeFilter,
    filteredProducts,
    groupedSections,
    groupedProductList,
    groupedProductSections,
    isAllSelected,
    toggleCategory,
    setOnlyCategory,
    isCategoryActive,
    handleAddToCart,
    getProductImage,
    resetFilters
  }
}

import { ref, computed, type Ref } from 'vue'
import type { RecipeItem, AdditionalCosts, NewRecipeItemInput, RecipeApiResponse } from '../../types/recipe'
import type { ProductRow } from '../../types/catalog'

export function calculateComputedTotalCost(materialCost: number, additional: AdditionalCosts): number {
  const packaging = Number(additional.packaging) || 0
  const utilities = Number(additional.utilities) || 0
  const labor = Number(additional.labor) || 0
  return Number((materialCost + packaging + utilities + labor).toFixed(2))
}

export function calculateProfitMargin(salePrice: number, totalCost: number): number {
  return Number((salePrice - totalCost).toFixed(2))
}

export function calculateProfitMarginPercent(salePrice: number, totalCost: number): number {
  if (salePrice <= 0) return 0
  const margin = salePrice - totalCost
  return Number(((margin / salePrice) * 100).toFixed(1))
}

export function calculateSuggestedPrice(totalCost: number, targetMarginPercent: number = 30): number {
  if (totalCost <= 0) return 0
  // Margen sobre precio de venta: Precio = Costo / (1 - Margen%)
  const marginDecimal = targetMarginPercent / 100
  if (marginDecimal >= 1) return totalCost * 2
  return Number((totalCost / (1 - marginDecimal)).toFixed(2))
}

export function useAdminRecipes(
  activeProduct: Ref<ProductRow | null | undefined>,
  costingDefaults?: Ref<{
    targetMarginPercent?: number
    packaging?: number
    utilities?: number
    labor?: number
  }>
) {
  const recipeItems = ref<RecipeItem[]>([])
  const recipeTotalCost = ref<number>(0)
  const defaultCif = () => ({
    packaging: Number(costingDefaults?.value?.packaging ?? 0),
    utilities: Number(costingDefaults?.value?.utilities ?? 0),
    labor: Number(costingDefaults?.value?.labor ?? 0)
  })
  const additionalCosts = ref<AdditionalCosts>(defaultCif())
  const newRecipeItem = ref<NewRecipeItemInput>({ raw_material_id: '', quantity_used: '' })
  
  const isSubmittingRecipe = ref<boolean>(false)
  const pendingRecipe = ref<boolean>(false)
  const recipeErrorMessage = ref<string>('')
  const isExporting = ref<boolean>(false)
  const isPublishing = ref<boolean>(false)
  const publishData = ref<{ price: number }>({ price: 0 })

  const computedTotalCost = computed<number>(() => {
    return calculateComputedTotalCost(recipeTotalCost.value, additionalCosts.value)
  })

  const profitMargin = computed<number>(() => {
    const price = Number(activeProduct.value?.price || 0)
    return calculateProfitMargin(price, computedTotalCost.value)
  })

  const profitMarginPercent = computed<number>(() => {
    const price = Number(activeProduct.value?.price || 0)
    return calculateProfitMarginPercent(price, computedTotalCost.value)
  })

  const suggestedPrice = computed<number>(() => {
    const targetMargin = Number(costingDefaults?.value?.targetMarginPercent ?? 30)
    return calculateSuggestedPrice(computedTotalCost.value, targetMargin)
  })

  function resetRecipeState(): void {
    recipeItems.value = []
    recipeTotalCost.value = 0
    additionalCosts.value = defaultCif()
    publishData.value = { price: 0 }
    recipeErrorMessage.value = ''
  }

  async function fetchRecipe(): Promise<void> {
    if (!activeProduct.value?.id) {
      resetRecipeState()
      return
    }

    pendingRecipe.value = true
    recipeErrorMessage.value = ''
    const baseCif = defaultCif()
    const savedUtilities = activeProduct.value.utilities_cost
    const savedLaborMins = activeProduct.value.labor_minutes
    const savedLaborRate = activeProduct.value.labor_rate_per_minute ?? 0.15
    additionalCosts.value = {
      packaging: baseCif.packaging,
      utilities: savedUtilities != null ? Number(savedUtilities) : baseCif.utilities,
      labor: savedLaborMins != null ? Number((Number(savedLaborMins) * Number(savedLaborRate)).toFixed(2)) : baseCif.labor
    }

    try {
      const res = await $fetch<RecipeApiResponse>(`/api/recipes/${activeProduct.value.id}`)
      if (res && res.success) {
        recipeItems.value = res.data || []
        recipeTotalCost.value = Number(res.totalCost ?? res.total_cost ?? 0)
      }
    } catch (err: unknown) {
      const fetchErr = err as { data?: { statusMessage?: string }; message?: string }
      recipeErrorMessage.value = fetchErr.data?.statusMessage || fetchErr.message || 'Error al cargar receta.'
    } finally {
      pendingRecipe.value = false
    }
  }

  async function addRecipeItem(): Promise<boolean> {
    if (!activeProduct.value?.id) return false
    if (!newRecipeItem.value.raw_material_id || !newRecipeItem.value.quantity_used) {
      recipeErrorMessage.value = 'Selecciona un insumo e ingresa la cantidad.'
      return false
    }

    isSubmittingRecipe.value = true
    recipeErrorMessage.value = ''

    try {
      await $fetch('/api/recipes', {
        method: 'POST',
        body: {
          product_id: activeProduct.value.id,
          raw_material_id: Number(newRecipeItem.value.raw_material_id),
          quantity_used: Number(newRecipeItem.value.quantity_used)
        }
      })
      newRecipeItem.value = { raw_material_id: '', quantity_used: '' }
      await fetchRecipe()
      return true
    } catch (err: unknown) {
      const fetchErr = err as { data?: { statusMessage?: string }; message?: string }
      const msg = fetchErr.data?.statusMessage || fetchErr.message || 'Error al agregar insumo.'
      recipeErrorMessage.value = msg
      return false
    } finally {
      isSubmittingRecipe.value = false
    }
  }

  async function deleteRecipeItem(id: number | string): Promise<boolean> {
    recipeErrorMessage.value = ''
    try {
      await $fetch(`/api/recipes/${id}`, { method: 'DELETE' })
      await fetchRecipe()
      return true
    } catch (err: unknown) {
      const fetchErr = err as { data?: { statusMessage?: string }; message?: string }
      const msg = fetchErr.data?.statusMessage || fetchErr.message || 'Error al quitar insumo.'
      recipeErrorMessage.value = msg
      return false
    }
  }

  async function exportToExcel(): Promise<boolean> {
    if (!activeProduct.value?.id || isExporting.value) return false
    isExporting.value = true
    recipeErrorMessage.value = ''

    const params = new URLSearchParams({
      productId: String(activeProduct.value.id),
      packaging: String(additionalCosts.value.packaging || 0),
      utilities: String(additionalCosts.value.utilities || 0),
      labor: String(additionalCosts.value.labor || 0)
    })

    const url = `/api/recipes/export?${params.toString()}`
    try {
      if (typeof window === 'undefined' || typeof document === 'undefined') {
        return false
      }

      const response = await fetch(url, { credentials: 'include' })
      if (!response.ok) {
        let message = 'No se pudo generar el archivo Excel.'
        try {
          const errJson = (await response.json()) as { statusMessage?: string; message?: string }
          message = errJson.statusMessage || errJson.message || message
        } catch {
          // respuesta no JSON
        }
        recipeErrorMessage.value = message
        return false
      }

      const blob = await response.blob()
      const disposition = response.headers.get('content-disposition') || ''
      const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
      const fallbackSlug = (activeProduct.value.name || 'escandallo')
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/(^-|-$)/g, '')
      const filename = filenameMatch?.[1]
        ? decodeURIComponent(filenameMatch[1])
        : `escandallo-${fallbackSlug || activeProduct.value.id}.xlsx`

      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = filename
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
      return true
    } catch (err: unknown) {
      const fetchErr = err as { message?: string }
      recipeErrorMessage.value = fetchErr.message || 'Error al descargar el archivo Excel.'
      return false
    } finally {
      isExporting.value = false
    }
  }

  async function publishProduct(cifOverride?: {
    utilities_cost?: number
    labor_minutes?: number
    labor_rate_per_minute?: number
  }): Promise<boolean> {
    if (!activeProduct.value?.id) return false
    isPublishing.value = true

    try {
      const res = await $fetch<{ success: boolean }>(`/api/products/${activeProduct.value.id}`, {
        method: 'PUT',
        body: {
          name: activeProduct.value.name,
          price: Number(publishData.value.price),
          image_url: activeProduct.value.image_url,
          ...(cifOverride || {})
        }
      })
      return !!res.success
    } catch (err: unknown) {
      const fetchErr = err as { data?: { statusMessage?: string }; message?: string }
      recipeErrorMessage.value = fetchErr.data?.statusMessage || fetchErr.message || 'Error al publicar producto.'
      return false
    } finally {
      isPublishing.value = false
    }
  }

  return {
    recipeItems,
    recipeTotalCost,
    additionalCosts,
    newRecipeItem,
    isSubmittingRecipe,
    pendingRecipe,
    recipeErrorMessage,
    isExporting,
    isPublishing,
    publishData,
    computedTotalCost,
    profitMargin,
    profitMarginPercent,
    suggestedPrice,
    fetchRecipe,
    addRecipeItem,
    deleteRecipeItem,
    exportToExcel,
    publishProduct,
    resetRecipeState
  }
}

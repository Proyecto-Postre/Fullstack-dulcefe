<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { toast } from 'vue-sonner'
import type { ProductRow } from '~/types/catalog'
import type { RawMaterialRow } from '~/types/inventory'
import type { BaseRecipeDetail, ProductBatchComposition } from '~/types/batch-recipe'
import { useAdminRecipes, calculateSuggestedPrice } from '~/composables/admin/useAdminRecipes'
import { useAdminBatchRecipes } from '~/composables/admin/useAdminBatchRecipes'
import ProductModal from './ProductModal.vue'
import BatchRecipeModal from './BatchRecipeModal.vue'
import QuickPieceDeductionModal from './QuickPieceDeductionModal.vue'
import ProductBatchMappingModal from './ProductBatchMappingModal.vue'

const props = defineProps<{
  catalog: { success: boolean; data: ProductRow[] } | null | undefined
  materials: { success: boolean; data: RawMaterialRow[] } | null | undefined
  modelValue: ProductRow | null | undefined
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', val: ProductRow | null): void
  (e: 'refresh-catalog'): void
}>()

// Sub-pestaña activa sincronizada con la URL: 'batches' (Tandas Maestras) o 'products' (Costeo de Productos)
const route = useRoute()
const router = useRouter()

const initialSubTab: 'batches' | 'products' =
  route.query.subtab === 'products' || Boolean(route.query.productId)
    ? 'products'
    : 'batches'

const activeSubTab = ref<'batches' | 'products'>(initialSubTab)

function syncRecipesQuery(subtab: 'batches' | 'products', productId?: number | null): void {
  const nextQuery: Record<string, string | undefined> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (key === 'subtab' || key === 'productId') continue
    if (typeof value === 'string') {
      nextQuery[key] = value
    }
  }
  nextQuery.subtab = subtab
  if (subtab === 'products' && productId) {
    nextQuery.productId = String(productId)
  }

  const currentSubtab = typeof route.query.subtab === 'string' ? route.query.subtab : undefined
  const currentProductId = typeof route.query.productId === 'string' ? route.query.productId : undefined
  if (currentSubtab === nextQuery.subtab && currentProductId === nextQuery.productId) {
    return
  }

  router.replace({ query: nextQuery })
}

// Buscador de tandas
const batchSearchQuery = ref('')

// Estado de modales
const showProductModal = ref(false)
const showBatchModal = ref(false)
const batchToEdit = ref<BaseRecipeDetail | null>(null)

const showQuickDeductionModal = ref(false)
const quickDeductionBatchId = ref<number | null>(null)

const showProductMappingModal = ref(false)
const activeProductComposition = ref<ProductBatchComposition | null>(null)
const isLoadingComposition = ref(false)

const isMobileAddSheetOpen = ref(false)
const isMobilePublishSheetOpen = ref(false)

// Composable de Tandas Maestras
const {
  batchRecipes,
  isLoading: isLoadingBatches,
  fetchBatchRecipes,
  deleteBatchRecipe,
  fetchProductComposition
} = useAdminBatchRecipes()

// Composable de gestión de escandallo directo tradicional
const activeProduct = computed<ProductRow | null | undefined>({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val ?? null)
})

// Parámetros globales de costeo desde store_settings (Admin)
const { data: adminSettingsRes } = useFetch<{
  success: boolean
  data?: {
    commerce?: {
      target_profit_margin_percent?: number
      default_packaging_cost?: number
      default_utilities_cost?: number
      default_labor_cost?: number
    }
  }
}>('/api/admin/settings', { lazy: true })

const recipeCostDefaults = computed(() => ({
  targetMarginPercent: Number(adminSettingsRes.value?.data?.commerce?.target_profit_margin_percent ?? 30),
  packaging: Number(adminSettingsRes.value?.data?.commerce?.default_packaging_cost ?? 0),
  utilities: Number(adminSettingsRes.value?.data?.commerce?.default_utilities_cost ?? 0),
  labor: Number(adminSettingsRes.value?.data?.commerce?.default_labor_cost ?? 0)
}))

const {
  recipeItems,
  additionalCosts,
  newRecipeItem,
  isSubmittingRecipe,
  recipeErrorMessage,
  isPublishing,
  publishData,
  computedTotalCost,
  fetchRecipe,
  addRecipeItem,
  deleteRecipeItem,
  exportToExcel,
  publishProduct,
  resetRecipeState
} = useAdminRecipes(activeProduct, recipeCostDefaults)

watch(recipeCostDefaults, (next) => {
  if (
    Number(additionalCosts.value.packaging) === 0 &&
    Number(additionalCosts.value.utilities) === 0 &&
    Number(additionalCosts.value.labor) === 0
  ) {
    additionalCosts.value = {
      packaging: next.packaging,
      utilities: next.utilities,
      labor: next.labor
    }
  }
}, { immediate: true })

// Cargar tandas al montar
onMounted(async () => {
  await fetchBatchRecipes()
})

// Restaurar producto seleccionado desde ?productId=... cuando cargue el catálogo tras recargar
watch(
  () => props.catalog?.data,
  (catalogList) => {
    if (!catalogList?.length) return
    const rawId = route.query.productId
    if (!rawId) return
    const targetId = Number(rawId)
    if (!Number.isFinite(targetId) || props.modelValue?.id === targetId) return
    const matched = catalogList.find((p) => p.id === targetId)
    if (matched) {
      activeProduct.value = matched
    }
  },
  { immediate: true }
)

// Sincronizar sub-pestaña en la URL al cambiar entre Tandas y Costeo por Producto
watch(activeSubTab, (nextSubTab) => {
  syncRecipesQuery(nextSubTab, activeProduct.value?.id)
})

// Cargar composición de producto cuando cambia activeProduct
watch(
  () => props.modelValue,
  async (newVal, oldVal) => {
    if (newVal?.id) {
      activeSubTab.value = 'products'
      syncRecipesQuery('products', newVal.id)
      publishData.value.price = Number(newVal.price) || 0

      // Evitar recargar y borrar cambios locales cuando solo cambió el precio/CIF del mismo producto
      if (newVal.id === oldVal?.id) return

      laborRatePerMinute.value = Number(newVal.labor_rate_per_minute ?? 0.15)
      laborMinutes.value = Number(newVal.labor_minutes ?? 0)
      await fetchRecipe()
      additionalCosts.value.utilities = Number(newVal.utilities_cost ?? 0)
      additionalCosts.value.labor = Number((laborMinutes.value * laborRatePerMinute.value).toFixed(2))

      isLoadingComposition.value = true
      activeProductComposition.value = await fetchProductComposition(newVal.id)
      isLoadingComposition.value = false
    } else {
      resetRecipeState()
      activeProductComposition.value = null
      if (oldVal?.id) {
        syncRecipesQuery(activeSubTab.value, null)
      }
    }
  },
  { immediate: true }
)

// Filtrado de tandas maestras
const filteredBatches = computed(() => {
  const list = batchRecipes.value || []
  if (!batchSearchQuery.value.trim()) return list
  const q = batchSearchQuery.value.toLowerCase().trim()
  return list.filter((b) => (b.name || '').toLowerCase().includes(q))
})

// Lista segura de insumos
const safeMaterials = computed<RawMaterialRow[]>(() => {
  return props.materials?.data || []
})

const directMaterialOptions = computed(() => {
  return safeMaterials.value.map((m: RawMaterialRow) => ({
    label: `${m.name} (${m.unit})`,
    value: m.id
  }))
})

const selectedMaterialUnit = computed<string>(() => {
  if (!newRecipeItem.value.raw_material_id || !props.materials?.data) return ''
  const idNum = Number(newRecipeItem.value.raw_material_id)
  const mat = props.materials.data.find((m: RawMaterialRow) => m.id === idNum)
  return mat && mat.unit ? mat.unit : ''
})

// Acciones de Tandas
function openNewBatchModal() {
  batchToEdit.value = null
  showBatchModal.value = true
}

function handleEditBatch(batch: BaseRecipeDetail) {
  batchToEdit.value = batch
  showBatchModal.value = true
}

function openQuickDeduction(batchId?: number) {
  quickDeductionBatchId.value = batchId || null
  showQuickDeductionModal.value = true
}

async function handleDeleteBatch(batch: BaseRecipeDetail) {
  const confirmed = window.confirm(
    `¿Estás seguro de eliminar la tanda maestra "${batch.name}"?\n\n` +
      `GARANTÍA DE ALMACÉN: Los insumos del almacén NO se eliminarán ni modificarán.`
  )
  if (!confirmed) return

  const ok = await deleteBatchRecipe(batch.id)
  if (ok) {
    toast.success(`Tanda maestra "${batch.name}" eliminada sin afectar el almacén.`)
  }
}

// Acciones de Escandallo Directo y Vitrina
async function handleAddRecipeItem(isMobile = false): Promise<void> {
  if (!newRecipeItem.value.raw_material_id || !newRecipeItem.value.quantity_used) {
    toast.error('Datos incompletos', { description: 'Selecciona un insumo e ingresa la cantidad.' })
    return
  }
  const ok = await addRecipeItem()
  if (ok) {
    toast.success('Insumo agregado a la receta')
    if (isMobile) {
      isMobileAddSheetOpen.value = false
    }
  } else if (recipeErrorMessage.value) {
    toast.error('Error al agregar insumo', { description: recipeErrorMessage.value })
  }
}

async function handleDeleteRecipeItem(id: number | string, name?: string): Promise<void> {
  const ok = await deleteRecipeItem(id)
  if (ok) {
    toast.info('Insumo eliminado', { description: `${name || 'Insumo'} fue quitado de la receta.` })
  } else if (recipeErrorMessage.value) {
    toast.error('Error al quitar', { description: recipeErrorMessage.value })
  }
}

function handleExportToExcel(): void {
  exportToExcel()
  toast.success('Generando reporte Excel...', { description: 'El archivo descargará en breve.' })
}

async function handlePublishProduct(isMobile = false): Promise<void> {
  if (!hasCosting.value) {
    toast.error('Costeo requerido', {
      description: 'Asigna primero una tanda y empaques (o insumos) antes de fijar el precio en vitrina.'
    })
    return
  }
  if (liveSalePrice.value <= 0) {
    toast.error('Precio inválido', { description: 'Ingresa un precio de venta mayor a S/ 0.00.' })
    return
  }
  const cifToSave = {
    utilities_cost: Math.max(0, Number(Number(additionalCosts.value.utilities || 0).toFixed(2))),
    labor_minutes: Math.max(0, Math.round(Number(laborMinutes.value || 0))),
    labor_rate_per_minute: Math.max(0, Number(Number(laborRatePerMinute.value || 0.15).toFixed(4)))
  }

  const ok = await publishProduct(cifToSave)
  if (ok) {
    if (activeProduct.value) {
      activeProduct.value = {
        ...activeProduct.value,
        price: Number(publishData.value.price),
        ...cifToSave
      }
    }
    if (isMobile) {
      isMobilePublishSheetOpen.value = false
    }
    emit('refresh-catalog')
    toast.success('Precio y CIF guardados en vitrina', {
      description: `Precio S/ ${Number(publishData.value.price).toFixed(2)} · Servicios S/ ${cifToSave.utilities_cost.toFixed(2)} · Mano de obra ${cifToSave.labor_minutes} min`
    })
  } else if (recipeErrorMessage.value) {
    toast.error('Error al publicar', { description: recipeErrorMessage.value })
  }
}

function handleProductSaved(savedProduct: ProductRow, isNew: boolean): void {
  emit('refresh-catalog')
  if (isNew && savedProduct?.id) {
    activeProduct.value = savedProduct
  }
}

async function handleCompositionSaved(composition: ProductBatchComposition) {
  activeProductComposition.value = composition
  emit('refresh-catalog')
}

async function handleDeductionCompleted() {
  emit('refresh-catalog')
}

// Vista segmentada en móvil para Escandallo Tradicional (Cálculo vs Insumos)
const mobileRecipeView = ref<'kpi' | 'items'>('kpi')
const showDirectItemForm = ref(false)

// Calculadora de Mano de Obra en tiempo real por minutos (por defecto S/ 0.15/min = S/ 9.00/h)
const laborMinutes = ref<number>(0)
const laborRatePerMinute = ref<number>(0.15)

watch(
  [laborMinutes, laborRatePerMinute],
  ([mins, rate]) => {
    const safeMins = Math.max(0, Number(mins) || 0)
    const safeRate = Math.max(0, Number(rate) || 0)
    additionalCosts.value.labor = Number((safeMins * safeRate).toFixed(2))
  },
  { immediate: true }
)

const formattedLaborHelper = computed(() => {
  const mins = Math.max(0, Number(laborMinutes.value) || 0)
  const cost = Number(additionalCosts.value.labor || 0).toFixed(2)
  if (mins >= 60) {
    const h = Math.floor(mins / 60)
    const m = Math.round(mins % 60)
    return `${h}h${m > 0 ? ` ${m}m` : ''} = S/ ${cost}`
  }
  return `= S/ ${cost}`
})

// Composición Multi-Tanda e Insumos Porcionados del producto activo
const batchMappings = computed(() => {
  if (!activeProductComposition.value) return []
  if (activeProductComposition.value.mappings?.length) {
    return activeProductComposition.value.mappings
  }
  return activeProductComposition.value.mapping ? [activeProductComposition.value.mapping] : []
})

const hasBatchComposition = computed(() => batchMappings.value.length > 0)
const hasCosting = computed(() => hasBatchComposition.value || (recipeItems.value?.length || 0) > 0)

const proratedIngredients = computed(() => activeProductComposition.value?.prorated_ingredients || [])
const packagingItems = computed(() => activeProductComposition.value?.packaging_items || [])

const effectiveTotalCost = computed(() => {
  if (hasBatchComposition.value && activeProductComposition.value) {
    const simulatedCif = (Number(additionalCosts.value.utilities) || 0) + (Number(additionalCosts.value.labor) || 0)
    const directExtrasCost = (recipeItems.value || []).reduce(
      (sum, item) => sum + Number(item.item_cost ?? item.item_total_cost ?? 0),
      0
    )
    return Number((activeProductComposition.value.total_product_cost + directExtrasCost + simulatedCif).toFixed(2))
  }
  return computedTotalCost.value
})

const liveSalePrice = computed(() => Number(publishData.value.price) || 0)

const effectiveProfitMargin = computed(() => {
  return Number((liveSalePrice.value - effectiveTotalCost.value).toFixed(2))
})

const effectiveProfitMarginPercent = computed(() => {
  if (liveSalePrice.value <= 0) return 0
  return Number(((effectiveProfitMargin.value / liveSalePrice.value) * 100).toFixed(1))
})

const isSellingAtLoss = computed(() => {
  return hasCosting.value && liveSalePrice.value > 0 && liveSalePrice.value <= effectiveTotalCost.value
})

const hasUnsavedPriceChange = computed(() => {
  if (!activeProduct.value) return false
  const priceChanged = Number(liveSalePrice.value.toFixed(2)) !== Number((Number(activeProduct.value.price) || 0).toFixed(2))
  const utilitiesChanged =
    Number(Number(additionalCosts.value.utilities || 0).toFixed(2)) !==
    Number((Number(activeProduct.value.utilities_cost) || 0).toFixed(2))
  const minsChanged = Math.round(Number(laborMinutes.value || 0)) !== Math.round(Number(activeProduct.value.labor_minutes) || 0)
  const rateChanged =
    Number(Number(laborRatePerMinute.value || 0.15).toFixed(4)) !==
    Number((Number(activeProduct.value.labor_rate_per_minute ?? 0.15)).toFixed(4))
  return priceChanged || utilitiesChanged || minsChanged || rateChanged
})

const hasSimulatedCif = computed(() => {
  return (Number(additionalCosts.value.utilities) || 0) > 0 || (Number(additionalCosts.value.labor) || 0) > 0
})

const suggestedPriceOptions = computed(() => {
  if (effectiveTotalCost.value <= 0) return []
  // Si ya incluye mano de obra / servicios (costo completo), sugerir utilidad neta realista del negocio (25%-50%).
  // Si es solo costo directo (insumos + empaque), sugerir margen bruto de pastelería (x2 a x5).
  const presets = hasSimulatedCif.value
    ? [
        { percent: 20, multLabel: 'neto', isTarget: false },
        { percent: 25, multLabel: 'neto', isTarget: false },
        { percent: 30, multLabel: 'neto', isTarget: true },
        { percent: 35, multLabel: 'neto', isTarget: false }
      ]
    : [
        { percent: 50, multLabel: 'x2', isTarget: false },
        { percent: 67, multLabel: 'x3', isTarget: true },
        { percent: 75, multLabel: 'x4', isTarget: false },
        { percent: 80, multLabel: 'x5', isTarget: false }
      ]
  return presets.map((preset) => ({
    ...preset,
    price: calculateSuggestedPrice(effectiveTotalCost.value, preset.percent)
  }))
})

function applySuggestedPrice(price: number): void {
  publishData.value.price = Number(price.toFixed(2))
}

function formatProratedQty(qty: number): string {
  const rounded = Number(Number(qty || 0).toFixed(2))
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '')
}

// Paginación dinámica de Insumos Directos de la Receta
const recipeItemsPerPage = ref(4)
const currentRecipePage = ref(1)

const totalRecipePages = computed(() => {
  const len = recipeItems.value?.length || 0
  return Math.max(1, Math.ceil(len / recipeItemsPerPage.value))
})

const paginatedRecipeItems = computed(() => {
  const list = recipeItems.value || []
  const start = (currentRecipePage.value - 1) * recipeItemsPerPage.value
  return list.slice(start, start + recipeItemsPerPage.value)
})

function nextRecipePage() {
  if (currentRecipePage.value < totalRecipePages.value) {
    currentRecipePage.value++
  }
}

function prevRecipePage() {
  if (currentRecipePage.value > 1) {
    currentRecipePage.value--
  }
}

watch(
  () => activeProduct.value?.id,
  (nextId, prevId) => {
    if (nextId === prevId) return
    currentRecipePage.value = 1
    showDirectItemForm.value = false
  }
)

watch(recipeItems, () => {
  if (currentRecipePage.value > totalRecipePages.value) {
    currentRecipePage.value = Math.max(1, totalRecipePages.value)
  }
})

// Paginación dinámica de Tandas Maestras
const batchesPerPage = ref(6)
const currentBatchesPage = ref(1)

const totalBatchesPages = computed(() => {
  const len = filteredBatches.value.length
  return Math.max(1, Math.ceil(len / batchesPerPage.value))
})

const paginatedBatches = computed(() => {
  const list = filteredBatches.value
  const start = (currentBatchesPage.value - 1) * batchesPerPage.value
  return list.slice(start, start + batchesPerPage.value)
})

function nextBatchesPage() {
  if (currentBatchesPage.value < totalBatchesPages.value) {
    currentBatchesPage.value++
  }
}

function prevBatchesPage() {
  if (currentBatchesPage.value > 1) {
    currentBatchesPage.value--
  }
}
</script>

<template>
  <div class="space-y-4 pb-24 lg:pb-2">
    <!-- ========================================== -->
    <!-- BARRA SUPERIOR: SUB-NAVEGACIÓN DE PESTAÑAS -->
    <!-- ========================================== -->
    <header class="bg-surface p-1.5 sm:p-2 rounded-2xl border border-brand-primary/15 shadow-soft-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <!-- Selector de Modo de Recetas (Segmented Control Puro) -->
      <nav class="grid grid-cols-2 p-1 bg-brand-cream/60 rounded-xl sm:rounded-2xl border border-brand-primary/10 w-full sm:w-auto" aria-label="Secciones de Recetas">
        <button
          type="button"
          @click="activeSubTab = 'batches'"
          :class="[
            'px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer',
            activeSubTab === 'batches'
              ? 'bg-brand-primary text-white shadow-soft-sm'
              : 'text-brand-secondary hover:text-brand-primary hover:bg-white/50'
          ]"
        >
          <Icon name="lucide:chef-hat" class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span class="sm:hidden">Tandas</span>
          <span class="hidden sm:inline">Tandas Maestras</span>
          <span
            :class="[
              'px-1.5 py-0.5 rounded-full text-[10px] font-black shrink-0',
              activeSubTab === 'batches' ? 'bg-white/20 text-white' : 'bg-brand-primary/10 text-brand-primary'
            ]"
          >
            {{ batchRecipes.length }}
          </span>
        </button>

        <button
          type="button"
          @click="activeSubTab = 'products'"
          :class="[
            'px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer',
            activeSubTab === 'products'
              ? 'bg-brand-primary text-white shadow-soft-sm'
              : 'text-brand-secondary hover:text-brand-primary hover:bg-white/50'
          ]"
        >
          <Icon name="lucide:calculator" class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span class="sm:hidden">Por Producto</span>
          <span class="hidden sm:inline">Costeo por Producto</span>
          <span
            :class="[
              'px-1.5 py-0.5 rounded-full text-[10px] font-black shrink-0',
              activeSubTab === 'products' ? 'bg-white/20 text-white' : 'bg-brand-primary/10 text-brand-primary'
            ]"
          >
            {{ catalog?.data?.length || 0 }}
          </span>
        </button>
      </nav>

      <!-- Contexto explicativo de la sección activa (Desktop/Tablet) -->
      <div class="hidden sm:flex items-center gap-2 text-xs text-brand-primary/70 font-semibold pr-3">
        <Icon 
          :name="activeSubTab === 'batches' ? 'lucide:flame' : 'lucide:coins'" 
          class="w-4 h-4 text-brand-primary/60" 
        />
        <span>
          {{ activeSubTab === 'batches' ? 'Control de producción y recetas base' : 'Escandallo comercial y margen de ganancia' }}
        </span>
      </div>
    </header>

    <!-- ============================================================== -->
    <!-- SUB-PESTAÑA 1: TANDAS MAESTRAS DE PRODUCCIÓN                   -->
    <!-- ============================================================== -->
    <div v-if="activeSubTab === 'batches'" class="space-y-4">
      <!-- Barra de Herramientas de Tandas (Búsqueda + Acciones) -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-surface p-3 sm:p-4 rounded-2xl border border-brand-primary/15 shadow-soft-sm">
        <!-- Búsqueda y Conteo -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
          <div class="relative flex-1 max-w-md">
            <Icon name="lucide:search" class="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-primary/45" />
            <input
              v-model="batchSearchQuery"
              type="text"
              placeholder="Buscar tanda por nombre..."
              class="w-full pl-10 pr-3.5 py-2.5 bg-brand-cream/30 hover:bg-brand-cream/50 focus:bg-white rounded-xl border border-brand-primary/15 text-xs font-semibold text-brand-secondary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10 transition-all placeholder:text-brand-primary/50 shadow-2xs"
            />
          </div>
          <div v-if="batchRecipes.length > 0" class="text-[11px] text-brand-primary/80 font-bold bg-brand-cream/50 px-3 py-1.5 rounded-full border border-brand-primary/10 self-start sm:self-center shrink-0 flex items-center gap-1.5 shadow-2xs">
            <span class="w-1.5 h-1.5 rounded-full bg-brand-primary"></span>
            <span>{{ filteredBatches.length }} de {{ batchRecipes.length }} tandas</span>
          </div>
        </div>

        <!-- Acciones Operativas de Tandas (Visibles siempre y bien alineadas) -->
        <div class="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto">
          <!-- Botón Descargo Rápido: Operación de piezas sin cálculo manual -->
          <button
            type="button"
            @click="openQuickDeduction()"
            class="h-10 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95 flex-1 sm:flex-initial"
            title="Descargar piezas de consumo o merma de una tanda"
          >
            <Icon name="lucide:package-minus" class="w-4 h-4 text-amber-700 shrink-0" />
            <span>Descargo Rápido</span>
          </button>

          <!-- Botón Nueva Tanda: Acción principal para crear receta base -->
          <button
            type="button"
            @click="openNewBatchModal"
            class="h-10 px-4 py-2 bg-brand-primary text-white hover:bg-[#3C4A1C] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-soft-sm cursor-pointer active:scale-95 flex-1 sm:flex-initial"
          >
            <Icon name="lucide:plus" class="w-4 h-4 shrink-0" />
            <span>Nueva Tanda</span>
          </button>
        </div>
      </div>

      <!-- Estado Vacío cuando no hay tandas en absoluto -->
      <div
        v-if="batchRecipes.length === 0 && !isLoadingBatches"
        class="flex flex-col items-center justify-center py-16 bg-surface rounded-2xl border border-brand-primary/15 shadow-soft-sm text-center px-4"
      >
        <div class="w-16 h-16 rounded-2xl bg-brand-cream border border-brand-primary/20 flex items-center justify-center text-brand-primary mb-3 shadow-inner">
          <Icon name="lucide:chef-hat" class="w-8 h-8 opacity-80" />
        </div>
        <h3 class="text-base sm:text-lg font-playfair font-bold text-brand-secondary mb-1">
          Aún no tienes tandas maestras registradas
        </h3>
        <p class="text-brand-primary/80 font-medium text-xs sm:text-sm max-w-md mx-auto mb-4 leading-relaxed">
          Crea tu primera receta base (ej. "Masa Brioche para Roles") con sus ingredientes y rendimientos para calcular costos y porciones en vivo.
        </p>
        <button
          type="button"
          @click="openNewBatchModal"
          class="px-4 py-2.5 bg-brand-primary text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[#3C4A1C] shadow-soft-sm active:scale-95 transition-all cursor-pointer"
        >
          <Icon name="lucide:plus" class="w-4 h-4" />
          <span>Crear Primera Tanda Maestra</span>
        </button>
      </div>

      <!-- Estado Vacío cuando la búsqueda no arrojó resultados -->
      <div
        v-else-if="filteredBatches.length === 0"
        class="flex flex-col items-center justify-center py-12 bg-surface rounded-2xl border border-brand-primary/15 shadow-soft-sm text-center px-4"
      >
        <div class="w-12 h-12 rounded-full bg-brand-cream flex items-center justify-center text-brand-primary mb-2">
          <Icon name="lucide:search-x" class="w-6 h-6" />
        </div>
        <p class="text-xs sm:text-sm font-bold text-brand-secondary">No se encontraron tandas</p>
        <p class="text-[11px] sm:text-xs text-brand-primary/60 mt-0.5">No hay recetas base que coincidan con "{{ batchSearchQuery }}"</p>
        <button
          @click="batchSearchQuery = ''"
          type="button"
          class="mt-3 px-3.5 py-1.5 text-xs font-bold text-brand-primary bg-brand-cream/80 hover:bg-brand-primary hover:text-white rounded-xl transition-all cursor-pointer shadow-2xs"
        >
          Limpiar búsqueda
        </button>
      </div>

      <!-- CASO 1: Exactamente 1 tanda (Ficha Panorámica Segmentada en 4 Espacios Iguales de 25%) -->
      <div v-else-if="paginatedBatches.length === 1" class="w-full">
        <div
          v-for="batch in paginatedBatches"
          :key="batch.id"
          class="bg-surface rounded-2xl border border-brand-primary/15 shadow-soft-sm hover:shadow-soft-md transition-all p-4 sm:p-5 relative group"
        >
          <div class="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-4 2xl:gap-0 items-start 2xl:items-center">
            <!-- Bloque 1: Identidad de la Tanda -->
            <div class="order-1 md:order-1 2xl:order-1 pr-0 2xl:pr-5 flex items-center gap-3.5 min-w-0">
              <div class="w-12 h-12 rounded-2xl bg-brand-cream/80 border border-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0 shadow-2xs">
                <Icon name="lucide:chef-hat" class="w-6 h-6" />
              </div>
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                    Tanda Maestra
                  </span>
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-brand-cream text-brand-secondary border border-brand-primary/15">
                    {{ batch.items.length }} {{ batch.items.length === 1 ? 'insumo' : 'insumos' }}
                  </span>
                </div>
                <h4 class="font-playfair font-bold text-base sm:text-lg text-brand-secondary group-hover:text-brand-primary transition-colors truncate" :title="batch.name">
                  {{ batch.name }}
                </h4>
                <p v-if="batch.description" class="text-xs text-brand-primary/70 break-words line-clamp-1" :title="batch.description">
                  {{ batch.description }}
                </p>
              </div>
            </div>

            <!-- Bloque 4 (reubicado arriba a la derecha en pantallas medianas para dar espacio y balance): Acciones Operativas -->
            <div class="order-4 md:order-2 2xl:order-4 flex flex-col sm:flex-row md:flex-row 2xl:flex-col justify-center md:justify-end items-stretch md:items-center gap-2 2xl:pl-5 2xl:border-l 2xl:border-brand-primary/10">
              <button
                type="button"
                @click="openQuickDeduction(batch.id)"
                class="py-2 px-3.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95 shrink-0"
                title="Descargar piezas de esta tanda"
              >
                <Icon name="lucide:package-minus" class="w-3.5 h-3.5 text-amber-700" />
                <span>Descargar Piezas</span>
              </button>

              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  @click="handleEditBatch(batch)"
                  class="flex-1 sm:flex-initial py-2 px-3 bg-brand-cream/60 hover:bg-brand-primary hover:text-white text-brand-secondary rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                >
                  <Icon name="lucide:edit-3" class="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  @click="handleDeleteBatch(batch)"
                  class="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-red-200"
                  title="Eliminar tanda"
                  aria-label="Eliminar tanda"
                >
                  <Icon name="lucide:trash-2" class="w-4 h-4" />
                </button>
              </div>
            </div>

            <!-- Separador sutil visible en pantallas medianas (md a < 2xl) entre la fila de cabecera y las métricas -->
            <div class="hidden md:block 2xl:hidden col-span-2 order-3 border-t border-brand-primary/10 my-1"></div>

            <!-- Bloque 2: Métricas Financieras (Costo de Producción) -->
            <div class="order-2 md:order-4 2xl:order-2 px-0 2xl:px-5 2xl:border-l 2xl:border-brand-primary/10 flex flex-col justify-center space-y-1.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-brand-primary/70 flex items-center gap-1">
                <Icon name="lucide:calculator" class="w-3 h-3 text-brand-primary" />
                Costo de Producción
              </span>
              <div class="grid grid-cols-3 gap-2 text-center bg-brand-cream/30 p-2.5 sm:p-3 rounded-xl border border-brand-primary/10">
                <div>
                  <span class="text-[9px] font-bold uppercase tracking-wider text-brand-primary/70 block">Insumos</span>
                  <span class="text-xs sm:text-sm font-bold text-brand-secondary">
                    S/ {{ batch.materials_total_cost.toFixed(2) }}
                  </span>
                </div>
                <div>
                  <span class="text-[9px] font-bold uppercase tracking-wider text-brand-primary/70 block">CIF</span>
                  <span class="text-xs sm:text-sm font-bold text-brand-secondary">
                    S/ {{ batch.cif_total.toFixed(2) }}
                  </span>
                </div>
                <div class="border-l border-brand-primary/15 pl-1.5">
                  <span class="text-[9px] font-bold uppercase tracking-wider text-brand-primary block">Total</span>
                  <span class="text-xs sm:text-sm font-black text-brand-primary">
                    S/ {{ batch.total_batch_cost.toFixed(2) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Bloque 3: Formatos de Corte -->
            <div class="order-3 md:order-5 2xl:order-3 px-0 2xl:px-5 2xl:border-l 2xl:border-brand-primary/10 flex flex-col justify-center space-y-1.5">
              <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-brand-primary/70">
                <span class="flex items-center gap-1">
                  <Icon name="lucide:scissors" class="w-3 h-3 text-brand-primary" />
                  Formatos de Corte
                </span>
                <span class="text-brand-primary/60 lowercase font-medium">
                  {{ batch.yields.length }} {{ batch.yields.length === 1 ? 'formato' : 'formatos' }}
                </span>
              </div>

              <div class="space-y-1.5 max-h-24 overflow-y-auto pr-0.5">
                <div
                  v-for="y in batch.yields"
                  :key="y.id"
                  class="p-2 bg-brand-cream/20 rounded-xl border border-brand-primary/10 flex items-center justify-between text-xs hover:bg-brand-cream/40 transition-colors shadow-2xs"
                >
                  <div class="min-w-0 mr-2 flex-1 flex items-center gap-2">
                    <span class="font-bold text-brand-secondary text-xs sm:text-sm truncate">{{ y.size_name }}</span>
                    <span class="text-[10px] text-brand-primary/70 font-semibold px-1.5 py-0.5 bg-brand-cream/50 rounded-md border border-brand-primary/10 shrink-0">
                      Rinde {{ y.yield_units }} u
                    </span>
                  </div>
                  <div class="text-right shrink-0 bg-white px-2.5 py-1 rounded-lg border border-brand-primary/10 shadow-2xs">
                    <span class="font-black text-brand-primary text-xs sm:text-sm">
                      S/ {{ y.unit_cost.toFixed(2) }}
                    </span>
                    <span class="text-[9px] text-brand-primary/60 block leading-none">/ pieza</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- CASO 2 y 3: Múltiples Tandas (2 cols mitad y mitad si son 2; 3 cols 1/3 si son 3+) -->
      <div
        v-else
        :class="[
          'grid gap-4 transition-all duration-200',
          paginatedBatches.length === 2
            ? 'grid-cols-1 lg:grid-cols-2'
            : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
        ]"
      >
        <div
          v-for="batch in paginatedBatches"
          :key="batch.id"
          class="bg-surface rounded-2xl border border-brand-primary/15 shadow-soft-sm hover:shadow-soft-md transition-all p-4 sm:p-5 flex flex-col justify-between space-y-3 relative group"
        >
          <!-- Cabecera de la Tarjeta -->
          <div>
            <div class="flex items-start justify-between gap-2.5 mb-1.5">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 mb-1 flex-wrap">
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                    Tanda Maestra
                  </span>
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-brand-cream text-brand-secondary border border-brand-primary/15">
                    {{ batch.items.length }} {{ batch.items.length === 1 ? 'insumo' : 'insumos' }}
                  </span>
                </div>
                <h4 class="font-playfair font-bold text-base sm:text-lg text-brand-secondary group-hover:text-brand-primary transition-colors truncate">
                  {{ batch.name }}
                </h4>
                <p v-if="batch.description" class="text-xs text-brand-primary/70 break-words line-clamp-1 mt-0.5">
                  {{ batch.description }}
                </p>
              </div>

              <!-- Acciones Rápidas (Editar / Eliminar) -->
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  @click="handleEditBatch(batch)"
                  class="p-1.5 text-brand-secondary hover:text-brand-primary hover:bg-brand-cream/80 rounded-lg transition-all cursor-pointer"
                  title="Editar tanda"
                >
                  <Icon name="lucide:edit-3" class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  @click="handleDeleteBatch(batch)"
                  class="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
                  title="Eliminar tanda"
                  aria-label="Eliminar tanda"
                >
                  <Icon name="lucide:trash-2" class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <!-- Métricas Financieras (Línea compacta de 3 columnas) -->
            <div class="grid grid-cols-3 gap-1.5 p-2.5 bg-brand-cream/35 rounded-xl border border-brand-primary/10 my-2 text-center text-xs">
              <div>
                <span class="text-[9px] font-bold uppercase tracking-wider text-brand-primary/70 block">Insumos</span>
                <span class="text-xs sm:text-sm font-bold text-brand-secondary">
                  S/ {{ batch.materials_total_cost.toFixed(2) }}
                </span>
              </div>
              <div>
                <span class="text-[9px] font-bold uppercase tracking-wider text-brand-primary/70 block">CIF</span>
                <span class="text-xs sm:text-sm font-bold text-brand-secondary">
                  S/ {{ batch.cif_total.toFixed(2) }}
                </span>
              </div>
              <div class="border-l border-brand-primary/15 pl-1">
                <span class="text-[9px] font-bold uppercase tracking-wider text-brand-primary block">Total</span>
                <span class="text-xs sm:text-sm font-black text-brand-primary">
                  S/ {{ batch.total_batch_cost.toFixed(2) }}
                </span>
              </div>
            </div>

            <!-- Formatos de Corte (Pills compactas y legibles) -->
            <div class="space-y-1">
              <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-brand-primary/80">
                <span class="flex items-center gap-1">
                  <Icon name="lucide:scissors" class="w-3 h-3 text-brand-primary" />
                  Formatos de Corte
                </span>
                <span class="text-brand-primary/60 lowercase">
                  {{ batch.yields.length }} {{ batch.yields.length === 1 ? 'formato' : 'formatos' }}
                </span>
              </div>

              <!-- Lista de formatos en grid compacto de 2 columnas o 1 columna si solo hay 1 -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-24 overflow-y-auto">
                <div
                  v-for="y in batch.yields"
                  :key="y.id"
                  class="p-1.5 bg-white rounded-lg border border-brand-primary/10 flex items-center justify-between text-xs shadow-2xs"
                >
                  <div class="min-w-0 mr-1 flex-1">
                    <span class="font-bold text-brand-secondary block truncate leading-tight text-[11px]">{{ y.size_name }}</span>
                    <span class="text-[9px] text-brand-primary/70 font-semibold">{{ y.yield_units }} u</span>
                  </div>
                  <span class="font-black text-brand-primary shrink-0 bg-brand-cream/50 px-1.5 py-0.5 rounded text-[11px]">
                    S/ {{ y.unit_cost.toFixed(2) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Acciones de Tarjeta: Botón Principal Compacto -->
          <div class="pt-2 border-t border-brand-primary/10">
            <button
              type="button"
              @click="openQuickDeduction(batch.id)"
              class="w-full py-1.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-98"
              title="Descargar piezas de esta tanda"
            >
              <Icon name="lucide:package-minus" class="w-3.5 h-3.5 text-amber-700" />
              <span>Descargar Piezas</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Paginación de Tandas Maestras -->
      <div v-if="totalBatchesPages > 1" class="flex items-center justify-between p-3.5 bg-surface rounded-2xl border border-brand-primary/15 shadow-soft-sm">
        <span class="text-xs text-brand-primary/80 font-medium">
          Página {{ currentBatchesPage }} de {{ totalBatchesPages }} ({{ filteredBatches.length }} tandas)
        </span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="prevBatchesPage"
            :disabled="currentBatchesPage <= 1"
            class="px-3 py-1.5 rounded-lg border border-brand-primary/20 text-xs font-bold text-brand-secondary hover:bg-brand-cream/60 transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1"
            aria-label="Página anterior"
          >
            <Icon name="lucide:chevron-left" class="w-3.5 h-3.5" />
            <span>Anterior</span>
          </button>
          <button
            type="button"
            @click="nextBatchesPage"
            :disabled="currentBatchesPage >= totalBatchesPages"
            class="px-3 py-1.5 rounded-lg border border-brand-primary/20 text-xs font-bold text-brand-secondary hover:bg-brand-cream/60 transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1"
            aria-label="Página siguiente"
          >
            <span>Siguiente</span>
            <Icon name="lucide:chevron-right" class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>

    <!-- ============================================================== -->
    <!-- SUB-PESTAÑA 2: ESCANDALLO COMERCIAL DE PRODUCTOS               -->
    <!-- ============================================================== -->
    <div v-else class="space-y-4">
      <!-- Selector de Producto y Controles de Vitrina -->
      <header class="bg-surface px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl border border-brand-primary/15 shadow-soft-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <!-- Selector -->
        <div class="flex items-center gap-2.5 flex-1 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
            <Icon name="lucide:cake-slice" class="w-4.5 h-4.5" />
          </div>
          <div class="flex-1 min-w-0">
            <CustomSelect 
              v-model="activeProduct"
              :options="(catalog?.data || []).map((p: ProductRow) => ({ label: p.name, value: p }))"
              placeholder="Selecciona un pastel o producto..."
              bgClass="bg-brand-cream/50"
              class="w-full text-xs sm:text-sm"
            />
          </div>
          <button 
            @click="showProductModal = true" 
            class="h-10 px-3 bg-brand-primary text-white rounded-xl flex items-center justify-center gap-1.5 hover:bg-[#3C4A1C] transition-colors shadow-soft-sm cursor-pointer shrink-0 text-xs font-bold active:scale-95"
            aria-label="Nuevo Producto"
          >
            <Icon name="lucide:plus" class="w-4 h-4" />
            <span class="hidden sm:inline">Nuevo</span>
          </button>
        </div>

        <!-- Estado de Vitrina Comercial -->
        <div v-if="activeProduct" class="flex items-center justify-between lg:justify-end gap-2.5 shrink-0 lg:pl-3 lg:border-l border-brand-primary/15 pt-2 lg:pt-0 border-t lg:border-t-0">
          <span 
            v-if="Number(activeProduct?.price || 0) > 0" 
            class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-brand-primary/10 text-brand-primary border border-brand-primary/20 flex items-center gap-1.5"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-brand-primary"></span>
            Vitrina Activa · S/ {{ Number(activeProduct.price).toFixed(2) }}
          </span>
          <span 
            v-else 
            class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1.5"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Sin precio en vitrina
          </span>
        </div>
      </header>

      <!-- Estado cuando NO hay producto seleccionado -->
      <div 
        v-if="!activeProduct" 
        class="flex flex-col items-center justify-center py-16 sm:py-24 bg-surface rounded-2xl border border-brand-primary/15 shadow-soft-sm text-center px-4"
      >
        <div class="w-16 h-16 rounded-2xl bg-brand-cream border border-brand-primary/20 flex items-center justify-center text-brand-primary mb-3 shadow-inner">
          <Icon name="lucide:calculator" class="w-8 h-8 opacity-80" />
        </div>
        <h3 class="text-base sm:text-lg font-playfair font-bold text-brand-secondary mb-1">
          Ningún producto comercial seleccionado
        </h3>
        <p class="text-brand-primary/80 font-medium text-xs sm:text-sm max-w-sm mx-auto text-balance leading-relaxed">
          Elige un pastel o postre en el selector superior para ver su costeo por tandas o gestionar su escandallo tradicional.
        </p>
      </div>

      <!-- CUERPO CUANDO HAY PRODUCTO -->
      <div v-else class="space-y-4">
        <!-- BANNER DE COMPOSICIÓN POR TANDAS -->
        <div class="bg-surface p-4 sm:p-5 rounded-2xl border border-brand-primary/15 shadow-soft-sm">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                <Icon name="lucide:layers" class="w-5 h-5" />
              </div>
              <div>
                <h4 class="font-playfair font-bold text-sm sm:text-base text-brand-secondary">
                  Composición de Tanda y Empaques Directos
                </h4>
                <p v-if="hasBatchComposition" class="text-xs text-brand-primary font-medium">
                  Usa
                  <span v-for="(m, idx) in batchMappings" :key="m.id">
                    <span v-if="idx > 0"> + </span>
                    {{ m.units_contained }} piezas de <strong>{{ m.base_recipe_name }} ({{ m.size_name }} · rinde {{ m.yield_units }} u)</strong>
                  </span>
                  <span v-if="packagingItems.length > 0"> + {{ packagingItems.length }} {{ packagingItems.length === 1 ? 'empaque' : 'empaques' }}</span>
                </p>
                <p v-else class="text-xs text-brand-primary/70">
                  ¿Este postre se prepara a partir de una masa base o tanda? Configura su porción y empaques en 1 clic.
                </p>
              </div>
            </div>

            <button
              type="button"
              @click="showProductMappingModal = true"
              class="px-3.5 py-2 bg-brand-primary/10 hover:bg-brand-primary hover:text-white text-brand-primary rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all self-start sm:self-auto cursor-pointer"
            >
              <Icon name="lucide:settings-2" class="w-4 h-4" />
              <span>{{ hasBatchComposition ? 'Modificar Tanda y Empaques' : 'Asignar Tanda y Empaques' }}</span>
            </button>
          </div>

          <!-- Si ya tiene composición asignada, mostrar resumen visual -->
          <div v-if="hasBatchComposition && activeProductComposition" class="mt-4 pt-3 border-t border-brand-primary/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div class="p-2.5 bg-brand-cream/30 rounded-xl">
              <span class="text-[9px] font-bold text-brand-primary uppercase block">Costo Tandas</span>
              <div class="flex items-baseline justify-between gap-2 flex-wrap">
                <span class="text-sm font-bold text-brand-secondary">
                  S/ {{ activeProductComposition.dough_total_cost.toFixed(2) }}
                </span>
                <span
                  v-if="batchMappings.length === 1 && batchMappings[0]"
                  class="text-[10px] font-bold text-brand-primary bg-brand-primary/10 px-1.5 py-0.5 rounded-md"
                >
                  Rinde {{ batchMappings[0].yield_units }} u ({{ formatProratedQty(batchMappings[0].portion_fraction) }}x)
                </span>
                <span
                  v-else-if="batchMappings.length > 1"
                  class="text-[10px] font-bold text-brand-primary bg-brand-primary/10 px-1.5 py-0.5 rounded-md truncate max-w-full"
                  :title="batchMappings.map((m) => `${m.base_recipe_name}: ${m.yield_units} u`).join(' | ')"
                >
                  {{ batchMappings.map((m) => `${m.yield_units}u`).join(' · ') }}
                </span>
              </div>
            </div>
            <div class="p-2.5 bg-brand-cream/30 rounded-xl">
              <span class="text-[9px] font-bold text-brand-primary uppercase block">Costo Empaques</span>
              <span class="text-sm font-bold text-brand-secondary">
                S/ {{ packagingItems.reduce((s, p) => s + p.total_cost, 0).toFixed(2) }}
              </span>
            </div>
            <div class="p-2.5 bg-brand-cream/30 rounded-xl">
              <span class="text-[9px] font-bold text-brand-primary uppercase block">Costo Total Producción</span>
              <span class="text-sm font-black text-brand-primary">
                S/ {{ activeProductComposition.total_product_cost.toFixed(2) }}
              </span>
            </div>
            <div class="p-2.5 bg-brand-cream/30 rounded-xl">
              <span class="text-[9px] font-bold text-brand-primary uppercase block">Margen Comercial</span>
              <span class="text-sm font-black text-brand-secondary">
                S/ {{ (liveSalePrice - activeProductComposition.total_product_cost).toFixed(2) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Control Segmentado Exclusivo Mobile (< lg) para alternar Resumen vs Insumos -->
        <div class="flex lg:hidden p-1 bg-brand-cream/60 rounded-xl border border-brand-primary/10 gap-1 my-1 shadow-2xs">
          <button
            type="button"
            @click="mobileRecipeView = 'kpi'"
            :class="[
              'flex-1 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer',
              mobileRecipeView === 'kpi'
                ? 'bg-brand-primary text-white shadow-soft-sm'
                : 'text-brand-secondary hover:text-brand-primary'
            ]"
          >
            <Icon name="lucide:calculator" class="w-3.5 h-3.5" />
            <span>Cálculo & Costos</span>
          </button>
          <button
            type="button"
            @click="mobileRecipeView = 'items'"
            :class="[
              'flex-1 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer',
              mobileRecipeView === 'items'
                ? 'bg-brand-primary text-white shadow-soft-sm'
                : 'text-brand-secondary hover:text-brand-primary'
            ]"
          >
            <Icon name="lucide:list" class="w-3.5 h-3.5" />
            <span>Insumos ({{ proratedIngredients.length + packagingItems.length + recipeItems.length }})</span>
          </button>
        </div>

        <!-- ESCANDALLO DIRECTO TRADICIONAL (RETROCOMPATIBILIDAD) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <!-- Tarjeta KPI & Formulario de Escandallo Tradicional -->
          <div 
            :class="[
              'lg:col-span-5 space-y-4',
              mobileRecipeView === 'kpi' ? 'block' : 'hidden lg:block'
            ]"
          >
            <section class="bg-[#4A5D23] p-4 sm:p-5 rounded-2xl border border-[#4A5D23]/20 shadow-md text-[#F4F1E1] relative overflow-hidden">
              <div class="relative z-10">
                <div class="grid grid-cols-2 gap-3 pb-3 border-b border-white/15">
                  <div>
                    <span class="text-[10px] font-bold uppercase tracking-widest text-[#F4F1E1]/70 block mb-0.5">
                      {{ hasBatchComposition ? 'Costo Real Producción' : 'Costo Tradicional' }}
                    </span>
                    <div class="flex items-baseline gap-1">
                      <span class="text-lg font-bold text-[#F4F1E1]/80">S/</span>
                      <span class="text-3xl sm:text-4xl font-black font-inter tracking-tight">
                        {{ effectiveTotalCost.toFixed(2) }}
                      </span>
                    </div>
                  </div>
                  <div class="text-right">
                    <span class="text-[10px] font-bold uppercase tracking-widest text-[#F4F1E1]/70 block mb-0.5">
                      Margen Neto
                    </span>
                    <span :class="effectiveProfitMargin > 0 ? 'text-[#a3e635] font-black text-xl' : 'text-red-300 font-black text-xl'">
                      S/ {{ effectiveProfitMargin.toFixed(2) }}
                    </span>
                    <span v-if="effectiveProfitMarginPercent > 0" class="block text-[10px] text-[#a3e635] font-black">
                      {{ effectiveProfitMarginPercent.toFixed(1) }}%
                    </span>
                  </div>
                </div>

                <!-- CIF (Simulador en Multi-Tanda sin Empaques duplicados) -->
                <div class="mt-3">
                  <div class="flex items-center justify-between gap-2 mb-2">
                    <span class="text-[10px] font-bold uppercase tracking-widest text-white/80">
                      {{ hasBatchComposition ? 'Costos Indirectos (CIF) del Producto' : 'Costos Indirectos (CIF)' }}
                    </span>
                    <label class="flex items-center gap-1 text-[10px] font-semibold text-white/75">
                      <span>S/</span>
                      <input
                        v-model.number="laborRatePerMinute"
                        type="number"
                        step="0.01"
                        min="0"
                        aria-label="Tarifa por minuto"
                        class="w-12 px-1 py-0.5 bg-white/10 rounded text-[10px] font-bold text-white text-center focus:outline-none focus:bg-white/20"
                      />
                      <span>/min</span>
                    </label>
                  </div>
                  <div :class="hasBatchComposition ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-3 gap-2'">
                    <div v-if="!hasBatchComposition">
                      <label class="block text-[9px] font-bold text-white/70 uppercase tracking-wider mb-1">Empaques (S/)</label>
                      <input 
                        v-model="additionalCosts.packaging" 
                        type="number" 
                        step="0.1" 
                        min="0"
                        class="w-full pl-2 pr-1 py-1 bg-white/10 rounded-lg text-xs font-bold text-white focus:outline-none focus:bg-white/20"
                      />
                    </div>
                    <div>
                      <label class="block text-[9px] font-bold text-white/70 uppercase tracking-wider mb-1">Servicios (S/)</label>
                      <input 
                        v-model="additionalCosts.utilities" 
                        type="number" 
                        step="0.1" 
                        min="0"
                        class="w-full pl-2 pr-1 py-1 bg-white/10 rounded-lg text-xs font-bold text-white focus:outline-none focus:bg-white/20"
                      />
                    </div>
                    <div>
                      <label class="block text-[9px] font-bold text-white/70 uppercase tracking-wider mb-1">Mano Obra (min)</label>
                      <input 
                        v-model.number="laborMinutes" 
                        type="number" 
                        step="5" 
                        min="0"
                        placeholder="0 min"
                        class="w-full pl-2 pr-1 py-1 bg-white/10 rounded-lg text-xs font-bold text-white focus:outline-none focus:bg-white/20"
                      />
                      <span class="block text-[10px] font-bold text-[#a3e635] mt-1">
                        {{ formattedLaborHelper }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- Tarjeta dedicada: Fijación de Precio y Publicación en Vitrina -->
            <section class="bg-surface p-4 sm:p-5 rounded-2xl border border-brand-primary/15 shadow-soft-sm space-y-3.5">
              <div class="flex items-center justify-between gap-2">
                <h4 class="text-xs font-bold uppercase tracking-wider text-brand-secondary flex items-center gap-1.5">
                  <Icon name="lucide:tag" class="w-4 h-4 text-brand-primary" />
                  <span>Precio de Venta y Vitrina</span>
                </h4>
                <span
                  v-if="hasUnsavedPriceChange"
                  class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                >
                  Sin guardar
                </span>
              </div>

              <!-- Candado de costeo obligatorio -->
              <div
                v-if="!hasCosting"
                class="p-3 rounded-xl bg-amber-50 border border-amber-200/90 text-xs text-amber-900 flex items-start gap-2"
              >
                <Icon name="lucide:alert-triangle" class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p class="leading-snug">
                  Asigna primero una <strong>tanda y empaques</strong> (o insumos) para conocer tu costo real antes de fijar el precio en vitrina.
                </p>
              </div>

              <!-- Atajos de Precio Sugerido por Margen -->
              <div v-if="hasCosting && suggestedPriceOptions.length > 0" class="space-y-1.5">
                <span class="text-[10px] font-bold uppercase tracking-wider text-brand-primary/75 block">
                  {{ hasSimulatedCif ? 'Utilidad neta sobre costo completo (incl. mano de obra)' : 'Margen bruto sobre costo directo (sin mano de obra)' }}
                </span>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <button
                    v-for="opt in suggestedPriceOptions"
                    :key="opt.percent"
                    type="button"
                    @click="applySuggestedPrice(opt.price)"
                    :class="[
                      'px-2 py-1.5 rounded-xl border text-center transition-all cursor-pointer active:scale-95',
                      opt.isTarget
                        ? 'bg-brand-primary/10 border-brand-primary/30 text-brand-primary hover:bg-brand-primary hover:text-white'
                        : 'bg-brand-cream/40 border-brand-primary/15 text-brand-secondary hover:bg-brand-cream'
                    ]"
                    :title="`Aplicar margen del ${opt.percent}% (costo ${opt.multLabel})`"
                  >
                    <span class="block text-[10px] font-bold opacity-80">{{ opt.percent }}% · {{ opt.multLabel }}</span>
                    <span class="block text-xs font-black">S/ {{ opt.price.toFixed(2) }}</span>
                  </button>
                </div>
              </div>

              <!-- Input principal de Precio en Vitrina -->
              <div class="space-y-1.5">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-brand-primary/80">
                  Precio en Vitrina (S/)
                </label>
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-primary/60 font-black text-sm">S/</span>
                  <input
                    v-model.number="publishData.price"
                    type="number"
                    step="0.50"
                    min="0"
                    :disabled="!hasCosting"
                    placeholder="0.00"
                    class="w-full pl-10 pr-4 py-2.5 bg-brand-cream/40 focus:bg-white rounded-xl border border-brand-primary/20 text-lg font-black text-brand-secondary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <!-- Alerta de pérdida -->
              <div
                v-if="isSellingAtLoss"
                class="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700 flex items-center gap-2"
              >
                <Icon name="lucide:alert-circle" class="w-4 h-4 shrink-0" />
                <span>Este precio es menor o igual al costo de producción (S/ {{ effectiveTotalCost.toFixed(2) }}).</span>
              </div>

              <!-- Botón principal de guardado y publicación -->
              <button
                type="button"
                @click="handlePublishProduct(false)"
                :disabled="isPublishing || !hasCosting || liveSalePrice <= 0"
                class="w-full py-2.5 px-4 bg-brand-primary text-white font-bold rounded-xl hover:bg-[#3C4A1C] transition-all shadow-soft-sm disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-xs cursor-pointer active:scale-98"
              >
                <Icon v-if="isPublishing" name="lucide:loader-2" class="w-4 h-4 animate-spin" />
                <Icon v-else name="lucide:store" class="w-4 h-4" />
                <span>{{ isPublishing ? 'Guardando...' : 'Guardar Precio y CIF en Vitrina' }}</span>
              </button>
            </section>

            <!-- Botón discreto para mostrar Insumo Directo solo si se requiere un extra fuera de tanda -->
            <div v-if="hasBatchComposition && !showDirectItemForm" class="flex justify-end">
              <button
                type="button"
                @click="showDirectItemForm = true"
                class="text-[11px] font-semibold text-brand-primary/70 hover:text-brand-primary flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Icon name="lucide:plus" class="w-3.5 h-3.5" />
                <span>Agregar extra puntual fuera de tanda</span>
              </button>
            </div>

            <!-- Formulario agregar insumo directo (visible por defecto solo si no usa tandas) -->
            <section
              v-if="!hasBatchComposition || showDirectItemForm"
              class="bg-surface p-4 sm:p-5 rounded-2xl border border-brand-primary/15 shadow-soft-sm"
            >
              <div class="flex items-center justify-between mb-3">
                <h4 class="text-xs font-bold uppercase tracking-wider text-brand-secondary flex items-center gap-1.5">
                  <Icon name="lucide:plus-circle" class="w-4 h-4 text-brand-primary" />
                  {{ hasBatchComposition ? 'Extra Puntual Fuera de Tanda' : 'Agregar Insumo Directo' }}
                </h4>
                <button
                  v-if="hasBatchComposition"
                  type="button"
                  @click="showDirectItemForm = false"
                  class="text-[11px] font-bold text-brand-primary/60 hover:text-brand-primary cursor-pointer"
                >
                  Ocultar
                </button>
              </div>
              <form @submit.prevent="handleAddRecipeItem(false)" class="space-y-3">
                <div>
                  <CustomSelect
                    v-model="newRecipeItem.raw_material_id"
                    :options="directMaterialOptions"
                    placeholder="Selecciona insumo directo..."
                    bgClass="bg-brand-cream/40"
                    size="sm"
                    class="w-full text-xs font-bold"
                  />
                </div>
                <div class="flex items-center gap-2">
                  <input
                    v-model="newRecipeItem.quantity_used"
                    type="number"
                    step="any"
                    min="0"
                    placeholder="Cantidad usada"
                    class="flex-1 min-w-0 px-3 py-2 bg-brand-cream/40 rounded-xl border border-brand-primary/20 text-xs font-bold text-brand-secondary focus:outline-none focus:border-brand-primary"
                  />
                  <span class="text-xs font-bold text-brand-primary/70 shrink-0 w-8">{{ selectedMaterialUnit }}</span>
                  <button
                    type="submit"
                    :disabled="isSubmittingRecipe || !newRecipeItem.raw_material_id || !newRecipeItem.quantity_used"
                    class="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-[#3C4A1C] transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    Agregar
                  </button>
                </div>
              </form>
            </section>
          </div>

          <!-- Columna Derecha: Insumos Porcionados de Tanda, Empaques y Directos -->
          <div 
            :class="[
              'lg:col-span-7 bg-surface p-4 sm:p-5 rounded-2xl border border-brand-primary/15 shadow-soft-sm space-y-4',
              mobileRecipeView === 'items' ? 'block' : 'hidden lg:block'
            ]"
          >
            <div class="flex items-center justify-between">
              <h4 class="text-xs font-bold uppercase tracking-wider text-brand-secondary flex items-center gap-1.5">
                <Icon name="lucide:list" class="w-4 h-4 text-brand-primary" />
                <span v-if="hasBatchComposition">
                  Insumos Porcionados por Tanda ({{ proratedIngredients.length }})
                </span>
                <span v-else>
                  Insumos Directos Registrados ({{ recipeItems.length }})
                </span>
              </h4>
              <button
                type="button"
                @click="handleExportToExcel"
                class="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Icon name="lucide:download" class="w-3.5 h-3.5" />
                <span>Exportar Excel</span>
              </button>
            </div>

            <!-- 1. Insumos calculados automáticamente desde la(s) Tanda(s) -->
            <div v-if="hasBatchComposition" class="space-y-2">
              <div v-if="isLoadingComposition" class="py-6 text-center text-xs text-brand-primary/70">
                Calculando insumos porcionados...
              </div>
              <div v-else-if="proratedIngredients.length === 0" class="py-6 text-center text-xs text-brand-primary/70">
                La tanda asignada aún no tiene insumos registrados.
              </div>
              <div v-else class="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                <div
                  v-for="item in proratedIngredients"
                  :key="item.raw_material_id"
                  class="p-2.5 bg-brand-cream/25 rounded-xl border border-brand-primary/10 flex items-center justify-between gap-2 text-xs"
                >
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-bold text-brand-secondary">{{ item.material_name }}</span>
                      <span
                        v-if="batchMappings.length > 1 && item.sources.length > 0"
                        class="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-brand-primary/10 text-brand-primary truncate max-w-[200px]"
                        :title="item.sources.join(' + ')"
                      >
                        {{ item.sources.join(' + ') }}
                      </span>
                    </div>
                    <span class="text-brand-primary/75 block text-[11px] font-medium">
                      {{ formatProratedQty(item.quantity_used) }} {{ item.unit }} &times; S/ {{ Number(item.cost_per_unit || 0).toFixed(4) }}
                    </span>
                  </div>
                  <div class="text-right shrink-0">
                    <span class="font-black text-brand-secondary block">
                      S/ {{ item.total_cost.toFixed(2) }}
                    </span>
                    <span class="text-[10px] font-bold text-brand-primary/80">
                      {{ formatProratedQty(item.quantity_used) }} {{ item.unit }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- 2. Empaques Directos de la composición -->
              <div v-if="packagingItems.length > 0" class="pt-3 border-t border-brand-primary/10 space-y-1.5">
                <h5 class="text-[11px] font-bold uppercase tracking-wider text-brand-primary/80 flex items-center gap-1.5">
                  <Icon name="lucide:package" class="w-3.5 h-3.5 text-brand-primary" />
                  Empaques Directos ({{ packagingItems.length }})
                </h5>
                <div
                  v-for="pkg in packagingItems"
                  :key="pkg.id"
                  class="p-2 bg-amber-50/40 rounded-xl border border-amber-200/70 flex items-center justify-between text-xs"
                >
                  <div>
                    <span class="font-bold text-brand-secondary">{{ pkg.material_name }}</span>
                    <span class="text-brand-primary/70 block text-[11px]">
                      {{ formatProratedQty(pkg.quantity_used) }} {{ pkg.unit }}
                    </span>
                  </div>
                  <span class="font-black text-brand-secondary">
                    S/ {{ pkg.total_cost.toFixed(2) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 3. Insumos Directos Adicionales (si existen o si no usa tandas) -->
            <div v-if="!hasBatchComposition || recipeItems.length > 0" :class="hasBatchComposition ? 'pt-3 border-t border-brand-primary/10 space-y-2' : 'space-y-2'">
              <h5 v-if="hasBatchComposition" class="text-[11px] font-bold uppercase tracking-wider text-brand-secondary flex items-center gap-1.5">
                <Icon name="lucide:plus-circle" class="w-3.5 h-3.5 text-brand-primary" />
                Insumos Directos Adicionales ({{ recipeItems.length }})
              </h5>

              <div v-if="recipeItems.length === 0" class="py-8 text-center text-xs text-brand-primary/70">
                Este producto no tiene insumos directos agregados individualmente.
              </div>

              <div v-else class="space-y-2">
                <div
                  v-for="item in paginatedRecipeItems"
                  :key="item.id"
                  class="p-2.5 bg-brand-cream/20 rounded-xl border border-brand-primary/10 flex items-center justify-between text-xs"
                >
                  <div>
                    <span class="font-bold text-brand-secondary">{{ item.material_name || item.name || 'Insumo' }}</span>
                    <span class="text-brand-primary/70 block text-[11px]">
                      {{ item.quantity_used }} {{ item.unit }} &times; S/ {{ Number(item.unit_cost ?? item.cost_per_unit ?? 0).toFixed(4) }}
                    </span>
                  </div>
                  <div class="flex items-center gap-3">
                    <span class="font-black text-brand-secondary">
                      S/ {{ Number(item.item_cost ?? item.item_total_cost ?? 0).toFixed(2) }}
                    </span>
                    <button
                      type="button"
                      @click="handleDeleteRecipeItem(item.id, item.material_name || item.name)"
                      class="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                    >
                      <Icon name="lucide:trash-2" class="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <!-- Paginación de Insumos Directos -->
                <div v-if="totalRecipePages > 1" class="flex items-center justify-between pt-2.5 mt-2 border-t border-brand-primary/10">
                  <span class="text-[11px] text-brand-primary/70 font-semibold">
                    Página {{ currentRecipePage }} de {{ totalRecipePages }} ({{ recipeItems.length }} insumos)
                  </span>
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      @click="prevRecipePage"
                      :disabled="currentRecipePage <= 1"
                      class="px-2.5 py-1 rounded-lg border border-brand-primary/20 text-xs font-bold text-brand-secondary hover:bg-brand-cream/50 transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1"
                      aria-label="Página anterior"
                    >
                      <Icon name="lucide:chevron-left" class="w-3.5 h-3.5" />
                      <span>Anterior</span>
                    </button>
                    <button
                      type="button"
                      @click="nextRecipePage"
                      :disabled="currentRecipePage >= totalRecipePages"
                      class="px-2.5 py-1 rounded-lg border border-brand-primary/20 text-xs font-bold text-brand-secondary hover:bg-brand-cream/50 transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1"
                      aria-label="Página siguiente"
                    >
                      <span>Siguiente</span>
                      <Icon name="lucide:chevron-right" class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ========================================== -->
    <!-- MODALES TELEPORTADOS                       -->
    <!-- ========================================== -->
    <!-- Modal de Tanda Maestra -->
    <BatchRecipeModal
      :show="showBatchModal"
      :batchToEdit="batchToEdit"
      :materials="safeMaterials"
      @close="showBatchModal = false"
      @saved="async () => { await fetchBatchRecipes(); }"
    />

    <!-- Modal de Descargo Rápido de Piezas -->
    <QuickPieceDeductionModal
      :show="showQuickDeductionModal"
      :batchRecipes="batchRecipes"
      :materials="safeMaterials"
      :initialBatchId="quickDeductionBatchId"
      @close="showQuickDeductionModal = false"
      @deducted="handleDeductionCompleted"
    />

    <!-- Modal de Composición por Tandas y Empaques -->
    <ProductBatchMappingModal
      :show="showProductMappingModal"
      :product="activeProduct || null"
      :batchRecipes="batchRecipes"
      :materials="safeMaterials"
      @close="showProductMappingModal = false"
      @saved="handleCompositionSaved"
    />

    <!-- Modal de Producto -->
    <ProductModal 
      :show="showProductModal"
      :productToEdit="null"
      @close="showProductModal = false"
      @saved="handleProductSaved"
    />
  </div>
</template>

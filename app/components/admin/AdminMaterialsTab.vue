<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, computed } from 'vue'
import { toast } from 'vue-sonner'
import type { RawMaterialRow } from '~/types/inventory'
import { useAdminMaterials } from '~/composables/admin/useAdminMaterials'
import MaterialModal from './MaterialModal.vue'

const props = defineProps<{
  materials: { success: boolean; data: RawMaterialRow[] } | null | undefined
  pendingMaterials: boolean
}>()

const emit = defineEmits<{
  (e: 'refresh'): void
}>()

// Local state for Optimistic UI
const localMaterials = ref<RawMaterialRow[]>([])

watch(() => props.materials?.data, (newData) => {
  if (newData) {
    localMaterials.value = [...newData]
  }
}, { immediate: true })

// Filtro de Categoría de Almacén: Ingredientes vs Empaques
const activeSubtab = ref<'ingredient' | 'packaging'>('ingredient')

const ingredientsCount = computed(() => {
  return localMaterials.value.filter(m => (m.type || 'ingredient') === 'ingredient').length
})

const packagingCount = computed(() => {
  return localMaterials.value.filter(m => m.type === 'packaging').length
})

// Paginación dinámica según la altura disponible en pantalla
const dynamicPageSize = ref<number>(7)

function updateDynamicMaterialsPerPage(): void {
  if (typeof window === 'undefined') return
  if (window.innerWidth < 768) {
    dynamicPageSize.value = 6
    return
  }
  // Altura disponible = window.innerHeight - header ERP, tarjeta de buscador, thead y pie de tabla (~340px de elementos fijos)
  const availableHeight = window.innerHeight - 340
  const rowHeight = 64
  // Restamos 1 elemento para que la barra de paginación tenga suficiente distancia del borde
  const calculated = Math.floor(availableHeight / rowHeight) - 1
  dynamicPageSize.value = Math.max(5, Math.min(calculated, 10))
}

onMounted(() => {
  updateDynamicMaterialsPerPage()
  window.addEventListener('resize', updateDynamicMaterialsPerPage)
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', updateDynamicMaterialsPerPage)
  }
})

// Composable de gestión de insumos
const {
  searchQuery,
  isSearchFocused,
  currentPage,
  paginatedMaterials,
  filteredMaterials,
  searchSuggestions,
  totalPages,
  selectSuggestion,
  clearSearch,
  nextPage,
  prevPage,
  getMaterialIcon,
  calculateUnitCost
} = useAdminMaterials(localMaterials, dynamicPageSize, activeSubtab)

function handleSearchBlur(): void {
  setTimeout(() => {
    isSearchFocused.value = false
  }, 150)
}

watch(activeSubtab, () => {
  currentPage.value = 1
  searchQuery.value = ''
})

watch(searchQuery, () => {
  currentPage.value = 1
})

watch(() => props.materials?.data?.length, () => {
  currentPage.value = 1
})


// Estado y control del Modal de Confirmación de Eliminación de Insumo
const materialToDelete = ref<{ id: number | string; name: string } | null>(null)
const showDeleteModal = ref(false)
const isDeleting = ref(false)

function openDeleteModal(id: number | string, name: string): void {
  materialToDelete.value = { id, name: name || 'este insumo' }
  showDeleteModal.value = true
}

function closeDeleteModal(): void {
  if (isDeleting.value) return
  showDeleteModal.value = false
  materialToDelete.value = null
}

async function confirmDeleteMaterial(): Promise<void> {
  if (!materialToDelete.value) return
  const { id, name } = materialToDelete.value
  const numId = Number(id)
  const index = localMaterials.value.findIndex((m: RawMaterialRow) => m.id === numId)
  let deletedItem: RawMaterialRow | null = null
  if (index !== -1) {
    deletedItem = localMaterials.value[index] ?? null
    localMaterials.value.splice(index, 1)
  }

  isDeleting.value = true
  try {
    await $fetch(`/api/raw-materials/${id}`, { method: 'DELETE' })
    toast.success(`Insumo "${name}" eliminado del almacén`)
    closeDeleteModal()
    emit('refresh')
  } catch (err: unknown) {
    if (deletedItem && index !== -1) {
      localMaterials.value.splice(index, 0, deletedItem)
    }
    const fetchErr = err as { data?: { statusMessage?: string; error?: { message?: string } }; message?: string }
    const errorMsg = fetchErr.data?.error?.message || fetchErr.data?.statusMessage || fetchErr.message || 'Error desconocido al eliminar'
    toast.error('Error al eliminar: ' + errorMsg)
  } finally {
    isDeleting.value = false
  }
}

const updatingStockId = ref<number | string | null>(null)

async function updateStockInline(item: RawMaterialRow, event: Event): Promise<void> {
  const target = event.target as HTMLInputElement
  const newStock = Number(target.value)
  if (newStock === item.stock || isNaN(newStock)) return
  
  updatingStockId.value = item.id
  try {
    await $fetch(`/api/raw-materials/${item.id}`, {
      method: 'PUT',
      body: {
        name: item.name,
        unit: item.unit,
        purchase_price: item.purchase_price,
        purchase_quantity: item.purchase_quantity,
        stock: newStock
      }
    })
    toast.success(`Stock de ${item.name} actualizado`)
    emit('refresh')
  } catch (err: unknown) {
    const fetchErr = err as { data?: { statusMessage?: string }; message?: string }
    toast.error('Error al actualizar stock: ' + (fetchErr.data?.statusMessage || fetchErr.message || 'Error desconocido'))
    target.value = String(item.stock ?? 0)
  } finally {
    updatingStockId.value = null
  }
}

// Modal State
const showModal = ref(false)
const selectedMaterial = ref<RawMaterialRow | null>(null)

function openNewMaterialModal(): void {
  selectedMaterial.value = null
  showModal.value = true
}

function openEditMaterial(item: RawMaterialRow): void {
  selectedMaterial.value = item
  showModal.value = true
}

// Modal de Registro Rápido de Compra (+ Compra)
const showRestockModal = ref(false)
const restockTarget = ref<RawMaterialRow | null>(null)
const restockQuantity = ref<number | string>('')
const restockPrice = ref<number | string>('')
const restockReason = ref('')
const isSubmittingRestock = ref(false)

const restockPreviewAfter = computed<number>(() => {
  const current = Number(restockTarget.value?.stock ?? 0)
  const added = Number(restockQuantity.value || 0)
  if (!Number.isFinite(added)) return current
  return Number((current + added).toFixed(4))
})

function openRestockModal(item: RawMaterialRow): void {
  restockTarget.value = item
  restockQuantity.value = Number(item.purchase_quantity ?? 1) || 1
  restockPrice.value = Number(item.purchase_price ?? 0)
  restockReason.value = ''
  showRestockModal.value = true
}

function closeRestockModal(): void {
  if (isSubmittingRestock.value) return
  showRestockModal.value = false
  restockTarget.value = null
}

async function submitRestock(): Promise<void> {
  if (!restockTarget.value) return
  const qty = Number(restockQuantity.value)
  if (!Number.isFinite(qty) || qty <= 0) {
    toast.error('Ingresa una cantidad comprada mayor a 0')
    return
  }

  isSubmittingRestock.value = true
  try {
    const payload: Record<string, unknown> = {
      quantity_added: qty,
      reason: restockReason.value.trim() || 'Compra / Reposición de almacén'
    }
    if (restockPrice.value !== '' && !isNaN(Number(restockPrice.value)) && Number(restockPrice.value) >= 0) {
      payload.purchase_price = Number(restockPrice.value)
    }

    const res = await $fetch<{
      success: boolean
      balance?: { stock_before: number; quantity_delta: number; stock_after: number }
    }>(`/api/raw-materials/${restockTarget.value.id}/restock`, {
      method: 'POST',
      body: payload
    })

    const after = res.balance?.stock_after ?? restockPreviewAfter.value
    toast.success(`Compra registrada en ${restockTarget.value.name}`, {
      description: `Nuevo saldo: ${after} ${restockTarget.value.unit}`
    })
    showRestockModal.value = false
    restockTarget.value = null
    emit('refresh')
  } catch (err: unknown) {
    const fetchErr = err as { data?: { statusMessage?: string }; message?: string }
    toast.error('Error al registrar compra: ' + (fetchErr.data?.statusMessage || fetchErr.message || 'Error desconocido'))
  } finally {
    isSubmittingRestock.value = false
  }
}
</script>
<template>
  <div class="space-y-3.5 sm:space-y-4">
    <!-- Header Section con Búsqueda y Acción integradas -->
    <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-[2rem] border border-[#4A5D23]/10 shadow-soft-sm">
      <div class="min-w-0 space-y-2">
        <div class="flex items-center gap-3 flex-wrap">
          <h2 class="text-2xl font-black font-playfair text-[#2A321B]">Almacén y Stock</h2>
          
          <!-- Pestañas de categoría segmentadas: Ingredientes vs Empaques -->
          <div class="flex items-center p-1 bg-[#F4F1E1]/80 rounded-xl border border-[#4A5D23]/15">
            <button
              type="button"
              @click="activeSubtab = 'ingredient'"
              :class="[
                'px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer',
                activeSubtab === 'ingredient'
                  ? 'bg-[#4A5D23] text-white shadow-2xs'
                  : 'text-[#4A5D23]/70 hover:text-[#2A321B]'
              ]"
            >
              <Icon name="lucide:wheat" class="w-3.5 h-3.5" />
              <span>Ingredientes</span>
              <span 
                class="px-1.5 py-0.2 rounded-full text-[10px] font-black"
                :class="activeSubtab === 'ingredient' ? 'bg-white/20 text-white' : 'bg-[#4A5D23]/10 text-[#4A5D23]'"
              >
                {{ ingredientsCount }}
              </span>
            </button>

            <button
              type="button"
              @click="activeSubtab = 'packaging'"
              :class="[
                'px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer',
                activeSubtab === 'packaging'
                  ? 'bg-[#4A5D23] text-white shadow-2xs'
                  : 'text-[#4A5D23]/70 hover:text-[#2A321B]'
              ]"
            >
              <Icon name="lucide:package" class="w-3.5 h-3.5" />
              <span>Empaques</span>
              <span 
                class="px-1.5 py-0.2 rounded-full text-[10px] font-black"
                :class="activeSubtab === 'packaging' ? 'bg-white/20 text-white' : 'bg-[#4A5D23]/10 text-[#4A5D23]'"
              >
                {{ packagingCount }}
              </span>
            </button>
          </div>
        </div>
        <p class="text-xs text-[#4A5D23]/70 font-medium">
          {{ activeSubtab === 'packaging' ? 'Control de cajas, bolsas, domos y empaques de presentación comercial' : 'Control de materias primas culinarias, costos de adquisición y stock físico' }}
        </p>
      </div>

      <!-- Barra de herramientas compacta: Búsqueda focalizada + Botón Nuevo Insumo / Empaque -->
      <div class="flex items-center gap-2.5 sm:gap-3 w-full xl:w-auto">
        <!-- Search Bar with Suggestions -->
        <div class="relative flex-1 sm:w-64 md:w-72 xl:w-80 min-w-0">
          <div class="relative">
            <Icon name="lucide:search" class="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4A5D23]/40" />
            <input 
              v-model="searchQuery"
              @focus="isSearchFocused = true"
              @blur="handleSearchBlur"
              type="text" 
              :placeholder="activeSubtab === 'packaging' ? 'Buscar empaques, cajas o unidad...' : 'Buscar insumos o unidad...'"
              class="w-full pl-10 pr-10 py-2.5 bg-[#F4F1E1]/40 hover:bg-[#F4F1E1]/70 focus:bg-white border border-[#4A5D23]/15 rounded-xl text-xs font-bold text-[#2A321B] placeholder:text-[#4A5D23]/40 focus:outline-none focus:border-[#4A5D23] focus:ring-2 focus:ring-[#4A5D23]/15 transition-all shadow-xs"
            />
            <Transition name="fade">
              <button 
                v-if="searchQuery" 
                @click="clearSearch" 
                type="button" 
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5D23]/40 hover:text-red-600 p-0.5 cursor-pointer transition-colors"
                aria-label="Limpiar búsqueda"
              >
                <Icon name="lucide:x" class="w-3.5 h-3.5" />
              </button>
            </Transition>
          </div>

          <!-- Dropdown de sugerencias -->
          <Transition name="dropdown">
            <div 
              v-if="isSearchFocused && searchSuggestions.length > 0 && searchQuery"
              class="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#4A5D23]/15 rounded-xl shadow-lg z-50 overflow-hidden divide-y divide-[#4A5D23]/5"
            >
              <button
                v-for="sugg in searchSuggestions"
                :key="sugg.id"
                @mousedown.prevent="selectSuggestion(sugg)"
                type="button"
                class="w-full text-left px-4 py-2 text-xs font-bold text-[#2A321B] hover:bg-[#F4F1E1]/40 flex items-center justify-between cursor-pointer"
              >
                <span>{{ sugg.name }}</span>
                <span class="text-[10px] text-[#4A5D23]/60">{{ sugg.unit }}</span>
              </button>
            </div>
          </Transition>
        </div>

        <!-- Botón Contextual Nuevo Insumo / Nuevo Empaque -->
        <button
          @click="openNewMaterialModal"
          type="button"
          class="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-[#4A5D23] text-white text-xs font-bold hover:bg-[#3C4A1C] transition-all shadow-sm active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Icon name="lucide:plus" class="w-4 h-4" />
          <span>{{ activeSubtab === 'packaging' ? 'Nuevo Empaque' : 'Nuevo Insumo' }}</span>
        </button>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="pendingMaterials" class="flex justify-center py-20">
      <Icon name="lucide:loader-2" class="w-8 h-8 text-[#4A5D23] animate-spin" />
    </div>

    <!-- Empty State General (Sin registros en la categoría activa) -->
    <div v-else-if="!filteredMaterials.length && !searchQuery" class="text-center py-16 bg-white rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 p-6 sm:p-8 shadow-soft-sm">
      <div class="w-16 h-16 rounded-full bg-[#F4F1E1] flex items-center justify-center mx-auto mb-4 text-[#4A5D23]">
        <Icon :name="activeSubtab === 'packaging' ? 'lucide:package-open' : 'lucide:scale'" class="w-8 h-8" />
      </div>
      <h3 class="text-xl font-bold font-playfair text-[#2A321B] mb-1">
        {{ activeSubtab === 'packaging' ? 'Sin empaques registrados' : 'Sin insumos registrados' }}
      </h3>
      <p class="text-xs text-[#4A5D23]/70 max-w-sm mx-auto mb-6">
        {{ activeSubtab === 'packaging' ? 'Comienza registrando tus cajas, bolsas y materiales para costear la presentación de tus postres.' : 'Comienza registrando tus materias primas para calcular recetas y escandallos.' }}
      </p>
      <button
        @click="openNewMaterialModal"
        type="button"
        class="px-5 py-2.5 rounded-xl bg-[#4A5D23] text-white text-xs font-bold hover:bg-[#3C4A1C] transition-all cursor-pointer shadow-sm"
      >
        {{ activeSubtab === 'packaging' ? 'Crear Primer Empaque' : 'Crear Primer Insumo' }}
      </button>
    </div>

    <!-- Main Content: Mobile Cards (< md) & Desktop Table (>= md) -->
    <div v-else class="space-y-3 sm:space-y-4">
      <!-- Empty State para búsquedas sin resultados (Mobile & Desktop) -->
      <div 
        v-if="!paginatedMaterials.length"
        class="bg-white rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 shadow-soft-sm text-center py-12 px-4 text-[#4A5D23]/60"
      >
        <div class="w-12 h-12 rounded-full bg-[#F4F1E1] flex items-center justify-center mx-auto mb-2 text-[#4A5D23]">
          <Icon name="lucide:search-x" class="w-6 h-6" />
        </div>
        <p class="text-xs sm:text-sm font-bold text-[#2A321B]">No se encontraron {{ activeSubtab === 'packaging' ? 'empaques' : 'insumos' }}</p>
        <p class="text-[11px] sm:text-xs text-[#4A5D23]/60 mt-0.5">No hay resultados que coincidan con "{{ searchQuery }}"</p>
        <button 
          v-if="searchQuery" 
          @click="clearSearch" 
          type="button" 
          class="mt-3 px-3.5 py-1.5 text-xs font-bold text-[#4A5D23] bg-[#F4F1E1] hover:bg-[#4A5D23] hover:text-white rounded-xl transition-all cursor-pointer shadow-2xs"
        >
          Limpiar búsqueda
        </button>
      </div>

      <template v-else>
        <!-- Vista Móvil (< md): Mobile Cards Táctiles con Barra de Acciones Inferior -->
        <TransitionGroup
          name="material-card"
          tag="div"
          class="space-y-3 md:hidden relative"
        >
          <div
            v-for="item in paginatedMaterials"
            :key="item.id"
            class="bg-white rounded-2xl border border-[#4A5D23]/10 shadow-soft-sm overflow-hidden flex flex-col justify-between transition-all hover:border-[#4A5D23]/25"
          >
            <!-- Cabecera de la Tarjeta (Top Body) -->
            <div class="p-3.5 space-y-3">
              <div class="flex items-start justify-between gap-3">
                <!-- Izquierda: Icono temático (44x44px) + Nombre + Unidad -->
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-11 h-11 rounded-xl bg-[#F4F1E1] border border-[#4A5D23]/10 flex items-center justify-center text-[#4A5D23] shrink-0">
                    <Icon :name="getMaterialIcon(item.name)" class="w-5 h-5" />
                  </div>
                  <div class="min-w-0">
                    <h4 class="font-bold text-sm text-[#2A321B] truncate leading-snug">{{ item.name }}</h4>
                    <p class="text-[10px] text-[#4A5D23]/60 uppercase tracking-wider font-bold mt-0.5">Unidad: {{ item.unit }}</p>
                  </div>
                </div>

                <!-- Derecha: Costo Unitario Destacado -->
                <div class="text-right shrink-0">
                  <p class="text-[10px] font-bold text-[#4A5D23]/70 uppercase tracking-wider">Costo / {{ item.unit }}</p>
                  <p class="font-black text-sm text-[#4A5D23] font-inter">
                    S/ {{ calculateUnitCost(item.purchase_price, item.purchase_quantity).toFixed(4) }}
                  </p>
                </div>
              </div>

              <!-- Fila Secundaria: Precios y Stock Físico editable -->
              <div class="grid grid-cols-2 gap-2 pt-2.5 border-t border-[#4A5D23]/10">
                <div>
                  <p class="text-[10px] text-[#4A5D23]/70 font-medium">Compra / Paquete</p>
                  <p class="text-xs font-bold text-[#2A321B]">
                    S/ {{ Number(item.purchase_price ?? 0).toFixed(2) }} <span class="text-[10px] font-normal text-[#4A5D23]/60">({{ Number(item.purchase_quantity ?? 0).toLocaleString() }} {{ item.unit }})</span>
                  </p>
                </div>
                <div class="text-right">
                  <p class="text-[10px] text-[#4A5D23]/70 font-medium">Stock Físico</p>
                  <div class="inline-flex items-center gap-1 justify-end">
                    <input
                      :value="item.stock ?? 0"
                      @change="updateStockInline(item, $event)"
                      type="number"
                      step="any"
                      :class="[
                        'w-16 px-1.5 py-0.5 border rounded-md text-xs font-bold text-center focus:outline-none focus:bg-white focus:border-[#4A5D23]',
                        Number(item.stock ?? 0) < 0
                          ? 'bg-red-50 border-red-300 text-red-700'
                          : 'bg-[#F4F1E1]/40 border-[#4A5D23]/20 text-[#2A321B]'
                      ]"
                      :aria-label="`Editar stock de ${item.name}`"
                    />
                    <span class="text-[10px] font-bold text-[#4A5D23]/60">{{ item.unit }}</span>
                  </div>
                  <p v-if="Number(item.stock ?? 0) < 0" class="text-[10px] font-bold text-red-700 mt-0.5">
                    Pendiente de compra
                  </p>
                </div>
              </div>
            </div>

            <!-- Pie de la Tarjeta: Barra de Acciones para el Pulgar -->
            <div class="border-t border-[#4A5D23]/10 bg-[#F4F1E1]/30 grid grid-cols-3 divide-x divide-[#4A5D23]/10">
              <!-- 1. + Compra -->
              <button
                @click="openRestockModal(item)"
                type="button"
                class="h-10 flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 transition-colors cursor-pointer"
                :aria-label="`Registrar compra de ${item.name}`"
              >
                <Icon name="lucide:plus-circle" class="w-3.5 h-3.5 text-emerald-700" />
                <span>+ Compra</span>
              </button>

              <!-- 2. Editar -->
              <button
                @click="openEditMaterial(item)"
                type="button"
                class="h-10 flex items-center justify-center gap-1.5 text-xs font-bold text-[#2A321B] hover:bg-[#F4F1E1] active:bg-[#4A5D23]/15 transition-colors cursor-pointer"
                :aria-label="`Editar insumo ${item.name}`"
              >
                <Icon name="lucide:pencil" class="w-3.5 h-3.5 text-[#4A5D23]" />
                <span>Editar</span>
              </button>

              <!-- 3. Eliminar -->
              <button
                @click="openDeleteModal(item.id, item.name || '')"
                type="button"
                class="h-10 flex items-center justify-center gap-1.5 text-xs font-bold text-status-danger hover:bg-red-50 active:bg-red-100 transition-colors cursor-pointer"
                :aria-label="`Eliminar insumo ${item.name}`"
              >
                <Icon name="lucide:trash-2" class="w-3.5 h-3.5" />
                <span>Eliminar</span>
              </button>
            </div>
          </div>
        </TransitionGroup>

        <!-- Vista Escritorio (>= md): Tabla Completa -->
        <div class="hidden md:block bg-white rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 shadow-soft-sm overflow-hidden">
          <div class="overflow-x-auto custom-scrollbar">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-[#4A5D23]/10 bg-[#F4F1E1]/40">
                  <th class="py-3 px-5 sm:px-6 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider">Insumo</th>
                  <th class="py-3 px-5 sm:px-6 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-right">Precio Compra</th>
                  <th class="py-3 px-5 sm:px-6 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-right">Cant. Paquete</th>
                  <th class="py-3 px-5 sm:px-6 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-right">Costo x Unidad</th>
                  <th class="py-3 px-5 sm:px-6 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-center">Stock Actual</th>
                  <th class="py-3 px-5 sm:px-6 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-right">Acciones</th>
                </tr>
              </thead>
              <TransitionGroup
                name="material-row"
                tag="tbody"
                class="divide-y divide-[#4A5D23]/5 relative"
              >
                <tr 
                  v-for="item in paginatedMaterials" 
                  :key="item.id" 
                  class="hover:bg-[#F4F1E1]/20 transition-colors group"
                >
                  <!-- Insumo: Icono + Nombre -->
                  <td class="py-2.5 sm:py-3 px-5 sm:px-6">
                    <div class="flex items-center gap-3">
                      <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F4F1E1] border border-[#4A5D23]/10 flex items-center justify-center text-[#4A5D23] shrink-0">
                        <Icon :name="getMaterialIcon(item.name)" class="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div>
                        <h4 class="font-bold text-xs sm:text-sm text-[#2A321B]">{{ item.name }}</h4>
                        <p class="text-[10px] text-[#4A5D23]/60 uppercase tracking-wider font-bold">Unidad: {{ item.unit }}</p>
                      </div>
                    </div>
                  </td>

                  <!-- Precio de Compra -->
                  <td class="py-2.5 sm:py-3 px-5 sm:px-6 text-right">
                    <span class="font-bold text-xs sm:text-sm text-[#2A321B] font-inter">
                      S/ {{ Number(item.purchase_price ?? 0).toFixed(2) }}
                    </span>
                  </td>

                  <!-- Cantidad Paquete -->
                  <td class="py-2.5 sm:py-3 px-5 sm:px-6 text-right">
                    <span class="font-bold text-xs text-[#2A321B] font-inter">
                      {{ Number(item.purchase_quantity ?? 0).toLocaleString() }} {{ item.unit }}
                    </span>
                  </td>

                  <!-- Costo x Unidad -->
                  <td class="py-2.5 sm:py-3 px-5 sm:px-6 text-right">
                    <span class="font-bold text-xs text-[#4A5D23] font-inter">
                      S/ {{ calculateUnitCost(item.purchase_price, item.purchase_quantity).toFixed(4) }} / {{ item.unit }}
                    </span>
                  </td>

                  <!-- Stock Actual (con edición inline rápida y alerta de saldo negativo) -->
                  <td class="py-2.5 sm:py-3 px-5 sm:px-6 text-center">
                    <div class="inline-flex flex-col items-center">
                      <div class="inline-flex items-center gap-1">
                        <input
                          :value="item.stock ?? 0"
                          @change="updateStockInline(item, $event)"
                          type="number"
                          step="any"
                          :class="[
                            'w-18 sm:w-20 px-2 py-1 border rounded-lg text-xs font-bold text-center focus:outline-none focus:border-[#4A5D23]',
                            Number(item.stock ?? 0) < 0
                              ? 'bg-red-50 border-red-300 text-red-700'
                              : 'bg-[#F4F1E1]/40 border-[#4A5D23]/20 text-[#2A321B]'
                          ]"
                          aria-label="Editar stock físico"
                        />
                        <span class="text-[10px] font-bold text-[#4A5D23]/60">{{ item.unit }}</span>
                      </div>
                      <span v-if="Number(item.stock ?? 0) < 0" class="text-[10px] font-bold text-red-700 mt-0.5">
                        Pendiente compra
                      </span>
                    </div>
                  </td>

                  <!-- Acciones -->
                  <td class="py-2.5 sm:py-3 px-5 sm:px-6 text-right">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        @click="openRestockModal(item)"
                        type="button"
                        class="px-2.5 h-8 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-700 hover:text-white transition-all inline-flex items-center gap-1 text-[11px] font-bold shadow-xs cursor-pointer"
                        title="Sumar compra / reposición al saldo actual"
                        aria-label="Registrar compra"
                      >
                        <Icon name="lucide:plus" class="w-3.5 h-3.5" />
                        <span>Compra</span>
                      </button>
                      <button
                        @click="openEditMaterial(item)"
                        type="button"
                        class="w-8 h-8 rounded-lg bg-[#F4F1E1]/60 text-[#4A5D23] hover:bg-[#4A5D23] hover:text-white transition-all flex items-center justify-center shadow-xs cursor-pointer"
                        aria-label="Editar Insumo"
                      >
                        <Icon name="lucide:pencil" class="w-3.5 h-3.5" />
                      </button>
                      <button
                        @click="openDeleteModal(item.id, item.name || '')"
                        type="button"
                        class="w-8 h-8 rounded-lg bg-red-50 text-status-danger hover:bg-status-danger hover:text-white transition-all flex items-center justify-center shadow-xs cursor-pointer"
                        aria-label="Eliminar Insumo"
                      >
                        <Icon name="lucide:trash-2" class="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              </TransitionGroup>
            </table>
          </div>

          <!-- Pagination Footer de Tabla Desktop (después del 7mo elemento) -->
          <div v-if="totalPages > 1" class="flex items-center justify-between p-3.5 sm:p-4 border-t border-[#4A5D23]/10 bg-[#F4F1E1]/20">
            <span class="text-xs text-[#4A5D23]/70 font-medium">
              Página {{ currentPage }} de {{ totalPages }}
            </span>
            <div class="flex items-center gap-2">
              <button
                @click="prevPage"
                :disabled="currentPage <= 1"
                class="px-3 py-1.5 rounded-lg border border-[#4A5D23]/20 text-xs font-bold text-[#2A321B] hover:bg-white transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                Anterior
              </button>
              <button
                @click="nextPage"
                :disabled="currentPage >= totalPages"
                class="px-3 py-1.5 rounded-lg border border-[#4A5D23]/20 text-xs font-bold text-[#2A321B] hover:bg-white transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>

        <!-- Paginación Mobile (< md) (después del 7mo elemento) -->
        <div 
          v-if="totalPages > 1" 
          class="flex md:hidden items-center justify-between p-3.5 rounded-2xl bg-white border border-[#4A5D23]/10 shadow-soft-sm"
        >
          <span class="text-xs text-[#4A5D23]/70 font-medium">
            Página {{ currentPage }} de {{ totalPages }}
          </span>
          <div class="flex items-center gap-1.5">
            <button
              @click="prevPage"
              :disabled="currentPage <= 1"
              type="button"
              class="px-3 py-1.5 rounded-xl border border-[#4A5D23]/20 bg-[#F4F1E1]/30 hover:bg-[#F4F1E1] text-xs font-bold text-[#2A321B] transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shadow-2xs"
              aria-label="Página anterior"
            >
              Anterior
            </button>
            <button
              @click="nextPage"
              :disabled="currentPage >= totalPages"
              type="button"
              class="px-3 py-1.5 rounded-xl border border-[#4A5D23]/20 bg-[#F4F1E1]/30 hover:bg-[#F4F1E1] text-xs font-bold text-[#2A321B] transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shadow-2xs"
              aria-label="Página siguiente"
            >
              Siguiente
            </button>
          </div>
        </div>
      </template>
    </div>

    <!-- Modal de Insumo -->
    <!-- Modal de Insumo / Empaque -->
    <MaterialModal
      :show="showModal"
      :material-to-edit="selectedMaterial"
      :default-type="activeSubtab"
      @close="showModal = false"
      @saved="emit('refresh')"
    />

    <!-- Modal de Registro Rápido de Compra (+ Compra) -->
    <ClientOnly>
      <Teleport to="#admin-modal-portal">
        <div
          v-if="showRestockModal && restockTarget"
          class="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto custom-scrollbar pointer-events-auto"
        >
          <div
            class="fixed inset-0 bg-[#2A321B]/50 backdrop-blur-sm transition-opacity"
            @click="closeRestockModal"
          ></div>

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-restock-material-title"
            class="relative w-full max-w-md bg-white rounded-[2rem] shadow-2xl overflow-hidden animate-pop border border-[#4A5D23]/10 p-6 space-y-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div>
                <span class="text-[10px] font-bold uppercase tracking-widest text-emerald-700">Reposición de Almacén</span>
                <h3 id="modal-restock-material-title" class="text-lg font-playfair font-black text-[#2A321B]">
                  + Compra: {{ restockTarget.name }}
                </h3>
              </div>
              <button
                type="button"
                @click="closeRestockModal"
                class="w-8 h-8 rounded-full border border-[#4A5D23]/20 flex items-center justify-center text-[#2A321B] hover:bg-[#F4F1E1] cursor-pointer"
                aria-label="Cerrar modal de compra"
              >
                <Icon name="lucide:x" class="w-4 h-4" />
              </button>
            </div>

            <div class="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-[#F4F1E1]/50 border border-[#4A5D23]/10 text-xs">
              <div>
                <span class="block text-[10px] font-bold uppercase text-[#4A5D23]/70">Saldo actual</span>
                <span :class="['font-black text-sm', Number(restockTarget.stock ?? 0) < 0 ? 'text-red-700' : 'text-[#2A321B]']">
                  {{ Number(restockTarget.stock ?? 0) }} {{ restockTarget.unit }}
                </span>
              </div>
              <div class="text-right">
                <span class="block text-[10px] font-bold uppercase text-[#4A5D23]/70">Nuevo saldo</span>
                <span :class="['font-black text-sm', restockPreviewAfter < 0 ? 'text-red-700' : 'text-emerald-800']">
                  {{ restockPreviewAfter }} {{ restockTarget.unit }}
                </span>
              </div>
            </div>

            <form @submit.prevent="submitRestock" class="space-y-3.5">
              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1">
                  Cantidad comprada ({{ restockTarget.unit }})
                </label>
                <input
                  v-model="restockQuantity"
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/35 border border-[#4A5D23]/20 text-sm font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23]"
                />
              </div>

              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1">
                  Precio del paquete (S/) — opcional actualizar
                </label>
                <input
                  v-model="restockPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/35 border border-[#4A5D23]/20 text-sm font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23]"
                />
              </div>

              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1">
                  Nota / Proveedor (opcional)
                </label>
                <input
                  v-model="restockReason"
                  type="text"
                  placeholder="Ej. Compra mercado mayorista"
                  class="w-full px-3.5 py-2 rounded-xl bg-[#F4F1E1]/35 border border-[#4A5D23]/20 text-xs font-medium text-[#2A321B] focus:outline-none focus:border-[#4A5D23]"
                />
              </div>

              <div class="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  @click="closeRestockModal"
                  :disabled="isSubmittingRestock"
                  class="px-4 py-2 rounded-xl border border-[#4A5D23]/20 text-xs font-bold text-[#2A321B] hover:bg-[#F4F1E1] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  :disabled="isSubmittingRestock"
                  class="px-5 py-2 rounded-xl bg-[#4A5D23] text-white text-xs font-bold hover:bg-[#3C4A1C] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Icon v-if="isSubmittingRestock" name="lucide:loader-2" class="w-3.5 h-3.5 animate-spin" />
                  <span>{{ isSubmittingRestock ? 'Guardando...' : 'Sumar al Stock' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </Teleport>
    </ClientOnly>

    <!-- Modal de Confirmación de Eliminación con Identidad Dulce Fe -->
    <ClientOnly>
      <Teleport to="#admin-modal-portal">
        <div
          v-if="showDeleteModal"
          class="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto custom-scrollbar pointer-events-auto"
        >
          <!-- Backdrop con desenfoque de cristal -->
          <div
            class="fixed inset-0 bg-[#2A321B]/50 backdrop-blur-sm transition-opacity"
            @click="closeDeleteModal"
          ></div>

          <!-- Cuadro de Diálogo -->
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-delete-material-title"
            class="relative w-full max-w-sm bg-white rounded-[2rem] shadow-2xl overflow-hidden animate-pop border border-[#4A5D23]/10 p-6 flex flex-col items-center text-center"
          >
            <!-- Icono de Advertencia -->
            <div class="w-14 h-14 rounded-2xl bg-status-danger/10 text-status-danger flex items-center justify-center mb-4 shadow-soft-sm">
              <Icon name="lucide:trash-2" class="w-7 h-7 text-status-danger" />
            </div>

            <!-- Título Editorial -->
            <h3 id="modal-delete-material-title" class="text-lg sm:text-xl font-playfair font-black text-brand-secondary mb-2">
              ¿Eliminar insumo?
            </h3>

            <!-- Mensaje Descriptivo -->
            <p class="text-xs sm:text-sm text-brand-secondary/75 mb-6 leading-relaxed">
              Estás a punto de eliminar <span class="font-bold text-brand-secondary">"{{ materialToDelete?.name }}"</span> del almacén. Esta acción no se puede deshacer.
            </p>

            <!-- Botones de Acción -->
            <div class="flex items-center gap-3 w-full">
              <button
                type="button"
                @click="closeDeleteModal"
                :disabled="isDeleting"
                class="flex-1 py-2.5 px-4 rounded-full border border-brand-primary/20 bg-white hover:bg-brand-cream/60 text-brand-secondary text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                @click="confirmDeleteMaterial"
                :disabled="isDeleting"
                class="flex-1 py-2.5 px-4 rounded-full bg-status-danger hover:bg-red-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-soft-sm active:scale-95 disabled:opacity-50"
              >
                <Icon v-if="isDeleting" name="lucide:loader-2" class="w-4 h-4 animate-spin" />
                <Icon v-else name="lucide:trash-2" class="w-4 h-4" />
                <span>{{ isDeleting ? 'Eliminando...' : 'Eliminar' }}</span>
              </button>
            </div>
          </div>
        </div>
      </Teleport>
    </ClientOnly>
  </div>
</template>

<style scoped>
/* ==========================================================================
   Animaciones FLIP y Transiciones para Insumos (Desktop & Mobile)
   ========================================================================== */

/* 1. Deslizamiento suave FLIP de las filas de insumos en tabla (Desktop) */
.material-row-move {
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.material-row-enter-active {
  transition: opacity 0.25s ease-out, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.material-row-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

.material-row-leave-active {
  position: absolute;
  width: 100%;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.05s ease;
}

/* 2. Deslizamiento suave FLIP para Mobile Cards (Mobile) */
.material-card-move {
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.material-card-enter-active {
  transition: opacity 0.25s ease-out, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.material-card-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

.material-card-leave-active {
  position: absolute;
  width: 100%;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.05s ease;
}

/* Transiciones para el botón de limpiar búsqueda */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Transición para el dropdown de sugerencias */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (prefers-reduced-motion: reduce) {
  .material-row-move,
  .material-row-enter-active,
  .material-row-leave-active,
  .material-card-move,
  .material-card-enter-active,
  .material-card-leave-active,
  .dropdown-enter-active,
  .dropdown-leave-active {
    transition: none !important;
    transform: none !important;
  }
}
</style>

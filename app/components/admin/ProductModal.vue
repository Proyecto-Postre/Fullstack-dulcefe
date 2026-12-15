<script setup lang="ts">
import { ref, watch, computed, onMounted, onBeforeUnmount } from 'vue'
import type { ProductRow, ProductUploadResponse, CatalogCategory, CatalogProduct } from '~/types/catalog'
import UiCustomSelect, { type SelectOption } from '~/components/ui/CustomSelect.vue'

const props = defineProps<{
  show: boolean
  productToEdit?: ProductRow | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved', product: ProductRow, isNew: boolean): void
}>()

// Carga reactiva de categorías y productos disponibles para agrupar variantes
const { data: categoriesResponse } = await useFetch<{ success: boolean; data: CatalogCategory[] }>('/api/categories', {
  default: () => ({ success: true, data: [] })
})
const { data: productsListResponse } = await useFetch<{ success: boolean; data: CatalogProduct[] }>('/api/products', {
  default: () => ({ success: true, data: [] })
})
const availableCategories = computed<CatalogCategory[]>(() => categoriesResponse.value?.data || [])
const availableProducts = computed<CatalogProduct[]>(() => productsListResponse.value?.data || [])

const parentProductOptions = computed<SelectOption[]>(() => [
  { label: 'Producto independiente (Principal)', value: '' },
  ...availableProducts.value
    .filter(p => String(p.id) !== String(newProduct.value.id) && !p.parent_product_id)
    .map(p => ({
      label: p.name,
      value: String(p.id),
      sublabel: `S/ ${Number(p.price).toFixed(2)}${p.portions ? ` · ${p.portions} porc.` : ''}`
    }))
])

const selectedParentProduct = computed<CatalogProduct | null>(() => {
  if (!newProduct.value.parent_product_id) return null
  return availableProducts.value.find(p => String(p.id) === String(newProduct.value.parent_product_id)) || null
})

function calculateProportionalPrice(): void {
  const parent = selectedParentProduct.value
  if (!parent) return
  const basePortions = Number(parent.portions || 1)
  const currentPortions = Number(newProduct.value.portions || 0)
  if (basePortions > 0 && currentPortions > 0) {
    newProduct.value.price = (Number(parent.price) * (currentPortions / basePortions)).toFixed(2)
  } else {
    newProduct.value.price = Number(parent.price).toFixed(2)
  }
}

const categoryOptions = computed<SelectOption[]>(() => [
  { label: '(Sin categoría asignada)', value: '' },
  ...availableCategories.value.map(cat => ({
    label: cat.name,
    value: cat.id
  }))
])

const newProduct = ref<{
  id: number | string
  name: string
  price: number | string
  stock: number | string
  image_url: string
  category_id: string
  description: string
  shelf_life: string
  portions: number | string
  is_featured: boolean
  parent_product_id: string
  variant_label: string
  is_available: boolean
  is_visible: boolean
}>({ id: '', name: '', price: '', stock: '', image_url: '', category_id: '', description: '', shelf_life: '', portions: '', is_featured: false, parent_product_id: '', variant_label: '', is_available: true, is_visible: true })

const isSubmitting = ref(false)
const errorMessage = ref('')
const selectedFile = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

watch(() => props.show, (newVal) => {
  if (newVal) {
    if (props.productToEdit) {
      newProduct.value = { 
        id: props.productToEdit.id,
        name: props.productToEdit.name, 
        price: props.productToEdit.price ?? '', 
        stock: props.productToEdit.stock ?? '',
        image_url: props.productToEdit.image_url || '',
        category_id: (props.productToEdit as unknown as { category_id?: string }).category_id || '',
        description: (props.productToEdit as unknown as { description?: string | null }).description || '',
        shelf_life: (props.productToEdit as unknown as { shelf_life?: string | null }).shelf_life || '',
        portions: (props.productToEdit as unknown as { portions?: number | null }).portions ?? '',
        is_featured: Boolean((props.productToEdit as unknown as { is_featured?: boolean | null }).is_featured),
        parent_product_id: (props.productToEdit as unknown as { parent_product_id?: number | null }).parent_product_id ? String((props.productToEdit as unknown as { parent_product_id?: number | null }).parent_product_id) : '',
        variant_label: (props.productToEdit as unknown as { variant_label?: string | null }).variant_label || '',
        is_available: (props.productToEdit as unknown as { is_available?: boolean | null }).is_available !== false,
        is_visible: (props.productToEdit as unknown as { is_visible?: boolean | null }).is_visible !== false
      }
      previewUrl.value = props.productToEdit.image_url || null
    } else {
      newProduct.value = { id: '', name: '', price: '', stock: '', image_url: '', category_id: '', description: '', shelf_life: '', portions: '', is_featured: false, parent_product_id: '', variant_label: '', is_available: true, is_visible: true }
      previewUrl.value = null
    }
    errorMessage.value = ''
    selectedFile.value = null
  }
})

// Bloqueo estricto del scroll del body cuando el modal está activo
watch(() => props.show, (open) => {
  if (typeof document === 'undefined') return
  if (open) {
    document.body.classList.add('overflow-hidden', 'overscroll-none')
  } else {
    document.body.classList.remove('overflow-hidden', 'overscroll-none')
  }
}, { immediate: true })

// Manejo accesible de tecla Escape
function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.show) {
    closeModal()
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeyDown)
  }
})

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.body.classList.remove('overflow-hidden', 'overscroll-none')
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeyDown)
  }
})

function closeModal(): void {
  emit('close')
}

function handleFileChange(event: Event): void {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (file) {
    selectedFile.value = file
    previewUrl.value = URL.createObjectURL(file)
  } else {
    selectedFile.value = null
    previewUrl.value = null
  }
}

async function saveProduct(): Promise<void> {
  if (!newProduct.value.name || (props.productToEdit && !newProduct.value.price)) {
    errorMessage.value = 'Faltan campos obligatorios.'
    return
  }
  isSubmitting.value = true
  errorMessage.value = ''
  try {
    let uploadedImageUrl = newProduct.value.image_url
    if (selectedFile.value) {
      const formData = new FormData()
      formData.append('file', selectedFile.value)
      const uploadRes = await $fetch<ProductUploadResponse>('/api/products/upload', {
        method: 'POST',
        body: formData
      })
      if (uploadRes?.success && uploadRes.url) {
        uploadedImageUrl = uploadRes.url
      }
    }

    const method = props.productToEdit ? 'PUT' : 'POST'
    const endpoint = props.productToEdit ? `/api/products/${props.productToEdit.id}` : '/api/products'
    
    const res = await $fetch<{ success: boolean, data?: ProductRow[] }>(endpoint, {
      method,
      body: {
        name: newProduct.value.name,
        price: Number(newProduct.value.price || 0),
        stock: Number(newProduct.value.stock || 0),
        image_url: uploadedImageUrl,
        category_id: newProduct.value.category_id || null,
        description: newProduct.value.description?.trim() || null,
        shelf_life: newProduct.value.shelf_life?.trim() || null,
        portions: newProduct.value.portions !== '' && !isNaN(Number(newProduct.value.portions)) ? Number(newProduct.value.portions) : null,
        is_featured: Boolean(newProduct.value.is_featured),
        is_available: Boolean(newProduct.value.is_available),
        is_visible: Boolean(newProduct.value.is_visible),
        ...(newProduct.value.parent_product_id ? { parent_product_id: Number(newProduct.value.parent_product_id) } : {}),
        ...(newProduct.value.variant_label.trim() ? { variant_label: newProduct.value.variant_label.trim() } : {})
      }
    })
    
    const savedProduct: ProductRow = (res?.data && res.data[0]) 
      ? res.data[0] 
      : {
          id: Number(newProduct.value.id) || 0,
          name: newProduct.value.name,
          price: Number(newProduct.value.price || 0),
          stock: Number(newProduct.value.stock || 0),
          image_url: uploadedImageUrl || null,
          category_id: newProduct.value.category_id || null,
          description: newProduct.value.description?.trim() || null,
          shelf_life: newProduct.value.shelf_life?.trim() || null,
          portions: newProduct.value.portions !== '' && !isNaN(Number(newProduct.value.portions)) ? Number(newProduct.value.portions) : null,
          is_featured: Boolean(newProduct.value.is_featured),
          created_at: new Date().toISOString()
        } as unknown as ProductRow

    emit('saved', savedProduct, !props.productToEdit)
    closeModal()
  } catch (err: unknown) {
    const fetchErr = err as { data?: { statusMessage?: string }; message?: string }
    errorMessage.value = fetchErr.data?.statusMessage || fetchErr.message || 'Error al guardar producto.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <ClientOnly>
    <Teleport to="#admin-modal-portal">
      <div v-if="show" class="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto custom-scrollbar pointer-events-auto">
        <div class="fixed inset-0 bg-[#2A321B]/50 backdrop-blur-sm transition-opacity" @click="closeModal"></div>
      
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-product-title"
          class="relative w-full max-w-md bg-white rounded-[2rem] shadow-2xl overflow-hidden animate-pop border border-[#4A5D23]/10 max-h-[85vh] flex flex-col"
        >
          <div class="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1">
            <div class="flex items-center justify-between mb-6">
              <h3 id="modal-product-title" class="text-xl font-playfair font-black text-[#2A321B]">
                {{ productToEdit ? 'Editar Producto' : 'Nuevo Producto' }}
              </h3>
              <button
                type="button"
                aria-label="Cerrar modal de producto"
                @click="closeModal"
                class="w-8 h-8 flex items-center justify-center rounded-full bg-white border border-[#4A5D23]/20 text-[#2A321B] hover:bg-[#e6e2cc] hover:scale-105 active:scale-95 transition-all shadow-sm cursor-pointer"
              >
                <Icon name="lucide:x" class="w-4 h-4" />
              </button>
            </div>

            <div v-if="errorMessage" class="mb-4 bg-red-50 border border-red-200 text-red-800 p-3 rounded-xl text-sm flex items-start gap-2">
              <Icon name="lucide:alert-circle" class="w-4 h-4 shrink-0 mt-0.5" />
              <span>{{ errorMessage }}</span>
            </div>

            <form @submit.prevent="saveProduct" class="space-y-5">
              <!-- Imagen Upload -->
              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">Imagen del Producto</label>
                <div class="flex items-center gap-4">
                  <div class="w-20 h-20 rounded-2xl bg-[#F4F1E1]/50 border-2 border-dashed border-[#4A5D23]/20 flex items-center justify-center overflow-hidden shrink-0 relative group">
                    <img v-if="previewUrl" :src="previewUrl" class="w-full h-full object-cover" />
                    <Icon v-else name="lucide:cake" class="w-8 h-8 text-[#4A5D23]/40" />
                  </div>
                  <div class="flex-1">
                    <input type="file" ref="fileInput" accept="image/*" @change="handleFileChange" class="hidden" />
                    <button type="button" @click="fileInput?.click()" class="px-4 py-2 bg-[#F4F1E1] border border-[#4A5D23]/20 rounded-xl text-xs font-bold text-[#4A5D23] hover:bg-[#e6e2cc] transition-all flex items-center gap-2 shadow-sm">
                      <Icon name="lucide:upload" class="w-3.5 h-3.5" />
                      {{ previewUrl ? 'Cambiar Foto' : 'Subir Foto' }}
                    </button>
                  </div>
                </div>
              </div>

              <!-- Nombre -->
              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">Nombre</label>
                <input v-model="newProduct.name" type="text" required placeholder="Ej. Torta de Chocolate" class="w-full bg-[#F4F1E1]/30 border border-[#4A5D23]/20 rounded-xl px-4 py-2.5 text-sm font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23] transition-colors" />
              </div>

              <!-- Categoría / Sección del Menú -->
              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">Sección / Categoría del Menú</label>
                <UiCustomSelect
                  :options="categoryOptions"
                  :modelValue="newProduct.category_id || ''"
                  size="md"
                  placeholder="Selecciona una categoría..."
                  bgClass="bg-[#F4F1E1]/30"
                  buttonClass="!py-2.5"
                  @update:model-value="newProduct.category_id = String($event || '')"
                />
                <p class="text-[10px] text-[#4A5D23]/70 font-medium mt-1">
                  Permite a los clientes filtrar este postre en la carta principal.
                </p>
              </div>

              <!-- Descripción / Notas de Autor -->
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest">
                    Descripción / Notas de Autor
                  </label>
                  <span class="text-[10px] text-[#4A5D23]/60 font-medium">
                    {{ (newProduct.description || '').length }}/400
                  </span>
                </div>
                <textarea 
                  v-model="newProduct.description" 
                  rows="3" 
                  maxlength="400" 
                  placeholder="Ej. Bizcocho húmedo de cacao con ganache bitter al 70%, frambuesas frescas y frutos secos..." 
                  class="w-full bg-[#F4F1E1]/30 border border-[#4A5D23]/20 rounded-xl px-4 py-2 text-xs font-medium text-[#2A321B] focus:outline-none focus:border-[#4A5D23] transition-colors resize-none"
                ></textarea>
              </div>

              <!-- Tiempo de Consumo Óptimo -->
              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">
                  Tiempo de Consumo Óptimo
                </label>
                <input 
                  v-model="newProduct.shelf_life" 
                  type="text" 
                  placeholder="Ej. 3-4 días, 1-2 días en frío, 5-7 días..." 
                  class="w-full bg-[#F4F1E1]/30 border border-[#4A5D23]/20 rounded-xl px-4 py-2.5 text-xs font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23] transition-colors" 
                />
                <p class="text-[10px] text-[#4A5D23]/70 font-medium mt-1">
                  Recomendación visible en la vitrina para el cliente (por defecto: 3-4 días).
                </p>
              </div>

              <!-- Porciones Sugeridas -->
              <div>
                <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">
                  Porciones Sugeridas (Opcional)
                </label>
                <input 
                  v-model="newProduct.portions" 
                  type="number" 
                  min="1" 
                  step="1"
                  placeholder="Ej. 10 (rinde 10 porciones aprox.)" 
                  class="w-full bg-[#F4F1E1]/30 border border-[#4A5D23]/20 rounded-xl px-4 py-2.5 text-xs font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23] transition-colors" 
                />
                <p class="text-[10px] text-[#4A5D23]/70 font-medium mt-1">
                  Cantidad aproximada de porciones sugeridas (permite a los clientes filtrar por tamaño o porciones en el menú).
                </p>
              </div>

              <!-- Precio & Stock -->
              <div class="grid grid-cols-2 gap-4">
                <div>
                  <div class="flex items-center justify-between mb-1.5">
                    <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest">Precio (S/)</label>
                    <button
                      v-if="selectedParentProduct"
                      type="button"
                      @click="calculateProportionalPrice"
                      class="text-[10px] font-bold text-[#4A5D23] underline hover:text-[#2A321B] cursor-pointer"
                    >
                      Calcular proporcional
                    </button>
                  </div>
                  <input v-model="newProduct.price" type="number" step="0.01" min="0" placeholder="0.00" class="w-full bg-[#F4F1E1]/30 border border-[#4A5D23]/20 rounded-xl px-4 py-2.5 text-sm font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23] transition-colors" />
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">Stock</label>
                  <input v-model="newProduct.stock" type="number" min="0" placeholder="0" class="w-full bg-[#F4F1E1]/30 border border-[#4A5D23]/20 rounded-xl px-4 py-2.5 text-sm font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23] transition-colors" />
                </div>
              </div>

              <!-- Agrupación de Presentación / Variante en Menú -->
              <div class="bg-[#F4F1E1]/35 border border-[#4A5D23]/15 rounded-2xl p-4 space-y-3">
                <div>
                  <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">Agrupar como variante de (Opcional)</label>
                  <UiCustomSelect
                    :options="parentProductOptions"
                    :modelValue="newProduct.parent_product_id || ''"
                    size="sm"
                    placeholder="Producto independiente (Principal)"
                    bgClass="bg-white"
                    @update:model-value="newProduct.parent_product_id = String($event || '')"
                  />
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-[#4A5D23] uppercase tracking-widest mb-1.5">Etiqueta de Presentación (Opcional)</label>
                  <input
                    v-model="newProduct.variant_label"
                    type="text"
                    placeholder="Ej. Caja x25, Caja x50, 12 porciones"
                    class="w-full bg-white border border-[#4A5D23]/20 rounded-xl px-3.5 py-2 text-xs font-bold text-[#2A321B] focus:outline-none focus:border-[#4A5D23] transition-colors"
                  />
                  <p class="text-[10px] text-[#4A5D23]/70 font-medium mt-1">
                    Si pertenece a un producto principal, aparecerá como botón seleccionable dentro de su tarjeta.
                  </p>
                </div>
              </div>

              <!-- Destacar en Portada (Creaciones Favoritas) -->
              <div class="bg-[#F4F1E1]/40 border border-[#4A5D23]/15 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                  <div class="w-8 h-8 rounded-xl bg-amber-100/80 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0">
                    <Icon name="lucide:star" class="w-4 h-4 fill-amber-500 text-amber-600" />
                  </div>
                  <div>
                    <p class="text-xs font-bold text-[#2A321B]">Destacar en Portada</p>
                    <p class="text-[10px] text-[#4A5D23]/70">Exhibir en "Creaciones Favoritas" del inicio</p>
                  </div>
                </div>
                <label class="relative inline-flex items-center cursor-pointer select-none">
                  <input type="checkbox" v-model="newProduct.is_featured" class="sr-only peer" />
                  <div class="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#4A5D23]"></div>
                </label>
              </div>

              <!-- Disponibilidad Temporal y Visibilidad Pública -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="bg-[#F4F1E1]/40 border border-[#4A5D23]/15 rounded-2xl p-3 flex items-center justify-between gap-2">
                  <div>
                    <p class="text-xs font-bold text-[#2A321B]">Disponible</p>
                    <p class="text-[10px] text-[#4A5D23]/70">Si se apaga, dice No disponible</p>
                  </div>
                  <label class="relative inline-flex items-center cursor-pointer select-none shrink-0">
                    <input type="checkbox" v-model="newProduct.is_available" class="sr-only peer" />
                    <div class="w-10 h-5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#4A5D23]"></div>
                  </label>
                </div>

                <div class="bg-[#F4F1E1]/40 border border-[#4A5D23]/15 rounded-2xl p-3 flex items-center justify-between gap-2">
                  <div>
                    <p class="text-xs font-bold text-[#2A321B]">Visible al público</p>
                    <p class="text-[10px] text-[#4A5D23]/70">Si se apaga, se oculta del menú</p>
                  </div>
                  <label class="relative inline-flex items-center cursor-pointer select-none shrink-0">
                    <input type="checkbox" v-model="newProduct.is_visible" class="sr-only peer" />
                    <div class="w-10 h-5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#4A5D23]"></div>
                  </label>
                </div>
              </div>

              <div class="pt-4 flex justify-end gap-3 border-t border-[#4A5D23]/10">
                <button type="button" @click="closeModal" class="px-5 py-2.5 rounded-xl border border-[#4A5D23]/20 text-xs font-bold text-[#2A321B] hover:bg-[#F4F1E1] transition-all">
                  Cancelar
                </button>
                <button type="submit" :disabled="isSubmitting" class="px-6 py-2.5 rounded-xl bg-[#4A5D23] text-white text-xs font-bold hover:bg-[#3C4A1C] transition-all shadow-sm flex items-center gap-2">
                  <Icon v-if="isSubmitting" name="lucide:loader-2" class="w-4 h-4 animate-spin" />
                  <span>{{ isSubmitting ? 'Guardando...' : (productToEdit ? 'Actualizar' : 'Crear Producto') }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </Teleport>
  </ClientOnly>
</template>

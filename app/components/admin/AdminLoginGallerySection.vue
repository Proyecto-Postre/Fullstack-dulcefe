<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRuntimeConfig } from 'nuxt/app'
import { toast } from 'vue-sonner'

interface BucketLoginImage {
  name: string
  path: string
  url: string
  updated_at: string | null
}

interface UploadingItem {
  id: string
  previewUrl: string
  fileName: string
  progress: number
}

const MAX_ACTIVE_IMAGES = 6
const DEFAULT_LOGIN_FILES = [
  'roles-canela-hero.jpg',
  'brownies-melcochudos-hero.jpg',
  'mini-tartaletas-maracuya-hero.jpg'
]

const modelValue = defineModel<string[]>({ required: true })
const emit = defineEmits<{
  'persisted-delete': [urls: string[]]
}>()
const runtimeConfig = useRuntimeConfig()

const defaultActiveUrls = computed<string[]>(() => {
  const baseUrl = String(runtimeConfig.public.supabaseUrl || '').replace(/\/$/, '')
  if (!baseUrl) return []
  return DEFAULT_LOGIN_FILES.map((file) => `${baseUrl}/storage/v1/object/public/product_images/login/${file}`)
})

const isUsingDefaults = computed(() => modelValue.value.length === 0 && defaultActiveUrls.value.length > 0)
const effectiveUrls = computed<string[]>(() => (modelValue.value.length > 0 ? modelValue.value : defaultActiveUrls.value))
const startedWithDefaults = ref(modelValue.value.length === 0)

function arraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((item, idx) => item === b[idx])
}

function commitUrls(next: string[]): void {
  if (startedWithDefaults.value && defaultActiveUrls.value.length > 0 && arraysEqual(next, defaultActiveUrls.value)) {
    modelValue.value = []
    return
  }
  modelValue.value = next
}

const bucketImages = ref<BucketLoginImage[]>([])
const isLoadingBucket = ref(false)
const uploadingItems = ref<UploadingItem[]>([])
const replacingIndex = ref<number | null>(null)
const deletingPath = ref<string | null>(null)
const pendingDeleteImage = ref<BucketLoginImage | null>(null)
const bucketError = ref('')
const isDragging = ref(false)
const dragDepth = ref(0)
const fileInputRef = ref<HTMLInputElement | null>(null)

const activeSet = computed(() => new Set(effectiveUrls.value))
const totalSlotsUsed = computed(() => effectiveUrls.value.length + uploadingItems.value.length)
const remainingSlots = computed(() => Math.max(0, MAX_ACTIVE_IMAGES - totalSlotsUsed.value))
const canAddMore = computed(() => remainingSlots.value > 0)
const canRemoveImage = computed(() => effectiveUrls.value.length > 1)

async function fetchBucketImages(): Promise<void> {
  isLoadingBucket.value = true
  bucketError.value = ''
  try {
    const res = await $fetch<{ success: boolean; data: BucketLoginImage[] }>('/api/admin/settings/login-images')
    if (res?.success && Array.isArray(res.data)) {
      bucketImages.value = res.data
    }
  } catch (err: unknown) {
    const fetchErr = err as { data?: { data?: { error?: { message?: string } }; message?: string }; message?: string }
    bucketError.value =
      fetchErr.data?.data?.error?.message ||
      fetchErr.data?.message ||
      fetchErr.message ||
      'No se pudieron cargar las imágenes guardadas en Storage.'
  } finally {
    isLoadingBucket.value = false
  }
}

async function uploadImageFile(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) {
    toast.error(`"${file.name}" no es una imagen válida (JPG, PNG o WebP).`)
    return null
  }
  if (file.size > 2 * 1024 * 1024) {
    toast.error(`"${file.name}" supera el límite máximo de 2 MB.`)
    return null
  }

  const fd = new FormData()
  fd.append('file', file)
  const res = await $fetch<{ success: boolean; url: string; name: string; path: string }>('/api/admin/settings/login-images', {
    method: 'POST',
    body: fd
  })

  if (res?.success && res.url) {
    if (!bucketImages.value.some((img) => img.url === res.url)) {
      bucketImages.value.unshift({
        name: res.name,
        path: res.path,
        url: res.url,
        updated_at: new Date().toISOString()
      })
    }
    return res.url
  }
  return null
}

async function processFiles(files: FileList | File[]): Promise<void> {
  const fileArray = Array.from(files)
  if (fileArray.length === 0) return

  if (remainingSlots.value <= 0) {
    toast.error(`Ya alcanzaste el máximo de ${MAX_ACTIVE_IMAGES} imágenes activas.`)
    return
  }

  const toUpload = fileArray.slice(0, remainingSlots.value)
  if (fileArray.length > toUpload.length) {
    toast.info(`Solo se subirán ${toUpload.length} imagen(es) para no superar el límite de ${MAX_ACTIVE_IMAGES}.`)
  }

  let uploadedCount = 0

  await Promise.all(
    toUpload.map(async (file) => {
      if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
        await uploadImageFile(file)
        return
      }

      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const previewUrl = URL.createObjectURL(file)
      const item: UploadingItem = {
        id: tempId,
        previewUrl,
        fileName: file.name,
        progress: 18
      }
      uploadingItems.value = [...uploadingItems.value, item]

      const progressTimer = setInterval(() => {
        const found = uploadingItems.value.find((u) => u.id === tempId)
        if (found && found.progress < 88) {
          found.progress = Math.min(88, found.progress + Math.floor(Math.random() * 14 + 8))
        }
      }, 180)

      try {
        const url = await uploadImageFile(file)
        clearInterval(progressTimer)
        const found = uploadingItems.value.find((u) => u.id === tempId)
        if (found) found.progress = 100

        if (url) {
          // Breve pausa para mostrar 100% y luego intercambiar atómicamente (sin tarjeta duplicada)
          await new Promise<void>((resolve) => {
            const preload = new Image()
            let done = false
            const finish = () => {
              if (done) return
              done = true
              resolve()
            }
            preload.onload = finish
            preload.onerror = finish
            preload.src = url
            setTimeout(finish, 180)
          })

          uploadingItems.value = uploadingItems.value.filter((u) => u.id !== tempId)
          URL.revokeObjectURL(previewUrl)

          if (!effectiveUrls.value.includes(url)) {
            commitUrls([...effectiveUrls.value, url])
          }
          uploadedCount++
        } else {
          uploadingItems.value = uploadingItems.value.filter((u) => u.id !== tempId)
          URL.revokeObjectURL(previewUrl)
        }
      } catch (err: unknown) {
        clearInterval(progressTimer)
        uploadingItems.value = uploadingItems.value.filter((u) => u.id !== tempId)
        URL.revokeObjectURL(previewUrl)
        const fetchErr = err as { data?: { data?: { error?: { message?: string } }; message?: string }; message?: string }
        toast.error(fetchErr.data?.data?.error?.message || fetchErr.data?.message || fetchErr.message || `Error al subir "${file.name}".`)
      }
    })
  )

  if (uploadedCount > 0) {
    toast.success(
      uploadedCount === 1
        ? 'Imagen cargada. Dale a "Guardar Cambios" para aplicarla en el login.'
        : `${uploadedCount} imágenes cargadas. Dale a "Guardar Cambios" para aplicarlas.`
    )
  }
}

function triggerFilePicker(): void {
  if (!canAddMore.value) return
  fileInputRef.value?.click()
}

async function handleFileInputChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  if (input.files && input.files.length > 0) {
    await processFiles(input.files)
  }
  input.value = ''
}

function handleDragEnter(): void {
  if (!canAddMore.value) return
  dragDepth.value++
  isDragging.value = true
}

function handleDragOver(): void {
  if (!canAddMore.value) return
  isDragging.value = true
}

function handleDragLeave(): void {
  dragDepth.value = Math.max(0, dragDepth.value - 1)
  if (dragDepth.value === 0) {
    isDragging.value = false
  }
}

async function handleDrop(event: DragEvent): Promise<void> {
  dragDepth.value = 0
  isDragging.value = false
  if (!canAddMore.value) return
  const files = event.dataTransfer?.files
  if (files && files.length > 0) {
    await processFiles(files)
  }
}

async function handleReplaceImage(index: number, event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  replacingIndex.value = index
  try {
    const url = await uploadImageFile(file)
    if (url) {
      const next = [...effectiveUrls.value]
      next[index] = url
      commitUrls(next)
      toast.success('Imagen reemplazada. Recuerda guardar los cambios.')
    }
  } catch (err: unknown) {
    const fetchErr = err as { data?: { data?: { error?: { message?: string } }; message?: string }; message?: string }
    toast.error(fetchErr.data?.data?.error?.message || fetchErr.data?.message || fetchErr.message || 'Error al reemplazar la imagen.')
  } finally {
    replacingIndex.value = null
    input.value = ''
  }
}

function moveImage(index: number, direction: -1 | 1): void {
  const list = [...effectiveUrls.value]
  const target = index + direction
  if (target < 0 || target >= list.length) return
  const current = list[index]!
  list[index] = list[target]!
  list[target] = current
  commitUrls(list)
}

function removeImage(index: number): void {
  if (effectiveUrls.value.length <= 1) {
    toast.info('Debe haber al menos 1 imagen seleccionada para el login.')
    return
  }
  const next = [...effectiveUrls.value]
  next.splice(index, 1)
  commitUrls(next)
}

function toggleBucketImage(url: string): void {
  const idx = effectiveUrls.value.indexOf(url)
  if (idx >= 0) {
    removeImage(idx)
    return
  }
  if (totalSlotsUsed.value >= MAX_ACTIVE_IMAGES) {
    toast.error(`Máximo ${MAX_ACTIVE_IMAGES} imágenes activas en la galería del login.`)
    return
  }
  commitUrls([...effectiveUrls.value, url])
}

async function executeDeleteBucketImage(img: BucketLoginImage): Promise<void> {
  deletingPath.value = img.path
  pendingDeleteImage.value = null
  try {
    await $fetch('/api/admin/settings/login-images', {
      method: 'DELETE',
      body: { path: img.path }
    })

    bucketImages.value = bucketImages.value.filter((item) => item.path !== img.path)

    const activeIdx = effectiveUrls.value.indexOf(img.url)
    if (activeIdx >= 0 && effectiveUrls.value.length > 1) {
      const next = [...effectiveUrls.value]
      next.splice(activeIdx, 1)
      commitUrls(next)
      emit('persisted-delete', modelValue.value)
    } else {
      toast.success('Imagen eliminada de la biblioteca.')
    }
  } catch (err: unknown) {
    const fetchErr = err as { data?: { data?: { error?: { message?: string } }; message?: string }; message?: string }
    toast.error(fetchErr.data?.data?.error?.message || fetchErr.data?.message || fetchErr.message || 'No se pudo eliminar la imagen.')
  } finally {
    deletingPath.value = null
  }
}

async function deleteBucketImage(img: BucketLoginImage): Promise<void> {
  if (deletingPath.value) return

  const isActive = activeSet.value.has(img.url)
  if (isActive && effectiveUrls.value.length <= 1) {
    toast.error('No puedes eliminar la única imagen activa en el login. Activa otra primero.')
    return
  }

  // Si no está en uso en el login, eliminar directamente sin pedir confirmación
  if (!isActive) {
    await executeDeleteBucketImage(img)
    return
  }

  // Si está activa en el login, mostrar modal estilizado de confirmación
  pendingDeleteImage.value = img
}

onMounted(() => {
  fetchBucketImages()
})

onBeforeUnmount(() => {
  for (const item of uploadingItems.value) {
    URL.revokeObjectURL(item.previewUrl)
  }
})
</script>

<template>
  <div class="space-y-4">
    <!-- Bloque 1: Imágenes Activas en /login + Dropzone interactivo -->
    <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
      <div class="border-b border-[#4A5D23]/10 pb-3">
        <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 flex-wrap">
          <Icon name="lucide:images" class="w-4 h-4 text-[#4A5D23]" />
          <span>Imágenes Activas en el Login</span>
          <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#F4F1E1] text-[#4A5D23] border border-[#4A5D23]/15">
            {{ effectiveUrls.length }} / {{ MAX_ACTIVE_IMAGES }}
          </span>
          <span
            v-if="isUsingDefaults"
            class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
          >
            Predeterminadas activas
          </span>
        </h3>
        <p class="text-[11px] text-[#4A5D23]/75 mt-0.5">
          Mínimo 1 y máximo {{ MAX_ACTIVE_IMAGES }} fotos activas. Arrastra y suelta o haz clic en el recuadro punteado; se guardan en <code class="font-mono font-semibold">product_images/login/</code> y se aplican al pulsar Guardar Cambios.
        </p>
      </div>

      <!-- Input oculto compartido para el Dropzone -->
      <input
        ref="fileInputRef"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        class="hidden"
        :disabled="!canAddMore"
        @change="handleFileInputChange"
      />

      <!-- Grilla de imágenes activas + tarjetas en subida (sin nodos salientes fantasma) -->
      <div
        v-if="effectiveUrls.length > 0 || uploadingItems.length > 0"
        class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5"
      >
        <!-- Tarjetas ya cargadas -->
        <div
          v-for="(url, index) in effectiveUrls"
          :key="url"
          class="group rounded-2xl border border-[#4A5D23]/15 bg-[#FAF8F3] overflow-hidden flex flex-col transition-all duration-300"
        >
          <div class="relative aspect-[4/3] bg-[#2A321B]/10 overflow-hidden">
            <img
              :src="url"
              :alt="`Imagen ${index + 1} de galería de login`"
              class="w-full h-full object-cover"
              loading="lazy"
            />
            <span class="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold backdrop-blur-xs">
              #{{ index + 1 }}
            </span>

            <div
              v-if="replacingIndex === index"
              class="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-white text-xs font-bold gap-2"
            >
              <Icon name="lucide:loader-2" class="w-5 h-5 animate-spin text-[#C5A059]" />
              <span>Reemplazando...</span>
            </div>
          </div>

          <div class="p-2.5 flex items-center justify-between gap-1.5 bg-white border-t border-[#4A5D23]/10">
            <div class="flex items-center gap-1">
              <button
                type="button"
                :disabled="index === 0"
                @click="moveImage(index, -1)"
                class="p-1.5 rounded-lg border border-[#4A5D23]/15 text-[#2A321B] hover:bg-[#F4F1E1] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Mover imagen a la izquierda"
                title="Mover antes"
              >
                <Icon name="lucide:arrow-left" class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                :disabled="index === effectiveUrls.length - 1"
                @click="moveImage(index, 1)"
                class="p-1.5 rounded-lg border border-[#4A5D23]/15 text-[#2A321B] hover:bg-[#F4F1E1] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Mover imagen a la derecha"
                title="Mover después"
              >
                <Icon name="lucide:arrow-right" class="w-3.5 h-3.5" />
              </button>
            </div>

            <div class="flex items-center gap-1.5">
              <label
                class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#4A5D23]/20 bg-[#F4F1E1]/60 hover:bg-[#F4F1E1] text-[11px] font-bold text-[#2A321B] cursor-pointer transition"
              >
                <Icon name="lucide:refresh-cw" class="w-3 h-3 text-[#4A5D23]" />
                <span>Cambiar</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  class="hidden"
                  :disabled="replacingIndex !== null"
                  @change="handleReplaceImage(index, $event)"
                />
              </label>

              <button
                type="button"
                :disabled="!canRemoveImage"
                @click="removeImage(index)"
                class="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition"
                aria-label="Quitar imagen de la galería"
                :title="canRemoveImage ? 'Quitar de la galería' : 'Debe haber al menos 1 imagen activa'"
              >
                <Icon name="lucide:trash-2" class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <!-- Tarjetas en proceso de subida con animación en vivo -->
        <div
          v-for="item in uploadingItems"
          :key="item.id"
          class="rounded-2xl border-2 border-[#4A5D23]/40 bg-[#FAF8F3] overflow-hidden flex flex-col shadow-soft-sm"
        >
          <div class="relative aspect-[4/3] bg-[#2A321B]/10 overflow-hidden">
            <img
              :src="item.previewUrl"
              :alt="item.fileName"
              class="w-full h-full object-cover scale-105 blur-[2px] opacity-80 transition-all duration-300"
            />
            <div class="absolute inset-0 bg-black/45 flex flex-col items-center justify-center p-4 text-white gap-2.5">
              <div class="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center">
                <Icon name="lucide:loader-2" class="w-5 h-5 animate-spin text-[#C5A059]" />
              </div>
              <div class="w-full max-w-[160px] space-y-1 text-center">
                <p class="text-[11px] font-bold tracking-wide">Subiendo imagen...</p>
                <div class="h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
                  <div
                    class="h-full rounded-full bg-[#C5A059] transition-all duration-200 ease-out"
                    :style="{ width: `${item.progress}%` }"
                  ></div>
                </div>
              </div>
            </div>
          </div>
          <div class="p-2.5 bg-white border-t border-[#4A5D23]/10 flex items-center justify-between text-[11px] text-[#4A5D23]/75 font-semibold">
            <span class="truncate">{{ item.fileName }}</span>
            <span class="shrink-0 font-bold text-[#4A5D23]">{{ item.progress }}%</span>
          </div>
        </div>

        <!-- Tarjeta Dropzone compacta cuando ya hay fotos y aún caben más -->
        <button
          v-if="canAddMore"
          key="dropzone-tile"
          type="button"
          @click="triggerFilePicker"
          @dragenter.prevent="handleDragEnter"
          @dragover.prevent="handleDragOver"
          @dragleave.prevent="handleDragLeave"
          @drop.prevent="handleDrop"
          :class="[
            'min-h-[190px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-5 text-center transition-all duration-200 cursor-pointer group',
            isDragging
              ? 'border-[#4A5D23] bg-[#4A5D23]/10 scale-[1.01] shadow-soft-md'
              : 'border-[#4A5D23]/25 bg-[#F4F1E1]/40 hover:bg-[#F4F1E1]/75 hover:border-[#4A5D23]/50'
          ]"
        >
          <div
            :class="[
              'w-11 h-11 rounded-2xl flex items-center justify-center mb-2.5 transition-all duration-200',
              isDragging
                ? 'bg-[#4A5D23] text-white scale-110 -translate-y-1 shadow-md'
                : 'bg-white text-[#4A5D23] border border-[#4A5D23]/15 group-hover:scale-105 group-hover:-translate-y-0.5 shadow-2xs'
            ]"
          >
            <Icon :name="isDragging ? 'lucide:image-down' : 'lucide:upload-cloud'" class="w-5 h-5" />
          </div>
          <p class="text-xs font-bold text-[#2A321B]">
            {{ isDragging ? 'Suelta para subir aquí' : 'Arrastra fotos o haz clic' }}
          </p>
          <p class="text-[10px] text-[#4A5D23]/70 mt-1">
            JPG, PNG o WebP &bull; Máx. 2 MB
          </p>
        </button>
      </div>

      <!-- Dropzone amplio cuando la galería activa está vacía -->
      <div
        v-else
        role="button"
        tabindex="0"
        aria-label="Arrastra y suelta imágenes o haz clic para subir fotos al login"
        @click="triggerFilePicker"
        @keydown.enter.prevent="triggerFilePicker"
        @keydown.space.prevent="triggerFilePicker"
        @dragenter.prevent="handleDragEnter"
        @dragover.prevent="handleDragOver"
        @dragleave.prevent="handleDragLeave"
        @drop.prevent="handleDrop"
        :class="[
          'relative rounded-2xl border-2 border-dashed p-7 sm:p-9 text-center transition-all duration-200 cursor-pointer group overflow-hidden',
          isDragging
            ? 'border-[#4A5D23] bg-[#4A5D23]/10 scale-[1.005] shadow-soft-md'
            : 'border-[#4A5D23]/25 bg-[#F4F1E1]/40 hover:bg-[#F4F1E1]/75 hover:border-[#4A5D23]/50'
        ]"
      >
        <div class="relative z-10 flex flex-col items-center justify-center space-y-2.5">
          <div
            :class="[
              'w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300',
              isDragging
                ? 'bg-[#4A5D23] text-white scale-110 -translate-y-1.5 shadow-md'
                : 'bg-white text-[#4A5D23] border border-[#4A5D23]/15 group-hover:scale-105 group-hover:-translate-y-1 shadow-soft-sm'
            ]"
          >
            <Icon :name="isDragging ? 'lucide:image-down' : 'lucide:upload-cloud'" class="w-6 h-6" />
          </div>

          <div class="space-y-1">
            <p class="text-sm font-black text-[#2A321B]">
              {{ isDragging ? 'Suelta tus imágenes aquí' : 'Arrastra y suelta tus fotos aquí, o haz clic para subir' }}
            </p>
            <p class="text-xs text-[#4A5D23]/75">
              Formatos JPG, PNG o WebP (máx. 2 MB por foto &bull; hasta {{ MAX_ACTIVE_IMAGES }} imágenes)
            </p>
          </div>

          <p class="text-[11px] font-medium text-[#4A5D23]/65 pt-1">
            Mientras esté vacío, el login mostrará las 3 fotos predeterminadas de Dulce Fe. También puedes elegir de tu biblioteca abajo.
          </p>
        </div>
      </div>
    </section>

    <!-- Bloque 2: Biblioteca en product_images/login/ -->
    <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-3.5">
      <div class="flex items-center justify-between gap-2 border-b border-[#4A5D23]/10 pb-2.5">
        <div>
          <h3 class="text-sm font-black text-[#2A321B] flex items-center gap-2">
            <Icon name="lucide:folder-open" class="w-4 h-4 text-[#4A5D23]" />
            <span>Biblioteca en Storage (<code class="font-mono text-xs">product_images/login/</code>)</span>
          </h3>
          <p class="text-[11px] text-[#4A5D23]/75 mt-0.5">
            Haz clic en cualquier foto ya subida para agregarla o quitarla de la galería del login.
          </p>
        </div>

        <button
          type="button"
          @click="fetchBucketImages"
          :disabled="isLoadingBucket"
          class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#4A5D23]/15 text-[11px] font-bold text-[#2A321B] hover:bg-[#F4F1E1] cursor-pointer"
        >
          <Icon name="lucide:refresh-cw" :class="['w-3.5 h-3.5 text-[#4A5D23]', isLoadingBucket ? 'animate-spin' : '']" />
          <span>Actualizar</span>
        </button>
      </div>

      <div v-if="bucketError" class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
        {{ bucketError }}
      </div>

      <div v-else-if="isLoadingBucket" class="py-6 text-center text-xs font-semibold text-[#4A5D23]/70">
        <Icon name="lucide:loader-2" class="w-5 h-5 animate-spin mx-auto mb-1.5 text-[#4A5D23]" />
        Cargando biblioteca de imágenes...
      </div>

      <div v-else-if="bucketImages.length === 0" class="py-6 text-center text-xs text-[#4A5D23]/70">
        Aún no hay imágenes en <code class="font-mono">product_images/login/</code>.
      </div>

      <div v-else class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        <div
          v-for="img in bucketImages"
          :key="img.path"
          :class="[
            'relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition group',
            activeSet.has(img.url)
              ? 'border-[#4A5D23] ring-2 ring-[#4A5D23]/25'
              : 'border-transparent hover:border-[#4A5D23]/40'
          ]"
        >
          <button
            type="button"
            @click="toggleBucketImage(img.url)"
            class="w-full h-full block cursor-pointer text-left"
          >
            <img
              :src="img.url"
              :alt="img.name"
              class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent"></div>
            <span
              v-if="activeSet.has(img.url)"
              class="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#4A5D23] text-white flex items-center justify-center shadow"
            >
              <Icon name="lucide:check" class="w-3.5 h-3.5" />
            </span>
            <span class="absolute bottom-1.5 left-2 right-2 text-[10px] font-semibold text-white/90 truncate">
              {{ activeSet.has(img.url) ? 'Activa en login' : 'Usar en login' }}
            </span>
          </button>

          <!-- Botón para eliminar permanentemente de la biblioteca -->
          <button
            type="button"
            :disabled="deletingPath === img.path || (activeSet.has(img.url) && effectiveUrls.length <= 1)"
            @click.stop="deleteBucketImage(img)"
            class="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/60 hover:bg-red-600 text-white flex items-center justify-center backdrop-blur-xs opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            aria-label="Eliminar imagen de la biblioteca"
            :title="activeSet.has(img.url) && effectiveUrls.length <= 1 ? 'No puedes eliminar la única imagen activa' : 'Eliminar de Storage'"
          >
            <Icon :name="deletingPath === img.path ? 'lucide:loader-2' : 'lucide:trash-2'" :class="['w-3.5 h-3.5', deletingPath === img.path ? 'animate-spin' : '']" />
          </button>
        </div>
      </div>
    </section>

    <!-- Modal de confirmación solo cuando la imagen está activa en el login -->
    <Teleport to="body">
      <div
        v-if="pendingDeleteImage"
        class="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-delete-login-image-title"
        @click="pendingDeleteImage = null"
        @keydown.escape="pendingDeleteImage = null"
      >
        <div
          class="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-[#4A5D23]/15 space-y-4"
          @click.stop
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                <Icon name="lucide:trash-2" class="w-4 h-4" />
              </div>
              <div>
                <h4 id="modal-delete-login-image-title" class="text-sm font-black text-[#2A321B] leading-tight">
                  Eliminar imagen en uso
                </h4>
                <p class="text-[11px] text-[#4A5D23]/75 mt-0.5">
                  Esta foto está activa actualmente en el login.
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Cerrar diálogo"
              @click="pendingDeleteImage = null"
              class="w-7 h-7 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Icon name="lucide:x" class="w-3.5 h-3.5" />
            </button>
          </div>

          <div class="aspect-[16/10] rounded-2xl overflow-hidden border border-[#4A5D23]/15 bg-[#FAF8F3]">
            <img
              :src="pendingDeleteImage.url"
              :alt="pendingDeleteImage.name"
              class="w-full h-full object-cover"
            />
          </div>

          <p class="text-xs text-[#2A321B]/80 leading-relaxed">
            Se quitará de la galería activa y se eliminará permanentemente de <code class="font-mono font-semibold">product_images/login/</code>.
          </p>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              @click="pendingDeleteImage = null"
              class="px-3.5 py-2 rounded-xl border border-[#4A5D23]/20 bg-[#F4F1E1]/60 hover:bg-[#F4F1E1] text-xs font-bold text-[#2A321B] cursor-pointer transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              @click="executeDeleteBucketImage(pendingDeleteImage)"
              class="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer transition"
            >
              Eliminar imagen
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

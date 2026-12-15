<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { toast } from 'vue-sonner'
import {
  DEFAULT_STORE_SETTINGS,
  mergeStoreSettings,
  type StoreSettings
} from '~/types/settings'
import { useStoreSettings } from '~/composables/useStoreSettings'

type SettingsSection = 'store' | 'delivery' | 'payments' | 'operations'

const activeSection = ref<SettingsSection>('store')
const isLoading = ref<boolean>(true)
const isSaving = ref<boolean>(false)
const uploadingQrTarget = ref<'yape' | 'plin' | null>(null)
const errorMessage = ref<string>('')

const form = ref<StoreSettings>(mergeStoreSettings(DEFAULT_STORE_SETTINGS as unknown as Record<string, unknown>))
const baselineSnapshot = ref<string>(JSON.stringify(form.value))

const newMeetingPoint = ref<string>('')
const newBlockedDate = ref<string>('')

const { refreshSettings } = useStoreSettings()

const sections: Array<{ id: SettingsSection; label: string; shortLabel: string; icon: string; desc: string }> = [
  { id: 'store', label: 'Tienda y Límites', shortLabel: 'Tienda', icon: 'lucide:store', desc: 'Estado, anuncios, contacto y topes' },
  { id: 'delivery', label: 'Entregas y Horarios', shortLabel: 'Entregas', icon: 'lucide:truck', desc: 'Modalidades, tarifas y calendario' },
  { id: 'payments', label: 'Pagos y Cuentas', shortLabel: 'Pagos', icon: 'lucide:credit-card', desc: 'Métodos, límites, Yape y Plin' },
  { id: 'operations', label: 'Operación y Costeo', shortLabel: 'Operación', icon: 'lucide:sliders-horizontal', desc: 'Recetas, stock, KDS y alertas' }
]

const weekdayItems = [
  { value: 0, label: 'Dom' },
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mié' },
  { value: 4, label: 'Jue' },
  { value: 5, label: 'Vie' },
  { value: 6, label: 'Sáb' }
]

const hasUnsavedChanges = computed<boolean>(() => {
  return JSON.stringify(form.value) !== baselineSnapshot.value
})

async function fetchAdminSettings(): Promise<void> {
  isLoading.value = true
  errorMessage.value = ''
  try {
    const res = await $fetch<{ success: boolean; data: StoreSettings }>('/api/admin/settings')
    if (res?.success && res.data) {
      form.value = mergeStoreSettings(res.data as unknown as Record<string, unknown>)
      baselineSnapshot.value = JSON.stringify(form.value)
    }
  } catch (err: unknown) {
    const fetchErr = err as { data?: { error?: { message?: string } }; message?: string }
    errorMessage.value = fetchErr.data?.error?.message || fetchErr.message || 'No se pudo cargar la configuración.'
  } finally {
    isLoading.value = false
  }
}

function discardChanges(): void {
  try {
    form.value = mergeStoreSettings(JSON.parse(baselineSnapshot.value))
    toast.info('Cambios descartados')
  } catch {
    fetchAdminSettings()
  }
}

async function saveSettings(): Promise<void> {
  if (isSaving.value) return
  isSaving.value = true
  errorMessage.value = ''

  try {
    const res = await $fetch<{ success: boolean; data: StoreSettings; message?: string }>('/api/admin/settings', {
      method: 'PUT',
      body: {
        store: form.value.store,
        delivery: form.value.delivery,
        payments: form.value.payments,
        commerce: form.value.commerce,
        operations: form.value.operations
      }
    })

    if (res?.success && res.data) {
      form.value = mergeStoreSettings(res.data as unknown as Record<string, unknown>)
      baselineSnapshot.value = JSON.stringify(form.value)
      await refreshSettings()
      toast.success('Configuración guardada', {
        description: 'Los cambios ya están activos en toda la tienda.'
      })
    }
  } catch (err: unknown) {
    const fetchErr = err as {
      data?: { error?: { message?: string }; statusMessage?: string }
      message?: string
    }
    const msg =
      fetchErr.data?.error?.message ||
      fetchErr.data?.statusMessage ||
      fetchErr.message ||
      'No se pudo guardar la configuración.'
    errorMessage.value = msg
    toast.error('Error al guardar', { description: msg })
  } finally {
    isSaving.value = false
  }
}

function addMeetingPoint(): void {
  const clean = newMeetingPoint.value.trim()
  if (!clean) return
  if (!form.value.delivery.allowed_meeting_points.includes(clean)) {
    form.value.delivery.allowed_meeting_points.push(clean)
  }
  newMeetingPoint.value = ''
}

function removeMeetingPoint(index: number): void {
  form.value.delivery.allowed_meeting_points.splice(index, 1)
}

function toggleWeekday(day: number): void {
  const list = form.value.delivery.disabled_weekdays
  const idx = list.indexOf(day)
  if (idx >= 0) {
    list.splice(idx, 1)
  } else {
    list.push(day)
    list.sort((a, b) => a - b)
  }
}

function addBlockedDate(): void {
  const val = newBlockedDate.value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return
  if (!form.value.delivery.blocked_dates.includes(val)) {
    form.value.delivery.blocked_dates.push(val)
    form.value.delivery.blocked_dates.sort()
  }
  newBlockedDate.value = ''
}

function removeBlockedDate(index: number): void {
  form.value.delivery.blocked_dates.splice(index, 1)
}

async function handleQrUpload(target: 'yape' | 'plin', event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  if (file.size > 2 * 1024 * 1024) {
    toast.error('La imagen QR supera el límite de 2 MB.')
    input.value = ''
    return
  }

  uploadingQrTarget.value = target
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await $fetch<{ success: boolean; url: string }>('/api/products/upload', {
      method: 'POST',
      body: fd
    })
    if (res?.url) {
      if (target === 'yape') {
        form.value.payments.yape_qr_url = res.url
      } else {
        form.value.payments.plin_qr_url = res.url
      }
      toast.success(`QR de ${target === 'yape' ? 'Yape' : 'Plin'} cargado. Recuerda guardar los cambios.`)
    }
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string; statusMessage?: string }; message?: string }
    toast.error(fetchErr.data?.message || fetchErr.data?.statusMessage || fetchErr.message || 'Error al subir QR')
  } finally {
    uploadingQrTarget.value = null
    input.value = ''
  }
}

onMounted(() => {
  fetchAdminSettings()
})
</script>

<template>
  <div class="space-y-4 sm:space-y-5 pb-24">
    <!-- Encabezado -->
    <div class="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 shadow-soft-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-xl sm:text-2xl font-black font-playfair text-[#2A321B]">Configuración de Tienda</h2>
          <span
            :class="[
              'px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
              form.store.is_store_open
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            ]"
          >
            {{ form.store.is_store_open ? 'Tienda Abierta' : 'Tienda Pausada' }}
          </span>
        </div>
        <p class="hidden sm:block text-xs text-[#4A5D23]/70 font-medium mt-0.5">
          Administra modalidades de entrega, pagos, calendario, límites comerciales y reglas del taller
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          v-if="hasUnsavedChanges"
          type="button"
          @click="discardChanges"
          :disabled="isSaving"
          class="px-3.5 py-2 rounded-xl border border-[#4A5D23]/20 bg-[#F4F1E1]/60 hover:bg-[#F4F1E1] text-xs font-bold text-[#2A321B] transition cursor-pointer"
        >
          Descartar
        </button>
        <button
          type="button"
          @click="saveSettings"
          :disabled="isSaving || isLoading || !hasUnsavedChanges"
          class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A5D23] hover:bg-[#3C4A1C] text-white text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Icon :name="isSaving ? 'lucide:loader-2' : 'lucide:save'" :class="['w-4 h-4', isSaving ? 'animate-spin' : '']" />
          <span>{{ isSaving ? 'Guardando...' : 'Guardar Cambios' }}</span>
        </button>
      </div>
    </div>

    <!-- Alerta de error -->
    <div
      v-if="errorMessage"
      class="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-800 flex items-center gap-2"
    >
      <Icon name="lucide:alert-circle" class="w-4 h-4 shrink-0" />
      <span>{{ errorMessage }}</span>
    </div>

    <!-- Chips de navegación en Mobile (< lg) -->
    <div class="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
      <button
        v-for="sec in sections"
        :key="sec.id"
        type="button"
        @click="activeSection = sec.id"
        :class="[
          'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition shrink-0 cursor-pointer',
          activeSection === sec.id
            ? 'bg-[#4A5D23] text-white border-[#4A5D23] shadow-xs'
            : 'bg-white text-[#2A321B] border-[#4A5D23]/15 hover:bg-[#F4F1E1]/60'
        ]"
      >
        <Icon :name="sec.icon" class="w-3.5 h-3.5" />
        <span>{{ sec.shortLabel }}</span>
      </button>
    </div>

    <!-- Estado de carga -->
    <div v-if="isLoading" class="bg-white rounded-3xl p-8 border border-[#4A5D23]/10 text-center text-xs font-bold text-[#4A5D23]/70">
      <Icon name="lucide:loader-2" class="w-6 h-6 animate-spin mx-auto mb-2 text-[#4A5D23]" />
      Cargando configuración de la tienda...
    </div>

    <!-- Layout principal: Navegación lateral (lg) + Contenido -->
    <div v-else class="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-5 items-start">
      <!-- Sub-navegación Desktop -->
      <aside class="hidden lg:flex flex-col gap-2 bg-white p-3 rounded-2xl border border-[#4A5D23]/10 shadow-soft-sm sticky top-2">
        <button
          v-for="sec in sections"
          :key="sec.id"
          type="button"
          @click="activeSection = sec.id"
          :class="[
            'flex items-start gap-2.5 p-3 rounded-xl text-left border transition cursor-pointer',
            activeSection === sec.id
              ? 'bg-[#F4F1E1] border-[#4A5D23]/25 text-[#2A321B] shadow-2xs'
              : 'bg-transparent border-transparent text-[#2A321B]/80 hover:bg-[#F4F1E1]/40'
          ]"
        >
          <Icon :name="sec.icon" class="w-4 h-4 text-[#4A5D23] shrink-0 mt-0.5" />
          <div class="min-w-0">
            <p class="text-xs font-bold leading-tight">{{ sec.label }}</p>
            <p class="text-[10px] text-[#4A5D23]/70 mt-0.5 leading-snug">{{ sec.desc }}</p>
          </div>
        </button>
      </aside>

      <!-- Panel de Tarjetas -->
      <div class="space-y-4 min-w-0">
        <!-- ========================================================= -->
        <!-- SECCIÓN 1: TIENDA Y LÍMITES                               -->
        <!-- ========================================================= -->
        <template v-if="activeSection === 'store'">
          <!-- Estado de Tienda y Anuncios -->
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:power" class="w-4 h-4 text-[#4A5D23]" />
              <span>Estado Operativo y Anuncios</span>
            </h3>

            <label class="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/10 cursor-pointer">
              <div>
                <span class="text-xs font-bold text-[#2A321B] block">Recibir pedidos en tienda web</span>
                <span class="text-[11px] text-[#4A5D23]/75">Desactívalo para pausar nuevas compras en feriados o sobrecupo.</span>
              </div>
              <input v-model="form.store.is_store_open" type="checkbox" class="mt-1 w-4 h-4 accent-[#4A5D23] cursor-pointer" />
            </label>

            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                Mensaje cuando la tienda está pausada
              </label>
              <textarea
                v-model="form.store.store_closed_message"
                rows="2"
                maxlength="300"
                class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-semibold text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
              ></textarea>
            </div>

            <div class="pt-2 border-t border-[#4A5D23]/10 space-y-3">
              <label class="flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <span class="text-xs font-bold text-[#2A321B] block">Mostrar banner superior de anuncio</span>
                  <span class="text-[11px] text-[#4A5D23]/75">Visible en la parte superior del sitio público para campañas o avisos.</span>
                </div>
                <input v-model="form.store.announcement_enabled" type="checkbox" class="mt-1 w-4 h-4 accent-[#4A5D23] cursor-pointer" />
              </label>

              <input
                v-if="form.store.announcement_enabled"
                v-model="form.store.announcement_text"
                type="text"
                maxlength="220"
                placeholder="Ej. Pedidos abiertos para campaña del Día de la Madre."
                class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-semibold text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
              />
            </div>
          </section>

          <!-- Contacto, Redes y Conservación -->
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:message-circle" class="w-4 h-4 text-[#4A5D23]" />
              <span>Contacto, Redes Sociales y Textos Base</span>
            </h3>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Número oficial de WhatsApp
                </label>
                <input
                  v-model="form.store.whatsapp_number"
                  type="text"
                  placeholder="51998265700"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Conservación por defecto (si el producto no define)
                </label>
                <input
                  v-model="form.store.default_shelf_life_text"
                  type="text"
                  placeholder="3-4 días"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                Saludo predeterminado de WhatsApp (Footer)
              </label>
              <input
                v-model="form.store.whatsapp_default_greeting"
                type="text"
                maxlength="250"
                class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-semibold text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Instagram URL</label>
                <input
                  v-model="form.store.instagram_url"
                  type="url"
                  placeholder="https://instagram.com/..."
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">TikTok URL</label>
                <input
                  v-model="form.store.tiktok_url"
                  type="url"
                  placeholder="https://tiktok.com/@..."
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Facebook URL</label>
                <input
                  v-model="form.store.facebook_url"
                  type="url"
                  placeholder="https://facebook.com/..."
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B] focus:bg-white focus:border-[#4A5D23] focus:outline-none"
                />
              </div>
            </div>
          </section>

          <!-- Límites Comerciales -->
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:shield-alert" class="w-4 h-4 text-[#4A5D23]" />
              <span>Límites Comerciales del Carrito</span>
            </h3>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Monto mínimo de pedido (S/)
                </label>
                <input
                  v-model.number="form.commerce.min_order_amount"
                  type="number"
                  min="0"
                  step="1"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
                <p class="text-[10px] text-[#4A5D23]/70 mt-1">0 = sin mínimo</p>
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Máx. unidades por producto
                </label>
                <input
                  v-model.number="form.commerce.max_quantity_per_item"
                  type="number"
                  min="1"
                  max="50"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
                <p class="text-[10px] text-[#4A5D23]/70 mt-1">Tope permitido: 1 a 50</p>
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Máx. productos distintos
                </label>
                <input
                  v-model.number="form.commerce.max_items_per_order"
                  type="number"
                  min="1"
                  max="30"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
                <p class="text-[10px] text-[#4A5D23]/70 mt-1">Líneas por orden (1 a 30)</p>
              </div>
            </div>
          </section>
        </template>

        <!-- ========================================================= -->
        <!-- SECCIÓN 2: ENTREGAS Y HORARIOS                            -->
        <!-- ========================================================= -->
        <template v-else-if="activeSection === 'delivery'">
          <!-- Modalidades -->
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:truck" class="w-4 h-4 text-[#4A5D23]" />
              <span>Modalidades de Pedido y Tarifa de Envío</span>
            </h3>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 cursor-pointer">
                <span class="text-xs font-bold text-[#2A321B]">Envío a domicilio</span>
                <input v-model="form.delivery.enable_delivery" type="checkbox" class="w-4 h-4 accent-[#4A5D23] cursor-pointer" />
              </label>
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 cursor-pointer">
                <span class="text-xs font-bold text-[#2A321B]">Punto de encuentro</span>
                <input v-model="form.delivery.enable_meeting_point" type="checkbox" class="w-4 h-4 accent-[#4A5D23] cursor-pointer" />
              </label>
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 cursor-pointer">
                <span class="text-xs font-bold text-[#2A321B]">Pedido por WhatsApp</span>
                <input v-model="form.delivery.enable_whatsapp_chat" type="checkbox" class="w-4 h-4 accent-[#4A5D23] cursor-pointer" />
              </label>
            </div>

            <label class="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#4A5D23]/10 cursor-pointer">
              <div>
                <span class="text-xs font-bold text-[#2A321B] block">Exigir teléfono obligatorio en modo WhatsApp Chat</span>
                <span class="text-[11px] text-[#4A5D23]/75">Garantiza poder contactar al cliente aunque no envíe el mensaje.</span>
              </div>
              <input v-model="form.delivery.require_phone_in_chat_mode" type="checkbox" class="w-4 h-4 accent-[#4A5D23] cursor-pointer" />
            </label>

            <!-- Política de envío -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-[#4A5D23]/10">
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Política de envío (Delivery)
                </label>
                <select
                  v-model="form.delivery.shipping_fee_mode"
                  class="w-full px-3 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                >
                  <option value="coordinate">A coordinar (S/ 0 en web)</option>
                  <option value="flat">Tarifa plana fija (S/)</option>
                  <option value="free_threshold">Tarifa fija + Gratis desde monto</option>
                </select>
              </div>
              <div v-if="form.delivery.shipping_fee_mode !== 'coordinate'">
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Costo de envío base (S/)
                </label>
                <input
                  v-model.number="form.delivery.flat_shipping_fee"
                  type="number"
                  min="0"
                  step="0.5"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
              </div>
              <div v-if="form.delivery.shipping_fee_mode === 'free_threshold'">
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Envío gratis desde (S/)
                </label>
                <input
                  v-model.number="form.delivery.free_shipping_min_amount"
                  type="number"
                  min="0"
                  step="1"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
              </div>
            </div>

            <!-- Puntos de encuentro permitidos -->
            <div class="pt-2 border-t border-[#4A5D23]/10 space-y-2.5">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span class="text-xs font-bold text-[#2A321B]">Puntos de encuentro sugeridos / permitidos</span>
                <label class="inline-flex items-center gap-2 text-xs font-semibold text-[#4A5D23] cursor-pointer">
                  <input v-model="form.delivery.allow_custom_meeting_point" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
                  <span>Permitir escribir otro punto libre</span>
                </label>
              </div>

              <div class="flex gap-2">
                <input
                  v-model="newMeetingPoint"
                  type="text"
                  placeholder="Ej. Estación La Cultura / Real Plaza Primavera"
                  class="flex-1 px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B]"
                  @keydown.enter.prevent="addMeetingPoint"
                />
                <button
                  type="button"
                  @click="addMeetingPoint"
                  class="px-3.5 py-2 rounded-xl bg-[#4A5D23] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Agregar
                </button>
              </div>

              <div v-if="form.delivery.allowed_meeting_points.length" class="flex flex-wrap gap-1.5">
                <span
                  v-for="(pt, idx) in form.delivery.allowed_meeting_points"
                  :key="pt + idx"
                  class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F1E1] text-[#2A321B] text-xs font-semibold border border-[#4A5D23]/15"
                >
                  <span>{{ pt }}</span>
                  <button type="button" @click="removeMeetingPoint(idx)" class="text-[#4A5D23] hover:text-red-600 cursor-pointer" aria-label="Eliminar punto">
                    <Icon name="lucide:x" class="w-3 h-3" />
                  </button>
                </span>
              </div>
            </div>

            <!-- Avisos de entrega -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#4A5D23]/10">
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Aviso de reparto a domicilio</label>
                <textarea
                  v-model="form.delivery.delivery_info_notice"
                  rows="2"
                  maxlength="300"
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B]"
                ></textarea>
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Aviso de punto de encuentro</label>
                <textarea
                  v-model="form.delivery.meeting_point_notice"
                  rows="2"
                  maxlength="300"
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B]"
                ></textarea>
              </div>
            </div>
          </section>

          <!-- Calendario y Franjas -->
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:calendar-clock" class="w-4 h-4 text-[#4A5D23]" />
              <span>Calendario, Anticipación y Franjas Horarias</span>
            </h3>

            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Hora de corte</label>
                <input
                  v-model="form.delivery.cutoff_time"
                  type="time"
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Días antes corte</label>
                <input
                  v-model.number="form.delivery.lead_days_before_cutoff"
                  type="number"
                  min="0"
                  max="30"
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Días después corte</label>
                <input
                  v-model.number="form.delivery.lead_days_after_cutoff"
                  type="number"
                  min="0"
                  max="30"
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">Cupo máx./día</label>
                <input
                  v-model.number="form.delivery.max_daily_orders"
                  type="number"
                  min="0"
                  max="1000"
                  class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
                <p class="text-[10px] text-[#4A5D23]/70 mt-0.5">0 = ilimitado</p>
              </div>
            </div>

            <label class="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/10 cursor-pointer">
              <div>
                <span class="text-xs font-bold text-[#2A321B] block">Permitir "Horario especial / entrega anticipada"</span>
                <span class="text-[11px] text-[#4A5D23]/75">Desactívalo cuando la cocina esté llena para exigir los días mínimos de anticipación.</span>
              </div>
              <input v-model="form.delivery.allow_custom_schedule" type="checkbox" class="w-4 h-4 accent-[#4A5D23] cursor-pointer" />
            </label>

            <!-- Franjas -->
            <div class="space-y-2.5 pt-2 border-t border-[#4A5D23]/10">
              <p class="text-xs font-bold text-[#2A321B]">Franjas horarias</p>
              <div
                v-for="(slotKey, idx) in (['morning', 'night', 'special'] as const)"
                :key="slotKey + idx"
                class="p-3 rounded-xl border border-[#4A5D23]/15 bg-[#FAF8F3] space-y-2"
              >
                <div class="flex items-center justify-between">
                  <span class="text-xs font-black uppercase text-[#4A5D23]">
                    {{ slotKey === 'morning' ? 'Mañana' : slotKey === 'night' ? 'Noche' : 'Especial / En el día' }}
                  </span>
                  <label class="inline-flex items-center gap-1.5 text-xs font-bold text-[#2A321B] cursor-pointer">
                    <input v-model="form.delivery.slots[slotKey].enabled" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
                    <span>Activa</span>
                  </label>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    v-model="form.delivery.slots[slotKey].label"
                    type="text"
                    placeholder="Etiqueta visible"
                    class="px-3 py-1.5 rounded-lg bg-white border border-[#4A5D23]/15 text-xs font-semibold text-[#2A321B]"
                  />
                  <input
                    v-model="form.delivery.slots[slotKey].time_range"
                    type="text"
                    placeholder="Rango (ej. 08:00 - 10:00)"
                    class="px-3 py-1.5 rounded-lg bg-white border border-[#4A5D23]/15 text-xs font-semibold text-[#2A321B]"
                  />
                </div>
              </div>
            </div>

            <!-- Días no laborables y fechas bloqueadas -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#4A5D23]/10">
              <div class="space-y-2">
                <span class="text-xs font-bold text-[#2A321B] block">Días de la semana bloqueados</span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="wd in weekdayItems"
                    :key="wd.value"
                    type="button"
                    @click="toggleWeekday(wd.value)"
                    :class="[
                      'px-2.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer',
                      form.delivery.disabled_weekdays.includes(wd.value)
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-[#F4F1E1]/50 text-[#2A321B] border-[#4A5D23]/15 hover:bg-[#F4F1E1]'
                    ]"
                  >
                    {{ wd.label }}
                  </button>
                </div>
              </div>

              <div class="space-y-2">
                <span class="text-xs font-bold text-[#2A321B] block">Fechas específicas cerradas (feriados)</span>
                <div class="flex gap-2">
                  <input
                    v-model="newBlockedDate"
                    type="date"
                    class="flex-1 px-3 py-1.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                  />
                  <button
                    type="button"
                    @click="addBlockedDate"
                    class="px-3 py-1.5 rounded-xl bg-[#4A5D23] text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Bloquear
                  </button>
                </div>
                <div v-if="form.delivery.blocked_dates.length" class="flex flex-wrap gap-1.5">
                  <span
                    v-for="(d, idx) in form.delivery.blocked_dates"
                    :key="d"
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 text-red-800 border border-red-200 text-[11px] font-bold"
                  >
                    <span>{{ d }}</span>
                    <button type="button" @click="removeBlockedDate(idx)" class="hover:text-red-950 cursor-pointer" aria-label="Quitar fecha">
                      <Icon name="lucide:x" class="w-3 h-3" />
                    </button>
                  </span>
                </div>
              </div>
            </div>
          </section>
        </template>

        <!-- ========================================================= -->
        <!-- SECCIÓN 3: PAGOS Y CUENTAS                                -->
        <!-- ========================================================= -->
        <template v-else-if="activeSection === 'payments'">
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:wallet" class="w-4 h-4 text-[#4A5D23]" />
              <span>Métodos de Pago y Reglas de Cobro</span>
            </h3>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 cursor-pointer">
                <span class="text-xs font-bold text-[#2A321B]">Efectivo</span>
                <input v-model="form.payments.enable_cash" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
              </label>
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-purple-50/50 border border-purple-200 cursor-pointer">
                <span class="text-xs font-bold text-purple-900">Yape</span>
                <input v-model="form.payments.enable_yape" type="checkbox" class="w-4 h-4 accent-purple-600" />
              </label>
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-sky-50/50 border border-sky-200 cursor-pointer">
                <span class="text-xs font-bold text-sky-900">Plin</span>
                <input v-model="form.payments.enable_plin" type="checkbox" class="w-4 h-4 accent-sky-600" />
              </label>
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
                <span class="text-xs font-bold text-stone-800">Tarjeta / Link</span>
                <input v-model="form.payments.enable_card" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
              </label>
            </div>

            <div v-if="form.payments.enable_card">
              <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                Instrucciones de pago con Tarjeta / Link
              </label>
              <input
                v-model="form.payments.card_payment_instructions"
                type="text"
                maxlength="300"
                class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B]"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-[#4A5D23]/10">
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-[#4A5D23] mb-1">
                  Tope máx. Efectivo (S/)
                </label>
                <input
                  v-model.number="form.payments.cash_max_order_amount"
                  type="number"
                  min="0"
                  step="5"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]"
                />
                <p class="text-[10px] text-[#4A5D23]/70 mt-1">0 = sin límite</p>
              </div>
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#4A5D23]/15 cursor-pointer self-start sm:mt-5">
                <span class="text-xs font-bold text-[#2A321B]">Voucher obligatorio</span>
                <input v-model="form.payments.require_payment_receipt" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
              </label>
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#4A5D23]/15 cursor-pointer self-start sm:mt-5">
                <span class="text-xs font-bold text-[#2A321B]">N° operación obligatorio</span>
                <input v-model="form.payments.require_payment_reference" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
              </label>
            </div>
          </section>

          <!-- Cuentas Yape y Plin -->
          <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="bg-white rounded-2xl border border-purple-200 p-4 sm:p-5 shadow-soft-sm space-y-3">
              <h4 class="text-sm font-black text-purple-900">Cuenta Yape</h4>
              <div>
                <label class="block text-[11px] font-bold text-stone-600 mb-1">Número Yape</label>
                <input
                  v-model="form.payments.yape_phone"
                  type="text"
                  class="w-full px-3 py-2 rounded-xl bg-purple-50/40 border border-purple-200 text-xs font-bold text-stone-900"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-stone-600 mb-1">Titular Yape</label>
                <input
                  v-model="form.payments.yape_holder"
                  type="text"
                  class="w-full px-3 py-2 rounded-xl bg-purple-50/40 border border-purple-200 text-xs font-semibold text-stone-900"
                />
              </div>
              <div class="flex items-center gap-3 pt-1">
                <img :src="form.payments.yape_qr_url" alt="QR Yape" class="w-16 h-16 rounded-xl object-contain border border-purple-200 bg-white p-1" />
                <label class="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer transition">
                  <span>{{ uploadingQrTarget === 'yape' ? 'Subiendo...' : 'Cambiar QR Yape' }}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="handleQrUpload('yape', $event)" />
                </label>
              </div>
            </div>

            <div class="bg-white rounded-2xl border border-sky-200 p-4 sm:p-5 shadow-soft-sm space-y-3">
              <h4 class="text-sm font-black text-sky-900">Cuenta Plin</h4>
              <div>
                <label class="block text-[11px] font-bold text-stone-600 mb-1">Número Plin</label>
                <input
                  v-model="form.payments.plin_phone"
                  type="text"
                  class="w-full px-3 py-2 rounded-xl bg-sky-50/40 border border-sky-200 text-xs font-bold text-stone-900"
                />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-stone-600 mb-1">Titular Plin</label>
                <input
                  v-model="form.payments.plin_holder"
                  type="text"
                  class="w-full px-3 py-2 rounded-xl bg-sky-50/40 border border-sky-200 text-xs font-semibold text-stone-900"
                />
              </div>
              <div class="flex items-center gap-3 pt-1">
                <img :src="form.payments.plin_qr_url" alt="QR Plin" class="w-16 h-16 rounded-xl object-contain border border-sky-200 bg-white p-1" />
                <label class="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer transition">
                  <span>{{ uploadingQrTarget === 'plin' ? 'Subiendo...' : 'Cambiar QR Plin' }}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="handleQrUpload('plin', $event)" />
                </label>
              </div>
            </div>
          </section>
        </template>

        <!-- ========================================================= -->
        <!-- SECCIÓN 4: OPERACIÓN, COSTEO, KDS Y ALERTAS               -->
        <!-- ========================================================= -->
        <template v-else>
          <!-- Almacén y Escandallo -->
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:calculator" class="w-4 h-4 text-[#4A5D23]" />
              <span>Inventario y Costeo (Escandallo)</span>
            </h3>

            <label class="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/10 cursor-pointer">
              <div>
                <span class="text-xs font-bold text-[#2A321B] block">Modo estricto de stock de insumos en catálogo</span>
                <span class="text-[11px] text-[#4A5D23]/75">Marca automáticamente como no disponibles los productos con 0 unidades producibles en almacén.</span>
              </div>
              <input v-model="form.commerce.auto_disable_without_materials" type="checkbox" class="mt-1 w-4 h-4 accent-[#4A5D23]" />
            </label>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Alerta "Por agotarse" (&lt;= u.)</label>
                <input v-model.number="form.commerce.low_capacity_threshold_units" type="number" min="1" max="100" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Margen sugerido (%)</label>
                <input v-model.number="form.commerce.target_profit_margin_percent" type="number" min="1" max="95" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Empaque base (S/)</label>
                <input v-model.number="form.commerce.default_packaging_cost" type="number" min="0" step="0.5" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Servicios/Horno (S/)</label>
                <input v-model.number="form.commerce.default_utilities_cost" type="number" min="0" step="0.5" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Mano de obra (S/)</label>
                <input v-model.number="form.commerce.default_labor_cost" type="number" min="0" step="0.5" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
            </div>
          </section>

          <!-- KDS, Lealtad y Notificaciones -->
          <section class="bg-white rounded-2xl border border-[#4A5D23]/10 p-4 sm:p-6 shadow-soft-sm space-y-4">
            <h3 class="text-sm sm:text-base font-black text-[#2A321B] flex items-center gap-2 border-b border-[#4A5D23]/10 pb-2.5">
              <Icon name="lucide:chef-hat" class="w-4 h-4 text-[#4A5D23]" />
              <span>Cocina (KDS), Fidelización y Alertas</span>
            </h3>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">KDS Urgente (min)</label>
                <input v-model.number="form.operations.kds_urgent_minutes" type="number" min="15" max="1440" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">KDS Atención (min)</label>
                <input v-model.number="form.operations.kds_warning_minutes" type="number" min="30" max="2880" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Hora límite por defecto KDS</label>
                <input v-model="form.operations.kds_default_delivery_time" type="time" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#4A5D23]/10">
              <label class="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 cursor-pointer">
                <span class="text-xs font-bold text-[#2A321B]">Programa de Puntos Dulce Fe activo</span>
                <input v-model="form.operations.loyalty_enabled" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
              </label>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Puntos otorgados por cada S/ 1.00</label>
                <input v-model.number="form.operations.loyalty_points_per_sol" type="number" min="0" max="50" step="0.5" class="w-full px-3 py-2 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-bold text-[#2A321B]" />
              </div>
            </div>

            <div class="space-y-3 pt-2 border-t border-[#4A5D23]/10">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label class="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#4A5D23]/15 cursor-pointer">
                  <span class="text-xs font-bold text-[#2A321B]">Enviar correos de nuevos pedidos (Resend)</span>
                  <input v-model="form.operations.notify_email_enabled" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
                </label>
                <label class="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#4A5D23]/15 cursor-pointer">
                  <span class="text-xs font-bold text-[#2A321B]">Despachar webhooks hacia n8n</span>
                  <input v-model="form.operations.notify_webhook_enabled" type="checkbox" class="w-4 h-4 accent-[#4A5D23]" />
                </label>
              </div>
              <div>
                <label class="block text-[11px] font-bold text-[#4A5D23] mb-1">Correo destino para alertas de pedidos (opcional)</label>
                <input
                  v-model="form.operations.admin_notification_email"
                  type="email"
                  placeholder="Dejar vacío para usar el correo configurado en el entorno"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F1E1]/40 border border-[#4A5D23]/15 text-xs font-medium text-[#2A321B]"
                />
              </div>
            </div>
          </section>
        </template>
      </div>
    </div>

    <!-- Barra inferior fija cuando hay cambios pendientes -->
    <Transition name="fade">
      <div
        v-if="hasUnsavedChanges"
        class="fixed bottom-4 left-4 right-4 lg:left-[304px] lg:right-8 z-40 bg-[#2A321B] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center justify-between gap-3 border border-white/10"
      >
        <div class="flex items-center gap-2 min-w-0">
          <Icon name="lucide:info" class="w-4 h-4 text-amber-300 shrink-0" />
          <span class="text-xs font-bold truncate">Tienes cambios sin guardar</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            @click="discardChanges"
            :disabled="isSaving"
            class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
          >
            Descartar
          </button>
          <button
            type="button"
            @click="saveSettings"
            :disabled="isSaving"
            class="px-4 py-1.5 rounded-xl bg-[#C5A059] hover:bg-[#b59049] text-[#2A321B] text-xs font-black cursor-pointer"
          >
            {{ isSaving ? 'Guardando...' : 'Guardar' }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

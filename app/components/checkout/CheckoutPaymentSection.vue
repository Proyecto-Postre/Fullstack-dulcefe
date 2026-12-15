<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useStoreSettings } from '~/composables/useStoreSettings'

const props = defineProps<{
  paymentMethod: 'cash' | 'yape' | 'plin' | 'card'
  paymentReference: string
  paymentReceiptUrl: string
  orderTotal?: number
}>()

const emit = defineEmits<{
  (e: 'update:paymentMethod', value: 'cash' | 'yape' | 'plin' | 'card'): void
  (e: 'update:paymentReference', value: string): void
  (e: 'update:paymentReceiptUrl', value: string): void
  (e: 'update:isUploading', value: boolean): void
}>()

const isUploading = ref(false)
const uploadError = ref<string | null>(null)
const copiedNumber = ref(false)

const { settings: storeSettings } = useStoreSettings()

const isCashExceedingLimit = computed(() => {
  const maxCash = Number(storeSettings.value.payments.cash_max_order_amount || 0)
  return maxCash > 0 && Number(props.orderTotal || 0) > maxCash
})

const canCash = computed(() => storeSettings.value.payments.enable_cash && !isCashExceedingLimit.value)
const canYape = computed(() => storeSettings.value.payments.enable_yape)
const canPlin = computed(() => storeSettings.value.payments.enable_plin)
const canCard = computed(() => storeSettings.value.payments.enable_card)

const activePhoneDisplay = computed(() => {
  return props.paymentMethod === 'yape'
    ? storeSettings.value.payments.yape_phone
    : storeSettings.value.payments.plin_phone
})

const activeHolderName = computed(() => {
  return props.paymentMethod === 'yape'
    ? storeSettings.value.payments.yape_holder
    : storeSettings.value.payments.plin_holder
})

const activeQrUrl = computed(() => {
  return props.paymentMethod === 'yape'
    ? storeSettings.value.payments.yape_qr_url
    : storeSettings.value.payments.plin_qr_url
})

watch([canCash, canYape, canPlin, canCard, () => props.paymentMethod], () => {
  const enabledMap: Record<'cash' | 'yape' | 'plin' | 'card', boolean> = {
    cash: canCash.value,
    yape: canYape.value,
    plin: canPlin.value,
    card: canCard.value
  }
  if (!enabledMap[props.paymentMethod]) {
    if (canYape.value) emit('update:paymentMethod', 'yape')
    else if (canPlin.value) emit('update:paymentMethod', 'plin')
    else if (canCash.value) emit('update:paymentMethod', 'cash')
    else if (canCard.value) emit('update:paymentMethod', 'card')
  }
}, { immediate: true })

function fallbackCopy(text: string) {
  try {
    const textArea = document.createElement('textarea')
    textArea.value = text
    textArea.style.position = 'fixed'
    textArea.style.opacity = '0'
    document.body.appendChild(textArea)
    textArea.focus()
    textArea.select()
    document.execCommand('copy')
    document.body.removeChild(textArea)
  } catch {
    // Silencioso si no hay soporte
  }
}

function copyPhoneNumber() {
  const num = activePhoneDisplay.value.replace(/\D/g, '')
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(num).catch(() => {
      fallbackCopy(num)
    })
  } else {
    fallbackCopy(num)
  }
  copiedNumber.value = true
  setTimeout(() => {
    copiedNumber.value = false
  }, 2500)
}

async function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  uploadError.value = null

  if (file.size > 2 * 1024 * 1024) {
    uploadError.value = 'El archivo supera el límite de 2 MB. Por favor sube una captura más ligera.'
    target.value = ''
    return
  }

  isUploading.value = true
  emit('update:isUploading', true)

  try {
    const formData = new FormData()
    formData.append('file', file)

    const res = await $fetch<{ success: boolean; url: string }>('/api/checkout/upload-receipt', {
      method: 'POST',
      body: formData
    })

    if (res?.url) {
      emit('update:paymentReceiptUrl', res.url)
    }
  } catch (err: unknown) {
    const fetchErr = err as { data?: { error?: { message?: string } }; message?: string }
    uploadError.value = fetchErr.data?.error?.message || fetchErr.message || 'Error al subir el comprobante.'
  } finally {
    isUploading.value = false
    emit('update:isUploading', false)
    target.value = ''
  }
}

function removeReceipt() {
  emit('update:paymentReceiptUrl', '')
}
</script>

<template>
  <div class="bg-white rounded-2xl border border-[#4A5D23]/15 p-5 sm:p-6 shadow-sm space-y-5">
    <div class="flex items-center gap-2.5 border-b border-[#4A5D23]/10 pb-3">
      <div class="w-8 h-8 rounded-xl bg-[#F4F1E1] text-[#4A5D23] flex items-center justify-center">
        <Icon name="lucide:credit-card" class="w-4 h-4" />
      </div>
      <div>
        <h3 class="text-sm font-black text-[#2A321B]">Método de Pago</h3>
        <p class="text-xs text-[#4A5D23]/70">Selecciona cómo deseas abonar tu pedido</p>
      </div>
    </div>

    <!-- Opciones de Pago -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <!-- Efectivo -->
      <button
        v-if="canCash"
        type="button"
        @click="emit('update:paymentMethod', 'cash')"
        :class="[
          'p-3 rounded-xl border-2 text-left transition flex items-center justify-between gap-2.5 cursor-pointer',
          props.paymentMethod === 'cash'
            ? 'border-[#4A5D23] bg-[#F4F1E1]/40 shadow-xs'
            : 'border-stone-200 hover:border-stone-300 bg-white'
        ]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-lg bg-[#F4F1E1] text-[#4A5D23] flex items-center justify-center shrink-0">
            <Icon name="lucide:banknote" class="w-4 h-4" />
          </div>
          <div>
            <p class="text-xs font-black text-[#2A321B] leading-tight">Efectivo</p>
            <p class="text-[10px] text-stone-500 leading-tight mt-0.5">Contra entrega</p>
          </div>
        </div>
        <span
          v-if="props.paymentMethod === 'cash'"
          class="w-2.5 h-2.5 rounded-full bg-[#4A5D23] shrink-0"
        ></span>
      </button>

      <!-- Yape -->
      <button
        v-if="canYape"
        type="button"
        @click="emit('update:paymentMethod', 'yape')"
        :class="[
          'p-3 rounded-xl border-2 text-left transition flex items-center justify-between gap-2.5 cursor-pointer',
          props.paymentMethod === 'yape'
            ? 'border-purple-600 bg-purple-50/60 shadow-xs'
            : 'border-stone-200 hover:border-stone-300 bg-white'
        ]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <img
            src="/images/payments/logo_yape.png"
            alt="Logo Yape"
            class="w-8 h-8 rounded-lg object-cover shrink-0 shadow-xs"
          />
          <div>
            <p class="text-xs font-black text-purple-900 leading-tight">Yape</p>
          </div>
        </div>
        <span
          v-if="props.paymentMethod === 'yape'"
          class="w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0"
        ></span>
      </button>

      <!-- Plin -->
      <button
        v-if="canPlin"
        type="button"
        @click="emit('update:paymentMethod', 'plin')"
        :class="[
          'p-3 rounded-xl border-2 text-left transition flex items-center justify-between gap-2.5 cursor-pointer',
          props.paymentMethod === 'plin'
            ? 'border-sky-600 bg-sky-50/60 shadow-xs'
            : 'border-stone-200 hover:border-stone-300 bg-white'
        ]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <img
            src="/images/payments/logo_plin.png"
            alt="Logo Plin"
            class="w-8 h-8 rounded-lg object-cover shrink-0 shadow-xs"
          />
          <div>
            <p class="text-xs font-black text-sky-900 leading-tight">Plin</p>
          </div>
        </div>
        <span
          v-if="props.paymentMethod === 'plin'"
          class="w-2.5 h-2.5 rounded-full bg-sky-600 shrink-0"
        ></span>
      </button>

      <!-- Tarjeta / Link de pago -->
      <button
        v-if="canCard"
        type="button"
        @click="emit('update:paymentMethod', 'card')"
        :class="[
          'p-3 rounded-xl border-2 text-left transition flex items-center justify-between gap-2.5 cursor-pointer',
          props.paymentMethod === 'card'
            ? 'border-[#4A5D23] bg-[#F4F1E1]/40 shadow-xs'
            : 'border-stone-200 hover:border-stone-300 bg-white'
        ]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-lg bg-[#F4F1E1] text-[#4A5D23] flex items-center justify-center shrink-0">
            <Icon name="lucide:credit-card" class="w-4 h-4" />
          </div>
          <div>
            <p class="text-xs font-black text-[#2A321B] leading-tight">Tarjeta</p>
            <p class="text-[10px] text-stone-500 leading-tight mt-0.5">Link de pago</p>
          </div>
        </div>
        <span
          v-if="props.paymentMethod === 'card'"
          class="w-2.5 h-2.5 rounded-full bg-[#4A5D23] shrink-0"
        ></span>
      </button>
    </div>

    <div
      v-if="storeSettings.payments.enable_cash && isCashExceedingLimit"
      class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 flex items-center gap-2"
    >
      <Icon name="lucide:info" class="w-4 h-4 shrink-0 text-amber-700" />
      <span>
        El pago en efectivo está disponible hasta S/ {{ Number(storeSettings.payments.cash_max_order_amount).toFixed(2) }}. Para este pedido selecciona pago digital.
      </span>
    </div>

    <div
      v-if="props.paymentMethod === 'card'"
      class="p-4 rounded-2xl border border-[#4A5D23]/15 bg-[#F4F1E1]/40 text-xs font-medium text-[#2A321B]"
    >
      {{ storeSettings.payments.card_payment_instructions || 'Solicita el enlace de pago con tarjeta al finalizar o por WhatsApp.' }}
    </div>

    <!-- Instrucciones y Carga de Voucher para Yape o Plin -->
    <div
      v-if="props.paymentMethod === 'yape' || props.paymentMethod === 'plin'"
      class="p-4 sm:p-5 rounded-2xl border border-stone-200 bg-stone-50/80 space-y-4"
    >
      <!-- Tarjeta Principal de Pago: Datos y Código QR Oficial -->
      <div class="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 space-y-4 shadow-soft-xs">
        
        <!-- Datos de Cuenta y Botón Copiar -->
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3.5 border-b border-stone-100">
          <div>
            <div class="flex items-center gap-1.5 mb-0.5">
              <span
                class="inline-block w-2 h-2 rounded-full"
                :class="props.paymentMethod === 'yape' ? 'bg-purple-600' : 'bg-sky-600'"
              ></span>
              <p class="text-[10px] font-black uppercase text-stone-500 tracking-wider">
                {{ props.paymentMethod === 'yape' ? 'Pago vía Yape' : 'Pago vía Plin' }}
              </p>
            </div>
            <p class="text-base sm:text-lg font-black text-stone-900 tracking-tight">{{ activePhoneDisplay }}</p>
            <p class="text-xs text-stone-600 font-medium">
              Titular: <span class="font-bold text-stone-800">{{ activeHolderName }}</span>
            </p>
          </div>
          <button
            type="button"
            @click="copyPhoneNumber"
            class="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer"
          >
            <Icon :name="copiedNumber ? 'lucide:check' : 'lucide:copy'" class="w-3.5 h-3.5 text-[#4A5D23]" />
            <span>{{ copiedNumber ? '¡Número Copiado!' : 'Copiar número' }}</span>
          </button>
        </div>

        <!-- Módulo Visual de Código QR -->
        <div class="flex flex-col items-center justify-center text-center pt-1 pb-1">
          <p class="text-xs font-bold text-stone-700 mb-2.5">
            Escanea el código QR oficial de {{ props.paymentMethod === 'yape' ? 'Yape' : 'Plin' }}:
          </p>

          <div
            class="p-2 sm:p-2.5 bg-white rounded-2xl border-2 border-dashed shadow-soft-sm max-w-[210px] sm:max-w-[230px]"
            :class="props.paymentMethod === 'yape' ? 'border-purple-200' : 'border-sky-200'"
          >
            <img
              :src="activeQrUrl"
              :alt="`Código QR Oficial ${props.paymentMethod === 'yape' ? 'Yape' : 'Plin'} — ${activeHolderName}`"
              class="w-full h-auto rounded-xl object-contain"
            />
          </div>

          <p class="text-[11px] text-stone-500 mt-2.5 max-w-xs font-medium">
            En celular: toma una captura de pantalla y ábrela desde el escáner de tu app.
          </p>
        </div>

      </div>



      <!-- Número de Operación (opcional u obligatorio según configuración) -->
      <div>
        <label for="checkout-payment-reference" class="block text-xs font-bold text-stone-700 mb-1">
          N° de Operación / Referencia
          <span v-if="storeSettings.payments.require_payment_reference" class="text-red-600">*</span>
          <span v-else class="text-stone-400 font-normal">(Opcional)</span>
        </label>
        <input
          id="checkout-payment-reference"
          :value="props.paymentReference"
          type="text"
          maxlength="100"
          placeholder="Ej. 01928374"
          class="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-300 text-xs font-bold text-stone-800 focus:outline-none focus:border-[#4A5D23]"
          @input="emit('update:paymentReference', ($event.target as HTMLInputElement).value)"
        />
      </div>

      <!-- Carga de Voucher / Comprobante -->
      <div>
        <label class="block text-xs font-bold text-stone-700 mb-1">
          Comprobante / Captura de Pago (Voucher)
          <span v-if="storeSettings.payments.require_payment_receipt" class="text-red-600">*</span>
        </label>

        <!-- Preview si ya fue subido -->
        <div
          v-if="props.paymentReceiptUrl"
          class="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-300 rounded-xl"
        >
          <div class="flex items-center gap-3">
            <img
              :src="props.paymentReceiptUrl"
              alt="Voucher de pago"
              class="w-12 h-12 object-cover rounded-lg border border-emerald-200 shadow-xs"
            />
            <div>
              <p class="text-xs font-bold text-emerald-900 flex items-center gap-1">
                <Icon name="lucide:check-circle-2" class="w-4 h-4 text-emerald-600" />
                Voucher adjuntado con éxito
              </p>
              <p class="text-[10px] text-emerald-700">Listo para verificación del equipo</p>
            </div>
          </div>
          <button
            type="button"
            @click="removeReceipt"
            class="p-2 text-stone-400 hover:text-red-600 rounded-lg transition cursor-pointer"
            aria-label="Eliminar voucher"
          >
            <Icon name="lucide:trash-2" class="w-4 h-4" />
          </button>
        </div>

        <!-- Botón de subida si no hay voucher aún -->
        <div v-else>
          <label
            :class="[
              'flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-xl cursor-pointer transition',
              isUploading ? 'bg-stone-100 border-stone-300' : 'bg-white border-stone-300 hover:border-[#4A5D23]'
            ]"
          >
            <div class="flex flex-col items-center gap-1 text-center">
              <Icon
                :name="isUploading ? 'lucide:loader' : 'lucide:upload-cloud'"
                :class="['w-6 h-6 text-[#4A5D23]', isUploading ? 'animate-spin' : '']"
              />
              <p class="text-xs font-bold text-stone-700">
                {{ isUploading ? 'Subiendo comprobante seguro...' : 'Toca para subir captura del comprobante' }}
              </p>
              <p class="text-[10px] text-stone-400">JPEG, PNG o WebP (Máximo 2 MB)</p>
            </div>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              :disabled="isUploading"
              @change="handleFileUpload"
            />
          </label>

          <p v-if="uploadError" class="text-xs text-red-600 font-semibold mt-1.5 flex items-center gap-1">
            <Icon name="lucide:alert-circle" class="w-3.5 h-3.5 shrink-0" />
            {{ uploadError }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

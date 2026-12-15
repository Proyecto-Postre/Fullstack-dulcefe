<script setup lang="ts">
import { computed } from 'vue'
import { useCartStore } from '~/stores/cart'
import type { CheckoutMode, DeliveryMode } from '~/types/checkout'
import { calculateShippingFeeCents } from '~/types/settings'
import { useStoreSettings } from '~/composables/useStoreSettings'

const props = defineProps<{
  mode: CheckoutMode
  deliveryMode?: DeliveryMode
  isValid: boolean
  isSubmitting: boolean
  isUploading?: boolean
  paymentMethod?: 'cash' | 'yape' | 'plin' | 'card'
}>()

const emit = defineEmits<{
  (e: 'submit'): void
}>()

const cartStore = useCartStore()
const { settings: storeSettings } = useStoreSettings()

const shippingFee = computed<number>(() => {
  const subtotalCents = Math.round(cartStore.cartTotal * 100)
  const feeCents = calculateShippingFeeCents(
    storeSettings.value.delivery,
    subtotalCents,
    props.mode === 'direct' ? 'direct' : 'whatsapp_chat',
    props.deliveryMode || 'delivery'
  )
  return feeCents / 100
})

const shippingLabel = computed<string>(() => {
  if (props.mode !== 'direct') return 'A coordinar por WhatsApp'
  if (props.deliveryMode === 'meeting_point') return 'Sin costo*'
  if (storeSettings.value.delivery.shipping_fee_mode === 'coordinate') return 'A coordinar'
  if (shippingFee.value === 0) return 'Gratis'
  return `S/ ${shippingFee.value.toFixed(2)}`
})

const finalTotal = computed<number>(() => cartStore.cartTotal + shippingFee.value)

const minOrderMissing = computed<number>(() => {
  const minAmt = Number(storeSettings.value.commerce.min_order_amount || 0)
  if (minAmt <= 0 || cartStore.cartTotal >= minAmt) return 0
  return Number((minAmt - cartStore.cartTotal).toFixed(2))
})

const isStoreClosed = computed(() => !storeSettings.value.store.is_store_open)

const submitButtonText = computed(() => {
  if (isStoreClosed.value) return 'Tienda pausada temporalmente'
  if (props.isSubmitting) return 'Procesando Pedido...'
  if (props.isUploading) return 'Subiendo comprobante...'
  if (props.mode === 'chat') return 'Confirmar y Coordinar por WhatsApp'
  if (props.paymentMethod === 'yape') return 'Confirmar Pedido con Yape'
  if (props.paymentMethod === 'plin') return 'Confirmar Pedido con Plin'
  if (props.paymentMethod === 'card') return 'Confirmar Pedido con Tarjeta'
  if (props.paymentMethod === 'cash') return 'Confirmar Pedido Contra Entrega'
  return 'Confirmar Pedido'
})
</script>

<template>
  <div class="bg-white rounded-3xl p-6 border border-[#4A5D23]/10 shadow-soft-sm space-y-5 sticky top-24">
    <div class="flex items-center gap-2 pb-3 border-b border-[#4A5D23]/10">
      <Icon name="lucide:receipt" class="w-5 h-5 text-[#4A5D23]" />
      <h2 class="font-playfair font-bold text-lg text-[#2A321B]">Resumen de Compra</h2>
    </div>

    <div class="space-y-3 text-sm">
      <div class="flex justify-between items-center text-[#4A5D23]/80">
        <span>Subtotal Productos</span>
        <span class="font-bold text-[#2A321B]">S/ {{ cartStore.cartTotal.toFixed(2) }}</span>
      </div>

      <div class="flex justify-between items-center text-[#4A5D23]/80">
        <span>Costo de Envío</span>
        <span class="text-xs font-bold text-[#4A5D23] bg-[#F4F1E1] px-2 py-0.5 rounded-md">
          {{ shippingLabel }}
        </span>
      </div>

      <div class="pt-3 border-t border-[#4A5D23]/10 flex justify-between items-baseline">
        <span class="font-bold text-base text-[#2A321B]">Total Estimado</span>
        <div class="text-right">
          <span class="text-2xl font-black text-[#2A321B] font-inter">
            S/ {{ finalTotal.toFixed(2) }}
          </span>
          <p class="text-[10px] text-[#4A5D23]/60 font-medium">Importe final verificado en servidor</p>
        </div>
      </div>

      <div
        v-if="minOrderMissing > 0"
        class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900"
      >
        El pedido mínimo es S/ {{ Number(storeSettings.commerce.min_order_amount).toFixed(2) }} (te faltan S/ {{ minOrderMissing.toFixed(2) }}).
      </div>
    </div>

    <!-- Botón de Envío -->
    <button
      type="button"
      @click="emit('submit')"
      :disabled="!isValid || isSubmitting || isUploading || minOrderMissing > 0 || isStoreClosed"
      class="w-full py-3.5 px-6 rounded-2xl bg-[#4A5D23] text-white font-bold text-sm hover:bg-[#3C4A1C] transition-all shadow-md active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
    >
      <Icon v-if="isSubmitting || isUploading" name="lucide:loader-2" class="w-5 h-5 animate-spin" />
      <Icon v-else-if="mode === 'chat'" name="lucide:message-circle" class="w-5 h-5" />
      <Icon v-else-if="paymentMethod === 'cash'" name="lucide:banknote" class="w-5 h-5" />
      <Icon v-else name="lucide:shield-check" class="w-5 h-5" />
      <span>{{ submitButtonText }}</span>
    </button>

    <div class="flex items-start gap-2 bg-[#F4F1E1]/40 p-3 rounded-xl border border-[#4A5D23]/10 text-xs text-[#4A5D23]/80">
      <Icon name="lucide:shield-check" class="w-4 h-4 text-[#4A5D23] shrink-0 mt-0.5" />
      <p class="text-[11px] leading-relaxed">
        Tu pedido se registrará con clave de idempotencia única para garantizar que no haya duplicaciones.
      </p>
    </div>
  </div>
</template>

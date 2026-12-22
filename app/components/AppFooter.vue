<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStoreSettings } from '~/composables/useStoreSettings'

const config = useRuntimeConfig()
const route = useRoute()
const { settings: storeSettings } = useStoreSettings()

// Ocultar el enlace a FAQ si el usuario ya se encuentra en la pantalla de preguntas frecuentes
const isFaqPage = computed(() => {
  return route.path === '/faq' || route.path === '/faq/'
})

const formattedWhatsApp = computed(() => {
  const rawPhone = storeSettings.value.store.whatsapp_number || String(config.public?.whatsappNumber || '51998265700')
  const digits = rawPhone.replace(/\D/g, '')
  if (digits.startsWith('51') && digits.length === 11) {
    return `+51 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`
  }
  if (digits.length === 9) {
    return `+51 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
  }
  return digits.startsWith('51') ? `+51 ${digits.slice(2)}` : `+${digits}`
})

const whatsappCleanUrl = computed(() => {
  const rawPhone = storeSettings.value.store.whatsapp_number || String(config.public?.whatsappNumber || '51998265700')
  const digits = rawPhone.replace(/\D/g, '')
  const greeting = storeSettings.value.store.whatsapp_default_greeting || '¡Hola Dulce Fe! Deseo realizar una consulta.'
  return `https://wa.me/${digits}?text=${encodeURIComponent(greeting)}`
})
</script>

<template>
  <!-- Footer de la Tienda (Boutique Dulce Fe - Ultra-Minimalista, Armónico y Responsivo) -->
  <footer class="relative z-10 bg-brand-secondary text-brand-cream py-3 sm:py-3.5 px-4 sm:px-6 lg:px-12 border-t border-brand-primary/20 mt-auto shrink-0 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
    <div class="max-w-7xl mx-auto flex items-center justify-between gap-3">
      <!-- Marca e Identidad: Una sola línea sin solapamientos -->
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-brand-cream/10 border border-brand-cream/15 flex items-center justify-center text-brand-accent shrink-0 shadow-soft-sm">
          <Icon name="lucide:wheat" class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C5A059]" />
        </div>
        <div class="flex items-baseline gap-1.5 leading-tight whitespace-nowrap min-w-0">
          <span class="text-sm sm:text-base font-playfair font-black text-brand-cream tracking-tight">Dulce Fe</span>
          <span class="text-[10px] text-brand-cream/40 font-mono">© {{ new Date().getFullYear() }}</span>
        </div>
      </div>

      <!-- Acciones y Enlaces -->
      <div class="flex items-center gap-3 sm:gap-4 shrink-0">
        <!-- Enlace a Preguntas Frecuentes (solo en desktop >= sm, y oculto si ya estamos en /faq) -->
        <NuxtLink
          v-if="!isFaqPage"
          to="/faq"
          class="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-brand-cream/70 hover:text-white transition-colors py-0.5"
        >
          <span>Preguntas Frecuentes</span>
        </NuxtLink>

        <!-- Redes Sociales Dinámicas -->
        <div
          v-if="storeSettings.store.instagram_url || storeSettings.store.tiktok_url || storeSettings.store.facebook_url"
          class="hidden sm:flex items-center gap-2"
        >
          <a
            v-if="storeSettings.store.instagram_url"
            :href="storeSettings.store.instagram_url"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            class="w-7 h-7 rounded-full bg-brand-cream/10 hover:bg-brand-cream/20 flex items-center justify-center text-brand-cream/85 hover:text-white transition"
          >
            <Icon name="lucide:instagram" class="w-3.5 h-3.5" />
          </a>
          <a
            v-if="storeSettings.store.tiktok_url"
            :href="storeSettings.store.tiktok_url"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="TikTok"
            class="w-7 h-7 rounded-full bg-brand-cream/10 hover:bg-brand-cream/20 flex items-center justify-center text-brand-cream/85 hover:text-white transition"
          >
            <Icon name="lucide:music-2" class="w-3.5 h-3.5" />
          </a>
          <a
            v-if="storeSettings.store.facebook_url"
            :href="storeSettings.store.facebook_url"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Facebook"
            class="w-7 h-7 rounded-full bg-brand-cream/10 hover:bg-brand-cream/20 flex items-center justify-center text-brand-cream/85 hover:text-white transition"
          >
            <Icon name="lucide:facebook" class="w-3.5 h-3.5" />
          </a>
        </div>

        <!-- Botón de WhatsApp Integrado -->
        <a 
          :href="whatsappCleanUrl" 
          target="_blank" 
          rel="noopener noreferrer"
          class="group inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-brand-cream/10 hover:bg-brand-cream/20 text-brand-cream border border-brand-cream/15 hover:border-brand-cream/30 backdrop-blur-sm shadow-soft-sm transition-all duration-200 active:scale-95 shrink-0 select-none cursor-pointer"
          aria-label="Atención por WhatsApp"
        >
          <Icon name="lucide:message-circle" class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 group-hover:text-emerald-300 transition-colors shrink-0" />
          <span class="text-xs font-medium tracking-tight text-brand-cream/90 group-hover:text-white transition-colors">
            <span class="sm:hidden">WhatsApp</span>
            <span class="hidden sm:inline">WhatsApp: {{ formattedWhatsApp }}</span>
          </span>
        </a>
      </div>
    </div>
  </footer>
</template>

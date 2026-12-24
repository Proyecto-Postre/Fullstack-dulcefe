<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { navigateTo, useRuntimeConfig } from 'nuxt/app'
import { useAuthStore } from '~/stores/auth'
import { useStoreSettings } from '~/composables/useStoreSettings'
import { useSupabaseClient } from '#imports'

definePageMeta({
  layout: 'auth'
})

const authStore = useAuthStore()
const supabase = useSupabaseClient()
const runtimeConfig = useRuntimeConfig()
const { settings: storeSettings, loadSettings } = useStoreSettings()

const isLogin = ref(true)
const email = ref('')
const password = ref('')
const fullName = ref('')
const phone = ref('')
const isLoading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const showPassword = ref(false)
const viewportHeight = ref(900)
const activeSlide = ref(0)

let slideTimer: ReturnType<typeof setInterval> | null = null

const buildLoginImageUrl = (fileName: string) => {
  const baseUrl = String(runtimeConfig.public.supabaseUrl || '').replace(/\/$/, '')
  return `${baseUrl}/storage/v1/object/public/product_images/login/${fileName}`
}

const defaultHeroSlides = computed(() => [
  {
    src: buildLoginImageUrl('roles-canela-hero.jpg'),
    alt: 'Roles de canela artesanales recién horneados Dulce Fe'
  },
  {
    src: buildLoginImageUrl('brownies-melcochudos-hero.jpg'),
    alt: 'Brownies melcochudos de chocolate al 60% Dulce Fe'
  },
  {
    src: buildLoginImageUrl('mini-tartaletas-maracuya-hero.jpg'),
    alt: 'Mini tartaletas artesanales de maracuyá Dulce Fe'
  }
])

const heroSlides = computed(() => {
  const configured = storeSettings.value.store.login_gallery_urls
  if (Array.isArray(configured) && configured.length > 0) {
    return configured.map((url, idx) => ({
      src: url,
      alt: `Repostería artesanal Dulce Fe ${idx + 1}`
    }))
  }
  return defaultHeroSlides.value
})

watch(() => heroSlides.value.length, (len) => {
  if (activeSlide.value >= len) {
    activeSlide.value = 0
  }
})

const selectSlide = (index: number) => {
  activeSlide.value = index
  restartSlideTimer()
}

const restartSlideTimer = () => {
  if (slideTimer) {
    clearInterval(slideTimer)
  }
  slideTimer = setInterval(() => {
    activeSlide.value = (activeSlide.value + 1) % heroSlides.value.length
  }, 7000)
}

const updateViewportHeight = () => {
  if (import.meta.client) {
    viewportHeight.value = window.innerHeight
  }
}

onMounted(() => {
  updateViewportHeight()
  window.addEventListener('resize', updateViewportHeight, { passive: true })
  restartSlideTimer()
  loadSettings()
})

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('resize', updateViewportHeight)
  }
  if (slideTimer) {
    clearInterval(slideTimer)
    slideTimer = null
  }
})

// Adapta densidad vertical automáticamente según la altura real de la pantalla
const isTightHeight = computed(() => viewportHeight.value <= 740)
const isCompactHeight = computed(() => viewportHeight.value <= 820)

// Si ya está logueado, redirigir según el rol
if (import.meta.client && authStore.isLoggedIn) {
  if (authStore.profile?.is_admin) {
    navigateTo('/admin', { replace: true })
  } else {
    navigateTo('/', { replace: true })
  }
}

const setMode = (loginMode: boolean) => {
  if (isLogin.value === loginMode) return
  isLogin.value = loginMode
  errorMessage.value = ''
  successMessage.value = ''
}

const toggleMode = () => {
  setMode(!isLogin.value)
}

const accountBenefits = [
  {
    icon: 'lucide:rotate-ccw',
    title: 'Reordena en un clic'
  },
  {
    icon: 'lucide:map-pin',
    title: 'Direcciones guardadas'
  },
  {
    icon: 'lucide:package-check',
    title: 'Seguimiento en vivo'
  }
]

const handlePhoneInput = (e: Event) => {
  const target = e.target as HTMLInputElement
  const sanitized = target.value.replace(/\D/g, '').slice(0, 9)
  phone.value = sanitized
  target.value = sanitized
}

const handleSubmit = async () => {
  isLoading.value = true
  errorMessage.value = ''
  successMessage.value = ''

  try {
    if (isLogin.value) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value,
      })
      if (error) throw error
      authStore.setUser(data.user)
    } else {
      // Validar teléfono para registro en Perú
      const cleanPhone = phone.value.trim()
      if (!cleanPhone.startsWith('9') || cleanPhone.length !== 9) {
        throw new Error('Ingresa un número de celular peruano válido (9 dígitos comenzando con 9).')
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.value.trim(),
        password: password.value,
        options: {
          data: {
            full_name: fullName.value.trim(),
            phone: cleanPhone
          }
        }
      })
      if (error) throw error

      // Si identities está vacío, Supabase indica que el correo ya existe
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        errorMessage.value = 'Este correo electrónico ya se encuentra registrado. Por favor inicia sesión.'
        return
      }

      // Si requiere confirmación por email (sesión no iniciada inmediatamente)
      if (!data.session) {
        successMessage.value = '¡Cuenta creada con éxito! Por favor revisa tu bandeja de entrada para verificar tu correo e iniciar sesión.'
        password.value = ''
        return
      }

      if (data.user) {
        authStore.setUser(data.user)
        // Sincronizar teléfono y nombre en profiles si la sesión fue creada
        try {
          await supabase
            .from('profiles')
            .update({
              full_name: fullName.value.trim(),
              phone: cleanPhone
            })
            .eq('id', data.user.id)
        } catch {
          // Si el trigger de BD ya lo procesó, continuar limpiamente
        }
      }
    }

    // Esperar a que el perfil se cargue para saber si es admin
    await authStore.fetchProfile(authStore.user?.id)

    // Mantener el spinner activo hasta que Nuxt complete la transición de ruta
    if (authStore.profile?.is_admin) {
      await navigateTo('/admin')
    } else {
      await navigateTo('/')
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Ocurrió un error inesperado al autenticar.'
    errorMessage.value = msg
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh lg:h-dvh lg:max-h-dvh w-full grid grid-cols-1 lg:grid-cols-12 bg-brand-cream">

    <!-- Columna Izquierda (7 cols): Galería Editorial Ken Burns a pantalla completa (sin miniaturas) -->
    <section
      aria-label="Galería artesanal Dulce Fe"
      class="hidden lg:flex lg:col-span-7 relative h-full overflow-hidden flex-col justify-between p-8 xl:p-12 text-white bg-brand-secondary"
    >
      <!-- Slides Ken Burns -->
      <div class="absolute inset-0 z-0">
        <div
          v-for="(slide, index) in heroSlides"
          :key="slide.alt"
          :class="['hero-slide absolute inset-0', { 'is-active': activeSlide === index }]"
        >
          <img
            :src="slide.src"
            :alt="slide.alt"
            class="w-full h-full object-cover"
            :loading="index === 0 ? 'eager' : 'lazy'"
          >
        </div>
        <!-- Gradiente editorial para contraste limpio -->
        <div class="absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-black/75 pointer-events-none"></div>
      </div>

      <!-- Barra superior sobre fotografía -->
      <div class="relative z-10 flex items-center justify-between">
        <NuxtLink
          to="/"
          class="inline-flex items-center gap-2 text-xs font-semibold text-white/95 hover:text-white bg-black/30 hover:bg-black/45 backdrop-blur-md border border-white/20 px-3.5 py-2 rounded-full transition-all cursor-pointer hover:-translate-x-0.5"
        >
          <Icon name="lucide:arrow-left" class="w-3.5 h-3.5 text-brand-accent" />
          <span>Volver a la tienda</span>
        </NuxtLink>

        <span class="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/80 bg-black/25 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-full">
          Pastelería Artesanal
        </span>
      </div>

      <!-- Contenido editorial inferior limpio (solo beneficios reales + indicadores discretos) -->
      <div class="relative z-10 max-w-xl">
        <div class="inline-flex items-center gap-2.5 mb-3">
          <span class="w-7 h-px bg-brand-accent"></span>
          <span class="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-accent">
            Dulce Fe Atelier
          </span>
        </div>

        <h2
          :class="[
            'font-playfair font-bold leading-[1.12] text-white tracking-tight',
            isTightHeight ? 'text-3xl xl:text-4xl' : 'text-4xl xl:text-[2.75rem]'
          ]"
        >
          El sabor <span class="italic font-normal text-brand-accent">artesanal</span>, ahora más cerca de ti.
        </h2>

        <p :class="['text-white/80 leading-relaxed max-w-md', isTightHeight ? 'mt-2.5 text-xs xl:text-sm' : 'mt-3 text-sm']">
          Horneado diario en lotes pequeños. Ingresa para gestionar tus pedidos y direcciones en segundos.
        </p>

        <!-- Beneficios reales en formato minimalista -->
        <div class="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div
              v-for="benefit in accountBenefits"
              :key="benefit.title"
              class="inline-flex items-center gap-2 text-xs text-white/90 font-medium"
            >
              <Icon :name="benefit.icon" class="w-3.5 h-3.5 text-brand-accent shrink-0" />
              <span>{{ benefit.title }}</span>
            </div>
          </div>

          <!-- Indicadores discretos de diapositiva -->
          <div class="flex items-center gap-1.5" role="group" aria-label="Control de galería">
            <button
              v-for="(slide, index) in heroSlides"
              :key="slide.alt"
              type="button"
              :aria-label="`Mostrar imagen ${index + 1}`"
              :aria-pressed="activeSlide === index"
              @click="selectSlide(index)"
              :class="[
                'h-1 rounded-full transition-all duration-300 cursor-pointer',
                activeSlide === index ? 'w-7 bg-brand-accent' : 'w-2.5 bg-white/40 hover:bg-white/70'
              ]"
            ></button>
          </div>
        </div>
      </div>
    </section>

    <!-- Columna Derecha (5 cols): Formulario Editorial Limpio sin scroll -->
    <section
      :class="[
        'col-span-1 lg:col-span-5 min-h-dvh lg:h-full bg-surface flex flex-col justify-between transition-all duration-200',
        isTightHeight ? 'px-5 sm:px-8 lg:px-8 xl:px-10 py-4' : isCompactHeight ? 'px-6 sm:px-8 lg:px-10 py-6' : 'px-6 sm:px-10 lg:px-12 py-7'
      ]"
    >
      <!-- Header compacto de la columna derecha -->
      <header class="flex items-center justify-between shrink-0">
        <NuxtLink
          to="/"
          class="lg:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-brand-secondary/80 hover:text-brand-primary bg-brand-cream/70 border border-brand-primary/15 px-3 py-1.5 rounded-full transition-colors"
        >
          <Icon name="lucide:arrow-left" class="w-3.5 h-3.5 text-brand-primary" />
          <span>Tienda</span>
        </NuxtLink>

        <NuxtLink to="/" class="flex items-center gap-2.5 group cursor-pointer lg:ml-0 ml-auto">
          <div class="w-8 h-8 border border-brand-primary/20 bg-brand-cream/50 rounded-xl flex items-center justify-center text-brand-primary shadow-soft-sm group-hover:scale-105 group-hover:border-brand-primary transition-all">
            <Icon name="lucide:wheat" class="w-4 h-4 text-brand-primary" />
          </div>
          <div class="flex flex-col">
            <span class="text-base font-playfair font-black tracking-tight text-brand-secondary leading-none">
              Dulce Fe
            </span>
            <span class="text-[9px] font-bold uppercase tracking-widest text-brand-accent leading-none mt-0.5">
              Pastelería Fina
            </span>
          </div>
        </NuxtLink>
      </header>

      <!-- Centro: Formulario enfocado -->
      <main class="w-full max-w-md mx-auto my-auto py-3">
        <!-- Selector editorial de pestañas -->
        <div
          role="tablist"
          aria-label="Tipo de acceso"
          :class="['grid grid-cols-2 border-b border-brand-primary/15', isTightHeight ? 'mb-4' : 'mb-6']"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="isLogin"
            @click="setMode(true)"
            :class="[
              'text-sm font-semibold transition-all cursor-pointer border-b-2 -mb-px text-center',
              isTightHeight ? 'pb-2' : 'pb-2.5',
              isLogin
                ? 'border-brand-primary text-brand-secondary'
                : 'border-transparent text-brand-secondary/50 hover:text-brand-secondary/80'
            ]"
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="!isLogin"
            @click="setMode(false)"
            :class="[
              'text-sm font-semibold transition-all cursor-pointer border-b-2 -mb-px text-center',
              isTightHeight ? 'pb-2' : 'pb-2.5',
              !isLogin
                ? 'border-brand-primary text-brand-secondary'
                : 'border-transparent text-brand-secondary/50 hover:text-brand-secondary/80'
            ]"
          >
            Crear cuenta
          </button>
        </div>

        <!-- Encabezado -->
        <div :class="isTightHeight ? 'mb-3.5' : 'mb-5'">
          <h1
            :class="[
              'font-playfair font-bold text-brand-secondary leading-tight tracking-tight',
              isTightHeight ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-[1.75rem]'
            ]"
          >
            {{ isLogin ? 'Bienvenido de vuelta' : 'Crea tu cuenta' }}
          </h1>
          <p :class="['text-brand-secondary/65 mt-1 leading-snug', isTightHeight ? 'text-xs' : 'text-xs sm:text-sm']">
            {{ isLogin
              ? 'Ingresa con tu correo para revisar tus pedidos y direcciones guardadas.'
              : 'Regístrate en menos de un minuto para agilizar tus próximos pedidos.'
            }}
          </p>
        </div>

        <!-- Formulario -->
        <form @submit.prevent="handleSubmit" :class="isTightHeight ? 'space-y-2.5' : 'space-y-3.5'">

          <!-- Nombre completo y Celular apilados verticalmente en Registro -->
          <div v-if="!isLogin" :class="['animate-pop', isTightHeight ? 'space-y-2.5' : 'space-y-3']">
            <!-- Nombre Completo -->
            <div class="space-y-1">
              <label for="fullName" class="block text-xs font-semibold text-brand-secondary/80">
                Nombre completo
              </label>
              <div class="relative flex items-center rounded-xl bg-brand-cream/35 hover:bg-brand-cream/55 focus-within:bg-surface border border-brand-primary/20 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/20 transition-all group">
                <span class="pl-3.5 pr-2 text-brand-primary/50 group-focus-within:text-brand-primary transition-colors shrink-0">
                  <Icon name="lucide:user" class="w-4 h-4" />
                </span>
                <input
                  id="fullName"
                  v-model="fullName"
                  type="text"
                  required
                  autocomplete="name"
                  placeholder="Ej. María Pérez"
                  :class="[
                    'w-full bg-transparent pr-3.5 text-sm text-brand-secondary font-medium focus:outline-none focus:ring-2 focus:ring-brand-primary/0 placeholder:text-brand-secondary/35',
                    isTightHeight ? 'py-2' : 'py-2.5'
                  ]"
                >
              </div>
            </div>

            <!-- Celular / WhatsApp Perú -->
            <div class="space-y-1">
              <div class="flex items-center justify-between gap-1">
                <label for="phone" class="block text-xs font-semibold text-brand-secondary/80">
                  Celular / WhatsApp (Perú)
                </label>
                <span
                  :class="phone.length === 9 && phone.startsWith('9')
                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                    : 'text-brand-secondary/55 bg-brand-cream/70 border-brand-primary/15'"
                  class="text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all inline-flex items-center gap-1 shrink-0"
                >
                  <Icon v-if="phone.length === 9 && phone.startsWith('9')" name="lucide:check" class="w-2.5 h-2.5 text-emerald-600" />
                  <span>{{ phone.length }}/9</span>
                </span>
              </div>
              <div class="relative flex items-center rounded-xl bg-brand-cream/35 hover:bg-brand-cream/55 focus-within:bg-surface border border-brand-primary/20 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/20 transition-all overflow-hidden group">
                <div
                  :class="[
                    'inline-flex items-center gap-1.5 px-3 bg-brand-cream/65 border-r border-brand-primary/15 text-brand-secondary select-none shrink-0',
                    isTightHeight ? 'py-2' : 'py-2.5'
                  ]"
                >
                  <span class="inline-flex items-center justify-center w-4.5 h-3 rounded-[2px] overflow-hidden ring-1 ring-black/15 shrink-0">
                    <svg viewBox="0 0 3 2" class="w-full h-full object-cover" aria-hidden="true">
                      <rect width="1" height="2" fill="#D91023" />
                      <rect width="1" height="2" x="1" fill="#FFFFFF" />
                      <rect width="1" height="2" x="2" fill="#D91023" />
                    </svg>
                  </span>
                  <span class="text-xs font-semibold text-brand-secondary">+51</span>
                </div>

                <input
                  id="phone"
                  :value="phone"
                  @input="handlePhoneInput"
                  type="tel"
                  required
                  inputmode="numeric"
                  maxlength="9"
                  autocomplete="tel"
                  placeholder="987 654 321"
                  :class="[
                    'w-full bg-transparent px-3.5 text-sm text-brand-secondary font-medium focus:outline-none focus:ring-2 focus:ring-brand-primary/0 placeholder:text-brand-secondary/35 tracking-wide',
                    isTightHeight ? 'py-2' : 'py-2.5'
                  ]"
                >

                <div v-if="phone.length === 9 && phone.startsWith('9')" class="pr-3 text-emerald-600 animate-pop shrink-0">
                  <Icon name="lucide:check-circle-2" class="w-4 h-4" />
                </div>
              </div>
            </div>
          </div>

          <!-- Correo Electrónico -->
          <div class="space-y-1">
            <label for="email" class="block text-xs font-semibold text-brand-secondary/80">
              Correo electrónico
            </label>
            <div class="relative flex items-center rounded-xl bg-brand-cream/35 hover:bg-brand-cream/55 focus-within:bg-surface border border-brand-primary/20 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/20 transition-all group">
              <span class="pl-3.5 pr-2 text-brand-primary/50 group-focus-within:text-brand-primary transition-colors shrink-0">
                <Icon name="lucide:mail" class="w-4 h-4" />
              </span>
              <input
                id="email"
                v-model="email"
                type="email"
                required
                autocomplete="email"
                placeholder="tu@correo.com"
                :class="[
                  'w-full bg-transparent pr-3.5 text-sm text-brand-secondary font-medium focus:outline-none focus:ring-2 focus:ring-brand-primary/0 placeholder:text-brand-secondary/35',
                  isTightHeight ? 'py-2' : 'py-2.5'
                ]"
              >
            </div>
          </div>

          <!-- Contraseña -->
          <div class="space-y-1">
            <label for="password" class="block text-xs font-semibold text-brand-secondary/80">
              Contraseña
            </label>
            <div class="relative flex items-center rounded-xl bg-brand-cream/35 hover:bg-brand-cream/55 focus-within:bg-surface border border-brand-primary/20 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/20 transition-all group">
              <span class="pl-3.5 pr-2 text-brand-primary/50 group-focus-within:text-brand-primary transition-colors shrink-0">
                <Icon name="lucide:lock" class="w-4 h-4" />
              </span>
              <input
                id="password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                required
                :autocomplete="isLogin ? 'current-password' : 'new-password'"
                placeholder="••••••••"
                :class="[
                  'w-full bg-transparent pr-2 text-sm text-brand-secondary font-medium focus:outline-none focus:ring-2 focus:ring-brand-primary/0 placeholder:text-brand-secondary/35 tracking-wider',
                  isTightHeight ? 'py-2' : 'py-2.5'
                ]"
              >
              <button
                type="button"
                aria-label="Alternar visibilidad de contraseña"
                @click="showPassword = !showPassword"
                class="p-1.5 mr-1 text-brand-primary/55 hover:text-brand-secondary rounded-lg transition-colors cursor-pointer"
              >
                <Icon :name="showPassword ? 'lucide:eye-off' : 'lucide:eye'" class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Mensaje de Error -->
          <div
            v-if="errorMessage"
            role="alert"
            aria-live="assertive"
            class="p-2.5 bg-red-50 border border-status-danger/20 rounded-xl text-status-danger text-xs font-medium flex items-start gap-2 animate-pop"
          >
            <Icon name="lucide:alert-circle" class="w-4 h-4 shrink-0 mt-0.5" />
            <span>{{ errorMessage }}</span>
          </div>

          <!-- Mensaje de Éxito -->
          <div
            v-if="successMessage"
            role="status"
            class="p-2.5 bg-emerald-50 border border-emerald-500/20 rounded-xl text-emerald-800 text-xs font-medium flex items-start gap-2 animate-pop"
          >
            <Icon name="lucide:check-circle" class="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <span>{{ successMessage }}</span>
          </div>

          <!-- Botón Principal -->
          <button
            type="submit"
            :disabled="isLoading"
            :class="[
              'w-full bg-brand-primary hover:bg-brand-secondary text-brand-cream font-semibold px-6 rounded-xl transition-all duration-200 shadow-soft-sm hover:shadow-soft-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2 cursor-pointer text-sm group',
              isTightHeight ? 'py-2.5 mt-1' : 'py-3 mt-1.5'
            ]"
          >
            <Icon v-if="isLoading" name="lucide:loader-2" class="w-4 h-4 animate-spin" />
            <template v-else>
              <span>{{ isLogin ? 'Iniciar sesión' : 'Crear mi cuenta' }}</span>
              <Icon name="lucide:arrow-right" class="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </template>
          </button>
        </form>

        <!-- Beneficios compactos visibles solo en móvil -->
        <div class="lg:hidden mt-5 pt-4 border-t border-brand-primary/10 grid grid-cols-3 gap-2 text-center">
          <div v-for="benefit in accountBenefits" :key="benefit.title" class="flex flex-col items-center gap-1">
            <Icon :name="benefit.icon" class="w-3.5 h-3.5 text-brand-primary" />
            <span class="text-[10px] font-medium text-brand-secondary/75 leading-tight">{{ benefit.title }}</span>
          </div>
        </div>

        <!-- Cambio de modo -->
        <div :class="['border-t border-brand-primary/10 text-center', isTightHeight ? 'mt-4 pt-3' : 'mt-5 pt-4']">
          <p class="text-xs text-brand-secondary/70">
            {{ isLogin ? '¿Aún no tienes cuenta?' : '¿Ya eres parte de Dulce Fe?' }}
            <button
              type="button"
              @click="toggleMode"
              class="font-bold text-brand-primary hover:text-brand-secondary hover:underline ml-1 cursor-pointer transition-colors"
            >
              {{ isLogin ? 'Regístrate gratis' : 'Inicia sesión' }}
            </button>
          </p>
        </div>
      </main>

      <!-- Footer compacto de la columna derecha -->
      <footer class="shrink-0 flex items-center justify-between text-[11px] text-brand-secondary/45 pt-2">
        <span class="inline-flex items-center gap-1.5">
          <Icon name="lucide:shield-check" class="w-3.5 h-3.5 text-brand-primary/70" />
          <span>Conexión cifrada SSL</span>
        </span>
        <span>Dulce Fe &copy; {{ new Date().getFullYear() }}</span>
      </footer>
    </section>

  </div>
</template>

<style scoped>
@keyframes kbSlow {
  0% {
    transform: scale(1) translate3d(0, 0, 0);
  }
  100% {
    transform: scale(1.09) translate3d(-1.5%, -1%, 0);
  }
}

.hero-slide {
  opacity: 0;
  transition: opacity 0.9s ease-in-out;
}

.hero-slide.is-active {
  opacity: 1;
}

.hero-slide.is-active img {
  animation: kbSlow 11s ease-out forwards;
}

@media (prefers-reduced-motion: reduce) {
  .hero-slide {
    transition: none;
  }
  .hero-slide.is-active img {
    animation: none;
  }
}
</style>

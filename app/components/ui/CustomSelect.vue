<script setup lang="ts">
import { ref, computed, onBeforeUnmount, watch } from 'vue'

export interface SelectOption {
  label: string | null
  value: unknown
  sublabel?: string
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    options: SelectOption[]
    modelValue: unknown
    placeholder?: string
    bgClass?: string
    buttonClass?: string
    disabled?: boolean
    size?: 'sm' | 'md'
    placement?: 'auto' | 'top' | 'bottom'
    align?: 'left' | 'center' | 'right'
    icon?: string
    iconClass?: string
    selectedLabelClass?: string
    chevronClass?: string
    clearable?: boolean
  }>(),
  {
    placeholder: 'Seleccionar...',
    disabled: false,
    size: 'md',
    placement: 'auto',
    align: 'left',
    clearable: false
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', val: unknown): void
  (e: 'change', val: unknown): void
}>()

const isOpen = ref(false)
const containerRef = ref<HTMLElement | null>(null)
const openUpward = ref(false)
const dropdownStyle = ref<Record<string, string>>({})

function updateDropdownPosition() {
  if (!containerRef.value || typeof window === 'undefined') return
  const rect = containerRef.value.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom
  const spaceAbove = rect.top

  if (props.placement === 'top') {
    openUpward.value = true
  } else if (props.placement === 'bottom') {
    openUpward.value = false
  } else {
    openUpward.value = spaceBelow < 240 && spaceAbove > spaceBelow
  }

  const minWidth = Math.max(rect.width, 208)
  const maxWidth = Math.min(minWidth, window.innerWidth - 16)
  let left = rect.left
  if (props.align === 'right') {
    left = rect.right - maxWidth
  } else if (props.align === 'center') {
    left = rect.left + (rect.width - maxWidth) / 2
  }
  left = Math.max(8, Math.min(left, window.innerWidth - maxWidth - 8))

  if (openUpward.value) {
    const maxHeight = Math.min(224, Math.max(120, spaceAbove - 16))
    dropdownStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      bottom: `${window.innerHeight - rect.top + 6}px`,
      width: `${maxWidth}px`,
      maxHeight: `${maxHeight}px`
    }
  } else {
    const maxHeight = Math.min(224, Math.max(120, spaceBelow - 16))
    dropdownStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      top: `${rect.bottom + 6}px`,
      width: `${maxWidth}px`,
      maxHeight: `${maxHeight}px`
    }
  }
}

function handleViewportChange() {
  if (isOpen.value) {
    updateDropdownPosition()
  }
}

watch(isOpen, (open) => {
  if (typeof window === 'undefined') return
  if (open) {
    updateDropdownPosition()
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)
  } else {
    window.removeEventListener('resize', handleViewportChange)
    window.removeEventListener('scroll', handleViewportChange, true)
  }
})

onBeforeUnmount(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('resize', handleViewportChange)
  window.removeEventListener('scroll', handleViewportChange, true)
})

function toggleOpen() {
  if (props.disabled) return
  if (!isOpen.value) {
    updateDropdownPosition()
    isOpen.value = true
  } else {
    isOpen.value = false
  }
}

const selectedOption = computed(() => {
  if (props.modelValue === null || props.modelValue === undefined || props.modelValue === '') return null
  return props.options.find(o => {
    if (o.value === props.modelValue) return true
    if (
      typeof o.value === 'object' && o.value !== null && 'id' in o.value &&
      typeof props.modelValue === 'object' && props.modelValue !== null && 'id' in props.modelValue
    ) {
      return (o.value as { id: unknown }).id === (props.modelValue as { id: unknown }).id
    }
    return false
  }) || null
})

const selectedLabel = computed(() => {
  return selectedOption.value ? (selectedOption.value.label || '') : ''
})

function selectOption(val: unknown) {
  if (props.disabled) return
  emit('update:modelValue', val)
  emit('change', val)
  isOpen.value = false
}

function isSelected(val: unknown) {
  if (
    typeof val === 'object' && val !== null && 'id' in val &&
    typeof props.modelValue === 'object' && props.modelValue !== null && 'id' in props.modelValue
  ) {
    return (val as { id: unknown }).id === (props.modelValue as { id: unknown }).id
  }
  return val === props.modelValue
}
</script>

<template>
  <div ref="containerRef" class="relative w-full">
    <!-- Botón del Selector -->
    <button 
      type="button"
      :disabled="disabled"
      @click="toggleOpen" 
      :class="[
        'w-full border transition-all flex items-center justify-between text-left focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10 shadow-soft-sm relative',
        size === 'sm' ? 'px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs' : 'pl-3.5 sm:pl-4 pr-3.5 sm:pr-4 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm',
        bgClass || 'bg-surface',
        disabled 
          ? 'opacity-50 cursor-not-allowed border-brand-primary/10' 
          : (isOpen ? 'border-brand-primary ring-2 ring-brand-primary/10 cursor-pointer' : 'border-brand-primary/20 hover:border-brand-primary/50 cursor-pointer'),
        buttonClass
      ]"
    >
      <div class="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 mr-1">
        <Icon 
          v-if="icon" 
          :name="icon" 
          :class="['shrink-0', size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4', iconClass || 'text-brand-primary']" 
        />
        <span 
          v-if="selectedLabel" 
          :class="[
            'flex-1 min-w-0 font-bold leading-tight truncate whitespace-nowrap',
            selectedLabelClass || 'text-brand-secondary'
          ]"
        >
          {{ selectedLabel }}
        </span>
        <span 
          v-else 
          class="flex-1 min-w-0 font-medium text-brand-primary/50 leading-tight truncate whitespace-nowrap"
        >
          {{ placeholder }}
        </span>
      </div>
      
      <div class="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <button
          v-if="clearable && modelValue && modelValue !== 'all' && !disabled"
          type="button"
          @click.stop="selectOption('all')"
          class="w-4 h-4 rounded-full bg-white/20 hover:bg-white/40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="Restablecer"
          aria-label="Restablecer opción"
        >
          <Icon name="lucide:x" class="w-2.5 h-2.5" />
        </button>
        <Icon 
          name="lucide:chevron-down" 
          :class="[
            'transition-transform duration-300 pointer-events-none shrink-0',
            size === 'sm' ? 'w-3 h-3 sm:w-3.5 sm:h-3.5' : 'w-4 h-4',
            chevronClass || 'text-brand-primary',
            { 'rotate-180': isOpen }
          ]" 
        />
      </div>
    </button>

    <!-- Menú Desplegable Popover (Teleportado a body para no cortarse dentro de modales) -->
    <Teleport to="body">
      <div v-if="isOpen && !disabled" @click="isOpen = false" class="fixed inset-0 z-[10000]"></div>
      <Transition 
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="transform scale-95 opacity-0"
        enter-to-class="transform scale-100 opacity-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="transform scale-100 opacity-100"
        leave-to-class="transform scale-95 opacity-0"
      >
        <div 
          v-if="isOpen && !disabled" 
          :style="dropdownStyle"
          :class="[
            'z-[10001] bg-white border border-brand-primary/20 rounded-xl shadow-2xl overflow-y-auto custom-scrollbar overflow-x-hidden py-1',
            openUpward ? 'origin-bottom' : 'origin-top'
          ]"
        >
          <div v-if="options.length === 0" class="px-3.5 py-2.5 text-xs text-brand-primary/60 italic font-medium">
            No hay opciones disponibles
          </div>
          
          <button 
            v-for="(opt, idx) in options" 
            :key="idx"
            type="button"
            :disabled="opt.disabled"
            @click="!opt.disabled && selectOption(opt.value)"
            :class="[
              'w-full text-left px-3.5 py-2 text-xs font-bold transition-colors flex items-center justify-between gap-2 border-b border-brand-primary/5 last:border-b-0',
              opt.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer',
              isSelected(opt.value) 
                ? 'bg-brand-primary text-white' 
                : 'text-brand-secondary bg-white hover:bg-brand-cream/60 hover:text-brand-primary'
            ]"
          >
            <div class="flex-1 min-w-0">
              <div class="break-words leading-snug">{{ opt.label }}</div>
              <div 
                v-if="opt.sublabel" 
                class="text-[10px] font-medium break-words leading-tight mt-0.5"
                :class="isSelected(opt.value) ? 'text-white/80' : 'text-brand-primary/70'"
              >
                {{ opt.sublabel }}
              </div>
            </div>
            
            <Icon 
              v-if="isSelected(opt.value)" 
              name="lucide:check" 
              class="w-3.5 h-3.5 shrink-0 text-white" 
            />
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 5px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #4A5D23;
  border-radius: 10px;
}
</style>

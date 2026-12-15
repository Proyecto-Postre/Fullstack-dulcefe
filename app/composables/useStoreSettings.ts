import { useState } from 'nuxt/app'
import {
  DEFAULT_STORE_SETTINGS,
  mergeStoreSettings,
  toPublicStoreSettings,
  type PublicStoreSettings
} from '~/types/settings'

let inFlightPromise: Promise<PublicStoreSettings> | null = null

export function useStoreSettings() {
  const settings = useState<PublicStoreSettings>('publicStoreSettings', () =>
    toPublicStoreSettings(DEFAULT_STORE_SETTINGS)
  )
  const isLoaded = useState<boolean>('publicStoreSettingsLoaded', () => false)
  const isLoading = useState<boolean>('publicStoreSettingsLoading', () => false)

  async function loadSettings(force: boolean = false): Promise<PublicStoreSettings> {
    if (isLoaded.value && !force) {
      return settings.value
    }
    if (inFlightPromise && !force) {
      return inFlightPromise
    }

    isLoading.value = true
    inFlightPromise = (async () => {
      try {
        const res = await $fetch<{ success: boolean; data: PublicStoreSettings }>('/api/settings')
        if (res?.success && res.data) {
          const merged = mergeStoreSettings({
            store: res.data.store,
            delivery: res.data.delivery,
            payments: res.data.payments,
            commerce: {
              ...DEFAULT_STORE_SETTINGS.commerce,
              ...(res.data.commerce || {})
            },
            operations: {
              ...DEFAULT_STORE_SETTINGS.operations,
              loyalty_enabled: res.data.loyalty?.loyalty_enabled ?? DEFAULT_STORE_SETTINGS.operations.loyalty_enabled,
              loyalty_points_per_sol:
                res.data.loyalty?.loyalty_points_per_sol ?? DEFAULT_STORE_SETTINGS.operations.loyalty_points_per_sol
            }
          })
          settings.value = toPublicStoreSettings(merged)
        }
        isLoaded.value = true
      } catch {
        // Conserva valores por defecto si no responde el servidor
      } finally {
        isLoading.value = false
        inFlightPromise = null
      }
      return settings.value
    })()

    return inFlightPromise
  }

  async function refreshSettings(): Promise<PublicStoreSettings> {
    return loadSettings(true)
  }

  return {
    settings,
    isLoaded,
    isLoading,
    loadSettings,
    refreshSettings
  }
}

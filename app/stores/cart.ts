import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { CartItem, AddToCartInput } from '~/types/cart'

export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>([])
  const isDrawerOpen = ref<boolean>(false)
  const isSyncing = ref<boolean>(false)

  const cartTotal = computed<number>(() => {
    return items.value.reduce((total, item) => total + (Number(item.price) * item.quantity), 0)
  })

  const cartItemCount = computed<number>(() => {
    return items.value.reduce((count, item) => count + item.quantity, 0)
  })

  function toggleDrawer(): void {
    isDrawerOpen.value = !isDrawerOpen.value
  }

  function openDrawer(): void {
    isDrawerOpen.value = true
  }

  function closeDrawer(): void {
    isDrawerOpen.value = false
  }

  function addToCart(product: AddToCartInput, quantity: number = 1): boolean {
    if (!product) return false
    if (product.is_available === false || product.is_visible === false || Number(product.price) <= 0) {
      return false
    }
    const pId = String(product.id)
    const existingItem = items.value.find(item => String(item.product_id) === pId)
    
    if (existingItem) {
      existingItem.quantity += quantity
    } else {
      const generatedId = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : String(Date.now() + Math.random())

      items.value.push({
        id: generatedId,
        product_id: product.id,
        name: product.name,
        price: Number(product.price) || 0,
        image_url: product.image_url || '',
        quantity: Math.max(1, quantity)
      })
    }
    isDrawerOpen.value = true
    return true
  }

  function reconcileWithCatalog(
    catalogProducts: Array<{
      id: number | string
      name: string
      price: number | null
      image_url?: string | null
      is_available?: boolean | null
      is_visible?: boolean | null
    }>
  ): {
    removed: Array<{ product_id: string | number; name: string; reason: 'paused' | 'hidden' | 'removed' }>
    priceUpdated: string[]
  } {
    const byId = new Map(catalogProducts.map((p) => [String(p.id), p]))
    const removed: Array<{ product_id: string | number; name: string; reason: 'paused' | 'hidden' | 'removed' }> = []
    const priceUpdated: string[] = []
    const kept: CartItem[] = []

    for (const item of items.value) {
      const live = byId.get(String(item.product_id))
      if (!live || live.price === null || Number(live.price) <= 0) {
        removed.push({ product_id: item.product_id, name: item.name, reason: 'removed' })
        continue
      }
      if (live.is_visible === false) {
        removed.push({ product_id: item.product_id, name: live.name || item.name, reason: 'hidden' })
        continue
      }
      if (live.is_available === false) {
        removed.push({ product_id: item.product_id, name: live.name || item.name, reason: 'paused' })
        continue
      }

      const livePrice = Number(live.price)
      if (Number(item.price) !== livePrice) {
        priceUpdated.push(live.name || item.name)
      }

      kept.push({
        ...item,
        name: live.name || item.name,
        price: livePrice,
        image_url: live.image_url || item.image_url || ''
      })
    }

    items.value = kept
    return { removed, priceUpdated }
  }

  function removeFromCart(productId: string | number): void {
    const pId = String(productId)
    items.value = items.value.filter(item => String(item.product_id) !== pId)
  }

  function updateQuantity(productId: string | number, quantity: number): void {
    const pId = String(productId)
    if (quantity <= 0) {
      removeFromCart(pId)
      return
    }
    const item = items.value.find(item => String(item.product_id) === pId)
    if (item) {
      item.quantity = quantity
    }
  }

  function clearCart(): void {
    items.value = []
  }

  return {
    items,
    isDrawerOpen,
    isSyncing,
    cartTotal,
    cartItemCount,
    toggleDrawer,
    openDrawer,
    closeDrawer,
    addToCart,
    reconcileWithCatalog,
    removeFromCart,
    updateQuantity,
    clearCart
  }
}, {
  persist: true
})

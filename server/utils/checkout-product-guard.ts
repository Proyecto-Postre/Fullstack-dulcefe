export interface CheckoutDbProduct {
  id: number
  name: string
  price: number | null
  is_available?: boolean | null
  is_visible?: boolean | null
}

export interface ValidatedCheckoutProduct {
  id: number
  name: string
  price: number
}

export interface CheckoutProductValidationError {
  code: 'PRODUCT_NOT_FOUND' | 'PRODUCT_UNAVAILABLE'
  message: string
}

export type CheckoutProductValidationResult =
  | { ok: true; productMap: Map<number, ValidatedCheckoutProduct> }
  | { ok: false; error: CheckoutProductValidationError }

/**
 * Valida que todos los productos solicitados en checkout existan, tengan precio válido,
 * sean visibles al público (is_visible !== false) y estén disponibles (is_available !== false).
 */
export function validateCheckoutProducts(
  dbProducts: CheckoutDbProduct[] | null | undefined,
  requestedProductIds: number[]
): CheckoutProductValidationResult {
  if (!dbProducts || dbProducts.length === 0) {
    return {
      ok: false,
      error: {
        code: 'PRODUCT_NOT_FOUND',
        message: 'Uno o más productos no fueron encontrados.'
      }
    }
  }

  const rawById = new Map<number, CheckoutDbProduct>()
  for (const p of dbProducts) {
    rawById.set(Number(p.id), p)
  }

  const productMap = new Map<number, ValidatedCheckoutProduct>()

  for (const requestedId of requestedProductIds) {
    const p = rawById.get(Number(requestedId))
    if (!p) {
      return {
        ok: false,
        error: {
          code: 'PRODUCT_NOT_FOUND',
          message: `El producto #${requestedId} no fue encontrado en el catálogo.`
        }
      }
    }

    if (p.price === null || Number(p.price) <= 0) {
      return {
        ok: false,
        error: {
          code: 'PRODUCT_UNAVAILABLE',
          message: `El producto "${p.name}" no tiene un precio válido asignado.`
        }
      }
    }

    if (p.is_visible === false) {
      return {
        ok: false,
        error: {
          code: 'PRODUCT_UNAVAILABLE',
          message: `El producto "${p.name}" ya no se encuentra visible en el catálogo.`
        }
      }
    }

    if (p.is_available === false) {
      return {
        ok: false,
        error: {
          code: 'PRODUCT_UNAVAILABLE',
          message: `El producto "${p.name}" no está disponible por el momento.`
        }
      }
    }

    productMap.set(p.id, { id: p.id, name: p.name, price: Number(p.price) })
  }

  return { ok: true, productMap }
}

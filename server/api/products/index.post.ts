import { getOrCreateRequestId } from '../../utils/request-id'
import { CatalogService } from '../../services/catalog.service'

export default defineEventHandler(async (event) => {
  const requestId = getOrCreateRequestId(event)

  const body = await readBody(event)
  const { name, price, stock, image_url, description, is_featured, category_id, shelf_life, portions, parent_product_id, variant_label, is_available, is_visible } = body || {}

  if (!name || price === undefined || price === null) {
    throw createError({
      statusCode: 400,
      statusMessage: 'El nombre y el precio del producto son obligatorios.'
    })
  }

  const data = await CatalogService.createProduct(
    event,
    { name, price, stock, image_url, description, is_featured, category_id, shelf_life, portions, parent_product_id, variant_label, is_available, is_visible },
    requestId
  )

  return {
    success: true,
    message: 'Producto creado exitosamente en el catálogo de Dulce Fe',
    data: [data]
  }
})

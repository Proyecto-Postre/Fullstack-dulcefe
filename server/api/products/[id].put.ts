import { getOrCreateRequestId } from '../../utils/request-id'
import { CatalogService } from '../../services/catalog.service'

export default defineEventHandler(async (event) => {
  const requestId = getOrCreateRequestId(event)
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Falta el ID del producto en la URL para poder actualizarlo.'
    })
  }

  const body = await readBody(event)
  const { name, price, image_url, description, is_featured, category_id, shelf_life, portions, parent_product_id, variant_label, is_available, is_visible, utilities_cost, labor_minutes, labor_rate_per_minute } = body || {}

  const data = await CatalogService.updateProduct(
    event,
    Number(id),
    { name, price, image_url, description, is_featured, category_id, shelf_life, portions, parent_product_id, variant_label, is_available, is_visible, utilities_cost, labor_minutes, labor_rate_per_minute },
    requestId
  )

  return {
    success: true,
    message: 'Producto actualizado correctamente en Dulce Fe',
    data: [data]
  }
})

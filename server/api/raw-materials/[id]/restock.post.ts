import { getOrCreateRequestId } from '../../../utils/request-id'
import { InventoryService } from '../../../services/inventory.service'

export default defineEventHandler(async (event) => {
  const requestId = getOrCreateRequestId(event)
  const id = getRouterParam(event, 'id')

  if (!id || isNaN(Number(id))) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID de materia prima inválido.'
    })
  }

  const body = await readBody(event)
  const { quantity_added, purchase_price, purchase_quantity, reason } = body || {}

  const result = await InventoryService.restockMaterial(
    event,
    Number(id),
    { quantity_added, purchase_price, purchase_quantity, reason },
    requestId
  )

  return {
    success: true,
    message: 'Compra registrada correctamente en almacén',
    data: result.material,
    balance: {
      stock_before: result.stock_before,
      quantity_delta: result.quantity_delta,
      stock_after: result.stock_after
    }
  }
})

import { defineEventHandler, readBody } from 'h3'
import { getOrCreateRequestId } from '../../../utils/request-id'
import { validateRequestOrigin } from '../../../utils/http-origin'
import { SettingsService } from '../../../services/settings.service'

export default defineEventHandler(async (event) => {
  const requestId = getOrCreateRequestId(event)
  validateRequestOrigin(event, requestId)
  const body = await readBody(event)
  const updated = await SettingsService.updateSettings(event, body, requestId)

  return {
    success: true,
    message: 'Configuración guardada correctamente.',
    data: updated
  }
})

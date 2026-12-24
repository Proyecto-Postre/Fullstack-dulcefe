import { defineEventHandler, readBody, createError } from 'h3'
import { requireAdmin } from '../../../utils/require-admin'
import { getAdminSupabaseClient } from '../../../utils/server-supabase'
import { getOrCreateRequestId } from '../../../utils/request-id'
import { validateRequestOrigin } from '../../../utils/http-origin'

const SAFE_LOGIN_PATH_REGEX = /^login\/[a-zA-Z0-9._-]+$/

export default defineEventHandler(async (event) => {
  const requestId = getOrCreateRequestId(event)
  validateRequestOrigin(event, requestId)
  await requireAdmin(event)

  const body = await readBody<{ path?: string }>(event)
  const filePath = String(body?.path || '').trim()

  if (!SAFE_LOGIN_PATH_REGEX.test(filePath) || filePath.includes('..')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'INVALID_STORAGE_PATH',
      data: {
        error: {
          code: 'INVALID_STORAGE_PATH',
          message: 'Ruta de imagen inválida. Solo se pueden eliminar archivos dentro de login/.'
        }
      }
    })
  }

  const supabase = await getAdminSupabaseClient(event)
  const { error } = await supabase.storage
    .from('product_images')
    .remove([filePath])

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: 'STORAGE_DELETE_ERROR',
      data: {
        error: {
          code: 'STORAGE_DELETE_ERROR',
          message: `No se pudo eliminar la imagen: ${error.message}`
        }
      }
    })
  }

  return {
    success: true,
    path: filePath
  }
})

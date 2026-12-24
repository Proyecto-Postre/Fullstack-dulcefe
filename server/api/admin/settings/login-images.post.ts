import { defineEventHandler, readMultipartFormData, createError } from 'h3'
import { randomUUID } from 'node:crypto'
import { requireAdmin } from '../../../utils/require-admin'
import { getAdminSupabaseClient } from '../../../utils/server-supabase'
import { validateImageBuffer } from '../../../utils/image-validator'
import { getOrCreateRequestId } from '../../../utils/request-id'
import { validateRequestOrigin } from '../../../utils/http-origin'

export default defineEventHandler(async (event) => {
  const requestId = getOrCreateRequestId(event)
  validateRequestOrigin(event, requestId)
  await requireAdmin(event)

  const formData = await readMultipartFormData(event)
  if (!formData || formData.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'MISSING_FILE',
      data: {
        error: {
          code: 'MISSING_FILE',
          message: 'No se envió ningún archivo de imagen.'
        }
      }
    })
  }

  const file = formData.find((item) => item.name === 'file' && item.filename)
  if (!file || !file.data) {
    throw createError({
      statusCode: 400,
      statusMessage: 'INVALID_FILE',
      data: {
        error: {
          code: 'INVALID_FILE',
          message: 'El campo file no contiene datos válidos.'
        }
      }
    })
  }

  const validation = validateImageBuffer(file.data, file.data.length)
  if (!validation.valid || !validation.extension || !validation.mimeType) {
    throw createError({
      statusCode: 400,
      statusMessage: 'INVALID_IMAGE',
      data: {
        error: validation.error || {
          code: 'INVALID_IMAGE',
          message: 'El archivo enviado no es una imagen válida o supera el tamaño permitido.'
        }
      }
    })
  }

  const fileName = `${randomUUID()}.${validation.extension}`
  const filePath = `login/${fileName}`

  const supabase = await getAdminSupabaseClient(event)
  const { error: uploadError } = await supabase.storage
    .from('product_images')
    .upload(filePath, file.data, {
      contentType: validation.mimeType,
      cacheControl: '31536000',
      upsert: false
    })

  if (uploadError) {
    throw createError({
      statusCode: 500,
      statusMessage: 'STORAGE_UPLOAD_ERROR',
      data: {
        error: {
          code: 'STORAGE_UPLOAD_ERROR',
          message: `Error al subir la imagen de login: ${uploadError.message}`
        }
      }
    })
  }

  const { data: urlData } = supabase.storage
    .from('product_images')
    .getPublicUrl(filePath)

  return {
    success: true,
    name: fileName,
    path: filePath,
    url: urlData.publicUrl
  }
})

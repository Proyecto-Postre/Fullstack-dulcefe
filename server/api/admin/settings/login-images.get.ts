import { defineEventHandler, createError } from 'h3'
import { requireAdmin } from '../../../utils/require-admin'
import { getAdminSupabaseClient } from '../../../utils/server-supabase'

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif)$/i

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const supabase = await getAdminSupabaseClient(event)
  const { data, error } = await supabase.storage
    .from('product_images')
    .list('login', {
      limit: 50,
      sortBy: { column: 'updated_at', order: 'desc' }
    })

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: 'STORAGE_LIST_ERROR',
      data: {
        error: {
          code: 'STORAGE_LIST_ERROR',
          message: `No se pudieron listar las imágenes de login: ${error.message}`
        }
      }
    })
  }

  const items = (data || [])
    .filter((file) => Boolean(file.name) && IMAGE_EXT_REGEX.test(file.name))
    .map((file) => {
      const path = `login/${file.name}`
      const { data: urlData } = supabase.storage.from('product_images').getPublicUrl(path)
      return {
        name: file.name,
        path,
        url: urlData.publicUrl,
        updated_at: file.updated_at || file.created_at || null
      }
    })

  return {
    success: true,
    data: items
  }
})

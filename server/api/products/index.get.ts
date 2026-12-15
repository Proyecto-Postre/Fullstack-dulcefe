import { serverSupabaseClient } from '#supabase/server'
import type { Database } from '~/types/database.types'
import { SettingsService } from '../../services/settings.service'
import { BatchRecipeService } from '../../services/batch-recipe.service'

export default defineEventHandler(async (event) => {
  const supabase = await serverSupabaseClient<Database>(event)

  const { data: products, error } = await supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Error al obtener el catálogo: ' + error.message
    })
  }

  let finalProducts = products || []

  // Modo estricto: marcar como no disponibles los productos sin insumos suficientes en almacén
  try {
    const settings = await SettingsService.getFullSettingsServer(event)
    if (settings.commerce.auto_disable_without_materials && finalProducts.length > 0) {
      const capacity = await BatchRecipeService.computeCatalogCapacityInternal(event)
      finalProducts = finalProducts.map((p) => {
        const cap = capacity.data[p.id]
        if (cap && cap.status === 'out_of_materials') {
          return { ...p, is_available: false }
        }
        return p
      })
    }
  } catch {
    // Si falla el cálculo de capacidad, se devuelve el catálogo sin modificar
  }

  return {
    success: true,
    count: finalProducts.length,
    data: finalProducts
  }
})

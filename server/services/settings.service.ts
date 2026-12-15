import type { H3Event } from 'h3'
import { createError } from 'h3'
import { getAdminSupabaseClient } from '../utils/server-supabase'
import { requireAdmin } from '../utils/require-admin'
import { StoreSettingsUpdateSchema } from '../utils/schemas/settings'
import {
  DEFAULT_STORE_SETTINGS,
  mergeStoreSettings,
  toPublicStoreSettings,
  type PublicStoreSettings,
  type StoreSettings
} from '../../app/types/settings'
import type { Json } from '../../app/types/database.types'

function isMissingSettingsTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  const code = String(error.code || '')
  const msg = String(error.message || '').toLowerCase()
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  )
}

export class SettingsService {
  /**
   * Lee la configuración completa junto con el indicador de si la tabla ya existe en la BD conectada.
   */
  static async getFullSettingsWithStatus(event: H3Event): Promise<{ settings: StoreSettings; migrationPending: boolean }> {
    try {
      const supabase = await getAdminSupabaseClient(event)
      const { data, error } = await supabase
        .from('store_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle()

      if (error) {
        return {
          settings: mergeStoreSettings(DEFAULT_STORE_SETTINGS as unknown as Record<string, unknown>),
          migrationPending: isMissingSettingsTableError(error)
        }
      }

      if (!data) {
        return {
          settings: mergeStoreSettings(DEFAULT_STORE_SETTINGS as unknown as Record<string, unknown>),
          migrationPending: false
        }
      }

      return {
        settings: mergeStoreSettings({
          store: data.store,
          delivery: data.delivery,
          payments: data.payments,
          commerce: data.commerce,
          operations: data.operations,
          updated_at: data.updated_at
        }),
        migrationPending: false
      }
    } catch {
      return {
        settings: mergeStoreSettings(DEFAULT_STORE_SETTINGS as unknown as Record<string, unknown>),
        migrationPending: true
      }
    }
  }

  /**
   * Lee la configuración completa del sistema desde public.store_settings (id = 1).
   * Si la fila o tabla aún no existe en el entorno actual, retorna DEFAULT_STORE_SETTINGS sin interrumpir la operación.
   */
  static async getFullSettingsServer(event: H3Event): Promise<StoreSettings> {
    const { settings } = await this.getFullSettingsWithStatus(event)
    return settings
  }

  /**
   * Retorna la configuración completa verificando rol de administrador.
   */
  static async getAdminSettings(event: H3Event): Promise<{ settings: StoreSettings; migrationPending: boolean }> {
    await requireAdmin(event)
    return this.getFullSettingsWithStatus(event)
  }

  /**
   * Retorna únicamente la proyección pública segura (sin correos internos ni márgenes de escandallo).
   */
  static async getPublicSettings(event: H3Event): Promise<PublicStoreSettings> {
    const full = await this.getFullSettingsServer(event)
    return toPublicStoreSettings(full)
  }

  /**
   * Valida y guarda la configuración global registrando evento en audit_events.
   */
  static async updateSettings(
    event: H3Event,
    payload: unknown,
    requestId: string
  ): Promise<StoreSettings> {
    const adminUser = await requireAdmin(event)
    const parsed = StoreSettingsUpdateSchema.safeParse(payload)

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]
      throw createError({
        statusCode: 422,
        statusMessage: 'VALIDATION_ERROR',
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: firstIssue?.message || 'Datos de configuración inválidos.',
            details: parsed.error.issues,
            request_id: requestId
          }
        }
      })
    }

    const dto = parsed.data
    const supabase = await getAdminSupabaseClient(event)
    const actorId = adminUser?.profile?.id || null

    const nowIso = new Date().toISOString()

    const { data, error } = await supabase
      .from('store_settings')
      .upsert(
        {
          id: 1,
          store: dto.store as unknown as Json,
          delivery: dto.delivery as unknown as Json,
          payments: dto.payments as unknown as Json,
          commerce: dto.commerce as unknown as Json,
          operations: dto.operations as unknown as Json,
          updated_at: nowIso,
          updated_by: actorId
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single()

    if (error || !data) {
      if (isMissingSettingsTableError(error)) {
        throw createError({
          statusCode: 503,
          statusMessage: 'MIGRATION_PENDING',
          data: {
            error: {
              code: 'MIGRATION_PENDING',
              message:
                'La tabla store_settings aún no existe en la base de datos conectada. Haz PR hacia dev para que GitHub Actions aplique la migración 20261215130000_create_store_settings.sql.',
              request_id: requestId
            }
          }
        })
      }

      throw createError({
        statusCode: 500,
        statusMessage: 'INTERNAL_ERROR',
        data: {
          error: {
            code: 'INTERNAL_ERROR',
            message: `No se pudo guardar la configuración: ${error?.message || 'Error desconocido'}`,
            request_id: requestId
          }
        }
      })
    }

    // Registro de auditoría no bloqueante
    try {
      await supabase.from('audit_events').insert({
        action: 'settings.update',
        actor_id: actorId,
        entity: 'store_settings',
        entity_id: '1',
        request_id: requestId,
        result: 'ok'
      })
    } catch {
      // No interrumpir respuesta si la bitácora falla
    }

    return mergeStoreSettings({
      store: data.store,
      delivery: data.delivery,
      payments: data.payments,
      commerce: data.commerce,
      operations: data.operations,
      updated_at: data.updated_at
    })
  }
}

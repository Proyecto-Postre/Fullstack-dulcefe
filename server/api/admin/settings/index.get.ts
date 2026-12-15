import { defineEventHandler } from 'h3'
import { SettingsService } from '../../../services/settings.service'

export default defineEventHandler(async (event) => {
  const { settings, migrationPending } = await SettingsService.getAdminSettings(event)
  return {
    success: true,
    migrationPending,
    data: settings
  }
})

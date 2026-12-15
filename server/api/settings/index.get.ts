import { defineEventHandler } from 'h3'
import { SettingsService } from '../../services/settings.service'

export default defineEventHandler(async (event) => {
  const settings = await SettingsService.getPublicSettings(event)
  return {
    success: true,
    data: settings
  }
})

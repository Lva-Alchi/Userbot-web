import { z } from 'zod'
import { CHANNELS, ROLES, BOT_STATUSES } from './types'

export const createBotSchema = z.object({
  name: z.string().min(1).max(120),
  channel: z.enum(CHANNELS),
  phoneNumber: z.string().regex(/^\+?[0-9]{8,15}$/).optional(),
  telegramToken: z.string().min(30).max(100).optional(),
  features: z.record(z.string(), z.unknown()).default({})
})

export const updateBotSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  phoneNumber: z.string().regex(/^\+?[0-9]{8,15}$/).optional(),
  telegramToken: z.string().min(30).max(100).optional(),
  features: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional()
})

export const updateRoleSchema = z.object({
  role: z.enum(ROLES)
})

export const botStatusSchema = z.enum(BOT_STATUSES)

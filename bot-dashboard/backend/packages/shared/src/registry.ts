import { z } from 'zod'
import { EVENTS, type Channel, type FeatureDef } from './types'

const autoReplySchema = z.object({
  enabled: z.boolean().default(false),
  keywords: z.array(z.string()).default([]),
  response: z.string().default(''),
  delayMs: z.number().int().min(0).max(60000).default(0)
})

const commandSchema = z.object({
  enabled: z.boolean().default(false),
  prefix: z.string().default('/'),
  commands: z.array(z.object({ name: z.string(), reply: z.string() })).default([])
})

const forwardSchema = z.object({
  enabled: z.boolean().default(false),
  targetChatId: z.string().optional()
})

const features: FeatureDef[] = [
  {
    key: 'autoReply',
    channel: 'WHATSAPP',
    label: 'Auto Reply',
    description: 'Reply to keyword matches automatically',
    configSchema: autoReplySchema,
    defaults: autoReplySchema.parse({})
  },
  {
    key: 'commands',
    channel: 'TELEGRAM',
    label: 'Commands',
    description: 'Slash commands with fixed replies',
    configSchema: commandSchema,
    defaults: commandSchema.parse({})
  },
  {
    key: 'forward',
    channel: 'TELEGRAM',
    label: 'Forwarding',
    description: 'Forward messages to a target chat',
    configSchema: forwardSchema,
    defaults: forwardSchema.parse({})
  }
]

const byKey = new Map(features.map((f) => [f.key, f]))
const byChannel = new Map<Channel, FeatureDef[]>()

for (const f of features) {
  const list = byChannel.get(f.channel) ?? []
  list.push(f)
  byChannel.set(f.channel, list)
}

export function getFeatures(channel?: Channel): FeatureDef[] {
  return channel ? byChannel.get(channel) ?? [] : features
}

export function getFeature(key: string): FeatureDef | undefined {
  return byKey.get(key)
}

export function validateFeatureConfig(key: string, data: unknown): { success: true; data: Record<string, unknown> } | { success: false; error: string } {
  const feature = byKey.get(key)
  if (!feature) return { success: false, error: `Unknown feature: ${key}` }
  const result = feature.configSchema.safeParse(data)
  if (!result.success) {
    return { success: false, error: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }
  }
  return { success: true, data: result.data as Record<string, unknown> }
}

export function featureAllowedOnChannel(key: string, channel: Channel): boolean {
  const f = byKey.get(key)
  return !!f && f.channel === channel
}

export { EVENTS }

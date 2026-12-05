import { asc, eq, like } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { decryptSecret } from '@/lib/key-crypto'

export const DEFAULT_FISH_VOICE_ID = '85c8638781a241f4bb3a866721e8507f'
const keyPrefix = 'fish_audio:key:'
const voiceSettingKey = 'fish_audio:voice_id'

export type FishAudioKey = { id: string; name: string; priority: number; apiKey: string }

export async function getFishAudioKeys(): Promise<FishAudioKey[]> {
  const rows = await db.select().from(settings).where(like(settings.key, `${keyPrefix}%`)).orderBy(asc(settings.key))
  return rows.flatMap((row) => {
    const match = row.key.match(/^fish_audio:key:(\d{4}):([a-f0-9-]+)$/i)
    if (!match) return []
    try {
      const value = JSON.parse(row.value) as { name?: unknown; ciphertext?: unknown }
      if (typeof value.name !== 'string' || typeof value.ciphertext !== 'string') return []
      return [{ id: row.key, name: value.name, priority: Number(match[1]), apiKey: decryptSecret(value.ciphertext) }]
    } catch {
      return []
    }
  })
}

export async function getFishAudioVoiceId(): Promise<string> {
  const [setting] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, voiceSettingKey)).limit(1)
  return setting?.value && /^[a-f0-9]{32}$/i.test(setting.value) ? setting.value : DEFAULT_FISH_VOICE_ID
}

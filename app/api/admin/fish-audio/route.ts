import { randomUUID } from 'node:crypto'
import { asc, eq, like } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { isAdmin } from '@/lib/admin-auth'
import { decryptSecret, encryptSecret } from '@/lib/key-crypto'
import { DEFAULT_FISH_VOICE_ID } from '@/lib/fish-audio'

const keyPrefix = 'fish_audio:key:'
const voiceSettingKey = 'fish_audio:voice_id'
const voiceIdPattern = /^[a-f0-9]{32}$/i

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const [rows, voiceSetting] = await Promise.all([
    db.select().from(settings).where(like(settings.key, `${keyPrefix}%`)).orderBy(asc(settings.key)),
    db.select({ value: settings.value }).from(settings).where(eq(settings.key, voiceSettingKey)).limit(1),
  ])
  const keys = rows.flatMap((row) => {
    const match = row.key.match(/^fish_audio:key:(\d{4}):([a-f0-9-]+)$/i)
    if (!match) return []
    try {
      const value = JSON.parse(row.value) as { name?: unknown; ciphertext?: unknown }
      if (typeof value.name !== 'string' || typeof value.ciphertext !== 'string') return []
      let ending = '••••'
      try { ending = `••••${decryptSecret(value.ciphertext).slice(-4)}` } catch { /* omite detalhes da credencial */ }
      return [{ id: row.key, name: value.name, ending, priority: Number(match[1]) }]
    } catch {
      return []
    }
  })
  const storedVoiceId = voiceSetting[0]?.value
  return NextResponse.json({ keys, voiceId: storedVoiceId && voiceIdPattern.test(storedVoiceId) ? storedVoiceId : DEFAULT_FISH_VOICE_ID })
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  let body: { name?: string; key?: string }
  try { body = await request.json() as { name?: string; key?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
  const apiKey = typeof body.key === 'string' ? body.key.trim() : ''
  if (!name || apiKey.length < 20 || apiKey.length > 1000) return NextResponse.json({ error: 'Informe um nome e uma chave Fish Audio válida.' }, { status: 400 })
  const existing = await db.select({ key: settings.key }).from(settings).where(like(settings.key, `${keyPrefix}%`))
  if (existing.length >= 10) return NextResponse.json({ error: 'O limite de 10 chaves Fish Audio foi atingido.' }, { status: 409 })
  const nextPriority = Math.max(-1, ...existing.map(({ key }) => Number(key.match(/^fish_audio:key:(\d{4}):/)?.[1] ?? -1))) + 1
  const id = `${keyPrefix}${String(nextPriority).padStart(4, '0')}:${randomUUID()}`
  const value = JSON.stringify({ name, ciphertext: encryptSecret(apiKey) })
  await db.insert(settings).values({ key: id, value })
  return NextResponse.json({ ok: true }, { status: 201 })
}

export async function PUT(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  let body: { voiceId?: string }
  try { body = await request.json() as { voiceId?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  const voiceId = typeof body.voiceId === 'string' ? body.voiceId.trim() : ''
  if (!voiceIdPattern.test(voiceId)) return NextResponse.json({ error: 'Informe um ID de voz Fish Audio válido com 32 caracteres hexadecimais.' }, { status: 400 })
  await db.insert(settings).values({ key: voiceSettingKey, value: voiceId }).onConflictDoUpdate({ target: settings.key, set: { value: voiceId } })
  return NextResponse.json({ ok: true, voiceId })
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  let body: { id?: string }
  try { body = await request.json() as { id?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  if (typeof body.id !== 'string' || !/^fish_audio:key:\d{4}:[a-f0-9-]{36}$/i.test(body.id)) return NextResponse.json({ error: 'Identificador de chave inválido.' }, { status: 400 })
  await db.delete(settings).where(eq(settings.key, body.id))
  return NextResponse.json({ ok: true })
}

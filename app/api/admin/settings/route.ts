import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { isAdmin } from '@/lib/admin-auth'

const defaultModel = 'openrouter/auto'
const allowedModel = /^[a-zA-Z0-9._:/-]{2,120}$/

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const [setting] = await db.select().from(settings).where(eq(settings.key, 'model')).limit(1)
  return NextResponse.json({ model: setting?.value ?? defaultModel })
}

export async function PUT(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  let body: { model?: string }
  try { body = await request.json() as { model?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  const model = typeof body.model === 'string' ? body.model.trim() : ''
  if (!allowedModel.test(model)) return NextResponse.json({ error: 'Use um identificador de modelo válido, como openrouter/auto.' }, { status: 400 })
  await db.insert(settings).values({ key: 'model', value: model }).onConflictDoUpdate({ target: settings.key, set: { value: model } })
  return NextResponse.json({ ok: true, model })
}

import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { routerKeys } from '@/lib/db/schema'
import { isAdmin } from '@/lib/admin-auth'
import { decryptSecret, encryptSecret } from '@/lib/key-crypto'

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const rows = await db.select().from(routerKeys).orderBy(asc(routerKeys.priority), asc(routerKeys.createdAt))
  return NextResponse.json({ keys: rows.map((row) => {
    let ending = '••••'
    try { ending = `••••${decryptSecret(row.ciphertext).slice(-4)}` } catch { /* omite detalhes da credencial */ }
    return { id: row.id, name: row.name, ending, enabled: row.enabled, priority: row.priority }
  }) })
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  let body: { name?: string; key?: string }
  try { body = await request.json() as { name?: string; key?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
  const key = typeof body.key === 'string' ? body.key.trim() : ''
  if (!name || key.length < 20 || key.length > 500) return NextResponse.json({ error: 'Informe um nome e uma chave OpenRouter válida.' }, { status: 400 })
  const existing = await db.select({ priority: routerKeys.priority }).from(routerKeys)
  await db.insert(routerKeys).values({ id: randomUUID(), name, ciphertext: encryptSecret(key), priority: existing.length })
  return NextResponse.json({ ok: true }, { status: 201 })
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  let body: { id?: string }
  try { body = await request.json() as { id?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  if (!body.id || body.id.length > 100) return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  await db.delete(routerKeys).where(eq(routerKeys.id, body.id))
  return NextResponse.json({ ok: true })
}

import { NextResponse } from 'next/server'
import { and, desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { memories } from '@/lib/db/schema'

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  const data = await db.select({ id: memories.id, content: memories.content, createdAt: memories.createdAt })
    .from(memories).where(eq(memories.userId, session.user.id)).orderBy(desc(memories.createdAt)).limit(100)
  return NextResponse.json({ memories: data })
}

export async function DELETE(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  let body: { id?: string }
  try { body = await request.json() as { id?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  if (body.id) {
    if (body.id.length > 128) return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
    await db.delete(memories).where(and(eq(memories.id, body.id), eq(memories.userId, session.user.id)))
  } else {
    await db.delete(memories).where(eq(memories.userId, session.user.id))
  }
  return NextResponse.json({ ok: true })
}

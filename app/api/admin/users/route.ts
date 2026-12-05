import { NextResponse } from 'next/server'
import { desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { conversations, memories, messages, user, verification } from '@/lib/db/schema'
import { isAdmin } from '@/lib/admin-auth'

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const rows = await db.select({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt, conversationCount: sql<number>`count(distinct ${conversations.id})` })
    .from(user).leftJoin(conversations, eq(conversations.userId, user.id)).groupBy(user.id).orderBy(desc(user.createdAt)).limit(500)
  return NextResponse.json({ users: rows })
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  let body: { userId?: string }
  try { body = await request.json() as { userId?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  const userId = body.userId
  if (!userId || userId.length > 128) return NextResponse.json({ error: 'Usuário inválido.' }, { status: 400 })
  const [account] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1)
  if (!account) return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 })
  await db.transaction(async (tx) => {
    await tx.delete(messages).where(eq(messages.userId, userId))
    await tx.delete(conversations).where(eq(conversations.userId, userId))
    await tx.delete(memories).where(eq(memories.userId, userId))
    await tx.delete(verification).where(eq(verification.identifier, account.email))
    await tx.delete(user).where(eq(user.id, userId))
  })
  return NextResponse.json({ ok: true })
}

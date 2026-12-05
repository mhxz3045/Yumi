import { NextResponse } from 'next/server'
import { and, asc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { conversations, messages } from '@/lib/db/schema'

type Context = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  const { id } = await params
  const [conversation] = await db.select().from(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, session.user.id))).limit(1)
  if (!conversation) return NextResponse.json({ error: 'Conversa não encontrada.' }, { status: 404 })
  const data = await db.select({ id: messages.id, role: messages.role, content: messages.content }).from(messages)
    .where(and(eq(messages.conversationId, id), eq(messages.userId, session.user.id))).orderBy(asc(messages.createdAt)).limit(100)
  return NextResponse.json({ conversation, messages: data })
}

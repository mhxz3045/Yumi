import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { conversations } from '@/lib/db/schema'

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  const data = await db.select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt })
    .from(conversations).where(eq(conversations.userId, session.user.id)).orderBy(desc(conversations.updatedAt)).limit(50)
  return NextResponse.json({ conversations: data })
}

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  const [conversation] = await db.insert(conversations).values({ id: randomUUID(), userId: session.user.id, title: 'Nova conversa' }).returning()
  return NextResponse.json({ conversation }, { status: 201 })
}

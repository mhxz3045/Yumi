import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { desc, eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { conversations, messages } from '@/lib/db/schema'
import { YumiChat } from '@/components/yumi-chat'

export default async function HomePage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/entrar')
  const conversationRows = await db.select().from(conversations).where(eq(conversations.userId, session.user.id)).orderBy(desc(conversations.updatedAt)).limit(40)
  const latest = conversationRows[0]
  const initialMessages = latest
    ? await db.select({ id: messages.id, role: messages.role, content: messages.content }).from(messages).where(eq(messages.conversationId, latest.id)).orderBy(messages.createdAt).limit(60)
    : []
  return <YumiChat user={{ id: session.user.id, name: session.user.name, email: session.user.email }} initialConversations={conversationRows} initialConversationId={latest?.id ?? null} initialMessages={initialMessages} />
}

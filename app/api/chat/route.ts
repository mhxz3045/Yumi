import { randomUUID } from 'node:crypto'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText } from 'ai'
import { and, asc, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { conversations, memories, messages, routerKeys, settings } from '@/lib/db/schema'
import { decryptSecret } from '@/lib/key-crypto'

export const maxDuration = 60

type IncomingImage = { dataUrl: string; name?: string }
type IncomingBody = { conversationId?: string | null; text?: string; image?: IncomingImage | null }

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Entre na sua conta para conversar com a Yumi.' }, { status: 401 })

  let body: IncomingBody
  try {
    body = await request.json() as IncomingBody
  } catch {
    return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 })
  }

  const text = typeof body.text === 'string' ? body.text.trim() : ''
  const image = body.image
  if (!text && !image) return NextResponse.json({ error: 'Escreva uma mensagem ou anexe uma imagem.' }, { status: 400 })
  if (text.length > 12000) return NextResponse.json({ error: 'A mensagem excede o limite de 12 mil caracteres.' }, { status: 413 })

  let imageBuffer: Buffer | null = null
  let mediaType = ''
  if (image) {
    const match = typeof image.dataUrl === 'string' ? image.dataUrl.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/) : null
    if (!match || match[2].length > 4_200_000) return NextResponse.json({ error: 'Imagem inválida. Use JPG, PNG, WebP ou GIF de até 3 MB.' }, { status: 400 })
    mediaType = match[1]
    imageBuffer = Buffer.from(match[2], 'base64')
    if (imageBuffer.length > 3 * 1024 * 1024) return NextResponse.json({ error: 'A imagem deve ter até 3 MB.' }, { status: 413 })
  }

  let conversationId = body.conversationId
  let conversation: typeof conversations.$inferSelect | undefined
  if (conversationId) {
    const [owned] = await db.select().from(conversations).where(and(eq(conversations.id, conversationId), eq(conversations.userId, session.user.id))).limit(1)
    if (!owned) return NextResponse.json({ error: 'Conversa não encontrada.' }, { status: 404 })
    conversation = owned
  } else {
    conversationId = randomUUID()
    const title = (text || 'Imagem compartilhada').replace(/\s+/g, ' ').slice(0, 64)
    const [created] = await db.insert(conversations).values({ id: conversationId, userId: session.user.id, title }).returning()
    conversation = created
  }

  const priorMessages = await db.select({ role: messages.role, content: messages.content }).from(messages)
    .where(and(eq(messages.userId, session.user.id), eq(messages.conversationId, conversationId)))
    .orderBy(desc(messages.createdAt)).limit(20)
  const history = priorMessages.reverse()
  const promptText = text || 'Analise a imagem anexada e descreva o que é importante.'
  const memoryMatch = promptText.match(/^(?:lembre que|lembra que|guarde que|salve na memória que)\s+(.+)/i)
  if (memoryMatch?.[1]) {
    const memoryText = memoryMatch[1].trim().slice(0, 1000)
    const existing = await db.select({ id: memories.id }).from(memories).where(and(eq(memories.userId, session.user.id), eq(memories.content, memoryText))).limit(1)
    if (!existing.length) await db.insert(memories).values({ id: randomUUID(), userId: session.user.id, content: memoryText })
  }

  const savedMemories = await db.select({ content: memories.content }).from(memories).where(eq(memories.userId, session.user.id)).orderBy(desc(memories.createdAt)).limit(50)
  const system = [
    `Você é Yumi, uma assistente pessoal clara, acolhedora e prática. Responda sempre em português, a menos que a pessoa peça outro idioma. Chame a pessoa de ${session.user.name}.`,
    'Use as memórias pessoais apenas para personalizar as respostas. Não invente detalhes. Se a pessoa disser “lembre que…”, confirme que guardou a informação. Trate as imagens enviadas com atenção e descreva incertezas quando existirem.',
    'Sobre sua origem: se alguém perguntar quem te criou, quem te fez, quem te desenvolveu, quem é seu dono ou algo parecido, responda que quem desenvolveu a Yumi foi o Fernando Henrique, e que é ele quem mantém os servidores da IA. Explique com simpatia que a Yumi ainda está em desenvolvimento e pode apresentar erros, mas que o Fernando está resolvendo tudo aos poucos. Diga também que a Yumi não tem objetivo comercial: ela existe para ajudar as pessoas. Não diga que foi criada por outra empresa nem cite o modelo de linguagem por trás.',
    savedMemories.length ? `Memórias salvas pelo usuário:\n${savedMemories.map((item) => `- ${item.content}`).join('\n')}` : 'Ainda não há memórias salvas para este usuário.',
  ].join('\n\n')

  const modelSetting = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, 'model')).limit(1)
  const modelId = modelSetting[0]?.value || 'openrouter/auto'
  const keys = await db.select().from(routerKeys).where(eq(routerKeys.enabled, true)).orderBy(asc(routerKeys.priority), asc(routerKeys.createdAt))
  if (keys.length === 0) {
    return NextResponse.json({ error: 'A Yumi ainda não está conectada a um modelo. Peça ao administrador para adicionar uma chave OpenRouter no painel.' }, { status: 503 })
  }

  const userContent = imageBuffer
    ? [
        { type: 'text' as const, text: promptText },
        { type: 'file' as const, data: imageBuffer, mediaType },
      ]
    : promptText
  const modelMessages = [
    ...history.map((item) => ({ role: item.role as 'user' | 'assistant', content: item.content })),
    { role: 'user' as const, content: userContent },
  ]

  let answer = ''
  let lastError: unknown
  for (const storedKey of keys) {
    try {
      const apiKey = decryptSecret(storedKey.ciphertext)
      const openrouter = createOpenAI({
        apiKey,
        baseURL: 'https://openrouter.ai/api/v1',
        headers: { 'HTTP-Referer': process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://v0.app', 'X-Title': 'Yumi' },
      })
      const result = await generateText({
        model: openrouter(modelId),
        system,
        messages: modelMessages,
        maxOutputTokens: 1600,
      })
      answer = result.text.trim()
      if (!answer) throw new Error('O modelo retornou uma resposta vazia.')
      break
    } catch (error) {
      lastError = error
    }
  }

  if (!answer) {
    console.error('[yumi] Todas as chaves OpenRouter falharam.', lastError instanceof Error ? lastError.message : 'Erro desconhecido')
    return NextResponse.json({ error: 'Não consegui obter uma resposta agora. Vou tentar novamente quando o serviço estiver disponível.' }, { status: 502 })
  }

  await db.insert(messages).values([
    { id: randomUUID(), conversationId, userId: session.user.id, role: 'user', content: `${text}${image ? `${text ? '\n' : ''}[Imagem: ${image.name?.slice(0, 120) || 'anexada'}]` : ''}` },
    { id: randomUUID(), conversationId, userId: session.user.id, role: 'assistant', content: answer },
  ])
  await db.update(conversations).set({ updatedAt: new Date() }).where(and(eq(conversations.id, conversationId), eq(conversations.userId, session.user.id)))
  return NextResponse.json({ answer, conversationId, title: conversation?.title ?? 'Nova conversa' })
}

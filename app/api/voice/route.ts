import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { getFishAudioKeys, getFishAudioVoiceId } from '@/lib/fish-audio'

export const maxDuration = 60

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Entre na sua conta para ouvir a Yumi.' }, { status: 401 })

  let body: { text?: string }
  try { body = await request.json() as { text?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text || text.length > 6000) return NextResponse.json({ error: 'A resposta deve conter entre 1 e 6.000 caracteres.' }, { status: 400 })

  const [keys, voiceId] = await Promise.all([getFishAudioKeys(), getFishAudioVoiceId()])
  if (!keys.length) return NextResponse.json({ error: 'Adicione uma chave Fish Audio no painel admin para ouvir as respostas.' }, { status: 503 })

  let lastStatus = 0
  for (const storedKey of keys) {
    try {
      const response = await fetch('https://api.fish.audio/v1/tts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${storedKey.apiKey}`,
          'Content-Type': 'application/json',
          model: 's3-pro',
        },
        body: JSON.stringify({ text, reference_id: voiceId, format: 'mp3', mp3_bitrate: 128 }),
        signal: AbortSignal.timeout(45_000),
        cache: 'no-store',
      })
      lastStatus = response.status
      if (!response.ok) continue
      const audio = await response.arrayBuffer()
      if (!audio.byteLength || audio.byteLength > 12 * 1024 * 1024) return NextResponse.json({ error: 'O Fish Audio retornou um áudio inválido.' }, { status: 502 })
      return new Response(audio, {
        headers: {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    } catch {
      lastStatus = 0
    }
  }

  const status = lastStatus === 429 ? 429 : 502
  return NextResponse.json({ error: status === 429 ? 'O limite de uso do Fish Audio foi atingido. Tente novamente em instantes.' : 'Não consegui gerar a voz. Confira as chaves e o ID da voz Fish Audio no painel.' }, { status })
}

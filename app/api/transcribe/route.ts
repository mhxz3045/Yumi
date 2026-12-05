import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { getFishAudioKeys } from '@/lib/fish-audio'

export const maxDuration = 60
const maxAudioBytes = 12 * 1024 * 1024
const allowedAudioTypes = new Set(['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/flac', 'audio/aac', 'audio/x-m4a'])

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Entre na sua conta para conversar com a Yumi.' }, { status: 401 })

  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'Não foi possível ler o áudio enviado.' }, { status: 400 }) }
  const audio = form.get('audio')
  if (!(audio instanceof File) || audio.size === 0) return NextResponse.json({ error: 'Grave uma mensagem de voz antes de enviar.' }, { status: 400 })
  if (audio.size > maxAudioBytes) return NextResponse.json({ error: 'O áudio deve ter no máximo 12 MB.' }, { status: 413 })
  const mediaType = audio.type.split(';')[0].toLowerCase()
  if (!allowedAudioTypes.has(mediaType)) return NextResponse.json({ error: 'Formato de áudio não compatível. Grave novamente no navegador.' }, { status: 415 })

  const keys = await getFishAudioKeys()
  if (!keys.length) return NextResponse.json({ error: 'Adicione uma chave Fish Audio no painel admin para ativar a transcrição por voz.' }, { status: 503 })

  let lastStatus = 0
  for (const storedKey of keys) {
    try {
      const payload = new FormData()
      payload.append('audio', audio, audio.name || `fala.${mediaType.split('/')[1] || 'webm'}`)
      payload.append('ignore_timestamps', 'true')
      const response = await fetch('https://api.fish.audio/v1/asr', {
        method: 'POST',
        headers: { Authorization: `Bearer ${storedKey.apiKey}`, model: 'transcribe-2-pro' },
        body: payload,
        signal: AbortSignal.timeout(45_000),
        cache: 'no-store',
      })
      lastStatus = response.status
      if (!response.ok) continue
      const result = await response.json() as { text?: unknown }
      const text = typeof result.text === 'string' ? result.text.trim().slice(0, 12000) : ''
      if (!text) return NextResponse.json({ error: 'Não consegui identificar palavras no áudio. Tente falar novamente.' }, { status: 422 })
      return NextResponse.json({ text })
    } catch {
      lastStatus = 0
    }
  }

  const status = lastStatus === 429 ? 429 : 502
  return NextResponse.json({ error: status === 429 ? 'O limite de uso do Fish Audio foi atingido. Tente novamente em instantes.' : 'Não consegui transcrever o áudio pelo Fish Audio. Confira as chaves cadastradas no painel.' }, { status })
}

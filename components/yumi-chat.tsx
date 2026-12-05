'use client'

import { ChangeEvent, FormEvent, KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Brain, Camera, ChevronDown, Menu, MessageSquarePlus, Mic, MicOff, Paperclip, Send, Sparkles, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type Conversation = { id: string; title: string; updatedAt: Date | string }
type ChatMessage = { id: string; role: string; content: string; imagePreview?: string }
type Props = { user: { id: string; name: string; email: string }; initialConversations: Conversation[]; initialConversationId: string | null; initialMessages: ChatMessage[] }
type ImageAttachment = { dataUrl: string; name: string; preview: string }
type SavedMemory = { id: string; content: string; createdAt: string }

const suggestions = ['Me ajude a organizar minha semana', 'Explique um assunto de um jeito simples', 'Revise este texto para mim', 'O que você consegue ler nesta imagem?']

export function YumiChat({ user, initialConversations, initialConversationId, initialMessages }: Props) {
  const router = useRouter()
  const [conversations, setConversations] = useState(initialConversations)
  const [conversationId, setConversationId] = useState(initialConversationId)
  const [messages, setMessages] = useState(initialMessages)
  const [text, setText] = useState('')
  const [image, setImage] = useState<ImageAttachment | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [voiceScreen, setVoiceScreen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [microphoneGranted, setMicrophoneGranted] = useState(false)
  const [microphoneDenied, setMicrophoneDenied] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [savedMemories, setSavedMemories] = useState<SavedMemory[]>([])
  const [memoryLoading, setMemoryLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordingStreamRef = useRef<MediaStream | null>(null)
  const recordingChunksRef = useRef<Blob[]>([])
  const recordingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const cancelRecordingRef = useRef(false)
  const lastAnswer = [...messages].reverse().find((item) => item.role === 'assistant')?.content ?? ''
  const voiceActivity = recording
    ? { state: 'listening', label: 'Ouvindo você' }
    : transcribing || (busy && voiceScreen)
      ? { state: 'thinking', label: 'Pensando na resposta' }
      : speakingMessageId
        ? { state: 'speaking', label: 'Falando com você' }
        : null

  useLayoutEffect(() => {
    const messageList = messagesRef.current
    if (messageList) messageList.scrollTop = messageList.scrollHeight
  }, [messages, busy])

  useEffect(() => () => {
    if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current)
    if (recorderRef.current) {
      recorderRef.current.ondataavailable = null
      recorderRef.current.onstop = null
      if (recorderRef.current.state !== 'inactive') recorderRef.current.stop()
    }
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop())
    audioRef.current?.pause()
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
  }, [])

  useEffect(() => {
    if (!voiceScreen) return
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') closeVoiceScreen() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceScreen])

  useEffect(() => {
    if (!voiceScreen) return
    let status: PermissionStatus | undefined
    const apply = (state: PermissionState) => { setMicrophoneGranted(state === 'granted'); setMicrophoneDenied(state === 'denied') }
    navigator.permissions?.query({ name: 'microphone' as PermissionName })
      .then((result) => { status = result; apply(result.state); result.onchange = () => apply(result.state) })
      .catch(() => {})
    return () => { if (status) status.onchange = null }
  }, [voiceScreen])

  async function requestMicrophone() {
    setError('')
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador ou endereço não permite usar o microfone. Abra o site por HTTPS em Chrome, Edge ou Safari.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())
      setMicrophoneGranted(true)
      setMicrophoneDenied(false)
    } catch (caught) {
      const blocked = caught instanceof DOMException && (caught.name === 'NotAllowedError' || caught.name === 'SecurityError')
      setMicrophoneGranted(false)
      setMicrophoneDenied(blocked)
      if (!blocked) setError('Não encontrei um microfone. Confira se ele está conectado e tente de novo.')
    }
  }

  function openVoiceScreen() {
    setError('')
    setSidebarOpen(false)
    setVoiceScreen(true)
  }

  function closeVoiceScreen() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      cancelRecordingRef.current = true
      recorderRef.current.stop()
    }
    stopAudio()
    setVoiceScreen(false)
  }

  async function startNewChat() {
    setConversationId(null)
    setMessages([])
    setImage(null)
    setText('')
    setSidebarOpen(false)
    textRef.current?.focus()
  }

  async function openConversation(id: string) {
    const response = await fetch(`/api/conversations/${id}`)
    if (!response.ok) return
    const data = await response.json()
    setConversationId(data.conversation.id)
    setMessages(data.messages)
    setSidebarOpen(false)
  }

  async function openMemories() {
    setMemoryOpen(true)
    setSidebarOpen(false)
    setMemoryLoading(true)
    const response = await fetch('/api/memories')
    const data = await response.json()
    setMemoryLoading(false)
    if (response.ok) setSavedMemories(data.memories)
  }

  async function forgetMemory(id?: string) {
    const response = await fetch('/api/memories', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(id ? { id } : {}),
    })
    if (!response.ok) return
    setSavedMemories((previous) => id ? previous.filter((memory) => memory.id !== id) : [])
  }

  function stopAudio() {
    audioRef.current?.pause()
    audioRef.current = null
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    audioUrlRef.current = null
    setSpeakingMessageId(null)
  }

  async function speakMessage(messageId: string, content: string) {
    if (speakingMessageId === messageId && audioRef.current) { stopAudio(); return }
    stopAudio()
    setSpeakingMessageId(messageId)
    setError('')
    try {
      const response = await fetch('/api/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content }),
      })
      if (!response.ok) {
        const data = await response.json() as { error?: string }
        throw new Error(data.error || 'Não foi possível gerar a voz agora.')
      }
      const audioUrl = URL.createObjectURL(await response.blob())
      const audio = new Audio(audioUrl)
      audioRef.current = audio
      audioUrlRef.current = audioUrl
      const finish = () => {
        if (audioRef.current === audio) {
          audioRef.current = null
          audioUrlRef.current = null
          setSpeakingMessageId(null)
        }
        URL.revokeObjectURL(audioUrl)
      }
      audio.onended = finish
      audio.onerror = finish
      await audio.play()
    } catch (caught) {
      stopAudio()
      setError(caught instanceof Error ? caught.message : 'Não foi possível reproduzir a resposta.')
    }
  }

  async function transcribeRecording(blob: Blob) {
    if (blob.size > 12 * 1024 * 1024) { setError('A gravação deve ter no máximo 12 MB.'); return }
    setTranscribing(true)
    setError('')
    try {
      const mediaType = blob.type.split(';')[0] || 'audio/webm'
      const extension = mediaType.includes('mp4') ? 'mp4' : mediaType.includes('ogg') ? 'ogg' : mediaType.includes('mpeg') ? 'mp3' : 'webm'
      const form = new FormData()
      form.append('audio', new File([blob], `fala.${extension}`, { type: mediaType }))
      const response = await fetch('/api/transcribe', { method: 'POST', body: form })
      const data = await response.json() as { text?: string; error?: string }
      if (!response.ok) throw new Error(data.error || 'Não foi possível transcrever o áudio.')
      const transcript = typeof data.text === 'string' ? data.text.trim() : ''
      if (!transcript) throw new Error('Não identifiquei palavras. Tente gravar novamente.')
      const combinedPrompt = [text.trim(), transcript].filter(Boolean).join('\n')
      setText(combinedPrompt)
      await sendMessage(undefined, combinedPrompt, true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível transcrever o áudio.')
    } finally {
      setTranscribing(false)
    }
  }

  async function toggleRecording() {
    if (recording) { recorderRef.current?.stop(); return }
    if (busy || transcribing) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Este navegador não oferece suporte à gravação de voz. Tente usar Chrome, Edge ou Safari.')
      return
    }
    setError('')
    cancelRecordingRef.current = false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      setMicrophoneGranted(true)
      setMicrophoneDenied(false)
      recordingStreamRef.current = stream
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recorderRef.current = recorder
      recordingChunksRef.current = []
      recorder.ondataavailable = (event) => { if (event.data.size) recordingChunksRef.current.push(event.data) }
      recorder.onstop = () => {
        if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current)
        recordingTimeoutRef.current = null
        recordingStreamRef.current?.getTracks().forEach((track) => track.stop())
        recordingStreamRef.current = null
        setRecording(false)
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        recordingChunksRef.current = []
        if (cancelRecordingRef.current) { cancelRecordingRef.current = false; return }
        void transcribeRecording(blob)
      }
      recorder.start()
      setRecording(true)
      recordingTimeoutRef.current = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop()
      }, 45_000)
    } catch (caught) {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop())
      recordingStreamRef.current = null
      setRecording(false)
      const permissionWasDenied = caught instanceof DOMException && (caught.name === 'NotAllowedError' || caught.name === 'SecurityError')
      setMicrophoneDenied(permissionWasDenied)
      if (permissionWasDenied) setMicrophoneGranted(false)
      else setError('Não foi possível acessar o microfone. Confira se ele está conectado e tente novamente.')
    }
  }

  async function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('Escolha um arquivo de imagem.'); return }
    if (file.size > 3 * 1024 * 1024) { setError('A imagem deve ter até 3 MB.'); return }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Falha ao ler imagem'))
      reader.onerror = () => reject(new Error('Falha ao ler imagem'))
      reader.readAsDataURL(file)
    })
    setImage({ dataUrl, name: file.name, preview: dataUrl })
    setError('')
    event.target.value = ''
  }

  async function sendMessage(event?: FormEvent<HTMLFormElement>, promptOverride?: string, forceVoice = false) {
    event?.preventDefault()
    const prompt = (promptOverride ?? text).trim()
    if ((!prompt && !image) || busy) return
    setBusy(true)
    setError('')
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: `${prompt}${image ? `${prompt ? '\n' : ''}[Imagem: ${image.name}]` : ''}`, imagePreview: image?.preview }
    setMessages((previous) => [...previous, userMessage])
    setText('')
    const attachment = image
    setImage(null)
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, text: prompt, image: attachment ? { dataUrl: attachment.dataUrl, name: attachment.name } : null }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível responder agora.')
      setConversationId(data.conversationId)
      const assistantMessageId = crypto.randomUUID()
      setMessages((previous) => [...previous, { id: assistantMessageId, role: 'assistant', content: data.answer }])
      setConversations((previous) => [{ id: data.conversationId, title: data.title, updatedAt: new Date().toISOString() }, ...previous.filter((item) => item.id !== data.conversationId)])
      if (forceVoice) await speakMessage(assistantMessageId, data.answer)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Ocorreu um erro. Tente novamente.')
      setMessages((previous) => previous.filter((item) => item.id !== userMessage.id))
      setText(prompt)
      setImage(attachment)
    } finally {
      setBusy(false)
      router.refresh()
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      void sendMessage()
    }
  }

  async function logout() {
    await authClient.signOut()
    router.push('/entrar')
    router.refresh()
  }

  return (
    <main className="yumi-shell">
      <aside className="yumi-sidebar" data-open={sidebarOpen} aria-label="Navegação e conversas">
        <div className="yumi-brand"><span className="yumi-mark">Y</span><span className="yumi-brand-name">Yumi</span><button className="yumi-icon-button" aria-label="Fechar navegação" onClick={() => setSidebarOpen(false)} style={{ marginLeft: 'auto' }}><X size={17} /></button></div>
        <button className="yumi-sidebar-action" onClick={startNewChat}><MessageSquarePlus size={17} /><span>Nova conversa</span></button>
        <button className="yumi-sidebar-action" onClick={() => void openMemories()}><Brain size={17} /><span>Memórias salvas</span></button>
        <details className="yumi-about">
          <summary><Sparkles size={16} /><span>Sobre a Yumi</span></summary>
          <div className="yumi-about-content">
            <strong>Uma IA top para o seu dia a dia.</strong>
            <p>A Yumi ajuda a organizar ideias, explicar assuntos, revisar textos e analisar imagens.</p>
            <p>Ela pode guardar preferências quando você pedir; suas memórias ficam sob seu controle.</p>
            <p>A Yumi não tem fins comerciais: ela existe para ajudar as pessoas.</p>
            <p className="yumi-about-credit">Desenvolvida por <strong>Fernando Henrique</strong>, que também mantém os servidores. A IA ainda está em desenvolvimento e pode apresentar erros.</p>
          </div>
        </details>
        <div className="yumi-history"><div className="yumi-history-label">Recentes</div>
          {conversations.length ? conversations.map((item) => <button key={item.id} className="yumi-history-item" data-active={item.id === conversationId} onClick={() => void openConversation(item.id)} title={item.title}><span aria-hidden="true">◦</span><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</span></button>) : <p style={{ padding: '0 10px', color: '#777', fontSize: 12 }}>Suas conversas aparecerão aqui.</p>}
        </div>
        <div className="yumi-user-row"><span className="yumi-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span style={{ minWidth: 0, flex: 1 }}><span style={{ display: 'block', color: '#eee', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.name}</span><span style={{ display: 'block', color: '#777', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis' }}>Memória pessoal ativa</span></span><button className="yumi-icon-button" onClick={() => void logout()} title="Sair" aria-label="Sair da conta"><ChevronDown size={16} /></button></div>
      </aside>
      <section className="yumi-main">
        <header className="yumi-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="yumi-icon-button" aria-label="Abrir navegação" onClick={() => setSidebarOpen(true)}><Menu size={19} /></button>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Yumi <span style={{ color: '#8f84a8', fontWeight: 400 }}>· Assistente pessoal</span></span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span className="yumi-status"><span className="yumi-status-dot" /> Pronta para ajudar</span>
            <button type="button" className="yumi-talk-button" onClick={openVoiceScreen}><Mic size={16} /><span>Falar com a YUMI</span></button>
          </div>
        </header>
        <div className="yumi-content">
          {messages.length === 0 ? <div className="yumi-welcome"><span className="yumi-welcome-mark"><Sparkles size={22} /></span><h1>Oi, {user.name.split(' ')[0]}.</h1><p>Sou a Yumi. Estou aqui para pensar com você, aprender suas preferências e ajudar no que precisar.</p><button type="button" className="yumi-talk-button" style={{ marginTop: 14 }} onClick={openVoiceScreen}><Mic size={16} /><span>Falar com a YUMI</span></button><div className="yumi-suggestions">{suggestions.map((suggestion) => <button className="yumi-suggestion" key={suggestion} onClick={() => setText(suggestion)}>{suggestion}</button>)}</div></div> : <div ref={messagesRef} className="yumi-messages" aria-live="polite">{messages.map((message) => <article className={`yumi-message ${message.role}`} key={message.id}>{message.role === 'assistant' && <span className="yumi-message-avatar"><Sparkles size={15} /></span>}<div className="yumi-message-body">{message.imagePreview && <img src={message.imagePreview} alt="Imagem enviada para a Yumi" style={{ display: 'block', maxWidth: 'min(280px, 100%)', maxHeight: 260, marginBottom: 8, borderRadius: 12, objectFit: 'contain' }} />}{message.content}</div>{message.role === 'assistant' && <button type="button" className="yumi-icon-button yumi-audio-button" aria-label={speakingMessageId === message.id ? 'Parar áudio da resposta' : 'Ouvir resposta da Yumi'} aria-pressed={speakingMessageId === message.id} title={speakingMessageId === message.id ? 'Parar áudio' : 'Ouvir resposta'} onClick={() => void speakMessage(message.id, message.content)}>{speakingMessageId === message.id ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>}{message.role === 'user' && <span className="yumi-avatar" style={{ width: 28, height: 28 }}>{user.name.slice(0, 1).toUpperCase()}</span>}</article>)}{busy && <div className="yumi-message"><span className="yumi-message-avatar"><Sparkles size={15} /></span><div className="yumi-typing" aria-label="Yumi está pensando"><span className="yumi-dot"/><span className="yumi-dot"/><span className="yumi-dot"/></div></div>}</div>}
          <div className="yumi-composer-wrap"><form className="yumi-composer" onSubmit={(event) => void sendMessage(event)}>
            {image && <div className="yumi-attachment-preview"><img src={image.preview} alt={`Prévia de ${image.name}`} /><span style={{ color: '#ccc', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12 }}>{image.name}</span><button type="button" className="yumi-icon-button" aria-label="Remover imagem" onClick={() => setImage(null)}><X size={15} /></button></div>}
            <textarea ref={textRef} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKeyDown} rows={1} placeholder="Pergunte qualquer coisa à Yumi…" aria-label="Mensagem para Yumi" />
            <div className="yumi-composer-tools"><button type="button" className="yumi-icon-button" aria-label="Enviar imagem da galeria" title="Anexar imagem" onClick={() => fileRef.current?.click()}><Paperclip size={18} /></button><button type="button" className="yumi-icon-button" aria-label="Tirar foto" title="Tirar foto" onClick={() => cameraRef.current?.click()}><Camera size={18} /></button><input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => void selectImage(event)} /><input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(event) => void selectImage(event)} /><span className="yumi-composer-hint">A Yumi pode cometer erros. Confira informações importantes.</span><span className="yumi-composer-spacer"/><button type="submit" className="yumi-send" aria-label="Enviar mensagem" disabled={busy || (!text.trim() && !image)}><Send size={17} /></button></div>
          </form>{!voiceScreen && error && <p role="alert" className="yumi-error">{error}</p>}<p className="yumi-footer-note">Diga “lembre que…” para a Yumi guardar algo para conversas futuras.</p></div>
        </div>
      </section>
      {voiceScreen && (
        <div className="yumi-voice-overlay" role="dialog" aria-modal="true" aria-label="Conversa por voz com a Yumi">
          <button type="button" className="yumi-icon-button yumi-voice-close" aria-label="Fechar conversa por voz" onClick={closeVoiceScreen}><X size={20} /></button>
          <h1>Fale com a Yumi</h1>
          <div className="yumi-voice-stage" role="status" aria-live="polite" aria-label={voiceActivity?.label ?? 'Pronta para ouvir'}>
            <span className="yumi-voice-orb" data-state={voiceActivity?.state ?? 'idle'} aria-hidden="true">
              <span className="yumi-voice-orb-core" />
              <span className="yumi-voice-orb-wave" />
              <span className="yumi-voice-orb-wave" />
            </span>
            <span className="yumi-voice-label">{voiceActivity?.label ?? 'Estou aqui para ouvir você'}</span>
          </div>
          {lastAnswer && !recording && <div className="yumi-voice-caption">{lastAnswer}</div>}
          {!microphoneGranted ? (
            <div className="yumi-mic-card" role="group" aria-label="Permissão do microfone">
              <span className="yumi-mic-card-icon"><Mic size={22} /></span>
              <strong>{microphoneDenied ? 'O microfone está bloqueado' : 'Permita o microfone para conversar'}</strong>
              {microphoneDenied ? (
                <>
                  <p>O navegador está bloqueando o microfone neste site. Para liberar:</p>
                  <ol>
                    <li>Toque no cadeado 🔒 (ou nos ajustes) ao lado do endereço do site.</li>
                    <li>Abra <b>Permissões</b> e escolha <b>Microfone → Permitir</b>.</li>
                    <li>Volte aqui e toque em “Já permiti”.</li>
                  </ol>
                  <div className="yumi-mic-actions">
                    <button type="button" className="yumi-voice-action" onClick={() => void requestMicrophone()}>Já permiti, tentar de novo</button>
                    <button type="button" className="yumi-mic-secondary" onClick={() => window.location.reload()}>Recarregar a página</button>
                  </div>
                </>
              ) : (
                <>
                  <p>A Yumi só usa o microfone enquanto você estiver falando com ela. Toque no botão e escolha <b>Permitir</b> na janelinha do navegador.</p>
                  <button type="button" className="yumi-voice-action" onClick={() => void requestMicrophone()}><Mic size={19} /><span>Permitir microfone</span></button>
                </>
              )}
            </div>
          ) : (
            <button type="button" className="yumi-voice-action" onClick={() => void toggleRecording()} disabled={busy || transcribing} aria-label={recording ? 'Parar gravação e enviar para Yumi' : 'Falar com a Yumi'} aria-pressed={recording}>
              {recording ? <MicOff size={19} /> : <Mic size={19} />}
              <span>{recording ? 'Parar e enviar' : busy || transcribing ? 'A Yumi está preparando a resposta…' : 'Toque para falar'}</span>
            </button>
          )}
          {error && <p className="yumi-voice-error" role="alert">{error}</p>}
          <p>Seu áudio só é enviado para transcrição quando você toca no botão. Pressione Esc para voltar ao chat.</p>
        </div>
      )}
      {memoryOpen && <div className="yumi-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMemoryOpen(false) }}><section className="yumi-memory-dialog" role="dialog" aria-modal="true" aria-labelledby="memory-title"><header className="yumi-memory-header"><div><h2 id="memory-title">Memórias da Yumi</h2><p>Você controla o que fica salvo para personalizar conversas futuras.</p></div><button className="yumi-icon-button" aria-label="Fechar memórias" onClick={() => setMemoryOpen(false)}><X size={18} /></button></header><div className="yumi-memory-list">{memoryLoading ? <p style={{ color: '#999' }}>Carregando memórias…</p> : savedMemories.length ? savedMemories.map((memory) => <article key={memory.id} className="yumi-memory-item"><p>{memory.content}</p><button className="yumi-icon-button" aria-label={`Esquecer memória: ${memory.content}`} title="Esquecer" onClick={() => void forgetMemory(memory.id)}><Trash2 size={16} /></button></article>) : <p style={{ color: '#999', fontSize: 14 }}>Ainda não há memórias salvas. Em uma conversa, diga “lembre que…” para guardar uma preferência ou detalhe.</p>}</div>{savedMemories.length > 0 && <button className="yumi-memory-clear" onClick={() => { if (window.confirm('Apagar todas as suas memórias salvas?')) void forgetMemory() }}>Apagar todas as memórias</button>}</section></div>}
    </main>
  )
}

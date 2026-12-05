'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, LockKeyhole, LogOut, Mic, ShieldCheck, Sparkles, Trash2, Users } from 'lucide-react'

type RouterKey = { id: string; name: string; ending: string; enabled: boolean; priority: number }
type FishAudioKey = { id: string; name: string; ending: string; priority: number }
type UserRecord = { id: string; name: string; email: string; createdAt: string; conversationCount: number }

export function AdminPanel() {
  const router = useRouter()
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'overview' | 'keys' | 'fish' | 'users'>('overview')
  const [keys, setKeys] = useState<RouterKey[]>([])
  const [fishKeys, setFishKeys] = useState<FishAudioKey[]>([])
  const [fishVoiceId, setFishVoiceId] = useState('')
  const [fishVoiceDraft, setFishVoiceDraft] = useState('')
  const [fishKeyName, setFishKeyName] = useState('')
  const [fishKeyValue, setFishKeyValue] = useState('')
  const [users, setUsers] = useState<UserRecord[]>([])
  const [model, setModel] = useState('openrouter/auto')
  const [keyName, setKeyName] = useState('')
  const [keyValue, setKeyValue] = useState('')
  const [notice, setNotice] = useState('')

  async function loadAdminData() {
    const options: RequestInit = { credentials: 'same-origin', cache: 'no-store' }
    const [keyResponse, settingsResponse, usersResponse, fishResponse] = await Promise.all([fetch('/api/admin/keys', options), fetch('/api/admin/settings', options), fetch('/api/admin/users', options), fetch('/api/admin/fish-audio', options)])
    if ([keyResponse, settingsResponse, usersResponse, fishResponse].some((response) => response.status === 401)) {
      setAuthenticated(false)
      setError('Sua sessão administrativa expirou ou não foi reconhecida. Entre novamente para continuar.')
      return
    }
    if (keyResponse.ok) setKeys((await keyResponse.json()).keys)
    if (settingsResponse.ok) setModel((await settingsResponse.json()).model)
    if (usersResponse.ok) setUsers((await usersResponse.json()).users)
    if (fishResponse.ok) {
      const data = await fishResponse.json() as { keys: FishAudioKey[]; voiceId: string }
      setFishKeys(data.keys)
      setFishVoiceId(data.voiceId)
      setFishVoiceDraft(data.voiceId)
    }
  }

  useEffect(() => {
    let active = true
    fetch('/api/admin/session').then((response) => response.json()).then((data) => {
      if (!active) return
      setAuthenticated(data.authenticated)
      if (data.authenticated) void loadAdminData()
    }).catch(() => { if (active) setAuthenticated(false) })
    return () => { active = false }
  }, [])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    const response = await fetch('/api/admin/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
    const data = await response.json()
    setBusy(false)
    if (!response.ok) { setError(data.error || 'Não foi possível entrar.'); return }
    setAuthenticated(true); setPassword(''); await loadAdminData()
  }

  async function logout() {
    await fetch('/api/admin/session', { method: 'DELETE' })
    setAuthenticated(false); setEmail(''); setPassword(''); router.refresh()
  }

  async function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice('')
    const response = await fetch('/api/admin/keys', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: keyName, key: keyValue }) })
    const data = await response.json()
    if (response.status === 401) {
      setAuthenticated(false)
      setError('Sua sessão administrativa expirou ou não foi reconhecida. Entre novamente para cadastrar a chave.')
      return
    }
    if (!response.ok) { setNotice(data.error || 'Não foi possível salvar.'); return }
    setKeyName(''); setKeyValue(''); setNotice('Chave salva com criptografia.'); await loadAdminData()
  }

  async function saveFishAudioKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice('')
    const response = await fetch('/api/admin/fish-audio', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: fishKeyName, key: fishKeyValue }) })
    const data = await response.json()
    if (response.status === 401) { setAuthenticated(false); setError('Sua sessão administrativa expirou. Entre novamente para cadastrar a chave.'); return }
    if (!response.ok) { setNotice(data.error || 'Não foi possível salvar a chave Fish Audio.'); return }
    setFishKeyName(''); setFishKeyValue(''); setNotice('Chave Fish Audio salva com criptografia.'); await loadAdminData()
  }

  async function removeFishAudioKey(item: FishAudioKey) {
    if (!window.confirm(`Remover a chave Fish Audio “${item.name}”?`)) return
    const response = await fetch('/api/admin/fish-audio', { method: 'DELETE', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id }) })
    const data = await response.json()
    if (response.status === 401) { setAuthenticated(false); setError('Sua sessão administrativa expirou. Entre novamente para remover a chave.'); return }
    if (!response.ok) { setNotice(data.error || 'Não foi possível remover a chave.'); return }
    setNotice('Chave Fish Audio removida.'); await loadAdminData()
  }

  async function saveFishVoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice('')
    const response = await fetch('/api/admin/fish-audio', { method: 'PUT', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ voiceId: fishVoiceDraft }) })
    const data = await response.json()
    if (response.status === 401) { setAuthenticated(false); setError('Sua sessão administrativa expirou. Entre novamente para alterar a voz.'); return }
    if (!response.ok) { setNotice(data.error || 'Não foi possível salvar a voz.'); return }
    setFishVoiceId(data.voiceId); setFishVoiceDraft(data.voiceId); setNotice('Voz feminina atualizada.')
  }

  async function removeKey(item: RouterKey) {
    if (!window.confirm(`Remover a chave “${item.name}”?`)) return
    const response = await fetch('/api/admin/keys', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id }) })
    if (response.ok) await loadAdminData()
  }

  async function removeUser(item: UserRecord) {
    if (!window.confirm(`Excluir a conta de ${item.name} (${item.email}) e apagar conversas e memórias? Esta ação não pode ser desfeita.`)) return
    const response = await fetch('/api/admin/users', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: item.id }) })
    const data = await response.json()
    if (!response.ok) { setNotice(data.error || 'Não foi possível excluir a conta.'); return }
    setUsers((previous) => previous.filter((user) => user.id !== item.id))
  }

  async function saveModel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice('')
    const response = await fetch('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model }) })
    const data = await response.json()
    setNotice(response.ok ? 'Modelo atualizado.' : data.error || 'Não foi possível atualizar.')
  }

  if (authenticated === null) return <main className="auth-page"><p style={{ color: '#aaa' }}>Verificando acesso administrativo…</p></main>
  if (!authenticated) return <main className="auth-page"><section className="auth-card"><div className="yumi-brand" style={{ padding: '4px 0 18px' }}><span className="yumi-mark">Y</span><span style={{ fontSize: 19, fontWeight: 650 }}>Yumi · Admin</span></div><div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#999', fontSize: 12 }}><LockKeyhole size={14} /> Área restrita</div><h1 style={{ margin: '18px 0 6px', fontSize: 26 }}>Acesso administrativo</h1><p style={{ margin: 0, color: '#999', fontSize: 14 }}>Entre com as credenciais administrativas configuradas para este projeto.</p><form onSubmit={(event) => void login(event)}><div className="auth-field"><label htmlFor="admin-email">E-mail</label><input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="auth-field"><label htmlFor="admin-password">Senha</label><input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>{error && <p role="alert" style={{ color: '#ddd', fontSize: 13 }}>{error}</p>}<button className="yumi-primary-button" disabled={busy}>{busy ? 'Verificando…' : 'Entrar no painel'}</button></form><p style={{ color: '#777', fontSize: 11, textAlign: 'center', margin: '18px 0 0' }}>Acesso protegido por sessão segura e temporária.</p></section></main>

  return <main className="admin-shell"><header className="admin-header"><div className="yumi-brand" style={{ padding: 0 }}><span className="yumi-mark">Y</span><span style={{ fontWeight: 650 }}>Yumi <span style={{ color: '#888', fontWeight: 400 }}>· Painel</span></span></div><button className="yumi-icon-button" onClick={() => void logout()} aria-label="Sair do painel" title="Sair"><LogOut size={18} /></button></header><div className="admin-layout"><nav className="admin-nav" aria-label="Seções administrativas"><button data-active={tab === 'overview'} onClick={() => setTab('overview')}><ShieldCheck size={15} style={{ display: 'inline', marginRight: 8 }} />Visão geral</button><button data-active={tab === 'keys'} onClick={() => setTab('keys')}><KeyRound size={15} style={{ display: 'inline', marginRight: 8 }} />Chaves OpenRouter</button><button data-active={tab === 'fish'} onClick={() => setTab('fish')}><Mic size={15} style={{ display: 'inline', marginRight: 8 }} />Fish Audio</button><button data-active={tab === 'users'} onClick={() => setTab('users')}><Users size={15} style={{ display: 'inline', marginRight: 8 }} />Usuários</button></nav><section className="admin-panel">
    {tab === 'overview' && <><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Sparkles size={20} /><div><h1 style={{ margin: 0, fontSize: 23, letterSpacing: '-.03em' }}>Yumi está sob seu controle</h1><p style={{ margin: '5px 0 0', color: '#999', fontSize: 13 }}>Gerencie modelos, credenciais e contas em um só lugar.</p></div></div><form onSubmit={(event) => void saveModel(event)} style={{ marginTop: 30, maxWidth: 560 }}><label htmlFor="model-id" style={{ display: 'block', marginBottom: 8, fontSize: 13, color: '#ccc' }}>ID do modelo OpenRouter</label><input id="model-id" className="admin-input" value={model} onChange={(event) => setModel(event.target.value)} placeholder="openrouter/auto" /><p style={{ color: '#888', fontSize: 12 }}>Use <code>openrouter/auto</code> ou um ID como <code>anthropic/claude-sonnet-4</code>.</p><button className="yumi-primary-button" style={{ width: 'auto', padding: '0 18px', marginTop: 8 }}>Salvar modelo</button></form><div style={{ display: 'flex', gap: 12, marginTop: 28 }}><div style={{ flex: 1, padding: 16, border: '1px solid #303030', borderRadius: 14 }}><strong style={{ fontSize: 22 }}>{users.length}</strong><p style={{ margin: '5px 0 0', color: '#999', fontSize: 12 }}>Contas cadastradas</p></div><div style={{ flex: 1, padding: 16, border: '1px solid #303030', borderRadius: 14 }}><strong style={{ fontSize: 22 }}>{keys.length}</strong><p style={{ margin: '5px 0 0', color: '#999', fontSize: 12 }}>Chaves para fallback</p></div></div>{notice && <p role="status" style={{ color: '#ccc', fontSize: 13 }}>{notice}</p>}</>}
    {tab === 'keys' && <><h1 style={{ margin: 0, fontSize: 23 }}>Chaves OpenRouter</h1><p style={{ color: '#999', fontSize: 13 }}>Se uma chave falhar, a Yumi tenta automaticamente a próxima. As chaves são criptografadas antes de serem gravadas.</p><form onSubmit={(event) => void saveKey(event)} style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr auto', gap: 9, margin: '22px 0 28px' }}><input className="admin-input" aria-label="Nome da chave" value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="Nome (ex.: principal)" required /><input className="admin-input" aria-label="Chave OpenRouter" type="password" value={keyValue} onChange={(event) => setKeyValue(event.target.value)} placeholder="sk-or-v1-…" autoComplete="new-password" required /><button className="yumi-primary-button" style={{ width: 'auto', padding: '0 16px', margin: 0 }}>Adicionar</button></form><div>{keys.length ? keys.map((item) => <div key={item.id} className="admin-table-row"><div><strong style={{ fontSize: 13 }}>{item.name}</strong><small style={{ display: 'block', color: '#888', fontSize: 11 }}>{item.ending} · prioridade {item.priority + 1}</small></div><span style={{ color: '#aaa', fontSize: 12 }}>{item.enabled ? 'Ativa · fallback habilitado' : 'Desativada'}</span><button className="yumi-icon-button" aria-label={`Remover ${item.name}`} onClick={() => void removeKey(item)}><Trash2 size={16} /></button></div>) : <p style={{ color: '#999', fontSize: 13 }}>Nenhuma chave cadastrada. Adicione uma para ativar as respostas da Yumi.</p>}</div>{notice && <p role="status" style={{ color: '#ccc', fontSize: 13 }}>{notice}</p>}</>}
    {tab === 'fish' && <><h1 style={{ margin: 0, fontSize: 23 }}>Fish Audio</h1><p style={{ color: '#999', fontSize: 13 }}>Cadastre até 10 chaves para fallback. As credenciais são criptografadas antes de serem gravadas e nunca voltam a ser exibidas.</p><form className="admin-key-form" onSubmit={(event) => void saveFishAudioKey(event)}><input className="admin-input" aria-label="Nome da chave Fish Audio" value={fishKeyName} onChange={(event) => setFishKeyName(event.target.value)} placeholder="Nome (ex.: principal)" required /><input className="admin-input" aria-label="Chave da API Fish Audio" type="password" value={fishKeyValue} onChange={(event) => setFishKeyValue(event.target.value)} placeholder="Chave Fish Audio" autoComplete="new-password" required /><button className="yumi-primary-button" style={{ width: 'auto', padding: '0 16px', margin: 0 }}>Adicionar</button></form><div style={{ marginBottom: 28 }}>{fishKeys.length ? fishKeys.map((item) => <div key={item.id} className="admin-table-row"><div><strong style={{ fontSize: 13 }}>{item.name}</strong><small style={{ display: 'block', color: '#888', fontSize: 11 }}>{item.ending} · prioridade {item.priority + 1}</small></div><span style={{ color: '#aaa', fontSize: 12 }}>Ativa · fallback habilitado</span><button className="yumi-icon-button" aria-label={`Remover chave Fish Audio ${item.name}`} onClick={() => void removeFishAudioKey(item)}><Trash2 size={16} /></button></div>) : <p style={{ color: '#999', fontSize: 13 }}>Nenhuma chave Fish Audio cadastrada. Adicione uma para ativar a conversa por voz.</p>}</div><form onSubmit={(event) => void saveFishVoice(event)} style={{ maxWidth: 620, paddingTop: 22, borderTop: '1px solid #303030' }}><label htmlFor="fish-voice-id" style={{ display: 'block', marginBottom: 8, fontSize: 13, color: '#ccc' }}>ID da voz feminina Fish Audio</label><input id="fish-voice-id" className="admin-input" value={fishVoiceDraft} onChange={(event) => setFishVoiceDraft(event.target.value)} placeholder="32 caracteres hexadecimais" required /><p style={{ color: '#999', fontSize: 12, lineHeight: 1.6 }}>Padrão: voz feminina brasileira. <a href="https://fish.audio/m/85c8638781a241f4bb3a866721e8507f/" target="_blank" rel="noreferrer" style={{ color: '#ddd', textDecoration: 'underline' }}>Abrir voz padrão no Fish Audio</a>. ID ativo: <code>{fishVoiceId}</code></p><button className="yumi-primary-button" style={{ width: 'auto', padding: '0 16px', marginTop: 8 }}>Salvar voz</button></form>{notice && <p role="status" style={{ color: '#ccc', fontSize: 13 }}>{notice}</p>}</>}
    {tab === 'users' && <><h1 style={{ margin: 0, fontSize: 23 }}>Usuários</h1><p style={{ color: '#999', fontSize: 13 }}>Contas, data de criação e conversas. Excluir uma conta também apaga seu histórico e suas memórias.</p><div style={{ marginTop: 20 }}>{users.length ? users.map((item) => <div key={item.id} className="admin-table-row"><div><strong style={{ fontSize: 13 }}>{item.name}</strong><small style={{ display: 'block', color: '#999', fontSize: 11 }}>{item.email}</small></div><small style={{ color: '#999', fontSize: 11 }}>{item.conversationCount} conversas · {new Date(item.createdAt).toLocaleDateString('pt-BR')}</small><button className="yumi-icon-button" aria-label={`Excluir conta de ${item.name}`} onClick={() => void removeUser(item)}><Trash2 size={16} /></button></div>) : <p style={{ color: '#999', fontSize: 13 }}>Ainda não há contas cadastradas.</p>}</div>{notice && <p role="status" style={{ color: '#ccc', fontSize: 13 }}>{notice}</p>}</>}
  </section></div></main>
}

'use client'

import { FormEvent, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, LockKeyhole, Sparkles } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type AuthFormProps = { mode: 'sign-in' | 'sign-up' }

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isSignup = mode === 'sign-up'

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    const result = isSignup
      ? await authClient.signUp.email({
          name: String(formData.get('name') || ''),
          email: String(formData.get('email') || ''),
          password: String(formData.get('password') || ''),
        })
      : await authClient.signIn.email({
          email: String(formData.get('email') || ''),
          password: String(formData.get('password') || ''),
        })
    setBusy(false)
    if (result.error) {
      setError(isSignup ? 'Não foi possível criar sua conta. Confira seus dados e use uma senha com pelo menos 8 caracteres. Se você já tem cadastro, entre pela opção “Entrar”.' : 'E-mail ou senha incorretos. Confira os dados ou crie uma conta nova.')
      return
    }
    router.push('/')
    router.refresh()
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link href="/" aria-label="Voltar" className="yumi-icon-button"><ArrowLeft size={18} /></Link>
        <div className="yumi-brand" style={{ padding: '18px 0 10px' }}>
          <span className="yumi-mark">Y</span>
          <span style={{ fontSize: 19, fontWeight: 650, letterSpacing: '-.04em' }}>Yumi</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#a0a0a0', fontSize: 12 }}><Sparkles size={14} /> Seu espaço inteligente</div>
        <h1 id="auth-title" style={{ margin: '25px 0 6px', fontSize: 27, letterSpacing: '-.04em' }}>{isSignup ? 'Crie sua conta' : 'Boas-vindas de volta'}</h1>
        <p style={{ margin: 0, color: '#999', fontSize: 14 }}>{isSignup ? 'A Yumi aprende com o que você decidir compartilhar.' : 'Entre para continuar suas conversas com a Yumi.'}</p>
        <form onSubmit={onSubmit}>
          {isSignup && <div className="auth-field"><label htmlFor="name">Seu nome</label><input id="name" name="name" autoComplete="name" required minLength={2} placeholder="Como podemos chamar você?" /></div>}
          <div className="auth-field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" autoComplete="email" required placeholder="voce@exemplo.com" /></div>
          <div className="auth-field"><label htmlFor="password">Senha</label><input id="password" name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={8} placeholder="Mínimo de 8 caracteres" /></div>
          {error && <p role="alert" style={{ color: '#d0d0d0', fontSize: 13, margin: '12px 0 0' }}>{error}</p>}
          <button className="yumi-primary-button" type="submit" disabled={busy}>{busy ? 'Aguarde…' : isSignup ? 'Criar conta' : 'Entrar'}</button>
        </form>
        <p style={{ margin: '20px 0 0', color: '#999', textAlign: 'center', fontSize: 13 }}>
          {isSignup ? 'Já tem uma conta? ' : 'Ainda não tem conta? '}
          <Link href={isSignup ? '/entrar' : '/cadastro'} style={{ color: '#f4f4f4', textDecoration: 'underline', textUnderlineOffset: 3 }}>{isSignup ? 'Entrar' : 'Criar conta'}</Link>
        </p>
        <p style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, margin: '24px 0 0', color: '#777', fontSize: 11 }}><LockKeyhole size={12} /> Suas conversas são privadas e protegidas.</p>
      </section>
    </main>
  )
}

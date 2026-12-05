import { NextResponse } from 'next/server'
import { createAdminSession, destroyAdminSession, equalSecret, isAdmin } from '@/lib/admin-auth'

export async function POST(request: Request) {
  const expectedEmail = process.env.YUMI_ADMIN_EMAIL
  const expectedPassword = process.env.YUMI_ADMIN_PASSWORD
  if (!expectedEmail || !expectedPassword) return NextResponse.json({ error: 'Credenciais administrativas ainda não foram configuradas.' }, { status: 503 })
  let body: { email?: string; password?: string }
  try { body = await request.json() as { email?: string; password?: string } } catch { return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 400 }) }
  const emailMatches = typeof body.email === 'string' && equalSecret(body.email.trim().toLowerCase(), expectedEmail.trim().toLowerCase())
  const passwordMatches = typeof body.password === 'string' && equalSecret(body.password, expectedPassword)
  if (!emailMatches || !passwordMatches) return NextResponse.json({ error: 'E-mail ou senha incorretos.' }, { status: 401 })
  await createAdminSession()
  return NextResponse.json({ ok: true })
}

export async function DELETE() {
  await destroyAdminSession()
  return NextResponse.json({ ok: true })
}

export async function GET() {
  return NextResponse.json({ authenticated: await isAdmin() })
}

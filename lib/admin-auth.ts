import { createHmac, createHash, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

const cookieName = 'yumi_admin_session'
const durationSeconds = 60 * 60 * 8

function signature(value: string) {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error('BETTER_AUTH_SECRET ausente')
  return createHmac('sha256', secret).update(value).digest('base64url')
}

export function equalSecret(left: string, right: string) {
  return timingSafeEqual(createHash('sha256').update(left).digest(), createHash('sha256').update(right).digest())
}

export async function createAdminSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + durationSeconds * 1000 })).toString('base64url')
  const jar = await cookies()
  jar.set(cookieName, `${payload}.${signature(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: durationSeconds,
  })
}

export async function destroyAdminSession() {
  const jar = await cookies()
  jar.delete(cookieName)
}

export async function isAdmin() {
  const token = (await cookies()).get(cookieName)?.value
  if (!token) return false
  const [payload, receivedSignature, extra] = token.split('.')
  if (!payload || !receivedSignature || extra) return false
  const expected = signature(payload)
  if (!equalSecret(receivedSignature, expected)) return false
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number }
    return typeof data.exp === 'number' && data.exp > Date.now()
  } catch {
    return false
  }
}

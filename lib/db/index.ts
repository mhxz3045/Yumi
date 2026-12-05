import fs from 'node:fs'
import path from 'node:path'
import { createClient, type Client } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import * as schema from './schema'

/**
 * Banco SQLite (libsql). Por padrão é um arquivo local:
 *  - fora da Vercel: ./data/yumi.db
 *  - na Vercel: /tmp/yumi.db (único lugar gravável; é temporário)
 * Se quiser dados permanentes na Vercel, defina TURSO_DATABASE_URL e TURSO_AUTH_TOKEN
 * (Turso é SQLite hospedado) — o código é o mesmo.
 * Também dá para escolher o arquivo com SQLITE_PATH.
 */
const defaultPath = process.env.VERCEL ? path.join('/tmp', 'yumi.db') : path.join(process.cwd(), 'data', 'yumi.db')
const filePath = process.env.SQLITE_PATH ? path.resolve(process.env.SQLITE_PATH) : defaultPath

const NOW_MS = "CAST(strftime('%s','now') AS INTEGER) * 1000"

const createTablesSql = `
CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL DEFAULT 0,
  "image" TEXT,
  "createdAt" INTEGER NOT NULL DEFAULT (${NOW_MS}),
  "updatedAt" INTEGER NOT NULL DEFAULT (${NOW_MS})
);
CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "expiresAt" INTEGER NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" INTEGER NOT NULL DEFAULT (${NOW_MS}),
  "updatedAt" INTEGER NOT NULL DEFAULT (${NOW_MS}),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session"("userId");
CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" INTEGER,
  "refreshTokenExpiresAt" INTEGER,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" INTEGER NOT NULL DEFAULT (${NOW_MS}),
  "updatedAt" INTEGER NOT NULL DEFAULT (${NOW_MS})
);
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account"("userId");
CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" INTEGER NOT NULL,
  "createdAt" INTEGER DEFAULT (${NOW_MS}),
  "updatedAt" INTEGER DEFAULT (${NOW_MS})
);
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification"("identifier");
CREATE TABLE IF NOT EXISTS "yumi_conversations" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL DEFAULT 'Nova conversa',
  "createdAt" INTEGER NOT NULL DEFAULT (${NOW_MS}),
  "updatedAt" INTEGER NOT NULL DEFAULT (${NOW_MS})
);
CREATE INDEX IF NOT EXISTS "yumi_conversations_user_idx" ON "yumi_conversations"("userId", "updatedAt");
CREATE TABLE IF NOT EXISTS "yumi_messages" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "conversationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL DEFAULT (${NOW_MS})
);
CREATE INDEX IF NOT EXISTS "yumi_messages_conv_idx" ON "yumi_messages"("conversationId", "createdAt");
CREATE TABLE IF NOT EXISTS "yumi_memories" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "userId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL DEFAULT (${NOW_MS})
);
CREATE INDEX IF NOT EXISTS "yumi_memories_user_idx" ON "yumi_memories"("userId");
CREATE TABLE IF NOT EXISTS "yumi_router_keys" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "ciphertext" TEXT NOT NULL,
  "enabled" INTEGER NOT NULL DEFAULT 1,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "createdAt" INTEGER NOT NULL DEFAULT (${NOW_MS})
);
CREATE TABLE IF NOT EXISTS "yumi_settings" (
  "key" TEXT PRIMARY KEY NOT NULL,
  "value" TEXT NOT NULL
);
`

function localClient(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  return createClient({ url: `file:${file}` })
}

async function openDatabase(): Promise<Client> {
  if (process.env.TURSO_DATABASE_URL) {
    const remote = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN })
    await remote.executeMultiple(createTablesSql)
    return remote
  }
  let client: Client
  try {
    client = localClient(filePath)
    await client.executeMultiple(createTablesSql)
  } catch (error) {
    console.error('[yumi] Não foi possível abrir o SQLite em', filePath, error)
    client = localClient(path.join('/tmp', 'yumi.db'))
    await client.executeMultiple(createTablesSql)
  }
  try { await client.execute('PRAGMA foreign_keys = ON') } catch { /* ignora */ }
  return client
}

const globalForDb = globalThis as unknown as { __yumiClient?: Promise<Client> }
const clientPromise = globalForDb.__yumiClient ?? openDatabase()
globalForDb.__yumiClient = clientPromise

// Top-level await: o banco fica pronto (tabelas criadas) antes de qualquer consulta.
export const sqlite = await clientPromise
export const db = drizzle(sqlite, { schema })

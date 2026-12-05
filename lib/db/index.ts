import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema'

/**
 * Banco SQLite local (um único arquivo).
 * Por padrão fica em ./data/yumi.db — mude com a variável SQLITE_PATH se quiser.
 * Todas as tabelas são criadas automaticamente na primeira execução.
 */
// Na Vercel (e em outros ambientes serverless) só a pasta /tmp aceita escrita.
const defaultPath = process.env.VERCEL
  ? path.join('/tmp', 'yumi.db')
  : path.join(process.cwd(), 'data', 'yumi.db')
const databasePath = process.env.SQLITE_PATH ? path.resolve(process.env.SQLITE_PATH) : defaultPath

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

function openAt(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const sqlite = new Database(file)
  try { sqlite.pragma('journal_mode = WAL') } catch { /* alguns discos não aceitam WAL */ }
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('busy_timeout = 5000')
  sqlite.exec(createTablesSql)
  return sqlite
}

function openDatabase() {
  try {
    return openAt(databasePath)
  } catch (error) {
    // Se o local escolhido não aceitar escrita, usa a pasta temporária em vez de derrubar o site.
    console.error('[yumi] Não foi possível abrir o SQLite em', databasePath, error)
    return openAt(path.join('/tmp', 'yumi.db'))
  }
}

// Reaproveita a mesma conexão durante o hot reload do `next dev`.
const globalForDb = globalThis as unknown as { __yumiSqlite?: Database.Database }
export const sqlite = globalForDb.__yumiSqlite ?? openDatabase()
if (process.env.NODE_ENV !== 'production') globalForDb.__yumiSqlite = sqlite

export const db = drizzle(sqlite, { schema })

import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

const nowDate = () => new Date()
const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' })

// ---------- Tabelas de autenticação (Better Auth) ----------
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('emailVerified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().$defaultFn(nowDate),
  updatedAt: timestamp('updatedAt').notNull().$defaultFn(nowDate),
})

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().$defaultFn(nowDate),
  updatedAt: timestamp('updatedAt').notNull().$defaultFn(nowDate),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
})

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().$defaultFn(nowDate),
  updatedAt: timestamp('updatedAt').notNull().$defaultFn(nowDate),
})

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').$defaultFn(nowDate),
  updatedAt: timestamp('updatedAt').$defaultFn(nowDate),
})

// ---------- Tabelas da Yumi ----------
export const conversations = sqliteTable('yumi_conversations', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  title: text('title').notNull().default('Nova conversa'),
  createdAt: timestamp('createdAt').notNull().$defaultFn(nowDate),
  updatedAt: timestamp('updatedAt').notNull().$defaultFn(nowDate),
})

export const messages = sqliteTable('yumi_messages', {
  id: text('id').primaryKey(),
  conversationId: text('conversationId').notNull(),
  userId: text('userId').notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('createdAt').notNull().$defaultFn(nowDate),
})

export const memories = sqliteTable('yumi_memories', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('createdAt').notNull().$defaultFn(nowDate),
})

export const routerKeys = sqliteTable('yumi_router_keys', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ciphertext: text('ciphertext').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  priority: integer('priority').notNull().default(0),
  createdAt: timestamp('createdAt').notNull().$defaultFn(nowDate),
})

export const settings = sqliteTable('yumi_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

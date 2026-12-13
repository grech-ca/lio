import { sql } from 'drizzle-orm'
import {
  check, foreignKey, index, integer, jsonb, numeric, pgEnum, pgTable, text,
  timestamp, unique, uuid, varchar, boolean,
} from 'drizzle-orm/pg-core'
import type { Discount, OrderLine } from '../pricing'

const id = () => uuid('id').primaryKey().defaultRandom()
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date())
const organizationId = () => uuid('organization_id').notNull().references(() => organizations.id)

export const membershipRole = pgEnum('membership_role', ['employee', 'procurement_manager'])
export const requestStatus = pgEnum('request_status', ['draft', 'open', 'in_progress', 'closed', 'rejected'])

export const users = pgTable('users', {
  id: id(),
  fullName: text('full_name').notNull(),
  username: text('username').notNull().unique(),
  displayUsername: text('display_username'),
  email: text().notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text(),
  updatedAt: updatedAt(),
  createdAt: createdAt(),
})

export const sessions = pgTable('sessions', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id),
  token: text().notNull().unique(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  updatedAt: updatedAt(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
})

export const accounts = pgTable('accounts', {
  id: id(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: uuid('user_id').notNull().references(() => users.id),
  password: text(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [unique().on(t.providerId, t.accountId), index().on(t.userId)])

export const verifications = pgTable('verifications', {
  id: id(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index().on(t.identifier)])

export const organizations = pgTable('organizations', {
  id: id(),
  name: text('name').notNull(),
  createdAt: createdAt(),
})

export const departments = pgTable('departments', {
  id: id(),
  organizationId: organizationId(),
  name: text('name').notNull(),
}, t => [
  unique().on(t.organizationId, t.name),
  unique().on(t.organizationId, t.id),
])

export const memberships = pgTable('memberships', {
  id: id(),
  organizationId: organizationId(),
  userId: uuid('user_id').notNull().references(() => users.id),
  departmentId: uuid('department_id').notNull(),
  role: membershipRole().notNull(),
  createdAt: createdAt(),
}, t => [
  unique().on(t.userId, t.organizationId),
  unique().on(t.organizationId, t.id),
  foreignKey({
    name: 'membership_department_fk',
    columns: [t.organizationId, t.departmentId],
    foreignColumns: [departments.organizationId, departments.id],
  }),
])

export const commodityCategories = pgTable('commodity_categories', {
  id: integer().primaryKey(),
  name: text().notNull().unique(),
})

export const commodityGroups = pgTable('commodity_groups', {
  id: integer().primaryKey(),
  categoryId: integer('category_id').notNull().references(() => commodityCategories.id),
  name: text().notNull(),
})

export const requests = pgTable('requests', {
  id: id(),
  organizationId: organizationId(),
  requesterId: uuid('requester_id').notNull(),
  departmentId: uuid('department_id').notNull(),
  commodityGroupId: integer('commodity_group_id').references(() => commodityGroups.id),
  title: varchar({ length: 100 }).notNull(),
  vendorName: text('vendor_name').notNull(),
  vendorVatId: text('vendor_vat_id').notNull(),
  orderLines: jsonb('order_lines').$type<OrderLine[]>().notNull(),
  discount: jsonb().$type<Discount>(),
  currency: varchar({ length: 3 }).notNull().default('EUR'),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull(),
  pricesIncludeTax: boolean('prices_include_tax').notNull().default(false),
  quotedTotal: numeric('quoted_total', { precision: 15, scale: 2 }),
  totalCost: numeric('total_cost', { precision: 15, scale: 2 }),
  notes: text(),
  status: requestStatus().notNull().default('draft'),
  draftData: jsonb('draft_data').$type<import('../draft').Draft>(),
  revision: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  foreignKey({
    name: 'request_member_fk',
    columns: [t.organizationId, t.requesterId],
    foreignColumns: [memberships.organizationId, memberships.id],
  }),
  foreignKey({
    name: 'request_department_fk',
    columns: [t.organizationId, t.departmentId],
    foreignColumns: [departments.organizationId, departments.id],
  }),
  check('request_fields', sql`${t.status} = 'draft' or (${t.draftData} is null and ${t.commodityGroupId} is not null and ${t.totalCost} is not null and btrim(${t.title}) <> '' and btrim(${t.vendorName}) <> '' and btrim(${t.vendorVatId}) <> '')`),
  check('request_lines', sql`jsonb_typeof(${t.orderLines}) = 'array' and (${t.status} = 'draft' or jsonb_array_length(${t.orderLines}) > 0)`),
  check('request_prices', sql`${t.taxRate} between 0 and 100 and ${t.totalCost} >= 0 and ${t.quotedTotal} >= 0`),
  index('request_queue').on(t.organizationId, t.status, t.updatedAt),
  index('request_owner').on(t.requesterId, t.createdAt),
])

export const requestHistory = pgTable('request_history', {
  id: id(),
  requestId: uuid('request_id').notNull().references(() => requests.id),
  actorId: uuid('actor_id').notNull().references(() => memberships.id),
  previousStatus: requestStatus('previous_status'),
  newStatus: requestStatus('new_status').notNull(),
  comment: text(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
}, t => [
  index('request_events').on(t.requestId, t.createdAt),
])

export const aiStatus = pgEnum('ai_request_status', ['queued', 'processing', 'ready', 'failed', 'unavailable'])
export const aiRequests = pgTable('ai_requests', {
  id: id(),
  requestId: uuid('request_id').notNull().references(() => requests.id),
  filename: text().notNull(),
  status: aiStatus().notNull(),
  maskedText: text('masked_text'),
  result: jsonb().$type<import('./intake').Offer>(),
  attempts: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('ai_request_parent').on(t.requestId, t.createdAt),
  index('ai_request_queue').on(t.status, t.updatedAt),
])

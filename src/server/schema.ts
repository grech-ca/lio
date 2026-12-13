import { integer, pgTable, text } from 'drizzle-orm/pg-core'

export const requests = pgTable('requests', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  title: text('title').notNull(),
})

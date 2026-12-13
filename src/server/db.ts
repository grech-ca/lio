import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from './schema'

const url = process.env.DATABASE_URL
if (!url) throw new Error('Set DATABASE_URL before starting Lio')

export const db = drizzle(url, { schema })

if (import.meta.hot) {
  import.meta.hot.dispose(() => db.$client.end({ timeout: 5 }))
}

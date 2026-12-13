import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { username } from 'better-auth/plugins'
import { db } from './db'
import { hashPassword, verifyPassword } from './password'
import { accounts, sessions, users, verifications } from './schema'

if (!process.env.BETTER_AUTH_SECRET) throw new Error('Set BETTER_AUTH_SECRET before starting Lio')

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user: users, session: sessions, account: accounts, verification: verifications },
  }),
  advanced: { database: { generateId: 'uuid' } },
  user: { fields: { name: 'fullName' } },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    password: { hash: hashPassword, verify: verifyPassword },
  },
  plugins: [username()],
})

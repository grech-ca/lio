import { randomBytes, scryptSync } from 'node:crypto'
import { db } from './db'
import { commodityCategories, commodityGroups, departments, memberships, organizations, users } from './schema'
import { categories, groups } from './taxonomy'

const organizationId = '93cb3cec-8419-454c-bb05-77f7b04d3300'
const departmentIds = {
  Marketing: '93cb3cec-8419-454c-bb05-77f7b04d3320',
  Engineering: '93cb3cec-8419-454c-bb05-77f7b04d3321',
  Procurement: '93cb3cec-8419-454c-bb05-77f7b04d3322',
}
const accounts = [
  ['employee1', 'Alex Weber', 'Marketing', 'employee'],
  ['employee2', 'Kim Bauer', 'Engineering', 'employee'],
  ['manager1', 'Sam Wolf', 'Procurement', 'procurement_manager'],
  ['manager2', 'Robin Klein', 'Procurement', 'procurement_manager'],
] as const

function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 ** 2 })
  return `scrypt$131072$8$1$${salt}$${hash.toString('hex')}`
}

try {
  const password = process.env.LIO_DEMO_PASSWORD
  await db.transaction(async tx => {
    await tx.insert(commodityCategories).values(categories).onConflictDoNothing()
    await tx.insert(commodityGroups).values(groups).onConflictDoNothing()
    if (!password) return

    await tx.insert(organizations).values({ id: organizationId, name: 'Lio Demo' }).onConflictDoNothing()
    await tx.insert(departments).values(
      Object.entries(departmentIds).map(([name, id]) => ({ id, organizationId, name })),
    ).onConflictDoNothing()
    for (const [i, [username, fullName, name, role]] of accounts.entries()) {
      const userId = `93cb3cec-8419-454c-bb05-77f7b04d331${i}`
      const departmentId = departmentIds[name]
      await tx.insert(users).values({
        id: userId, username, fullName, passwordHash: passwordHash(password),
      }).onConflictDoNothing({ target: users.id })
      await tx.insert(memberships).values({ userId, organizationId, departmentId, role }).onConflictDoNothing()
    }
  })
  console.log(password ? 'Seeded taxonomy and demo accounts' : 'Seeded taxonomy only. Set LIO_DEMO_PASSWORD for demo accounts.')
} finally {
  await db.$client.end()
}

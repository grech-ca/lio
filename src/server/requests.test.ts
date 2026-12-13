import assert from 'node:assert/strict'
import test from 'node:test'
import { eq } from 'drizzle-orm'
import { appRouter, createContext } from './trpc'
import { db } from './db'
import { reviewRequest, submitRequest } from './requests'
import { commodityCategories, commodityGroups, memberships, requestHistory, requests, users } from './schema'

test('seeded PostgreSQL submission and review lifecycle', async t => {
  t.after(() => db.$client.end())
  assert.equal(process.env.LIO_TEST_DB, '1', 'Run only on a disposable seeded database')
  assert.equal(await db.$count(commodityCategories), 7)
  assert.equal(await db.$count(commodityGroups), 50)
  const members = await db.select({ id: memberships.id, username: users.username })
    .from(memberships).innerJoin(users, eq(users.id, memberships.userId))
  assert.equal(members.length, 4)
  const { employee1, employee2, manager1, manager2 } = Object.fromEntries(members.map(m => [m.username, m.id]))
  const form = {
    title: 'Licenses', vendorName: 'Demo', vendorVatId: 'DE123456789', commodityGroupId: 31,
    orderLines: [
      { description: 'A', unitPrice: 150, quantity: 10, unit: 'licenses' },
      { description: 'B', unitPrice: 120, quantity: 5, unit: 'licenses' },
    ],
    discount: { type: 'fixed' as const, value: 100 }, taxRate: 19,
  }
  const initialCount = await db.$count(requests)
  const ownCount = (id: string) => db.$count(requests, eq(requests.requesterId, id))
  const firstCount = await ownCount(employee1)
  const secondCount = await ownCount(employee2)
  const request = await submitRequest(manager1, form)
  assert.equal(request.totalCost, '2380.00')
  assert.deepEqual(request.orderLines, form.orderLines)
  const requestId = request.id
  const start = { requestId, previousStatus: 'open', newStatus: 'in_progress' } as const
  await assert.rejects(reviewRequest(manager1, start))
  await assert.rejects(reviewRequest(employee1, start))
  const attempts = await Promise.allSettled([reviewRequest(manager2, start), reviewRequest(manager2, start)])
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1)
  await reviewRequest(manager2, { requestId, previousStatus: 'in_progress', newStatus: 'open' })
  await reviewRequest(manager2, start)
  await reviewRequest(manager2, { requestId, previousStatus: 'in_progress', newStatus: 'closed' })
  await assert.rejects(reviewRequest(manager2, { ...start, previousStatus: 'closed', newStatus: 'open' }))
  const events = await db.select().from(requestHistory).where(eq(requestHistory.requestId, requestId))
    .orderBy(requestHistory.createdAt)
  assert.deepEqual(events.map(e => e.newStatus), ['open', 'in_progress', 'open', 'in_progress', 'closed'])
  assert.equal(events[0].actorId, manager1)
  await assert.rejects(db.update(requests).set({ status: 'open' }).where(eq(requests.id, requestId)).execute())
  await assert.rejects(db.delete(requestHistory).where(eq(requestHistory.requestId, requestId)).execute())
  const other = await submitRequest(employee1, form)
  const reject = { requestId: other.id, previousStatus: 'open', newStatus: 'rejected' }
  await reviewRequest(manager1, { ...reject, comment: 'Over budget' })
  await assert.rejects(reviewRequest(manager2, { requestId: other.id, previousStatus: 'rejected', newStatus: 'open' }))
  assert.equal((await db.select().from(requests).where(eq(requests.id, other.id)))[0].status, 'rejected')

  await t.test('session cookies scope request lists and cannot be reused after sign-out', async () => {
    const password = process.env.LIO_DEMO_PASSWORD
    assert.ok(password)
    const caller = async (cookie = '', resHeaders = new Headers()) => {
      const req = new Request('http://localhost:3000/api/trpc', { headers: { cookie } })
      return appRouter.createCaller(await createContext({ req, resHeaders }))
    }
    const guest = await caller()
    await assert.rejects(guest.submitRequest(form), { code: 'UNAUTHORIZED' })
    await assert.rejects(guest.requestDetails(other.id), { code: 'UNAUTHORIZED' })
    await assert.rejects(guest.requestStatuses([other.id]), { code: 'UNAUTHORIZED' })
    await assert.rejects(guest.listRequests(), { code: 'UNAUTHORIZED' })
    await assert.rejects(guest.signIn({ username: 'employee1', password: 'wrong-' + password }), { code: 'UNAUTHORIZED' })
    for (const [username, role, count] of [
      ['employee1', 'employee', firstCount + 1],
      ['employee2', 'employee', secondCount],
      ['manager2', 'procurement_manager', initialCount + 2],
    ] as const) {
      const headers = new Headers()
      await (await caller('', headers)).signIn({ username, password })
      const token = headers.getSetCookie().find(value => value.includes('session_token='))
      assert.ok(token && /HttpOnly/i.test(token))
      const cookie = token.split(';')[0]
      const signedIn = await caller(cookie)
      assert.equal((await signedIn.session())?.role, role)
      const rows = await signedIn.listRequests()
      assert.equal(rows.length, count)
      assert.equal(rows.some(row => row.id === requestId), role === 'procurement_manager')
      assert.equal(rows.find(row => row.id === other.id)?.status, username === 'employee2' ? undefined : 'rejected')
      const statuses = await signedIn.requestStatuses([other.id, requestId])
      assert.equal(statuses.length, username === 'employee2' ? 0 : username === 'employee1' ? 1 : 2)
      if (username === 'employee2') {
        await assert.rejects(signedIn.requestDetails(other.id), { code: 'NOT_FOUND' })
      } else {
        const detail = await signedIn.requestDetails(other.id)
        assert.equal(detail.reviewer, 'Sam Wolf')
        assert.equal(detail.canReview, false)
        assert.equal(detail.original, '2499.00')
        assert.equal(detail.total, '2380.00')
      }
      if (role === 'employee') await assert.rejects(signedIn.changeStatus(start), { code: 'FORBIDDEN' })
      if (username === 'manager2') {
        assert.equal((await signedIn.requestOptions()).groups.length, 50)
        const forged = { ...form, requesterId: employee1 }
        await assert.rejects(signedIn.submitRequest(forged), { code: 'BAD_REQUEST' })
        await assert.rejects(signedIn.submitRequest({ ...form, commodityGroupId: 9999 }), { code: 'BAD_REQUEST' })
        const saved = await signedIn.submitRequest(form)
        const [row] = await db.select().from(requests).where(eq(requests.id, saved.id))
        assert.equal(row.requesterId, manager2)
        assert.equal(row.totalCost, '2380.00')
        assert.equal(row.status, 'open')
        assert.equal((await signedIn.requestDetails(saved.id)).canReview, false)
        await assert.rejects(signedIn.changeStatus({ ...start, requestId: saved.id }), { code: 'FORBIDDEN' })
        const fresh = await submitRequest(employee1, form)
        const change = { ...start, requestId: fresh.id } as const
        const details = () => signedIn.requestDetails(fresh.id)
        assert.equal((await details()).canReview, true)
        await signedIn.changeStatus(change)
        assert.equal((await details()).reviewer, 'Robin Klein')
        await assert.rejects(signedIn.changeStatus(change), { code: 'CONFLICT' })
        await signedIn.changeStatus({ ...change, previousStatus: 'in_progress', newStatus: 'open' })
        assert.equal((await details()).reviewer, null)
        await signedIn.changeStatus({ ...change, newStatus: 'rejected' })
        assert.equal((await details()).reviewer, 'Robin Klein')
        assert.equal((await details()).canReview, false)
      }
      await signedIn.signOut()
      assert.equal(await (await caller(cookie)).session(), null)
    }
  })
})

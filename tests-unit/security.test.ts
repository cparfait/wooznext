/**
 * Access-control tests. No database or server needed: next-auth and Prisma are
 * replaced by in-memory fakes. Run with `npm run test:unit`.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { NextRequest } from 'next/server';

process.env.NEXTAUTH_SECRET = 'test-secret';
process.env.PHONE_PEPPER = 'test-pepper';

type Row = Record<string, any>;
const tables: Record<string, Row[]> = {};
let currentUser: Row | null = null;

const matches = (row: Row, where: Row = {}) =>
  Object.entries(where).every(([k, v]) => v === undefined || row[k] === v);

function table(name: string) {
  const rows = () => tables[name];
  return {
    findUnique: async ({ where }: Row) => rows().find((r) => matches(r, where)) ?? null,
    findFirst: async ({ where }: Row) => rows().find((r) => matches(r, where)) ?? null,
    findMany: async ({ where }: Row = {}) =>
      rows()
        .filter((r) => matches(r, where))
        .map((r) => ({ agents: [], counters: [], ...r })),
    count: async () => 0,
    create: async ({ data }: Row) => {
      const row = { id: `new-${name}`, ...data };
      rows().push(row);
      return row;
    },
    update: async ({ where, data }: Row) => {
      const row = rows().find((r) => matches(r, where));
      if (!row) throw new Error('P2025');
      return Object.assign(row, data);
    },
    updateMany: async () => ({ count: 0 }),
    upsert: async () => ({}),
    delete: async ({ where }: Row) => {
      const i = rows().findIndex((r) => matches(r, where));
      return rows().splice(i, 1)[0];
    },
  };
}

const prisma: Row = Object.fromEntries(
  ['agent', 'service', 'counter', 'ticket', 'openingHours'].map((n) => [n, table(n)])
);
prisma.$transaction = async (arg: any) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg));
const queries: string[] = [];
prisma.$queryRaw = async (query: Row) => (queries.push(query.sql), []);
(globalThis as any).prisma = prisma;

const load = (Module as any)._load;
(Module as any)._load = function (request: string, ...rest: unknown[]) {
  if (request === 'next-auth') {
    // Like the real one: returns what the JWT said at login, not the database.
    return { getServerSession: async () => (currentUser ? { user: { ...currentUser } } : null) };
  }
  return load.call(this, request, ...rest);
};

const api = (path: string) => require(`../src/app/api/${path}/route`);
const send = (method: string, body?: unknown, url = 'http://localhost/x') =>
  new NextRequest(url, { method, body: body ? JSON.stringify(body) : undefined });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

const agent = (id: string, role: string, serviceId: string | null) => ({
  id, role, serviceId, isActive: true, isAnonymized: false, service: { name: serviceId },
});

beforeEach(() => {
  tables.agent = [agent('admin', 'ADMIN', 'A'), agent('alice', 'AGENT', 'A'), agent('nowhere', 'AGENT', null)];
  tables.service = [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }];
  tables.counter = [{ id: 'cA', serviceId: 'A' }, { id: 'cB', serviceId: 'B' }];
  tables.ticket = [
    { id: 'tA', serviceId: 'A', status: 'SERVING' },
    { id: 'tB', serviceId: 'B', status: 'SERVING' },
  ];
  tables.openingHours = [];
});

const as = (id: string) => (currentUser = { id, ...tables.agent.find((a) => a.id === id) });
const NEW_AGENT = { firstName: 'Eve', lastName: 'Test', email: 'eve@example.com', password: 'Motdepasse-2026!', role: 'ADMIN' };

test('an agent cannot create, change or delete accounts', async () => {
  as('alice');
  const one = api('admin/agents/[id]');
  assert.equal((await api('admin/agents').POST(send('POST', NEW_AGENT))).status, 403);
  assert.equal((await one.PATCH(send('PATCH', { role: 'ADMIN' }), params('alice'))).status, 403);
  assert.equal((await one.PATCH(send('PATCH', { password: NEW_AGENT.password }), params('admin'))).status, 403);
  assert.equal((await one.DELETE(send('DELETE'), params('admin'))).status, 403);
  assert.equal(tables.agent.length, 3);
  assert.equal(tables.agent[1].role, 'AGENT');
});

test('an administrator still can', async () => {
  as('admin');
  assert.equal((await api('admin/agents').POST(send('POST', NEW_AGENT))).status, 201);
  assert.equal((await api('admin/agents/[id]').PATCH(send('PATCH', { firstName: 'Bob' }), params('alice'))).status, 200);
  assert.equal((await api('admin/services').POST(send('POST', { name: 'C' }))).status, 201);
  assert.equal((await api('admin/services/[id]').PATCH(send('PATCH', { name: 'B2' }), params('B'))).status, 200);
});

test('an agent manages their own service only', async () => {
  as('alice');
  const service = api('admin/services/[id]');
  const counter = api('admin/counters/[id]');
  assert.equal((await service.PATCH(send('PATCH', { name: 'A2' }), params('A'))).status, 200);
  assert.equal((await service.PATCH(send('PATCH', { name: 'X' }), params('B'))).status, 403);
  assert.equal((await service.DELETE(send('DELETE'), params('A'))).status, 403);
  assert.equal((await api('admin/services').POST(send('POST', { name: 'C' }))).status, 403);
  assert.equal((await api('admin/services/[id]/hours').GET(send('GET'), params('B'))).status, 403);
  assert.equal((await api('admin/services/[id]/hours').PUT(send('PUT', {}), params('B'))).status, 403);
  assert.equal((await counter.PATCH(send('PATCH', { label: 'G1' }), params('cA'))).status, 200);
  assert.equal((await counter.PATCH(send('PATCH', { label: 'G1' }), params('cB'))).status, 403);
  assert.equal((await counter.DELETE(send('DELETE'), params('cB'))).status, 403);
  assert.equal((await api('admin/counters').POST(send('POST', { label: 'G', serviceId: 'B' }))).status, 403);
  assert.equal((await api('admin/logo').DELETE()).status, 403);
});

test('lists are limited to the service of the agent', async () => {
  as('alice');
  const list = await (await api('admin/counters').GET(send('GET', undefined, 'http://localhost/x?serviceId=B'))).json();
  assert.deepEqual(list.counters.map((c: Row) => c.id), ['cA']);
  const services = await (await api('admin/services').GET()).json();
  assert.deepEqual(services.services.map((s: Row) => s.id), ['A']);
});

test('an agent without a service sees nothing', async () => {
  as('nowhere');
  assert.equal((await api('admin/stats').GET(send('GET'))).status, 403);
  assert.equal((await api('admin/stats/export').GET(send('GET'))).status, 403);
  const { agents } = await (await api('admin/agents').GET()).json();
  assert.equal(agents.length, 0);
});

test('statistics and their PDF export accept real database ids', async () => {
  const id = 'cm5a1b2c3d4e5f6g7h8i9j0k1';
  tables.service.push({ id, name: 'Accueil' });
  tables.agent.push(agent('bob', 'AGENT', id));
  for (const [user, query] of [['bob', ''], ['bob', `?agentId=${id}`], ['admin', `?serviceId=${id}&agentId=${id}`]]) {
    as(user);
    const url = `http://localhost/x${query}`;
    assert.equal((await api('admin/stats').GET(send('GET', undefined, url))).status, 200, user + query);
    const pdf = await api('admin/stats/export').GET(send('GET', undefined, url));
    assert.equal(pdf.status, 200, user + query);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  }
  as('admin');
  assert.equal((await api('admin/stats').GET(send('GET', undefined, "http://localhost/x?serviceId=a'b"))).status, 400);
});

test('statistics read hours and days in local time, and both honour the day filter', async () => {
  as('admin');
  for (const path of ['admin/stats', 'admin/stats/export']) {
    queries.length = 0;
    const get = (day: string) =>
      api(path).GET(send('GET', undefined, `http://localhost/x?from=2026-01-01&to=2026-12-31&dayOfWeek=${day}`));
    assert.equal((await get('1')).status, 200);
    // The chart by day of the week always shows every day.
    const filtered = queries.filter((q) => !q.includes('GROUP BY dow'));
    assert.equal(filtered.length, 7, path);
    for (const q of filtered) assert.match(q, /EXTRACT\(DOW FROM \(.*AT TIME ZONE 'Europe\/Paris'\)\) = /, path);
    for (const q of queries) assert.doesNotMatch(q, /EXTRACT\((HOUR|MINUTE|DOW) FROM (t\.)?"createdAt"\)/, path);
    assert.equal((await get('7')).status, 400);
  }
});

test('a deactivated or demoted account loses access without a new login', async () => {
  as('admin');
  tables.agent[0].role = 'AGENT';
  assert.equal((await api('admin/agents').POST(send('POST', NEW_AGENT))).status, 403);
  tables.agent[0].isActive = false;
  assert.equal((await api('admin/agents').GET()).status, 401);
  assert.equal((await api('agent/complete').POST(send('POST', { ticketId: 'tA' }))).status, 401);
});

test('a ticket of another service is left untouched', async () => {
  as('alice');
  assert.equal((await api('agent/complete').POST(send('POST', { ticketId: 'tB' }))).status, 404);
  assert.equal((await api('agent/no-show').POST(send('POST', { ticketId: 'tB' }))).status, 404);
  assert.equal((await api('agent/return/[id]').POST(send('POST', {}), params('tB'))).status, 404);
  assert.equal(tables.ticket[1].status, 'SERVING');
  assert.equal((await api('agent/complete').POST(send('POST', { ticketId: 'tA' }))).status, 200);
  assert.equal(tables.ticket[0].status, 'COMPLETED');
});

test('login is blocked after repeated failures', async () => {
  const { isLoginBlocked, recordLoginFailure, recordLoginSuccess } = require('../src/lib/login-throttle');
  for (let i = 0; i < 8; i++) {
    assert.equal(isLoginBlocked('a@x.fr', '1.1.1.1'), false);
    recordLoginFailure('A@x.fr ', '1.1.1.1');
  }
  assert.equal(isLoginBlocked('a@x.fr', '1.1.1.1'), true);
  assert.equal(isLoginBlocked('a@x.fr', '2.2.2.2'), false);
  assert.equal(isLoginBlocked('b@x.fr', '1.1.1.1'), false);
  recordLoginSuccess('a@x.fr', '1.1.1.1');
  assert.equal(isLoginBlocked('a@x.fr', '1.1.1.1'), false);
  for (let i = 0; i < 22; i++) recordLoginFailure('a@x.fr', `3.3.3.${i}`);
  assert.equal(isLoginBlocked('a@x.fr', '9.9.9.9'), true);
});

test('the image relay refuses unsigned, private and redirected addresses', async () => {
  const { feedImagePath } = require('../src/lib/feed-image');
  const image = api('feed/image');
  const get = (path: string) => image.GET(new NextRequest(`http://localhost${path}`));
  const realFetch = globalThis.fetch;
  const called: string[] = [];
  globalThis.fetch = (async (url: URL) => {
    called.push(String(url));
    if (String(url).includes('/redirect')) {
      return new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/secret' } });
    }
    return new Response('img', { headers: { 'content-type': 'image/png' } });
  }) as typeof fetch;
  try {
    assert.equal((await get('/api/feed/image?url=https%3A%2F%2F1.1.1.1%2Fa.png')).status, 400);
    assert.equal((await get('/api/feed/image?url=https%3A%2F%2F1.1.1.1%2Fa.png&sig=bad')).status, 400);
    assert.equal(called.length, 0);
    for (const url of ['https://127.0.0.1/a', 'https://[::ffff:10.0.0.1]/a', 'https://localhost/a', 'http://1.1.1.1/a']) {
      assert.equal((await get(feedImagePath(url))).status, 502, url);
    }
    assert.equal(called.length, 0);
    assert.equal((await get(feedImagePath('https://1.1.1.1/redirect'))).status, 502);
    assert.deepEqual(called, ['https://1.1.1.1/redirect']);
    assert.equal((await get(feedImagePath('https://1.1.1.1/a.png'))).status, 200);
  } finally {
    globalThis.fetch = realFetch;
  }
});

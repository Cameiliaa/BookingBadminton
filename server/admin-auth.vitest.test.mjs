import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { scryptSync } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';

// Stub/Mock: isolate email and unrelated admin routers so auth tests never create SMTP or database activity.
vi.mock('./email.mjs', () => ({
  createEmailSender: vi.fn(() => vi.fn())
}));

vi.mock('./tournaments.mjs', () => ({
  createAdminTournamentApi: vi.fn(() => (req, res, next) => next()),
  createPublicTournamentApi: vi.fn(() => (req, res, next) => next())
}));

vi.mock('./customer-auth.mjs', () => ({
  createAdminBookingApi: vi.fn(() => (req, res, next) => next()),
  createCustomerApi: vi.fn(() => {
    const middleware = (req, res, next) => next();
    middleware.getUser = vi.fn();
    return middleware;
  })
}));

import { createAdminAuth } from './admin-auth.mjs';
import { adminAuthPlugin } from './admin-auth.mjs';

const salt = 'a'.repeat(32);
const password = 'test-password-123';
const username = 'test-admin';
let pluginRoot;

async function createEmptyPluginRoot() {
  return mkdtemp(join(tmpdir(), 'badminton-hub-plugin-'));
}

function credentials() {
  // Stub fixture: credentials are supplied explicitly so the test never loads .env.local or environment secrets.
  return {
    ADMIN_USERNAME: username,
    ADMIN_PASSWORD_HASH: `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
  };
}

async function startServer(options = {}) {
  const app = express();
  app.use('/api/admin', createAdminAuth({
    credentials: options.credentials ?? credentials(),
    now: options.now ?? (() => 1_700_000_000_000),
    databasePath: ':memory:',
    // Dummy: sendMail is intentionally inert because no test case invokes email.
    sendMail: vi.fn()
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;

  return {
    base: `http://127.0.0.1:${port}/api/admin`,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

function post(base, path, body, cookie = '', extraHeaders = {}) {
  return fetch(`${base}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie, ...extraHeaders },
    body: JSON.stringify(body)
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

beforeAll(async () => {
  pluginRoot = await createEmptyPluginRoot();
});

afterAll(async () => {
  await rm(pluginRoot, { recursive: true, force: true });
});

describe('login admin', () => {
  test('login berhasil dan membuat sesi cookie yang terlindungi', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await post(server.base, 'login', { username, password });
      const setCookie = response.headers.get('set-cookie');
      const cookie = setCookie?.split(';')[0] ?? '';
      const sessionResponse = await fetch(`${server.base}/session`, { headers: { cookie } });

      // Assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ authenticated: true });
      expect(setCookie).toContain('bh_admin=');
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Strict');
      expect(setCookie).toContain('Path=/api/admin');
      expect(await sessionResponse.json()).toEqual({ authenticated: true });
    } finally {
      await server.close();
    }
  });

  test('password salah menghasilkan 401 dan tidak membuat sesi', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await post(server.base, 'login', { username, password: 'wrong-password' });
      const sessionResponse = await fetch(`${server.base}/session`);

      // Assert
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: 'Username atau password salah.' });
      expect(await sessionResponse.json()).toEqual({ authenticated: false });
    } finally {
      await server.close();
    }
  });

  test('username salah menghasilkan 401 meskipun password benar', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await post(server.base, 'login', { username: 'other-admin', password });

      // Assert
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: 'Username atau password salah.' });
    } finally {
      await server.close();
    }
  });

  test('input username/password dengan tipe tidak valid menghasilkan 400', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await post(server.base, 'login', { username: 123, password: null });

      // Assert
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Isi username dan password dengan benar.' });
    } finally {
      await server.close();
    }
  });

  test('POST /login tanpa body menghasilkan 400', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await fetch(`${server.base}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      // Assert
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Isi username dan password dengan benar.' });
    } finally {
      await server.close();
    }
  });

  test('password lebih dari 256 karakter menghasilkan 400', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await post(server.base, 'login', { username, password: 'x'.repeat(257) });

      // Assert
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Isi username dan password dengan benar.' });
    } finally {
      await server.close();
    }
  });

  test('Origin lintas host menghasilkan 403', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await post(
        server.base,
        'login',
        { username, password },
        '',
        { origin: 'https://other.example' }
      );

      // Assert
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'Permintaan tidak diizinkan.' });
    } finally {
      await server.close();
    }
  });

  test('sec-fetch-site cross-site menghasilkan 403', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await post(
        server.base,
        'login',
        { username, password },
        '',
        { 'sec-fetch-site': 'cross-site' }
      );

      // Assert
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'Permintaan tidak diizinkan.' });
    } finally {
      await server.close();
    }
  });

  test('konfigurasi cookie secure menambahkan atribut Secure', async () => {
    // Arrange
    const secureCredentials = {
      ...credentials(),
      ADMIN_COOKIE_SECURE: 'true'
    };
    const server = await startServer({ credentials: secureCredentials });
    try {
      // Act
      const response = await post(server.base, 'login', { username, password });

      // Assert
      expect(response.status).toBe(200);
      expect(response.headers.get('set-cookie')).toContain('Secure');
    } finally {
      await server.close();
    }
  });

  test('JSON rusak menghasilkan 400', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await fetch(`${server.base}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{bad-json'
      });

      // Assert
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Permintaan tidak valid.' });
    } finally {
      await server.close();
    }
  });

  test('body JSON lebih dari 8 MB menghasilkan 413', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const response = await fetch(`${server.base}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: `{"payload":"${'x'.repeat(8 * 1024 * 1024)}"}`
      });

      // Assert
      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({ error: 'Ukuran permintaan terlalu besar.' });
    } finally {
      await server.close();
    }
  });

  test('akun belum dikonfigurasi menghasilkan 503', async () => {
    // Arrange
    const server = await startServer({ credentials: {} });
    try {
      // Act
      const response = await post(server.base, 'login', {});

      // Assert
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: 'Akun admin belum disiapkan. Jalankan npm run admin:setup di terminal server.'
      });
    } finally {
      await server.close();
    }
  });

  test('lima percobaan salah diikuti percobaan benar menghasilkan 429 lalu 200 setelah cooldown', async () => {
    // Arrange
    // Stub: clock/now function mengontrol cooldown tanpa menunggu 15 menit.
    let time = 1_700_000_000_000;
    const server = await startServer({ now: () => time });
    try {
      // Act
      for (let i = 0; i < 5; i++) {
        await post(server.base, 'login', { username, password: 'wrong-password' });
      }
      const blocked = await post(server.base, 'login', { username, password });
      time += 15 * 60 * 1000 + 1;
      const afterCooldown = await post(server.base, 'login', { username, password });

      // Assert
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({
        error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.'
      });
      expect(afterCooldown.status).toBe(200);
    } finally {
      await server.close();
    }
  });
});

describe('pembatasan sesi admin', () => {
  test('panel dan session ditolak tanpa cookie', async () => {
    // Arrange
    const server = await startServer();
    try {
      // Act
      const panelResponse = await fetch(`${server.base}/panel`);
      const sessionResponse = await fetch(`${server.base}/session`);

      // Assert
      expect(panelResponse.status).toBe(401);
      expect(await panelResponse.json()).toEqual({ error: 'Silakan login kembali.' });
      expect(await sessionResponse.json()).toEqual({ authenticated: false });
    } finally {
      await server.close();
    }
  });

  test('cookie acak yang tidak ada di Map sesi ditolak', async () => {
    // Arrange
    const server = await startServer();
    const unknownCookie = `bh_admin=${'a'.repeat(64)}`;
    try {
      // Act
      const panelResponse = await fetch(`${server.base}/panel`, {
        headers: { cookie: unknownCookie }
      });

      // Assert
      expect(panelResponse.status).toBe(401);
    } finally {
      await server.close();
    }
  });

  test('sesi valid dapat membuka panel lalu logout membuatnya invalid', async () => {
    // Arrange
    const server = await startServer();
    try {
      const loginResponse = await post(server.base, 'login', { username, password });
      const setCookie = loginResponse.headers.get('set-cookie');
      const cookie = setCookie?.split(';')[0] ?? '';

      // Act
      const panelBeforeLogout = await fetch(`${server.base}/panel`, { headers: { cookie } });
      const logoutResponse = await post(server.base, 'logout', {}, cookie);
      const panelAfterLogout = await fetch(`${server.base}/panel`, { headers: { cookie } });

      // Assert
      expect(panelBeforeLogout.status).toBe(200);
      expect(await panelBeforeLogout.text()).toContain('Admin Dashboard');
      expect(logoutResponse.status).toBe(200);
      expect(await logoutResponse.json()).toEqual({ authenticated: false });
      expect(panelAfterLogout.status).toBe(401);
    } finally {
      await server.close();
    }
  });

  test('sesi kedaluwarsa ditolak setelah melewati TTL delapan jam', async () => {
    // Arrange
    // Stub: clock mengganti Date.now dan memungkinkan percepatan waktu.
    let time = 1_700_000_000_000;
    const server = await startServer({ now: () => time });
    try {
      const loginResponse = await post(server.base, 'login', { username, password });
      const cookie = loginResponse.headers.get('set-cookie')?.split(';')[0] ?? '';

      // Act
      time += 8 * 60 * 60 * 1000 + 1;
      const panelResponse = await fetch(`${server.base}/panel`, { headers: { cookie } });
      const sessionResponse = await fetch(`${server.base}/session`, { headers: { cookie } });

      // Assert
      expect(panelResponse.status).toBe(401);
      expect(await sessionResponse.json()).toEqual({ authenticated: false });
    } finally {
      await server.close();
    }
  });

  test('login ulang membersihkan sesi lain yang sudah kedaluwarsa', async () => {
    // Arrange
    // Stub: now is controlled so session expiry can be reached exactly.
    let time = 1_700_000_000_000;
    const server = await startServer({ now: () => time });
    try {
      const firstLogin = await post(server.base, 'login', { username, password });
      expect(firstLogin.status).toBe(200);

      // Act
      time += 8 * 60 * 60 * 1000 + 1;
      const secondLogin = await post(server.base, 'login', { username, password });

      // Assert
      expect(secondLogin.status).toBe(200);
    } finally {
      await server.close();
    }
  });
});

describe('pemasangan plugin admin auth', () => {
  test('plugin mengenali root dan memasang middleware pada server dev', () => {
    // Arrange
    // Spy: fake server middleware mencatat pemasangan tanpa menjalankan Vite.
    const plugin = adminAuthPlugin();
    const middlewares = { use: vi.fn((...args) => args) };
    const server = { middlewares };

    // Act
    plugin.configResolved({ root: pluginRoot });
    plugin.configureServer(server);

    // Assert
    expect(middlewares.use).toHaveBeenCalled();
    expect(middlewares.use.mock.calls.length).toBe(4);
  });

  test('plugin menggunakan konfigurasi yang sama pada preview', () => {
    // Arrange
    const plugin = adminAuthPlugin();
    const middlewares = { use: vi.fn((...args) => args) };
    const server = { middlewares };

    // Act
    plugin.configResolved({ root: pluginRoot });
    plugin.configurePreviewServer(server);

    // Assert
    expect(middlewares.use).toHaveBeenCalled();
    expect(middlewares.use.mock.calls.length).toBe(4);
  });

  test('middleware plugin memblokir path /.env dengan 403', () => {
    // Arrange
    const plugin = adminAuthPlugin();
    const middlewares = { use: vi.fn() };
    plugin.configResolved({ root: pluginRoot });
    plugin.configureServer({ middlewares });
    const protectionMiddleware = middlewares.use.mock.calls[0][0];
    const req = { url: '/.env', method: 'GET' };
    const res = { statusCode: 200, end: vi.fn() };
    const next = vi.fn();

    // Act
    protectionMiddleware(req, res, next);

    // Assert
    expect(res.statusCode).toBe(403);
    expect(res.end).toHaveBeenCalledWith('Forbidden');
    expect(next).not.toHaveBeenCalled();
  });

  test('middleware plugin memblokir path /server/x dengan 403', () => {
    // Arrange
    const plugin = adminAuthPlugin();
    const middlewares = { use: vi.fn() };
    plugin.configResolved({ root: pluginRoot });
    plugin.configureServer({ middlewares });
    const protectionMiddleware = middlewares.use.mock.calls[0][0];
    const req = { url: '/server/x', method: 'GET' };
    const res = { statusCode: 200, end: vi.fn() };
    const next = vi.fn();

    // Act
    protectionMiddleware(req, res, next);

    // Assert
    expect(res.statusCode).toBe(403);
    expect(res.end).toHaveBeenCalledWith('Forbidden');
    expect(next).not.toHaveBeenCalled();
  });

  test('middleware plugin mengembalikan 400 untuk encoding URL rusak', () => {
    // Arrange
    const plugin = adminAuthPlugin();
    const middlewares = { use: vi.fn() };
    plugin.configResolved({ root: pluginRoot });
    plugin.configureServer({ middlewares });
    const protectionMiddleware = middlewares.use.mock.calls[0][0];
    const req = { url: '/bad%', method: 'GET' };
    const res = { statusCode: 200, end: vi.fn() };
    const next = vi.fn();

    // Act
    protectionMiddleware(req, res, next);

    // Assert
    expect(res.statusCode).toBe(400);
    expect(res.end).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  test('middleware plugin memanggil next untuk path biasa', () => {
    // Arrange
    const plugin = adminAuthPlugin();
    const middlewares = { use: vi.fn() };
    plugin.configResolved({ root: pluginRoot });
    plugin.configureServer({ middlewares });
    const protectionMiddleware = middlewares.use.mock.calls[0][0];
    const req = { url: '/customer/page', method: 'GET' };
    const res = { statusCode: 200, end: vi.fn() };
    const next = vi.fn();

    // Act
    protectionMiddleware(req, res, next);

    // Assert
    expect(res.statusCode).toBe(200);
    expect(res.end).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });
});

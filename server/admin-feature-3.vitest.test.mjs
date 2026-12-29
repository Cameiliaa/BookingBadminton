import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scryptSync } from 'node:crypto';
import express from 'express';

// Router asli; dependency yang diganti hanya email dan penyimpanan temp.
import { createAdminAuth } from './admin-auth.mjs';
import { closeTournamentDatabase, getTournamentDatabase } from './tournaments.mjs';

let folder;
let databasePath;
let server;
let base;
let validCookie;
let now;
const sentMail = [];

const salt = 'b'.repeat(32);
const credentials = {
  ADMIN_USERNAME: 'test-admin',
  ADMIN_PASSWORD_HASH: `${salt}:${scryptSync('test-password-123', salt, 64).toString('hex')}`
};

async function request(path, { method = 'GET', cookie = '', body, extraHeaders = {} } = {}) {
  const headers = { cookie, ...extraHeaders };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'badminton-admin-feature-3-'));
  databasePath = join(folder, 'tournaments.sqlite');
  now = 1_700_000_000_000;

  const db = getTournamentDatabase(folder, databasePath);
  const stamp = new Date(now).toISOString();
  db.prepare(`INSERT INTO tournaments (
    id, name, description, event_date, start_time, end_time, location, fee, min_payment,
    discount_label, discount_type, discount_value, discount_start, discount_end,
    registration_deadline, terms_json, extra_info, categories_json, extra_fields_json,
    requires_payment_proof, registration_open, is_active, poster, poster_type, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'turnamen-1', 'Turnamen Uji', 'Turnamen untuk unit test.', '2029-06-20',
    '08:00', '17:00', 'Arena Uji', 100000, 25000, '', 'amount', 0, '', '',
    '2029-06-10', '[]', '', '["Umum"]', '[]', 1, 1, 1, null, null, stamp, stamp
  );
  db.prepare(`INSERT INTO tournament_registrations (
    code, tournament_id, full_name, whatsapp, email, category, teammates_json, extra_data_json,
    proof, proof_type, payment_status, registration_status, payable_amount, amount_paid, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'REG001', 'turnamen-1', 'Peserta Uji', '+6281234567890', 'peserta@example.id',
    'Umum', '[]', '{}', null, null, 'Menunggu Pembayaran', 'Menunggu Konfirmasi',
    100000, 0, stamp
  );
  db.prepare(`INSERT INTO court_bookings (
    id, name, phone, email, details, court_slots_json, addons_json, total, proof_file_name,
    status, admin_note, payment_method, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'BHUB-UJI-1', 'Pelanggan Uji', '+6281234567890', 'booking@example.id',
    'Pesanan unit test', '[{"courtId":"court-1","courtName":"Lapangan 1","dateKey":"2029-06-20","time":"08:00 - 09:00","price":80000}]',
    '[]', 80000, '', 'Menunggu Verifikasi', '', 'Tunai', stamp
  );

  const app = express();
  app.use('/api/admin', createAdminAuth({
    root: folder,
    credentials,
    now: () => now,
    databasePath,
    sendMail: async message => sentMail.push(message)
  }));
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/admin`;

  const login = await request('/login', {
    method: 'POST',
    body: { username: 'test-admin', password: 'test-password-123' }
  });
  expect(login.status).toBe(200);
  validCookie = login.headers.get('set-cookie').split(';')[0];
});

afterAll(async () => {
  await new Promise(resolve => server?.close(resolve));
  closeTournamentDatabase(databasePath);
  await rm(folder, { recursive: true, force: true });
});

describe('Otorisasi endpoint admin turnamen', () => {
  const endpoints = [
    { name: 'GET daftar turnamen', path: '/tournaments' },
    { name: 'GET poster turnamen', path: '/tournaments/turnamen-1/poster' },
    { name: 'POST turnamen', path: '/tournaments', method: 'POST', body: {} },
    { name: 'PUT turnamen', path: '/tournaments/turnamen-1', method: 'PUT', body: {} },
    { name: 'DELETE turnamen', path: '/tournaments/turnamen-1', method: 'DELETE' }
  ];

  test.each(endpoints)('$name ditolak tanpa cookie', async endpoint => {
    // Arrange
    const options = { method: endpoint.method, body: endpoint.body };

    // Act
    const response = await request(endpoint.path, options);

    // Assert
    expect(response.status).toBe(401);
  });

  test.each(endpoints)('$name ditolak dengan cookie palsu', async endpoint => {
    // Arrange
    const fakeCookie = `bh_admin=${'a'.repeat(64)}`;
    const options = { method: endpoint.method, cookie: fakeCookie, body: endpoint.body };

    // Act
    const response = await request(endpoint.path, options);

    // Assert
    expect(response.status).toBe(401);
  });

  test('list turnamen dapat diakses sesi valid', async () => {
    // Arrange
    // no setup

    // Act
    const response = await request('/tournaments', { cookie: validCookie });

    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).tournaments).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'turnamen-1' })])
    );
  });

  test('POST turnamen valid menghasilkan 201', async () => {
    // Arrange
    const poster = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jYbkAAAAASUVORK5CYII=';
    const tournament = {
      name: 'Turnamen Baru',
      description: 'Turnamen admin.',
      eventDate: '2029-07-20',
      startTime: '08:00',
      endTime: '17:00',
      location: 'Arena Baru',
      fee: 50000,
      minPayment: 10000,
      registrationDeadline: '2029-07-10T23:59',
      categories: [{ name: 'Umum', teamSize: 1 }],
      terms: [],
      extraFields: [],
      poster
    };

    // Act
    const response = await request('/tournaments', {
      method: 'POST',
      cookie: validCookie,
      body: tournament
    });

    // Assert
    expect(response.status).toBe(201);
  });

  test('PUT turnamen valid menghasilkan 200', async () => {
    // Arrange
    const tournament = {
      name: 'Turnamen Uji Diubah',
      description: 'Deskripsi diubah.',
      eventDate: '2029-06-21',
      startTime: '09:00',
      endTime: '18:00',
      location: 'Arena Uji Baru',
      fee: 120000,
      minPayment: 30000,
      registrationDeadline: '2029-06-11T23:59',
      categories: [{ name: 'Umum', teamSize: 1 }],
      terms: [],
      extraFields: []
    };

    // Act
    const response = await request('/tournaments/turnamen-1', {
      method: 'PUT',
      cookie: validCookie,
      body: tournament
    });

    // Assert
    expect(response.status).toBe(200);
  });

  test('DELETE turnamen yang punya pendaftar menghasilkan 409', async () => {
    // Arrange
    // no setup

    // Act
    const response = await request('/tournaments/turnamen-1', {
      method: 'DELETE',
      cookie: validCookie
    });

    // Assert
    expect(response.status).toBe(409);
  });
});

describe('Otorisasi pendaftar turnamen', () => {
  const endpoints = [
    { name: 'GET daftar pendaftar', path: '/tournament-registrations' },
    { name: 'GET pendaftar', path: '/tournament-registrations/1' },
    { name: 'GET bukti pendaftar', path: '/tournament-registrations/1/proof' },
    { name: 'PATCH status pendaftar', path: '/tournament-registrations/1/status', method: 'PATCH', body: {} }
  ];

  test.each(endpoints)('$name ditolak tanpa cookie', async endpoint => {
    // Arrange
    // no setup

    // Act
    const response = await request(endpoint.path, {
      method: endpoint.method,
      body: endpoint.body
    });

    // Assert
    expect(response.status).toBe(401);
  });

  test.each(endpoints)('$name ditolak dengan cookie palsu', async endpoint => {
    // Arrange
    const fakeCookie = `bh_admin=${'f'.repeat(64)}`;

    // Act
    const response = await request(endpoint.path, {
      method: endpoint.method,
      cookie: fakeCookie,
      body: endpoint.body
    });

    // Assert
    expect(response.status).toBe(401);
  });

  test('daftar pendaftar dapat diakses sesi valid', async () => {
    // Arrange
    // no setup

    // Act
    const response = await request('/tournament-registrations', { cookie: validCookie });

    // Assert
    expect(response.status).toBe(200);
  });

  test('PATCH status pendaftar valid menghasilkan 200', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const registration = db.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('REG001');

    // Act
    const response = await request(`/tournament-registrations/${registration.id}/status`, {
      method: 'PATCH',
      cookie: validCookie,
      body: { paymentStatus: 'Lunas', registrationStatus: 'Diterima' }
    });

    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(true);
  });
});

describe('Otorisasi endpoint booking admin', () => {
  const endpoints = [
    { name: 'GET booking', path: '/bookings' },
    { name: 'POST booking', path: '/bookings', method: 'POST', body: {} },
    { name: 'PATCH booking', path: '/bookings/BHUB-UJI-1/status', method: 'PATCH', body: {} }
  ];

  test.each(endpoints)('$name ditolak tanpa cookie', async endpoint => {
    // Arrange
    // no setup

    // Act
    const response = await request(endpoint.path, {
      method: endpoint.method,
      body: endpoint.body
    });

    // Assert
    expect(response.status).toBe(401);
  });

  test.each(endpoints)('$name ditolak dengan cookie palsu', async endpoint => {
    // Arrange
    const fakeCookie = `bh_admin=${'c'.repeat(64)}`;

    // Act
    const response = await request(endpoint.path, {
      method: endpoint.method,
      cookie: fakeCookie,
      body: endpoint.body
    });

    // Assert
    expect(response.status).toBe(401);
  });

  test('GET booking dapat diakses sesi valid', async () => {
    // Arrange
    // no setup

    // Act
    const response = await request('/bookings', { cookie: validCookie });

    // Assert
    expect(response.status).toBe(200);
  });

  test('PATCH status booking valid menghasilkan 200', async () => {
    // Arrange
    // no setup

    // Act
    const response = await request('/bookings/BHUB-UJI-1/status', {
      method: 'PATCH',
      cookie: validCookie,
      body: { status: 'LUNAS', adminNote: 'Pembayaran diterima', courtSlots: [
        { courtId: 'court-1', courtName: 'Lapangan 1', dateKey: '2029-06-20', time: '08:00 - 09:00', price: 80000 }
      ] }
    });

    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(true);
  });
});

describe('Sesi kedaluwarsa pada semua router admin', () => {
  test('token sesi kedaluwarsa ditolak pada turnamen, pendaftar, dan booking', async () => {
    // Arrange
    now += 8 * 60 * 60 * 1000 + 1;

    // Act
    const tournamentResponse = await request('/tournaments', { cookie: validCookie });
    const registrationResponse = await request('/tournament-registrations', { cookie: validCookie });
    const bookingResponse = await request('/bookings', { cookie: validCookie });

    // Assert
    expect(tournamentResponse.status).toBe(401);
    expect(registrationResponse.status).toBe(401);
    expect(bookingResponse.status).toBe(401);
  });
});

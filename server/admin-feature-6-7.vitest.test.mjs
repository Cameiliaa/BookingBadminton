import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scryptSync } from 'node:crypto';
import express from 'express';

import { createAdminAuth } from './admin-auth.mjs';
import { closeTournamentDatabase, getTournamentDatabase } from './tournaments.mjs';

let folder, databasePath, server, base, cookie;
const sentMail = [];
const salt = 'd'.repeat(32);
const poster = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jYbkAAAAASUVORK5CYII=';

async function request(path, { method = 'GET', body } = {}) {
  return fetch(`${base}${path}`, {
    method,
    headers: { cookie, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

function validTournament(overrides = {}) {
  return {
    name: 'Turnamen Uji',
    description: 'Turnamen fitur 6.',
    eventDate: '2030-06-20',
    startTime: '08:00',
    endTime: '17:00',
    location: 'Arena Uji',
    fee: 100000,
    minPayment: 25000,
    registrationDeadline: '2030-06-10T23:59',
    categories: [{ name: 'Umum', teamSize: 1 }],
    terms: [],
    extraFields: [],
    poster,
    ...overrides
  };
}

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'badminton-feature-6-7-'));
  databasePath = join(folder, 'feature.sqlite');
  const db = getTournamentDatabase(folder, databasePath);
  const stamp = new Date('2029-01-01T00:00:00.000Z').toISOString();
  db.prepare(`INSERT INTO tournaments (
    id,name,description,event_date,start_time,end_time,location,fee,min_payment,
    discount_label,discount_type,discount_value,discount_start,discount_end,
    registration_deadline,terms_json,extra_info,categories_json,extra_fields_json,
    requires_payment_proof,registration_open,is_active,poster,poster_type,created_at,updated_at
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    't-1', 'Turnamen Satu', 'Deskripsi satu', '2030-06-20', '08:00', '17:00', 'Arena',
    100000, 25000, '', 'amount', 0, '', '', '2030-06-10T23:59', '[]', '',
    '[{"name":"Umum","teamSize":1}]', '[]', 1, 1, 1, Buffer.from('poster'), 'image/png', stamp, stamp
  );
  db.prepare(`INSERT INTO tournament_registrations (
    code,tournament_id,full_name,whatsapp,email,category,teammates_json,extra_data_json,
    proof,proof_type,payment_status,registration_status,payable_amount,amount_paid,created_at
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    'REG-1', 't-1', 'Ayu Pendaftar', '+628123456789', 'ayu@example.id', 'Umum',
    '[]', '{}', Buffer.from('proof'), 'image/png', 'Menunggu Verifikasi',
    'Menunggu Konfirmasi', 100000, 0, stamp
  );

  const app = express();
  app.use('/api/admin', createAdminAuth({
    root: folder,
    databasePath,
    credentials: {
      ADMIN_USERNAME: 'test-admin',
      ADMIN_PASSWORD_HASH: `${salt}:${scryptSync('test-password-123', salt, 64).toString('hex')}`
    },
    sendMail: async message => sentMail.push(message)
  }));
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/admin`;
  const login = await fetch(`${base}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'test-admin', password: 'test-password-123' })
  });
  cookie = login.headers.get('set-cookie').split(';')[0];
});

beforeEach(() => {
  sentMail.length = 0;
});

afterAll(async () => {
  await new Promise(resolve => server?.close(resolve));
  closeTournamentDatabase(databasePath);
  await rm(folder, { recursive: true, force: true });
});

describe('Fitur 6 - kelola turnamen', () => {
  test('buat turnamen valid menghasilkan 201', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/tournaments', { method: 'POST', body: validTournament({ name: 'Turnamen Dibuat' }) });
    // Assert
    expect(response.status).toBe(201);
  });

  test('ubah turnamen valid menghasilkan 200', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/tournaments/t-1', {
      method: 'PUT',
      body: validTournament({ name: 'Turnamen Diubah', poster: undefined })
    });
    // Assert
    expect(response.status).toBe(200);
  });

  test('nonaktifkan turnamen menghasilkan 200', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/tournaments/t-1', {
      method: 'PUT',
      body: validTournament({ name: 'Turnamen Nonaktif', poster: undefined, isActive: false })
    });
    // Assert
    expect(response.status).toBe(200);
  });

  test('buka pendaftaran turnamen menghasilkan 200', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/tournaments/t-1', {
      method: 'PUT',
      body: validTournament({ name: 'Turnamen Dibuka', poster: undefined, registrationOpen: true })
    });
    // Assert
    expect(response.status).toBe(200);
  });

  test('tutup pendaftaran turnamen menghasilkan 200', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/tournaments/t-1', {
      method: 'PUT',
      body: validTournament({ name: 'Turnamen Ditutup', poster: undefined, registrationOpen: false })
    });
    // Assert
    expect(response.status).toBe(200);
  });

  test('poster lebih dari 5 MB menghasilkan 400', async () => {
    // Arrange
    const oversized = `data:image/png;base64,${'A'.repeat(7 * 1024 * 1024)}`;
    // Act
    const response = await request('/tournaments', {
      method: 'POST',
      body: validTournament({ name: 'Poster Terlalu Besar', poster: oversized })
    });
    // Assert
    expect(response.status).toBe(400);
  });

  test('hapus turnamen dengan pendaftar menghasilkan 409', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/tournaments/t-1', { method: 'DELETE' });
    // Assert
    expect(response.status).toBe(409);
  });

  test('hapus turnamen tanpa pendaftar menghasilkan 200', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const stamp = new Date().toISOString();
    db.prepare(`INSERT INTO tournaments (
      id,name,description,event_date,start_time,end_time,location,fee,min_payment,
      registration_deadline,terms_json,extra_info,categories_json,extra_fields_json,
      requires_payment_proof,registration_open,is_active,created_at,updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      't-empty', 'Tanpa Pendaftar', 'Deskripsi', '2031-01-01', '08:00', '10:00', 'Arena',
      0, 0, '2031-01-01T23:59', '[]', '', '[]', '[]', 0, 1, 1, stamp, stamp
    );
    // Act
    const response = await request('/tournaments/t-empty', { method: 'DELETE' });
    // Assert
    expect(response.status).toBe(200);
  });
});

describe('Fitur 7 - data pendaftar turnamen', () => {
  test('cari/detail pendaftar melalui router admin menghasilkan 200', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const row = db.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('REG-1');

    // Act
    const list = await request('/tournament-registrations');
    const detail = await request(`/tournament-registrations/${row.id}`);

    // Assert
    expect(list.status).toBe(200);
    expect(detail.status).toBe(200);
  });

  test('filter pendaftar dilakukan pada data respons', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/tournament-registrations');
    const result = await response.json();
    const filtered = result.registrations.filter(row => row.fullName.toLowerCase().includes('ayu'));

    // Assert
    expect(response.status).toBe(200);
    expect(filtered).toHaveLength(1);
  });

  test('bukti pembayaran pendaftar dapat diambil', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const row = db.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('REG-1');

    // Act
    const response = await fetch(`${base}/tournament-registrations/${row.id}/proof`, {
      headers: { cookie }
    });

    // Assert
    expect(response.status).toBe(200);
  });

  test('ubah status pendaftar Diterima mengirim email', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const row = db.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('REG-1');
    // Act
    const response = await request(`/tournament-registrations/${row.id}/status`, {
      method: 'PATCH',
      body: { paymentStatus: 'Lunas', registrationStatus: 'Diterima' }
    });
    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(true);
  });

  test('ubah status pendaftar Ditolak mengirim email', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const row = db.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('REG-1');
    // Act
    const response = await request(`/tournament-registrations/${row.id}/status`, {
      method: 'PATCH',
      body: { paymentStatus: 'Ditolak', registrationStatus: 'Ditolak' }
    });
    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(true);
  });

  test('status pendaftar tidak valid menghasilkan 400', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const row = db.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('REG-1');
    // Act
    const response = await request(`/tournament-registrations/${row.id}/status`, {
      method: 'PATCH',
      body: { paymentStatus: 'Status Aneh', registrationStatus: 'Status Aneh' }
    });
    // Assert
    expect(response.status).toBe(400);
  });

  test('email pendaftar gagal tetap menyimpan status', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    const row = db.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('REG-1');
    const failFolder = await mkdtemp(join(tmpdir(), 'badminton-f7-email-fail-'));
    const failDbPath = join(failFolder, 'fail.sqlite');
    const failDb = getTournamentDatabase(failFolder, failDbPath);
    failDb.prepare(`INSERT INTO tournaments (
      id,name,description,event_date,start_time,end_time,location,fee,min_payment,registration_deadline,
      terms_json,extra_info,categories_json,extra_fields_json,requires_payment_proof,registration_open,is_active,created_at,updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      'fail-t', 'Fail', 'Fail', '2032-01-01', '08:00', '10:00', 'Arena', 0, 0,
      '2032-01-01T23:59', '[]', '', '[]', '[]', 0, 1, 1, new Date().toISOString(), new Date().toISOString()
    );
    failDb.prepare(`INSERT INTO tournament_registrations (
      code,tournament_id,full_name,whatsapp,email,category,payment_status,registration_status,created_at
    ) VALUES (?,?,?,?,?,?,?,?,?)`).run(
      'FAIL-1', 'fail-t', 'Peserta Gagal', '+628123456789', 'fail@example.id', 'Umum',
      'Menunggu Pembayaran', 'Menunggu Konfirmasi', new Date().toISOString()
    );
    const failRow = failDb.prepare('SELECT id FROM tournament_registrations WHERE code=?').get('FAIL-1');
    const app = express();
    app.use('/api/admin', createAdminAuth({
      root: failFolder,
      databasePath: failDbPath,
      credentials: {
        ADMIN_USERNAME: 'test-admin',
        ADMIN_PASSWORD_HASH: `${salt}:${scryptSync('test-password-123', salt, 64).toString('hex')}`
      },
      sendMail: async () => { throw new Error('SMTP palsu gagal'); }
    }));
    const failServer = app.listen(0, '127.0.0.1');
    await new Promise(resolve => failServer.once('listening', resolve));
    const failBase = `http://127.0.0.1:${failServer.address().port}/api/admin`;
    const login = await fetch(`${failBase}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'test-admin', password: 'test-password-123' })
    });
    const failCookie = login.headers.get('set-cookie').split(';')[0];

    // Act
    const response = await fetch(`${failBase}/tournament-registrations/${failRow.id}/status`, {
      method: 'PATCH',
      headers: { cookie: failCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentStatus: 'Lunas', registrationStatus: 'Diterima' })
    });

    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(false);
    await new Promise(resolve => failServer.close(resolve));
    closeTournamentDatabase(failDbPath);
    await rm(failFolder, { recursive: true, force: true });
  });
});

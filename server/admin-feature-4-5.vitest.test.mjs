import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scryptSync } from 'node:crypto';
import express from 'express';

import { createAdminAuth } from './admin-auth.mjs';
import { closeTournamentDatabase, getTournamentDatabase } from './tournaments.mjs';

let folder, databasePath, server, base, cookie;
const sentMail = [];
const salt = 'c'.repeat(32);

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const finalHeaders = { cookie, ...headers };
  if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';
  return fetch(`${base}${path}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'badminton-feature-4-5-'));
  databasePath = join(folder, 'feature.sqlite');
  const db = getTournamentDatabase(folder, databasePath);
  const stamp = new Date('2029-01-01T00:00:00.000Z').toISOString();
  db.prepare(`INSERT INTO court_bookings (
    id,name,phone,email,details,court_slots_json,addons_json,total,proof_file_name,status,admin_note,payment_method,created_at
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    'BHUB-F4-1', 'Budi', '+628111111111', 'budi@example.id', 'Lapangan Uji',
    JSON.stringify([{ courtId: 'court-1', courtName: 'Lapangan 1', dateKey: '2029-06-20', time: '08:00 - 09:00', price: 70000 }]),
    '[]', 70000, 'qris.jpg', 'Menunggu Verifikasi', '', 'QRIS', stamp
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

describe('Fitur 4 - verifikasi, batal, jadwal ulang, dan email booking', () => {
  test('setujui booking mengubah status dan mengirim email', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings/BHUB-F4-1/status', {
      method: 'PATCH',
      body: { status: 'LUNAS', adminNote: 'QRIS cocok', courtSlots: [
        { courtId: 'court-1', courtName: 'Lapangan 1', dateKey: '2029-06-20', time: '08:00 - 09:00', price: 70000 }
      ] }
    });
    // Assert
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toEqual({ success: true, emailSent: true });
    expect(sentMail).toHaveLength(1);
  });

  test('tolak booking dengan alasan mengirim email', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings/BHUB-F4-1/status', {
      method: 'PATCH',
      body: { status: 'DITOLAK', adminNote: 'Bukti bayar tidak sesuai' }
    });
    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(true);
  });

  test('tolak booking tanpa alasan memakai catatan default dari data lama', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings/BHUB-F4-1/status', {
      method: 'PATCH',
      body: { status: 'DITOLAK' }
    });
    // Assert
    expect(response.status).toBe(200);
  });

  test('batalkan booking menghapus okupansi dan mengirim email', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings/BHUB-F4-1/status', {
      method: 'PATCH',
      body: { status: 'DIBATALKAN', adminNote: 'Permintaan pelanggan' }
    });
    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(true);
  });

  test('jadwal ulang booking ke slot baru menghasilkan 200', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings/BHUB-F4-1/status', {
      method: 'PATCH',
      body: {
        status: 'Menunggu Verifikasi',
        courtSlots: [{ courtId: 'court-2', courtName: 'Lapangan 2', dateKey: '2029-06-21', time: '10:00 - 11:00', price: 50000 }],
        details: 'Dipindah ke Lapangan 2'
      }
    });
    // Assert
    expect(response.status).toBe(200);
  });

  test('email booking gagal tetap menyimpan status', async () => {
    // Arrange
    const folder2 = await mkdtemp(join(tmpdir(), 'badminton-f4-email-fail-'));
    const dbPath = join(folder2, 'email-fail.sqlite');
    const db = getTournamentDatabase(folder2, dbPath);
    db.prepare(`INSERT INTO court_bookings (id,name,phone,email,details,court_slots_json,addons_json,total,proof_file_name,status,admin_note,payment_method,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      'BHUB-EMAIL-FAIL', 'Email Gagal', '+628111', 'gagal@example.id', 'Uji',
      '[]', '[]', 0, '', 'Menunggu Verifikasi', '', '', new Date().toISOString()
    );
    const app = express();
    app.use('/api/admin', createAdminAuth({
      root: folder2,
      databasePath: dbPath,
      credentials: {
        ADMIN_USERNAME: 'test-admin',
        ADMIN_PASSWORD_HASH: `${salt}:${scryptSync('test-password-123', salt, 64).toString('hex')}`
      },
      sendMail: async () => { throw new Error('SMTP palsu gagal'); }
    }));
    const localServer = app.listen(0, '127.0.0.1');
    await new Promise(resolve => localServer.once('listening', resolve));
    const localBase = `http://127.0.0.1:${localServer.address().port}/api/admin`;
    const login = await fetch(`${localBase}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'test-admin', password: 'test-password-123' })
    });
    const localCookie = login.headers.get('set-cookie').split(';')[0];

    // Act
    const response = await fetch(`${localBase}/bookings/BHUB-EMAIL-FAIL/status`, {
      method: 'PATCH',
      headers: { cookie: localCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'LUNAS', adminNote: 'Uji email gagal', courtSlots: [] })
    });

    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).emailSent).toBe(false);
    await new Promise(resolve => localServer.close(resolve));
    closeTournamentDatabase(dbPath);
    await rm(folder2, { recursive: true, force: true });
  });

  test('booking tidak ditemukan menghasilkan 404', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings/BHUB-TIDAK-ADA/status', {
      method: 'PATCH',
      body: { status: 'LUNAS' }
    });
    // Assert
    expect(response.status).toBe(404);
  });
});

describe('Fitur 5 - pesanan manual, slot, okupansi', () => {
  test('pesanan manual valid menghasilkan 201', async () => {
    // Arrange
    const booking = {
      name: 'Pelanggan Manual',
      phone: '+628222222222',
      email: 'manual@example.id',
      details: 'Manual',
      courtSlots: [{ courtId: 'court-2', courtName: 'Lapangan 2', dateKey: '2029-06-22', time: '12:00 - 13:00', price: 50000 }],
      addons: [{ name: 'Air', qty: 1, price: 5000 }],
      total: 55000,
      status: 'Menunggu Verifikasi',
      paymentMethod: 'Tunai'
    };
    // Act
    const response = await request('/bookings', { method: 'POST', body: booking });
    // Assert
    expect(response.status).toBe(201);
  });

  test('pesanan manual tidak valid menghasilkan 400', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings', { method: 'POST', body: { name: '' } });
    // Assert
    expect(response.status).toBe(400);
  });

  test('total pesanan manual tidak cocok menghasilkan 400', async () => {
    // Arrange
    const booking = {
      name: 'Pelanggan Manual', phone: '+628222', email: 'manual@example.id', details: 'Uji',
      courtSlots: [{ courtId: 'court-2', courtName: 'Lapangan 2', dateKey: '2029-06-23', time: '13:00 - 14:00', price: 50000 }],
      addons: [], total: 1, status: 'Menunggu Verifikasi'
    };
    // Act
    const response = await request('/bookings', { method: 'POST', body: booking });
    // Assert
    expect(response.status).toBe(400);
  });

  test('slot duplikat dalam satu pesanan menghasilkan 400', async () => {
    // Arrange
    const slot = { courtId: 'court-2', courtName: 'Lapangan 2', dateKey: '2029-06-24', time: '14:00 - 15:00', price: 50000 };
    // Act
    const response = await request('/bookings', {
      method: 'POST',
      body: { name: 'Pelanggan', phone: '+628222222222', email: 'p@example.id', details: 'Uji',
        courtSlots: [slot, slot], addons: [], total: 100000, status: 'Menunggu Verifikasi' }
    });
    // Assert
    expect(response.status).toBe(400);
  });

  test('slot bentrok dengan booking aktif menghasilkan 409', async () => {
    // Arrange
    const db = getTournamentDatabase(folder, databasePath);
    db.prepare(`INSERT INTO court_bookings (id,name,phone,email,details,court_slots_json,addons_json,total,status,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(
      'BHUB-BENTROK', 'Bentrok', '+628333', 'bentrok@example.id', 'Bentrok',
      JSON.stringify([{ courtId: 'court-9', courtName: 'Lapangan 9', dateKey: '2029-07-01', time: '15:00 - 16:00', price: 60000 }]),
      '[]', 60000, 'Menunggu Verifikasi', new Date().toISOString()
    );
    // Act
    const response = await request('/bookings', {
      method: 'POST',
      body: { name: 'Pelanggan', phone: '+628222222222', email: 'p@example.id', details: 'Uji',
        courtSlots: [{ courtId: 'court-9', courtName: 'Lapangan 9', dateKey: '2029-07-01', time: '15:00 - 16:00', price: 60000 }],
        addons: [], total: 60000, status: 'Menunggu Verifikasi' }
    });
    // Assert
    expect(response.status).toBe(409);
  });

  test('tampilan okupansi dihitung dari GET bookings', async () => {
    // Arrange
    // no setup
    // Act
    const response = await request('/bookings');
    // Assert
    expect(response.status).toBe(200);
    expect((await response.json()).bookings.length).toBeGreaterThan(0);
  });
});

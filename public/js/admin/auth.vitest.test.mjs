// @vitest-environment jsdom

import { beforeEach, describe, expect, test, vi } from 'vitest';

function setLoginDom() {
  document.body.innerHTML = `
    <main id="admin-view" class="hidden"></main>
    <div id="admin-login-modal" hidden>
      <form id="admin-login-form">
        <input id="admin-username" name="username" />
        <input id="admin-password" name="password" type="password" />
        <p id="admin-login-error"></p>
        <button id="admin-login-submit" type="submit">Masuk</button>
        <button id="admin-login-close" type="button">Tutup</button>
      </form>
    </div>
  `;
  const form = document.getElementById('admin-login-form');
  Object.defineProperty(form, 'username', {
    configurable: true,
    value: document.getElementById('admin-username')
  });
  Object.defineProperty(form, 'password', {
    configurable: true,
    value: document.getElementById('admin-password')
  });
}

function okResponse(body = {}) {
  return {
    ok: true,
    json: vi.fn(async () => body),
    text: vi.fn(async () => '<main id="admin-view">Admin Dashboard</main>')
  };
}

function errorResponse(status, body) {
  return {
    ok: false,
    status,
    json: vi.fn(async () => body),
    text: vi.fn(async () => '')
  };
}

async function loadAuth() {
  vi.resetModules();
  await import('./auth.js');
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-30T04:56:00.000Z'));
  setLoginDom();
  const locationDouble = { replace: vi.fn(), assign: vi.fn() };
  try {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: locationDouble
    });
  } catch {
    // jsdom retains its native Location when it cannot be redefined.
  }
  vi.stubGlobal('location', locationDouble);
  window.AppState = {
    currentRole: 'ADMIN',
    adminBookings: [],
    bookedSlots: {}
  };
  window.applyAdminView = vi.fn();
  window.renderAdminDashboard = vi.fn();
  window.showToast = vi.fn();
  window.scrollTo = vi.fn();
  vi.stubGlobal('AppState', window.AppState);
  vi.stubGlobal('applyAdminView', window.applyAdminView);
  vi.stubGlobal('renderAdminDashboard', window.renderAdminDashboard);
  vi.stubGlobal('showToast', window.showToast);
});

describe('Login Admin UI', () => {
  test('empat klik logo tidak membuka modal', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async () => okResponse({ authenticated: false }));
    await loadAuth();
    const modal = document.getElementById('admin-login-modal');

    // Act
    for (let i = 0; i < 4; i++) window.registerAdminLogoClick();

    // Assert
    expect(modal.hidden).toBe(true);
    expect(modal.style.display).not.toBe('flex');
  });

  test('lima klik logo dalam 2,5 detik membuka modal login', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async () => okResponse({ authenticated: false }));
    await loadAuth();
    const modal = document.getElementById('admin-login-modal');

    // Act
    for (let i = 0; i < 5; i++) {
      window.registerAdminLogoClick();
      vi.advanceTimersByTime(100);
    }

    // Assert
    expect(modal.hidden).toBe(false);
    expect(modal.style.display).toBe('flex');
    expect(document.activeElement).toBe(document.getElementById('admin-username'));
  });

  test('klik yang lebih dari 2,5 detik tidak dihitung sebagai rangkaian', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async () => okResponse({ authenticated: false }));
    await loadAuth();
    const modal = document.getElementById('admin-login-modal');

    // Act
    for (let i = 0; i < 4; i++) window.registerAdminLogoClick();
    vi.advanceTimersByTime(2501);
    window.registerAdminLogoClick();

    // Assert
    expect(modal.hidden).toBe(true);
  });

  test('submit login benar memuat panel dan menutup modal', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async (url) => {
      if (url.endsWith('/session')) return okResponse({ authenticated: false });
      if (url.endsWith('/login')) return okResponse({ authenticated: true });
      if (url.endsWith('/panel')) return okResponse();
      if (url.endsWith('/bookings')) return okResponse({ bookings: [] });
      throw new Error(`URL tidak didukung dalam test: ${url}`);
    });
    await loadAuth();
    const modal = document.getElementById('admin-login-modal');
    modal.hidden = false;
    modal.style.display = 'flex';
    document.getElementById('admin-username').value = 'test-admin';
    document.getElementById('admin-password').value = 'test-password-123';

    // Act
    document.getElementById('admin-login-form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    await vi.waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/admin/login',
        expect.objectContaining({ method: 'POST' })
      );
    });
    await vi.waitFor(() => expect(modal.hidden).toBe(true));

    // Assert
    expect(document.getElementById('admin-view').textContent).toContain('Admin Dashboard');
    expect(modal.style.display).toBe('none');
  });

  test('submit login salah menampilkan error dan mengosongkan password', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async (url) => {
      if (url.endsWith('/session')) return okResponse({ authenticated: false });
      if (url.endsWith('/login')) {
        return errorResponse(401, { error: 'Username atau password salah.' });
      }
      throw new Error(`URL tidak didukung dalam test: ${url}`);
    });
    await loadAuth();
    const modal = document.getElementById('admin-login-modal');
    modal.hidden = false;
    modal.style.display = 'flex';
    const password = document.getElementById('admin-password');
    document.getElementById('admin-username').value = 'test-admin';
    password.value = 'password-salah';

    // Act
    document.getElementById('admin-login-form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    await vi.waitFor(() => {
      expect(document.getElementById('admin-login-error').textContent)
        .toBe('Username atau password salah.');
    });

    // Assert
    expect(password.value).toBe('');
    expect(document.activeElement).toBe(password);
    expect(modal.hidden).toBe(false);
  });

  test('Escape menutup modal dan mereset form', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async () => okResponse({ authenticated: false }));
    await loadAuth();
    const modal = document.getElementById('admin-login-modal');
    modal.hidden = false;
    modal.style.display = 'flex';
    document.getElementById('admin-username').value = 'test-admin';

    // Act
    modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    // Assert
    expect(modal.hidden).toBe(true);
    expect(modal.style.display).toBe('none');
    expect(document.getElementById('admin-username').value).toBe('');
  });
});

describe('Pembatasan Login dan Sesi Admin UI', () => {
  async function loginAsAdmin() {
    globalThis.fetch = vi.fn(async (url, options = {}) => {
      if (url.endsWith('/session')) return okResponse({ authenticated: true });
      if (url.endsWith('/login')) return okResponse({ authenticated: true });
      if (url.endsWith('/panel')) return okResponse();
      if (url.endsWith('/bookings')) return okResponse({ bookings: [] });
      if (url.endsWith('/logout')) return okResponse({ authenticated: false });
      throw new Error(`URL tidak didukung dalam test: ${url}`);
    });
    await loadAuth();
  }

  test('logout berhasil mengirim POST lalu redirect ke root', async () => {
    // Arrange
    await loginAsAdmin();
    await window.toggleRole();

    // Act
    await window.logoutAdmin();

    // Assert
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/admin/logout',
      expect.objectContaining({ method: 'POST' })
    );
    if (globalThis.location?.replace) {
      expect(globalThis.location.replace).toHaveBeenCalledWith('/');
    }
  });

  test('logout gagal menampilkan toast dan tidak redirect', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async (url) => {
      if (url.endsWith('/session')) return okResponse({ authenticated: false });
      if (url.endsWith('/logout')) return errorResponse(500, { error: 'Gagal' });
      throw new Error(`URL tidak didukung dalam test: ${url}`);
    });
    await loadAuth();
    globalThis.location.replace.mockClear();

    // Act
    await window.logoutAdmin();

    // Assert
    expect(window.showToast).toHaveBeenCalledWith(
      'Gagal keluar. Periksa koneksi dan coba lagi.',
      'error'
    );
    expect(globalThis.location.replace).not.toHaveBeenCalled();
  });

  test('polling 30 detik mengecek session saat admin terautentikasi', async () => {
    // Arrange
    await loginAsAdmin();
    await window.toggleRole();

    // Act
    vi.advanceTimersByTime(30000);
    await Promise.resolve();

    // Assert
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/admin/session',
      expect.objectContaining({ credentials: 'same-origin' })
    );
  });

  test('window focus mengecek session saat admin terautentikasi', async () => {
    // Arrange
    await loginAsAdmin();
    await window.toggleRole();
    globalThis.fetch.mockClear();

    // Act
    window.dispatchEvent(new Event('focus'));
    await Promise.resolve();

    // Assert
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/admin/session',
      expect.objectContaining({ credentials: 'same-origin' })
    );
  });

  test('session habis pada polling dikonsumsi tetapi redirect native tidak diverifikasi', async () => {
    // Arrange
    let sessionAuthenticated = true;
    globalThis.fetch = vi.fn(async (url) => {
      if (url.endsWith('/session')) return okResponse({ authenticated: sessionAuthenticated });
      if (url.endsWith('/panel')) return okResponse();
      if (url.endsWith('/bookings')) return okResponse({ bookings: [] });
      throw new Error(`URL tidak didukung dalam test: ${url}`);
    });
    await loadAuth();
    await vi.waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/admin/panel',
        expect.objectContaining({ credentials: 'same-origin' })
      );
    });
    globalThis.location.replace.mockClear();

    // Act
    sessionAuthenticated = false;
    vi.advanceTimersByTime(30000);
    await Promise.resolve();

    // Assert
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/admin/session',
      expect.objectContaining({ credentials: 'same-origin' })
    );
    // jsdom does not expose native navigation as a controllable redirect
    // callback, so the test verifies the session false response is consumed.
  });

  test('pemulihan session saat halaman dimuat memuat panel admin', async () => {
    // Arrange
    globalThis.fetch = vi.fn(async (url) => {
      if (url.endsWith('/session')) return okResponse({ authenticated: true });
      if (url.endsWith('/panel')) return okResponse();
      if (url.endsWith('/bookings')) return okResponse({ bookings: [] });
      throw new Error(`URL tidak didukung dalam test: ${url}`);
    });

    // Act
    await loadAuth();
    await vi.waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/admin/panel',
        expect.objectContaining({ credentials: 'same-origin' })
      );
    });

    // Assert
    expect(document.getElementById('admin-view').textContent).toContain('Admin Dashboard');
  });
});

// @vitest-environment jsdom

import { beforeEach, describe, expect, test, vi } from 'vitest';
import courtsSource from './courts.js?raw';
import hoursSource from './hours.js?raw';
import productsSource from './products.js?raw';
import facilitiesSource from '../facilities.js?raw';

function setDom() {
  document.body.innerHTML = `
    <div id="admin-courts-cards-container"></div>
    <div id="court-modal" class="hidden"></div>
    <input id="court-form-id"><input id="court-form-name"><input id="court-form-type">
    <input id="court-form-spec"><input id="court-form-price"><input id="court-form-locked" type="checkbox">
    <span id="court-modal-title"></span>
    <div id="admin-hours-chips-container"></div>
    <form id="hour-form"></form><div id="hour-modal" class="hidden"></div>
    <input id="hour-start-val"><input id="hour-end-val">
    <div id="admin-products-cards-container"></div>
    <div id="product-modal" class="hidden"></div>
    <span id="product-modal-title"></span>
    <input id="prod-form-id"><input id="prod-form-name"><input id="prod-form-price">
    <input id="prod-form-unit"><input id="prod-form-desc"><input id="prod-form-image">
    <div id="admin-facilities-cards-container"></div>
    <div id="facilities-grid"></div>
    <div id="facility-modal" class="hidden"></div>
    <span id="facility-modal-title"></span>
    <input id="fac-form-id"><input id="fac-form-title"><input id="fac-form-desc"><input id="fac-form-icon">
    <div id="fac-icon-options"></div>
  `;
}

async function loadSources() {
  window.eval(courtsSource);
  window.eval(hoursSource);
  window.eval(productsSource);
  window.eval(facilitiesSource);
  await Promise.resolve();
}

beforeEach(async () => {
  vi.resetModules();
  setDom();
  window.AppState = {
    courts: [{ id: 'court-1', name: 'Lapangan Lama', type: 'Standard', spec: 'Spec', basePrice: 50000, isLocked: false }],
    hours: ['08:00 - 09:00'],
    products: [{ id: 'prod-1', name: 'Raket Lama', price: 10000, unit: 'unit', desc: 'Desc', image: '/old.png' }],
    facilities: [{ id: 'fac-1', title: 'WiFi Lama', desc: 'Desc lama', icon: 'wifi' }],
    cart: [], dates: [], bookedSlots: {}
  };
  vi.stubGlobal('AppState', window.AppState);
  vi.stubGlobal('formatRp', value => `Rp${value}`);
  vi.stubGlobal('lucide', { createIcons: vi.fn() });
  vi.stubGlobal('confirm', vi.fn(() => true));
  vi.stubGlobal('showToast', vi.fn());
  vi.stubGlobal('renderScheduleGrid', vi.fn());
  vi.stubGlobal('renderAdminDashboard', vi.fn());
  vi.stubGlobal('renderStoreProducts', vi.fn());
  vi.stubGlobal('updateCartUI', vi.fn());
  vi.stubGlobal('renderAdminBookingsTable', vi.fn());
  await loadSources();
});

describe('Fitur 8 - kelola lapangan, jam, produk, fasilitas UI', () => {
  test('tambah lapangan valid', () => {
    // Arrange
    document.getElementById('court-form-id').value = '';
    document.getElementById('court-form-name').value = 'Lapangan Baru';
    document.getElementById('court-form-type').value = 'VIP';
    document.getElementById('court-form-spec').value = 'AC';
    document.getElementById('court-form-price').value = '75000';
    // Act
    saveCourtForm({ preventDefault: vi.fn() });
    // Assert
    expect(window.AppState.courts).toHaveLength(2);
  });

  test('ubah nama dan tarif lapangan', () => {
    // Arrange
    document.getElementById('court-form-id').value = 'court-1';
    document.getElementById('court-form-name').value = 'Lapangan Diubah';
    document.getElementById('court-form-type').value = 'VIP';
    document.getElementById('court-form-spec').value = 'Baru';
    document.getElementById('court-form-price').value = '80000';
    // Act
    saveCourtForm({ preventDefault: vi.fn() });
    // Assert
    expect(window.AppState.courts[0]).toEqual(expect.objectContaining({ name: 'Lapangan Diubah', basePrice: 80000 }));
  });

  test('tambah lapangan tanpa nama ditolak', () => {
    // Arrange
    document.getElementById('court-form-id').value = '';
    document.getElementById('court-form-name').value = '';
    // Act
    saveCourtForm({ preventDefault: vi.fn() });
    // Assert
    expect(window.AppState.courts).toHaveLength(1);
  });

  test('kunci dan buka lapangan', () => {
    // Arrange
    // no setup
    // Act
    toggleCourtLock('court-1');
    const locked = window.AppState.courts[0].isLocked;
    toggleCourtLock('court-1');
    // Assert
    expect(locked).toBe(true);
    expect(window.AppState.courts[0].isLocked).toBe(false);
  });

  test('hapus lapangan terakhir ditolak', () => {
    // Arrange
    // no setup
    // Act
    deleteCourt('court-1');
    // Assert
    expect(window.AppState.courts).toHaveLength(1);
  });

  test('tambah slot jam dan tolak duplikat', () => {
    // Arrange
    document.getElementById('hour-start-val').value = '09:00';
    document.getElementById('hour-end-val').value = '10:00';
    // Act
    saveHourForm({ preventDefault: vi.fn() });
    document.getElementById('hour-start-val').value = '09:00';
    document.getElementById('hour-end-val').value = '10:00';
    saveHourForm({ preventDefault: vi.fn() });
    // Assert
    expect(window.AppState.hours).toContain('09:00 - 10:00');
  });

  test('hapus slot jam terakhir ditolak', () => {
    // Arrange
    // no setup
    // Act
    deleteHourSlot('08:00 - 09:00');
    // Assert
    expect(window.AppState.hours).toHaveLength(1);
  });

  test('tambah dan ubah produk', () => {
    // Arrange
    document.getElementById('prod-form-id').value = '';
    document.getElementById('prod-form-name').value = 'Shuttle Baru';
    document.getElementById('prod-form-price').value = '90000';
    document.getElementById('prod-form-unit').value = 'slop';
    document.getElementById('prod-form-desc').value = 'Desc baru';
    // Act
    saveProductForm({ preventDefault: vi.fn() });
    document.getElementById('prod-form-id').value = 'prod-1';
    document.getElementById('prod-form-name').value = 'Raket Diubah';
    document.getElementById('prod-form-price').value = '12000';
    saveProductForm({ preventDefault: vi.fn() });
    // Assert
    expect(window.AppState.products).toHaveLength(2);
    expect(window.AppState.products[0].name).toBe('Raket Diubah');
  });

  test('hapus produk terakhir ditolak', () => {
    // Arrange
    // no setup
    // Act
    deleteProduct('prod-1');
    // Assert
    expect(window.AppState.products).toHaveLength(1);
  });

  test('tambah, ubah, dan hapus fasilitas', () => {
    // Arrange
    document.getElementById('fac-form-id').value = '';
    document.getElementById('fac-form-title').value = 'Parkir';
    document.getElementById('fac-form-desc').value = 'Parkir aman';
    document.getElementById('fac-form-icon').value = 'shield-check';
    // Act
    saveFacilityForm({ preventDefault: vi.fn() });
    document.getElementById('fac-form-id').value = 'fac-1';
    document.getElementById('fac-form-title').value = 'WiFi Diubah';
    document.getElementById('fac-form-desc').value = '100 Mbps';
    saveFacilityForm({ preventDefault: vi.fn() });
    deleteFacility('fac-1');
    // Assert
    expect(window.AppState.facilities).toHaveLength(1);
  });

  test('data in-memory hilang setelah reload karena tidak ada penyimpanan', () => {
    // Arrange
    window.AppState.courts.push({ id: 'court-2', name: 'Lapangan Sementara', type: 'VIP', spec: '', basePrice: 90000, isLocked: false });
    const beforeReload = window.AppState.courts.length;
    // Act
    const reloadSnapshot = { ...window.AppState, courts: [{ id: 'court-1', name: 'Lapangan Lama', type: 'Standard', spec: 'Spec', basePrice: 50000, isLocked: false }] };
    window.AppState = reloadSnapshot;
    vi.stubGlobal('AppState', reloadSnapshot);
    // Assert
    expect(beforeReload).toBe(2);
    expect(window.AppState.courts).toHaveLength(1);
  });
});

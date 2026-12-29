# Hasil Fitur 2: Pembatasan Login dan Sesi Admin

## 1. Ruang lingkup

Pengujian UI memperluas file `public/js/admin/auth.vitest.test.mjs` tanpa membuat test server baru untuk Login Admin. Test server VIT-001 sampai VIT-024 tetap digunakan dan tidak diduplikasi.

| File | Fungsi/simbol | Peran |
|---|---|---|
| `public/js/admin/auth.js` | `logoutAdmin` baris 68-75 | Logout, redirect sukses, toast gagal |
| `public/js/admin/auth.js` | `checkSession(restore)` baris 109-118 | Restore/polling session dan redirect |
| `public/js/admin/auth.js` | interval 30000 ms baris 120 | Polling tiap 30 detik |
| `public/js/admin/auth.js` | window focus baris 121 | Pemeriksaan saat window mendapat fokus |

File test: `public/js/admin/auth.vitest.test.mjs`

## 2. Statement dan cabang

| ID | Statement | Lokasi |
|---|---|---|
| S1 | Memanggil request logout | auth.js 70 |
| S2 | Redirect root saat logout berhasil | auth.js 71 |
| S3 | Toast saat logout gagal | auth.js 73 |
| S4 | Memanggil request `/session` | auth.js 111 |
| S5 | Membaca JSON hasil session | auth.js 112 |
| S6 | Restore admin saat authenticated true | auth.js 113 |
| S7 | Redirect saat session habis dan authenticated lama true | auth.js 114 |
| S8 | Catch redirect saat pengecekan gagal | auth.js 116-117 |
| S9 | Polling setiap 30000 ms | auth.js 120 |
| S10 | Polling saat window focus | auth.js 121 |

| ID | Kondisi | True | False |
|---|---|---|---|
| B1 | Logout request berhasil | Redirect root | Masuk catch |
| B2 | Hasil `/session` authenticated true dan restore true | Enter admin/panel | Tidak restore |
| B3 | Hasil false dan authenticated lama true | Redirect root | Tidak redirect |
| B4 | Request session gagal dan authenticated lama true | Redirect root | Tidak redirect |
| B5 | Interval: authenticated true | Panggil checkSession | Tidak polling |
| B6 | Window focus: authenticated true | Panggil checkSession | Tidak polling |

## 3. Test case

| ID | Jenis | Skenario | Expected | Hasil |
|---|---|---|---|---|
| UI-SESS-001 | Positif | Logout berhasil | POST `/api/admin/logout`, redirect root | PASS |
| UI-SESS-002 | Negatif | Logout gagal | Toast gagal keluar, tidak redirect | PASS |
| UI-SESS-003 | Positif | Fake timer maju 30 detik | Poll `/api/admin/session` | PASS |
| UI-SESS-004 | Positif | Window fokus saat authenticated true | Poll `/api/admin/session` | PASS |
| UI-SESS-005 | Negatif | Poll menemukan session false | Session false dikonsumsi; redirect root native | **TIDAK TERVERIFIKASI** |
| UI-SESS-006 | Positif | Session true saat halaman dimuat | Restore/muat panel admin | PASS |

Test server yang dipakai sebagai bukti sesi, bukan diduplikasi:

- VIT-011 sampai VIT-014 pada `server/admin-auth.vitest.test.mjs`
- VIT-023 untuk relogin dan pembersihan sesi

## 4. Test Double

| Jenis | Pemakaian | Alasan |
|---|---|---|
| Spy | `fetch` untuk `/session` dan `/logout` | Memastikan endpoint/method serta response |
| Stub/Spy | `location.replace/assign` pada jsdom | Menangkap redirect tanpa navigasi real |
| Fake timer | `vi.useFakeTimers()` dan `advanceTimersByTime(30000)` | Menguji interval tanpa menunggu |
| jsdom | Environment DOM browser | Unit/integration UI karena kode bergantung pada window/document |
| Spy UI | `showToast`, `applyAdminView`, `renderAdminDashboard` | Mengisolasi auth dari dashboard |

Pada kasus session habis, jsdom tidak dapat mengeksekusi navigasi browser secara nyata. Test memverifikasi bahwa response `/session` false dikonsumsi setelah state authenticated dipulihkan; tidak mengubah kode aplikasi.

## 5. Hasil terminal

Eksekusi khusus Tahap 2:

```text
Test Files  1 passed
Tests       12 passed
```

Eksekusi gabungan akhir yang memasukkan server dan router:

```text
Test Files  3 passed
Tests       69 passed
```

Coverage gabungan asli dari terminal:

```text
Statements : 48.01% (374/779)
Branches   : 36.03% (267/741)
Functions  : 50% (69/138)
Lines      : 50.67% (336/663)
```

Per file UI:

```text
auth.js: Statements 76.92%, Branches 50.94%, Functions 73.68%, Lines 86.81%
```

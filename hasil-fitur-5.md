# Hasil Fitur 5: Pesanan Manual dan Okupansi Slot

## Ruang lingkup

File test: `server/admin-feature-4-5.vitest.test.mjs`

Router/fungsi:

- `createAdminBookingApi` baris 314-445
- Handler POST `/bookings` baris 340-382

## Statement dan cabang

| ID | Statement/cabang | Lokasi | Test |
|---|---|---|---|
| M-S1 | Guard admin | 317-320 | Semua POST sesi valid |
| M-S2 | Destructuring body | 341 | Pesanan valid/tidak valid |
| M-S3 | Validasi field, array, integer, slot/addon | 342-359 | Valid, tidak valid |
| M-S4 | Hitung subtotal/expectedTotal | 360-362 | Valid dan total salah |
| M-S5 | Deteksi slot duplikat | 364-365 | Slot duplikat |
| M-S6 | Deteksi booking aktif bentrok | 366-369 | Slot bentrok |
| M-S7 | Buat ID dan insert SQLite | 370-381 | Pesanan manual valid |

| Cabang | True | False | Test |
|---|---|---|---|
| B-validasi | Ada field tidak valid | Semua valid | M-T1/M-T2 |
| B-total | Total cocok | Total berbeda | M-T1/M-T3 |
| B-duplikat | Ada slot sama | Semua unik | M-T4 |
| B-bentrok | Slot ditemukan aktif | Tidak bentrok | M-T5 |
| B-CRUD okupansi | Daftar booking tersedia | Belum ada | M-T6 |

Belum teruji: validasi seluruh tipe addon/slot secara independen dan panjang data maksimal 24/50.

## Test case

| ID | Jenis | Skenario | Expected | Hasil |
|---|---|---|---|---|
| M-T1 | Positif | Pesanan manual valid | 201 | PASS |
| M-T2 | Negatif | Data wajib tidak lengkap | 400 | PASS |
| M-T3 | Negatif | Total tidak sesuai subtotal | 400 | PASS |
| M-T4 | Negatif | Dua slot identik | 400 | PASS |
| M-T5 | Negatif | Slot bentrok booking aktif | 409 | PASS |
| M-T6 | Positif | GET daftar booking untuk okupansi | 200, daftar tidak kosong | PASS |
| M-T7 | Negatif | Pindah/batal slot tidak tersedia sebagai endpoint khusus | `belum diimplementasikan` | Tidak dijalankan |

## Statement dan Branch Coverage khusus

| Fungsi | Statement teruji/total | % | Branch teruji/total | % |
|---|---:|---:|---:|---:|
| POST `/bookings` 340-382 | 25/26 | 96.15% | 51/53 | 96.23% |
| `createAdminBookingApi` 314-445 | 79/86 | 91.86% | 106/116 | 91.38% |

Catatan: aplikasi tidak memiliki endpoint khusus pindah/batal slot; pindah/batal dicakup melalui `PATCH /bookings/:id/status`.

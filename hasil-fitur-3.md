# Hasil Fitur 3: Otorisasi Endpoint Admin Turnamen, Pendaftar, dan Booking

## 1. Ruang lingkup

Test memakai router produksi asli. Database SQLite dibuat pada folder sementara dan email diarahkan ke array palsu.

| File/fungsi | Peran |
|---|---|
| `server/admin-auth.mjs:createAdminAuth` | Memasang session admin dan router produksi |
| `server/tournaments.mjs:createAdminTournamentApi` | Endpoint turnamen dan pendaftar |
| `server/customer-auth.mjs:createAdminBookingApi` | Endpoint booking admin |
| `server/tournaments.mjs:getTournamentDatabase` | Membuat/membuka SQLite sementara |
| `server/tournaments.mjs:closeTournamentDatabase` | Menutup database setelah test |

File test: `server/admin-feature-3.vitest.test.mjs`

## 2. Statement dan cabang

`createAdminTournamentApi`:

| ID | Statement | Lokasi utama |
|---|---|---|
| TA-S1 | Guard `isAdmin(req)` | tournaments.mjs 405-411 |
| TA-S2 | Daftar turnamen | 503-506 |
| TA-S3 | Poster turnamen | 509-515 |
| TA-S4 | POST/pembuatan turnamen | 518-525 |
| TA-S5 | PUT perubahan turnamen | 528-537 |
| TA-S6 | DELETE turnamen dan cek pendaftar | 540-546 |
| TA-S7 | Daftar pendaftar | 549-553 |
| TA-S8 | Detail pendaftar | 556-561 |
| TA-S9 | Bukti pembayaran | 564-571 |
| TA-S10 | Ubah status pendaftar dan kirim email | 574-623 |

Cabang utama:

- B1 admin true/false pada setiap endpoint.
- B2 turnamen tidak ditemukan.
- B3 turnamen memiliki pendaftar saat delete.
- B4 pendaftar tidak ditemukan.
- B5 status pendaftar valid/invalid.
- B6 status registrasi berubah ke Diterima/Ditolak dan trigger email.

`createAdminBookingApi`:

| ID | Statement | Lokasi utama |
|---|---|---|
| BK-S1 | Guard `isAdmin(req)` | customer-auth.mjs 314-321 |
| BK-S2 | Daftar booking | 323-338 |
| BK-S3 | Validasi dan buat booking manual | 340-382 |
| BK-S4 | Cari booking dan validasi status/slot | 384-402 |
| BK-S5 | Deteksi konflik jadwal | 403-413 |
| BK-S6 | Update dan tentukan jenis email | 414-434 |
| BK-S7 | Kirim email atau laporkan kegagalan email | 435-442 |

Cabang utama:

- B7 admin true/false.
- B8 data booking valid/invalid.
- B9 slot duplikat.
- B10 booking bentrok.
- B11 booking tidak ditemukan.
- B12 status setuju/tolak/batal.
- B13 email berhasil/gagal.

## 3. Test case

| ID | Jenis | Endpoint/aksi | Hasil |
|---|---|---|---|
| AUTH-T01 | Negatif | Semua endpoint turnamen tanpa cookie | 401 |
| AUTH-T02 | Negatif | Semua endpoint turnamen cookie palsu | 401 |
| AUTH-T03 | Negatif | Semua endpoint turnamen sesi kedaluwarsa | 401 |
| AUTH-T04 | Positif | GET daftar turnamen sesi valid | 200 |
| AUTH-T05 | Positif | POST turnamen valid | 201 |
| AUTH-T06 | Positif | PUT turnamen valid | 200 |
| AUTH-T07 | Negatif | DELETE turnamen dengan pendaftar | 409 |

| ID | Jenis | Endpoint/aksi | Hasil |
|---|---|---|---|
| AUTH-R01 | Negatif | Semua endpoint pendaftar tanpa cookie | 401 |
| AUTH-R02 | Negatif | Semua endpoint pendaftar cookie palsu | 401 |
| AUTH-R03 | Negatif | Semua endpoint pendaftar sesi kedaluwarsa | 401 |
| AUTH-R04 | Positif | GET daftar pendaftar sesi valid | 200 |
| AUTH-R05 | Positif | PATCH status pendaftar valid dengan email palsu | 200, emailSent true |

| ID | Jenis | Endpoint/aksi | Hasil |
|---|---|---|---|
| AUTH-B01 | Negatif | Semua endpoint booking tanpa cookie | 401 |
| AUTH-B02 | Negatif | Semua endpoint booking cookie palsu | 401 |
| AUTH-B03 | Negatif | Semua endpoint booking sesi kedaluwarsa | 401 |
| AUTH-B04 | Positif | GET booking sesi valid | 200 |
| AUTH-B05 | Positif | PATCH status booking valid dengan email palsu | 200, emailSent true |

## 4. Test Double

| Jenis | Pemakaian | Alasan |
|---|---|---|
| Stub email | `sendMail` mengisi array `sentMail` | Tidak mengirim SMTP |
| Dummy | Callable email palsu pada router | Memenuhi dependency tanpa mengirim jaringan |
| SQLite sementara | Folder `mkdtemp` dan file SQLite | Menguji persistence tanpa database proyek |
| Stub clock | `now` pada `createAdminAuth` | Menguji sesi kedaluwarsa deterministik |
| Fixture data | Insert turnamen, pendaftar, dan booking langsung di database test | Menyiapkan data isolasi |

Router yang diuji tidak dimock: `createAdminTournamentApi`, `createAdminBookingApi`, dan `createAdminAuth` dieksekusi asli.

## 5. Hasil terminal

```text
Test Files  3 passed
Tests       69 passed
Failed      0
Duration    4.31s
```

## 6. Coverage asli gabungan

```text
All files          |   48.01 |    36.03 |      50 |   50.67 |
 public/js/admin   |   76.92 |    50.94 |   73.68 |   86.81 |
  auth.js          |   76.92 |    50.94 |   76.92 |   86.81 |
 server            |    42.9 |    34.88 |   46.21 |   44.93 |
  admin-auth.mjs   |     100 |    94.64 |     100 |     100 |
  customer-auth.mjs|   20.29 |    13.85 |      22 |   21.51 |
  tournaments.mjs  |   47.23 |    43.45 |    53.7 |   51.13 |

Statements : 48.01% (374/779)
Branches   : 36.03% (267/741)
Functions  : 50% (69/138)
Lines      : 50.67% (336/663)
```

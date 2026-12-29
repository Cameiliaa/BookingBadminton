# Hasil Fitur 1: Login Admin

## 1. Ruang lingkup

Tahap ini mencakup Login Admin pada sisi server dan UI browser.

| File | Fungsi/simbol | Peran |
|---|---|---|
| `server/admin-auth.mjs` | `createAdminAuth(...)` baris 10-83 | Endpoint login/session/panel/logout, validasi credential, throttle, cookie, dan TTL |
| `server/admin-auth.mjs` | `session(req)` baris 28-35 | Membaca cookie dan memvalidasi expiry sesi |
| `server/admin-auth.mjs` | `cookie(req, token, maxAge)` baris 37-39 | Membentuk cookie admin |
| `server/admin-auth.mjs` | `adminAuthPlugin()` baris 85-109 | Pemasangan auth pada server dan perlindungan path sensitif |
| `public/js/admin/auth.js` | IIFE baris 1-122 | UI login, lima klik logo, modal, submit, logout, dan pengecekan session |
| `public/js/admin/auth.js` | `request(path, options)` baris 9-16 | Fetch endpoint admin dan menangani response gagal |
| `public/js/admin/auth.js` | `openLogin(message)` baris 18-23 | Membuka modal dan fokus username |
| `public/js/admin/auth.js` | `closeLogin()` baris 25-30 | Menutup modal bila tidak busy |
| `public/js/admin/auth.js` | `enterAdmin()` baris 32-56 | Memuat panel dan booking admin |
| `public/js/admin/auth.js` | `registerAdminLogoClick` baris 57-63 | Membuka modal setelah lima klik dalam 2500 ms |
| `public/js/admin/auth.js` | `toggleRole` baris 64-67 | Membuka modal atau meninggalkan role admin |
| `public/js/admin/auth.js` | `logoutAdmin` baris 68-75 | Mengirim logout dan redirect |
| `public/js/admin/auth.js` | Submit form baris 76-96 | Mengirim credential dan menangani berhasil/gagal |
| `public/js/admin/auth.js` | `checkSession(restore)` baris 109-118 | Memeriksa sesi dan pemulihan admin |

File test:

- `server/admin-auth.vitest.test.mjs`
- `public/js/admin/auth.vitest.test.mjs`

## 2. Statement dan cabang sumber

### 2.1 `server/admin-auth.mjs`

| ID | Statement | Lokasi |
|---|---|---|
| S1 | Membaca environment/credentials | 11 |
| S2 | Membuat pengirim email | 12 |
| S3-S5 | Membuat Map sesi, Map percobaan, TTL | 13-15 |
| S6-S8 | Membuat Express dan parser JSON | 16-18 |
| S9-S10 | Menyetel header respons | 20-21 |
| S11-S13 | Guard origin dan `next()` | 22-26 |
| S14-S18 | Membaca token dan mengevaluasi expiry/session | 29-35 |
| S19 | Membentuk cookie | 37-39 |
| S20 | Endpoint `/session` | 40 |
| S21-S22 | Validasi konfigurasi credential | 42-43 |
| S23-S26 | Membuat/membersihkan counter throttle | 44-47 |
| S27-S29 | Membaca dan memvalidasi body login | 48-49 |
| S30-S31 | Memisahkan hash dan menghitung scrypt | 50-51 |
| S32-S34 | Menambah percobaan dan 401 bila salah | 52-55 |
| S35-S40 | Reset percobaan, bersihkan sesi, buat token/cookie, 200 | 57-63 |
| S41-S43 | Cek sesi dan kirim panel | 65-67 |
| S44-S46 | Logout dan hapus sesi | 71-74 |
| S47-S49 | Error handler 413/400 | 76-80 |
| S50 | Mengembalikan app Express | 82 |

| ID Cabang | Kondisi | True | False |
|---|---|---|---|
| B1 | Credentials diberikan | Fixture dipakai | Credentials `{}` |
| B2 | Method bukan GET | Guard origin dievaluasi | Guard dilewati |
| B3 | `sec-fetch-site` cross-site | 403 | Lanjut cek Origin |
| B4 | Origin berbeda dari host | 403 | Lanjut |
| B5 | Token sesi ada | Evaluasi expiry | Sesi tidak valid |
| B6 | Sesi belum kedaluwarsa | Sesi valid | Hapus dan 401 |
| B7 | Cookie Secure aktif | Tambah Secure | Tidak tambah Secure |
| B8 | Konfigurasi akun valid | Lanjut login | 503 |
| B9 | Attempt kedaluwarsa | Hapus | Pertahankan |
| B10 | Attempt sudah ada | Pakai lama | Buat baru |
| B11 | Count >= 5 | 429 | Lanjut validasi |
| B12 | Username bukan string | 400 | Lanjut |
| B13 | Password bukan string | 400 | Lanjut |
| B14 | Password > 256 | 400 | Lanjut |
| B15 | Hash dan username cocok | Login 200 | Login 401 |
| B16 | Ada sesi lama kedaluwarsa saat relogin | Hapus saat login ulang | Tidak ada yang dihapus |
| B17 | Panel memiliki sesi valid | 200 | 401 |
| B18 | Error 413 | Pesan oversized | Pesan tidak valid |

### 2.2 `public/js/admin/auth.js`

| ID | Statement | Lokasi |
|---|---|---|
| U1 | Inisialisasi modal/form/error/submit/state | 1-7 |
| U2-U5 | Fetch dan cek `response.ok` | 9-16 |
| U6-U9 | Buka modal dan fokus username | 18-23 |
| U10-U12 | Cek busy dan tutup/reset modal | 25-30 |
| U13-U17 | Request panel dan ganti admin-view | 32-37 |
| U18-U24 | Muat booking dan update state dashboard | 38-53 |
| U25-U27 | Catch booking dan tampilkan toast, tutup modal | 54-56 |
| U28-U31 | Lima klik logo dan batas waktu | 57-63 |
| U32-U34 | Toggle role | 64-67 |
| U35-U38 | Logout | 68-75 |
| U39-U48 | Submit form, busy, login, enter/catch/finally | 76-96 |
| U49-U52 | Event close/modal/escape/tab | 98-107 |
| U53-U57 | Cek session dan redirect | 109-118 |
| U58-U60 | Start check dan interval/focus poll | 119-121 |

| ID Cabang UI | Kondisi | True | False |
|---|---|---|---|
| UB1 | `response.ok` | Kembalikan response | Lempar Error |
| UB2 | `busy` | Kembalikan tanpa proses | Lanjut |
| UB3 | Login success | Masuk admin | Tampilkan error |
| UB4 | `clicks.length >= 5` | Buka modal/reset | Tambah hitungan |
| UB5 | Klik dalam 2500 ms | Tetap dalam rangkaian | Hapus hitungan lama |
| UB6 | `authenticated` pada toggle | Assign root | Buka modal |
| UB7 | Escape | Tutup modal | Lanjut |
| UB8 | Tab di boundary fokus | Fokus elemen terakhir/pertama | Tidak intersep |
| UB9 | Session authenticated dengan restore | Masuk admin | Tidak masuk |
| UB10 | Tidak authenticated tetapi sudah authenticated | Redirect root | Tidak redirect |

## 3. Test case dan hasil

Test server: VIT-001 sampai VIT-024 pada `server/admin-auth.vitest.test.mjs`.

| ID UI | Jenis | Skenario | Expected | Hasil |
|---|---|---|---|---|
| UI-001 | Negatif | Empat klik logo | Modal tetap tertutup | PASS |
| UI-002 | Positif | Lima klik dalam 2500 ms | Modal terbuka dan username fokus | PASS |
| UI-003 | Negatif | Empat klik lalu jeda lebih 2500 ms lalu satu klik | Modal tetap tertutup | PASS |
| UI-004 | Positif | Submit credential benar | Request login/panel/bookings dan modal tertutup | PASS |
| UI-005 | Negatif | Submit credential salah | Error tampil, password kosong, fokus password | PASS |
| UI-006 | Negatif/positif | Tekan Escape pada modal | Modal tertutup dan form reset | PASS |

Ringkasan eksekusi terminal:

- Test files: `2 passed`
- Tests: `30 passed`
- Failed: `0`
- Duration: `7.20s`

Test Double yang digunakan:

| Test Double | Pemakaian | Alasan |
|---|---|---|
| Stub credential fixture | Credentials username/hash fixture pada setiap server | Tidak membaca `.env.local` atau environment |
| Stub clock | Parameter `now` diganti fungsi waktu | Menguji TTL dan cooldown tanpa menunggu |
| Stub email | `sendMail: vi.fn()` dan `createEmailSender` dimock | Tidak ada SMTP |
| Stub router | Tournament/customer/booking router pass-through | Tidak mengakses database pada fitur login |
| Spy fetch | `globalThis.fetch = vi.fn(...)` pada UI | Memeriksa endpoint/method dan mengubah response |
| Spy middleware | `middlewares.use = vi.fn()` | Memeriksa pemasangan middleware plugin |
| jsdom | Environment UI DOM | Membutuhkan DOM browser untuk modal/form/event |
| Dummy | `sendMail: vi.fn()` | Parameter dummy tanpa efek karena email tidak dipakai |

Tidak ada modul yang sedang diuji dimock:

- `public/js/admin/auth.js` dieksekusi sebagai modul asli.
- `server/admin-auth.mjs` dieksekusi sebagai modul asli.
- Hanya dependency pendukung dan network yang diganti.

## 4. Coverage asli dari terminal

```text
All files        |    79.6 |    66.97 |   67.64 |    89.5 |
 public/js/admin |   66.66 |    37.73 |   52.63 |   81.31 |
  auth.js        |   66.66 |    37.73 |   52.63 |   81.31 | ...9-72,103-106,116
 server          |   97.61 |    94.64 |   86.66 |     100 |
  admin-auth.mjs |   97.61 |    94.64 |   86.66 |     100 | 48,58,90

Statements   : 79.6% (160/201)
Branches     : 66.97% (73/109)
Functions    : 67.64% (23/34)
Lines        : 89.5% (145/162)
```

Coverage per file:

- `server/admin-auth.mjs`: statement `97.61%`, branch `94.64%`, function `86.66%`, line `100%`.
- `public/js/admin/auth.js`: statement `66.66%`, branch `37.73%`, function `52.63%`, line `81.31%`.

## 5. Status bug aplikasi

Tidak ada kegagalan expected-result pada eksekusi akhir. Tidak ada perubahan kode aplikasi. Dua kegagalan awal berasal dari harness jsdom yang belum merepresentasikan named form controls; harness diperbaiki tanpa mengubah expected aplikasi.

# Hasil Pengujian Unit dengan Vitest

## Lingkup

- File test: `server/admin-auth.vitest.test.mjs`
- Konfigurasi: `vitest.config.ts`
- Modul yang diuji: `server/admin-auth.mjs`
- Perintah: `npx vitest run --coverage`
- Tidak ada refactor terhadap aplikasi.
- Tidak ada pemakaian SMTP atau database nyata. Test menggunakan database path `:memory:` pada factory dan mock untuk router serta pengirim email.
- Test plugin VIT-015, VIT-016, dan VIT-019 sampai VIT-022 memakai folder sementara kosong sebagai `root`; test tidak membaca `.env.local` asli.

## Dependensi terpasang

- `vitest`: `^5.1.2`
- `@vitest/coverage-v8`: `^5.1.2`

## Daftar test dan hasil

| ID | Skenario | Klasifikasi | Hasil |
|---|---|---|---|
| VIT-001 | Login berhasil dan cookie HttpOnly/SameSite/Path dibuat | Positif | PASS |
| VIT-002 | Password salah menghasilkan 401 | Negatif | PASS |
| VIT-003 | Username salah menghasilkan 401 | Negatif | PASS |
| VIT-004 | Tipe username/password tidak valid menghasilkan 400 | Negatif | PASS |
| VIT-005 | Password 257 karakter menghasilkan 400 | Negatif | PASS |
| VIT-006 | Origin lintas host menghasilkan 403 | Negatif | PASS |
| VIT-007 | `Sec-Fetch-Site: cross-site` menghasilkan 403 | Negatif | PASS |
| VIT-008 | `ADMIN_COOKIE_SECURE=true` menambahkan atribut Secure | Positif | PASS |
| VIT-009 | Kredensial belum dikonfigurasi menghasilkan 503 | Negatif | PASS |
| VIT-010 | Lima percobaan salah menghasilkan 429, lalu login berhasil setelah cooldown | Negatif/positif recovery | PASS |
| VIT-011 | Panel dan session ditolak tanpa cookie | Negatif | PASS |
| VIT-012 | Cookie acak 64 karakter hex tidak ada di Map ditolak | Negatif | PASS |
| VIT-013 | Sesi valid membuka panel, lalu logout membatalkan sesi | Positif/negatif | PASS |
| VIT-014 | Sesi kedaluwarsa setelah 8 jam ditolak | Negatif | PASS |
| VIT-015 | Plugin terpasang pada server dev | Positif | PASS |
| VIT-016 | Plugin terpasang pada server preview | Positif | PASS |
| VIT-017 | JSON rusak menghasilkan 400 | Negatif | PASS |
| VIT-018 | Body JSON lebih dari 8 MB menghasilkan 413 | Negatif | PASS |
| VIT-019 | Middleware plugin memblokir `/.env` dengan 403 | Negatif | PASS |
| VIT-020 | Middleware plugin memblokir `/server/x` dengan 403 | Negatif | PASS |
| VIT-021 | Middleware plugin mengembalikan 400 untuk encoding URL `%` rusak | Negatif | PASS |
| VIT-022 | Middleware plugin memanggil `next()` untuk path biasa | Positif | PASS |
| VIT-023 | Login ulang membersihkan sesi lain yang kedaluwarsa | Positif | PASS |
| VIT-024 | POST `/login` tanpa body menghasilkan 400 | Negatif | PASS |

Ringkasan eksekusi:

- Test files: `1 passed`
- Tests: `24 passed`
- Failed: `0`
- Duration: `3.78s`

## Hasil coverage asli dari terminal

Coverage dijalankan dengan V8 melalui `npx vitest run --coverage`.

```text
% Coverage report from v8
----------------|---------|----------|---------|---------|-------------------
File            | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
----------------|---------|----------|---------|---------|-------------------
All files       |   97.61 |    94.64 |   86.66 |     100 |
 admin-auth.mjs |   97.61 |    94.64 |   86.66 |     100 | 48,58,90
----------------|---------|----------|---------|---------|-------------------

Coverage summary
Statements   : 97.61% (82/84)
Branches     : 94.64% (53/56)
Functions    : 86.66% (13/15)
Lines        : 100% (71/71)
```

Garis yang belum tercakup pada `server/admin-auth.mjs` menurut terminal:

- Baris 48: destructuring `req.body`/pengambilan username/password.
- Baris 58: loop penghapusan sesi kedaluwarsa pada login berhasil.
- Baris 90: `let root = process.cwd()` pada plugin.

Pembaruan ini berasal langsung dari laporan V8 versi terbaru. Nilai statement, branch, function, dan line adalah angka asli terminal.

## Penjelasan Test Double

### 1. Clock stub/fake time

Parameter `now` pada `createAdminAuth` diganti melalui fungsi `() => time`.

Komentar alasan pada test:

- TTL sesi delapan jam dapat diuji tanpa menunggu delapan jam.
- Cooldown lima percobaan lima belas menit dapat diuji tanpa menunggu lima belas menit.
- Peningkatan waktu dilakukan deterministik sehingga hasil tidak bergantung pada waktu sistem.

Jenis: Stub/fake clock (pengganti fungsi waktu).

### 2. Stub pengirim email

Nama label yang tepat untuk `sendMail: vi.fn()` adalah **Dummy**:
argumen dummy dipasang untuk memenuhi parameter dan tidak memiliki implementasi/usaha nyata. Modul `createEmailSender` adalah **Stub** karena mengganti fungsi produksi agar tidak ada koneksi SMTP.

`sendMail: vi.fn()` dikirim ke `createAdminAuth`.

Komentar/alasan:

- Modul email tidak dipanggil oleh alur login/pembatasan sesi yang diuji.
- Pengirim tambahan `createEmailSender` dimock agar tidak ada koneksi SMTP.
- Jika aplikasi atau router memanggil pengirim, panggilannya tertangkap sebagai spy dan tidak pernah menuju jaringan.

Jenis: Dummy untuk `sendMail: vi.fn()` karena tidak dipakai oleh skenario. Module email merupakan Stub untuk mengganti `createEmailSender` dan mencegah SMTP.

### 3. Mock router admin/booking/tournament

Router di `./tournaments.mjs` dan `./customer-auth.mjs` dimock agar middleware pass-through.

Alasan:

- Unit test berfokus pada autentikasi, sesi, panel, dan logout.
- Router terkait tidak diperlukan untuk skenario login dan dapat mengakses database atau side effect lain.
- Mock memastikan test tidak memakai database nyata atau menjalankan alur bisnis tidak terkait.

Jenis: Stub module; router diganti dengan implementasi pass-through agar tidak memakai database/router asli.

### 4. Mock pengirim email module

`vi.mock('./email.mjs', ...)` mengganti `createEmailSender` dengan stub.

Alasan:

- Tidak ada kode login yang memerlukan SMTP.
- Mencegah inisialisasi atau pemakaian Nodemailer.

Jenis: Stub module; mengganti `createEmailSender` agar tidak memakai SMTP asli.

### 5. Fake server middleware untuk plugin

Object `{ middlewares: { use: vi.fn() } }` dipakai untuk memanggil `configureServer` dan `configurePreviewServer`.

Alasan:

- Pengujian hanya memastikan plugin memasang middleware yang benar.
- Tidak menjalankan server Vite nyata, port, watch, atau preview sungguhan.

Jenis: Stub/spy.

## Pola Arrange-Act-Assert

Setiap test memiliki komentar eksplisit:

```text
// Arrange
// Act
// Assert
```

## Status bug aplikasi

Tidak ada test yang gagal. Tidak ada expected result yang diubah untuk membuat test lolos. Tidak ada perubahan perilaku aplikasi atau refactor pada kode produksi.

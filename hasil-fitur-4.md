# Hasil Fitur 4: Verifikasi dan Status Booking

## Ruang lingkup

File test: `server/admin-feature-4-5.vitest.test.mjs`

Router/fungsi asli:

- `server/customer-auth.mjs:createAdminBookingApi`, baris 314-445
- Handler status booking, baris 384-444
- `persistAdminBookingStatus` pada browser adalah bagian UI; test server menguji endpoint yang dipanggil.

## Statement dan cabang

| Fungsi/statement | Lokasi | Branch true/false | Test |
|---|---|---|---|
| BK-S1 Validasi admin | 317-320 | True: lanjut; False: 401 | Semua skenario valid memakai cookie; tanpa cookie sudah diuji fitur 3 |
| BK-S4 Cari booking | 387-388 | True ditemukan; False: 404 | Uji setujui dan booking tidak ditemukan |
| BK-S5 Status/slot valid | 390-400 | Valid true; invalid false | Setujui, tolak, batal, jadwal ulang |
| BK-S6 Duplikat slot | 401-402 | True: 400; False: lanjut | Ditutup di Fitur 5 |
| BK-S7 Konflik jadwal | 403-409 | True: 409; False: update | Fitur 5 |
| BK-S8 Update status | 410-421 | Status lama/baru berubah | Setujui, tolak, batal |
| BK-S9 Email sukses/gagal | 437-442 | True sukses; False gagal | Setujui/ditolak/batal dan email gagal |

Cabang yang belum teruji khusus fungsi:

- Status sama dan perubahan status yang tidak menghasilkan email sebagian belum teruji.
- Error validasi slot pada kombinasi `nextSlots.some(...)` belum seluruh outcome.
- Percabangan detail status gabungan `wasConfirmed && isConfirmed || ...` belum seluruh kombinasi.

## Test case

| ID | Jenis | Skenario | Expected | Hasil |
|---|---|---|---|---|
| F4-001 | Positif | Setujui booking LUNAS | 200, emailSent true | PASS |
| F4-002 | Positif | Tolak dengan alasan | 200, emailSent true | PASS |
| F4-003 | Negatif/positif | Tolak tanpa alasan | 200 | PASS |
| F4-004 | Positif | Batalkan booking | 200, emailSent true | PASS |
| F4-005 | Positif | Jadwal ulang slot | 200 | PASS |
| F4-006 | Negatif | Email SMTP palsu gagal | Status tetap tersimpan, emailSent false | PASS |
| F4-007 | Negatif | Booking tidak ditemukan | 404 | PASS |

## Statement dan Branch Coverage khusus fungsi

Hasil diekstrak dari `coverage/coverage-final.json` pada eksekusi lengkap:

| Fungsi | Statement teruji/total | Statement % | Branch teruji/total | Branch % |
|---|---:|---:|---:|---:|
| `createAdminBookingApi` 314-445 | 79/86 | 91.86% | 106/116 | 91.38% |
| Handler status 384-444 | 41/46 | 89.13% | 50/57 | 87.72% |
| Email/catch 436-442 | 2/2 | 100% | 1/2 | 50% |

Coverage terminal gabungan: Statement 53.91%, Branch 47.09%.

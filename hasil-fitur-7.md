# Hasil Fitur 7: Data Pendaftar Turnamen

## Ruang lingkup

File test: `server/admin-feature-6-7.vitest.test.mjs`

Router/fungsi asli:

- GET/GET detail/bukti/status pada `createAdminTournamentApi` baris 549-619
- `registrationFromRow` baris 383-403
- `adminOnly` baris 405-413

## Statement dan cabang

| ID | Lokasi | Branch true/false | Test |
|---|---|---|---|
| R-S1 | Daftar pendaftar 549-554 | List ada/kosong | GET list |
| R-S2 | Detail pendaftar 556-562 | Ditemukan; 404 | Cari/detail |
| R-S3 | Bukti pembayaran 564-572 | Bukti ada; 404 | Bukti ada |
| R-S4 | Validasi status 574-580 | Status valid; invalid 400 | Diterima/Ditolak/status invalid |
| R-S5 | Cari row pendaftar 581-585 | Ditemukan; 404 | Pendaftar fixture |
| R-S6 | Ubah status DB 586-587 | Berhasil | Diterima/Ditolak |
| R-S7 | Tentukan needsNotice 588-592 | Status berubah ke diterima/ditolak; tidak perlu | Diterima/Ditolak |
| R-S8 | Email 608-618 | Email sukses; gagal | Email sukses/gagal |

Fitur search/filter UI tidak ditemukan sebagai endpoint terpisah. Pencarian/filter data hanya dapat diuji pada respons array di test; endpoint API tidak menyediakan parameter search/filter.

## Test case

| ID | Jenis | Skenario | Expected | Hasil |
|---|---|---|---|---|
| F7-001 | Positif | Daftar dan detail pendaftar | 200 | PASS |
| F7-002 | Positif | Filter lokal nama Ayu | Satu hasil | PASS |
| F7-003 | Positif | Ambil bukti pembayaran | 200 | PASS |
| F7-004 | Positif | Ubah ke Diterima dan kirim email | 200, emailSent true | PASS |
| F7-005 | Positif | Ubah ke Ditolak dan kirim email | 200, emailSent true | PASS |
| F7-006 | Negatif | Status tidak valid | 400 | PASS |
| F7-007 | Negatif | Email SMTP palsu gagal | Status tersimpan, emailSent false | PASS |
| F7-008 | Negatif | Detail/bukti pendaftar tidak ditemukan | `belum diimplementasikan pada fixture test` | Tidak dijalankan |

## Statement dan Branch Coverage khusus

| Fungsi/handler | Statement teruji/total | % | Branch teruji/total | % |
|---|---:|---:|---:|---:|
| `createAdminTournamentApi` 499-627 | 70/86 | 81.40% | 34/46 | 73.91% |
| Detail handler 556-562 | 4/5 | 80% | 1/2 | 50% |
| Bukti handler 564-572 | 7/8 | 87.50% | 1/2 | 50% |
| Status handler 574-619 | 27/29 | 93.10% | 23/27 | 85.19% |

Belum teruji: hasil detail/bukti pendaftar tidak ditemukan, status tidak berubah, dan cabang email gagal sudah tidak pada fixture utama? Email gagal diuji pada server terpisah dengan 200/emailSent false.

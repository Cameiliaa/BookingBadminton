# Hasil Fitur 6: Kelola Turnamen

## Ruang lingkup

File test: `server/admin-feature-6-7.vitest.test.mjs`

Router/fungsi asli:

- `createAdminTournamentApi` baris 499-627
- `parseTournament` baris 204-289
- `parseImage` baris 189-202
- `saveTournament` baris 291-320
- `adminOnly` baris 405-413

## Statement dan cabang

| ID | Lokasi | Branch true/false | Test |
|---|---|---|---|
| T-S1 | `adminOnly` 405-413 | True lanjut; False 401 | Semua endpoint valid memakai sesi |
| T-S2 | POST 518-526 | Valid 201; parse error 400 | Buat valid, poster >5MB |
| T-S3 | PUT 528-538 | Ditemukan 200; tidak ada 404 | Ubah/nonaktifkan/buka/tutup |
| T-S4 | DELETE 540-547 | Ada pendaftar 409; kosong 200 | Dengan/tanpa pendaftar |
| I-S1 | `parseImage` 189-202 | Format/ukuran valid true; lebih 5 MB false | Poster valid dan oversized |
| P-S1 | `parseTournament` 204-289 | Field valid; field invalid | Buat, ubah, dan status boolean |

## Test case

| ID | Jenis | Skenario | Expected | Hasil |
|---|---|---|---|---|
| F6-001 | Positif | Buat turnamen valid | 201 | PASS |
| F6-002 | Positif | Ubah turnamen valid | 200 | PASS |
| F6-003 | Positif | Nonaktifkan turnamen | 200 | PASS |
| F6-004 | Positif | Buka pendaftaran | 200 | PASS |
| F6-005 | Positif | Tutup pendaftaran | 200 | PASS |
| F6-006 | Negatif | Poster >5 MB tetapi body <8 MB | 400 | PASS |
| F6-007 | Negatif | Hapus turnamen dengan pendaftar | 409 | PASS |
| F6-008 | Positif | Hapus turnamen tanpa pendaftar | 200 | PASS |

## Statement dan Branch Coverage khusus

| Fungsi | Statement teruji/total | % | Branch teruji/total | % |
|---|---:|---:|---:|---:|
| `createAdminTournamentApi` 499-627 | 70/86 | 81.40% | 34/46 | 73.91% |
| `parseTournament` 204-289 | 38/57 | 66.67% | 83/125 | 66.40% |
| `parseImage` 189-202 | 10/13 | 76.92% | 16/19 | 84.21% |
| POST handler 518-526 | 6/6 | 100% | 1/2 | 50% |
| PUT handler 528-538 | 7/9 | 77.78% | 2/4 | 50% |
| DELETE handler 540-547 | 7/8 | 87.50% | 3/4 | 75% |

Belum teruji: validasi poster base64 tidak valid, semua ukuran data turnamen, kategori duplikat, dan banyak field ekstraterbatas.

# Hasil Fitur 8: Kelola Lapangan, Jam, Produk, dan Fasilitas

## Ruang lingkup

File test: `public/js/admin/data-management.vitest.test.mjs`

Fungsi asli:

- Lapangan: `renderAdminCourts`, `openCourtModal`, `closeCourtModal`, `saveCourtForm`, `deleteCourt`, `toggleCourtLock` pada `public/js/admin/courts.js`
- Jam: `renderAdminHours`, `setHourPreset`, `openHourModal`, `closeHourModal`, `saveHourForm`, `deleteHourSlot` pada `public/js/admin/hours.js`
- Produk: `renderAdminProducts`, `openProductModal`, `closeProductModal`, `saveProductForm`, `deleteProduct` pada `public/js/admin/products.js`
- Fasilitas: `renderFacilities`, `renderAdminFacilities`, `openFacilityModal`, `renderFacilityIconOptions`, `selectFacilityIcon`, `closeFacilityModal`, `saveFacilityForm`, `deleteFacility` pada `public/js/facilities.js`

## Statement dan cabang

### Lapangan

| ID | Lokasi | Branch true/false | Test |
|---|---|---|---|
| C-S1 | `saveCourtForm` 100-143 | Nama kosong true/false | Tambah, ubah, nama kosong |
| C-S2 | `if (id)` 122-141 | Id ada true: ubah; false: tambah | Ubah dan tambah |
| C-S3 | `toggleCourtLock` 158-164 | Kunci true; buka false | Kunci/buka |
| C-S4 | `deleteCourt` 145-156 | Jumlah <=1 true: tolak; false: hapus | Hapus lapangan terakhir |

Fungsi dengan kode tidak diuji:

- `renderAdminCourts` tidak dipanggil terarah pada test DOM.
- `openCourtModal/closeCourtModal` tidak diuji penuh.
- Hapus lapangan selain kasus minimum belum teruji.

### Jam

| ID | Lokasi | Branch true/false | Test |
|---|---|---|---|
| H-S1 | `saveHourForm` 38-60 | Start/end kosong; slot duplikat | Tambah dan duplikat |
| H-S2 | `deleteHourSlot` 65-78 | Jumlah <=1 true: tolak | Hapus slot terakhir |

Belum teruji: validasi pengurutan jam, dan penghapusan slot saat jumlah >1.

### Produk

| ID | Lokasi | Branch true/false | Test |
|---|---|---|---|
| P-S1 | `saveProductForm` 88-122 | Nama kosong, id ada/tidak ada | Tambah dan ubah |
| P-S2 | `deleteProduct` 125-139 | Jumlah <=1 true: tolak | Hapus produk terakhir |

Belum teruji: nama produk kosong, penghapusan saat katalog >1.

### Fasilitas

| ID | Lokasi | Branch true/false | Test |
|---|---|---|---|
| F-S1 | `saveFacilityForm` 140-185 | Judul/deskripsi kosong; id ada/tidak ada | Tambah dan ubah |
| F-S2 | `deleteFacility` 188-201 | Jumlah <=1 true: tolak | Hapus setelah tambah |

Belum teruji: fasilitas kosong, judul/deskripsi kosong, penghapusan minimal.

## Test case

| ID | Jenis | Skenario | Expected | Hasil |
|---|---|---|---|---|
| F8-001 | Positif | Tambah lapangan valid | Lapangan bertambah | PASS |
| F8-002 | Positif | Ubah lapangan/nama/tarif | Data berubah | PASS |
| F8-003 | Negatif | Tambah lapangan tanpa nama | Tidak bertambah | PASS |
| F8-004 | Positif | Kunci/buka lapangan | Status berubah bolak-balik | PASS |
| F8-005 | Negatif | Hapus lapangan terakhir | Lapangan tetap ada | PASS |
| F8-006 | Positif/negatif | Tambah slot jam dan duplikat | Satu slot baru tetap, duplikat ditolak | PASS |
| F8-007 | Negatif | Hapus slot jam terakhir | Tetap ada satu | PASS |
| F8-008 | Positif | Tambah dan ubah produk | Produk bertambah dan record lama berubah | PASS |
| F8-009 | Negatif | Hapus produk terakhir | Produk tetap ada | PASS |
| F8-010 | Positif | Tambah, ubah, hapus fasilitas | State fasilitas berubah sesuai aksi | PASS |
| F8-011 | Negatif | Reload setelah perubahan data | Data kustom hilang; state awal kembali | PASS |

## Statement dan Branch Coverage khusus

Sumber dieksekusi melalui `window.eval` pada jsdom. Tool coverage V8 tidak menerima source yang dieksekusi lewat `eval`; oleh sebab itu:

| File/fungsi | Statement teruji/total | Branch teruji/total |
|---|---|---|
| `public/js/admin/courts.js` | tidak terukur (V8 total = 0) | tidak terukur (V8 total = 0) |
| `public/js/admin/hours.js` | tidak terukur (V8 total = 0) | tidak terukur (V8 total = 0) |
| `public/js/admin/products.js` | tidak terukur (V8 total = 0) | tidak terukur (V8 total = 0) |
| `public/js/facilities.js` | tidak terukur (V8 total = 0) | tidak terukur (V8 total = 0) |

Angka ini bukan estimasi dan bukan nilai PASS coverage.

## Reload dan persistensi

Tidak ada `localStorage`, `sessionStorage`, atau API persistensi pada data lapangan/jam/produk/fasilitas. Setelah reload, data yang ditambah/diubah pada AppState in-memory kembali ke nilai awal. Ini sesuai perilaku kode, bukan bug yang dimodifikasi.

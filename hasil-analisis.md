# Hasil Analisis White-Box: Login Admin dan Pembatasan Sesi Admin

## 1. Ruang lingkup dan file/fungsi yang terlibat

| Path | Fungsi/simbol | Peran dalam fitur |
|---|---|---|
| `server/admin-auth.mjs` | `createAdminAuth(...)` (baris 10-83) | Membuat middleware dan endpoint login, session, panel, logout, pembatasan percobaan, serta validasi cookie/sesi |
| `server/admin-auth.mjs` | `session(req)` (baris 28-35) | Membaca cookie admin, mencari token di Map sesi, dan menolak sesi kedaluwarsa |
| `server/admin-auth.mjs` | `cookie(req, token, maxAge)` (baris 37-39) | Membentuk cookie `bh_admin` dengan HttpOnly, SameSite, Path, Max-Age, dan Secure |
| `server/admin-auth.mjs` | `adminAuthPlugin()` (baris 85-109) | Mengintegrasikan autentikasi ke server Vite dev/preview dan memblokir akses file sensitif |
| `public/js/admin/auth.js` | IIFE (baris 1-122) | Interaksi UI login, fetch endpoint, pemuatan panel, logout, pengecekan sesi berkala dan saat jendela mendapat fokus |
| `src/templates/admin/login-modal.html` | Form `admin-login-form` (baris 1-13) | Mengumpulkan username/password dan menampilkan pesan error |
| `server/admin-panel.html` | Halaman `/api/admin/panel` | Hanya dikirim setelah sesi valid |
| `vite.config.ts` | Konfigurasi plugin (baris 5-13) | Memasang `adminAuthPlugin()` pada server dev/preview |
| `tooling/html-partials.mjs` | `htmlPartialsPlugin().handler` | Memasang modal login ke index; tidak menyertakan panel admin terlindungi |
| `scripts/admin-setup.mjs` | Script setup top-level (baris 1-30) | Membuat username dan hash password admin; tidak menulis password ke penyimpanan aplikasi |
| `server/admin-auth.vitest.test.mjs` | Test VIT-001 sampai VIT-024 | Menguji login, validasi input, throttling, cookie, sesi, plugin, JSON rusak, dan body limit |

## 2. Kode asli

### 2.1 `server/admin-auth.mjs`, fungsi `createAdminAuth`

Path: `server/admin-auth.mjs`, baris 10-83.

```javascript
export function createAdminAuth({ root = process.cwd(), credentials, now = Date.now, databasePath, sendMail } = {}) {
  const env = credentials ?? { ...dotenv.config({ path: resolve(root, '.env.local'), quiet: true }).parsed, ...process.env };
  const deliverEmail = createEmailSender({ env, sendMail });
  const sessions = new Map();
  const attempts = new Map();
  const ttl = 8 * 60 * 60 * 1000;
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));
  app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'GET' && (req.headers['sec-fetch-site'] === 'cross-site' ||
      (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))) {
      return res.status(403).json({ error: 'Permintaan tidak diizinkan.' });
    }
    next();
  });
  function session(req) {
    const token = /(?:^|;\s*)bh_admin=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
    const expires = sessions.get(token);
    if (!expires || expires <= now()) {
      sessions.delete(token);
      return null;
    }
    return token;
  }
  function cookie(req, token, maxAge) {
    return `bh_admin=${token}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}${req.socket.encrypted || env.ADMIN_COOKIE_SECURE === 'true' ? '; Secure' : ''}`;
  }
  app.get('/session', (req, res) => res.json({ authenticated: !!session(req) }));
  app.post('/login', (req, res) => {
    const configured = /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(env.ADMIN_PASSWORD_HASH ?? '') && env.ADMIN_USERNAME;
    if (!configured) return res.status(503).json({ error: 'Akun admin belum disiapkan. Jalankan npm run admin:setup di terminal server.' });
    const key = req.socket.remoteAddress;
    for (const [ip, value] of attempts) if (value.until <= now()) attempts.delete(ip);
    const attempt = attempts.get(key) ?? { count: 0, until: now() + 15 * 60 * 1000 };
    if (attempt.count >= 5) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 256) return res.status(400).json({ error: 'Isi username dan password dengan benar.' });
    const [salt, hash] = env.ADMIN_PASSWORD_HASH.split(':');
    const valid = timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
    if (!valid || username !== env.ADMIN_USERNAME) {
      attempt.count++;
      attempts.set(key, attempt);
      return res.status(401).json({ error: 'Username atau password salah.' });
    }
    attempts.delete(key);
    for (const [token, expires] of sessions) if (expires <= now()) sessions.delete(token);
    sessions.delete(session(req));
    const token = randomBytes(32).toString('hex');
    sessions.set(token, now() + ttl);
    res.setHeader('Set-Cookie', cookie(req, token, ttl / 1000));
    res.json({ authenticated: true });
  });
  app.get('/panel', (req, res) => {
    if (!session(req)) return res.status(401).json({ error: 'Silakan login kembali.' });
    res.type('html').send(readFileSync(resolve(root, 'server/admin-panel.html'), 'utf8'));
  });
  app.use(createAdminTournamentApi({ root, databasePath, isAdmin: req => !!session(req), deliverEmail }));
  app.use(createAdminBookingApi({ root, databasePath, isAdmin: req => !!session(req), deliverEmail }));
  app.post('/logout', (req, res) => {
    sessions.delete(session(req));
    res.setHeader('Set-Cookie', cookie(req, '', 0));
    res.json({ authenticated: false });
  });
  app.use((err, req, res, next) => {
    console.error('Admin API request failed:', err.message);
    return res.status(err.status === 413 ? 413 : 400).json({
      error: err.status === 413 ? 'Ukuran permintaan terlalu besar.' : 'Permintaan tidak valid.'
    });
  });
  return app;
}
```

### 2.2 `server/admin-auth.mjs`, fungsi `adminAuthPlugin`

Path: `server/admin-auth.mjs`, baris 85-109.

```javascript
export function adminAuthPlugin() {
  let root = process.cwd();
  function configure(server) {
    server.middlewares.use((req, res, next) => {
      let pathname;
      try { pathname = decodeURIComponent((req.url ?? '/').split('?')[0]).replaceAll('\\', '/'); }
      catch { res.statusCode = 400; return res.end(); }
      if (/(?:^|\/)(?:server|scripts|\.git)(?:\/|$)|(?:^|\/)\.env(?:[./]|$)/i.test(pathname)) {
        res.statusCode = 403;
        return res.end('Forbidden');
      }
      next();
    });
    server.middlewares.use('/api/admin', createAdminAuth({ root }));
    const customerApi = createCustomerApi({ root });
    server.middlewares.use('/api/account', customerApi);
    server.middlewares.use('/api/tournaments', createPublicTournamentApi({ root, getUser: customerApi.getUser }));
  }
  return {
    name: 'admin-auth',
    configResolved(config) { root = config.root; },
    configureServer: configure,
    configurePreviewServer: configure
  };
}
```

### 2.3 `public/js/admin/auth.js`, IIFE dan fungsi login/sesi

Path: `public/js/admin/auth.js`, baris 1-122.

```javascript
(() => {
  const modal = document.getElementById('admin-login-modal');
  const form = document.getElementById('admin-login-form');
  const error = document.getElementById('admin-login-error');
  const submit = document.getElementById('admin-login-submit');
  let clicks = [];
  let authenticated = false;
  let previousFocus;
  let busy = false;
  async function request(path, options = {}) {
    const response = await fetch(`/api/admin/${path}`, { credentials: 'same-origin', ...options });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || 'Server tidak dapat dihubungi. Coba lagi.');
    }
    return response;
  }
  function openLogin(message = '') {
    previousFocus = document.activeElement;
    modal.hidden = false;
    modal.style.display = 'flex';
    error.textContent = message;
    document.getElementById('admin-username').focus();
  }
  function closeLogin() {
    if (busy) return;
    modal.hidden = true;
    modal.style.display = 'none';
    form.reset();
    previousFocus?.focus();
  }
  async function enterAdmin() {
    const response = await request('panel');
    const panel = await response.text();
    document.getElementById('admin-view').outerHTML = panel;
    authenticated = true;
    if (AppState.currentRole !== 'ADMIN') applyAdminView(true);
    try {
      const bookingsResponse = await request('bookings');
      const { bookings } = await bookingsResponse.json();
      if (!Array.isArray(bookings)) throw new Error('Server tidak mengirim daftar pesanan yang valid.');
      AppState.adminBookings = bookings;
      bookings.filter(booking => !['DITOLAK', 'Ditolak', 'DIBATALKAN'].includes(booking.status))
        .flatMap(booking => booking.courtSlots ?? []).forEach(slot => {
          AppState.bookedSlots[slot.dateKey] ??= {};
          AppState.bookedSlots[slot.dateKey][slot.courtId] ??= [];
          if (!AppState.bookedSlots[slot.dateKey][slot.courtId].includes(slot.time)) {
            AppState.bookedSlots[slot.dateKey][slot.courtId].push(slot.time);
          }
        });
      renderAdminDashboard();
    } catch (err) {
      showToast(`Gagal memuat pesanan tersimpan: ${err.message}`, 'error');
    }
    closeLogin();
  }
  window.registerAdminLogoClick = () => {
    if (authenticated) return;
    const time = Date.now();
    clicks = clicks.filter(value => time - value < 2500);
    clicks.push(time);
    if (clicks.length >= 5) { clicks = []; openLogin(); }
  };
  window.toggleRole = () => {
    if (authenticated) location.assign('/');
    else openLogin();
  };
  window.logoutAdmin = async () => {
    try {
      await request('logout', { method: 'POST' });
      location.replace('/');
    } catch (err) { showToast('Gagal keluar. Periksa koneksi dan coba lagi.', 'error'); }
  };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    submit.disabled = true;
    submit.textContent = 'Memeriksa…';
    error.textContent = '';
    try {
      await request('login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: form.username.value.trim(), password: form.password.value })
      });
      busy = false;
      await enterAdmin();
    } catch (err) {
      error.textContent = err.message;
      form.password.value = '';
      form.password.focus();
    } finally {
      busy = false;
      submit.disabled = false;
      submit.textContent = 'Masuk';
    }
  });
  document.getElementById('admin-login-close').addEventListener('click', closeLogin);
  modal.addEventListener('click', event => { if (event.target === modal) closeLogin(); });
  modal.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeLogin();
    if (event.key === 'Tab') {
      const elements = [...modal.querySelectorAll('button:not(:disabled), input')];
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  async function checkSession(restore = false) {
    try {
      const response = await request('session');
      const result = await response.json();
      if (result.authenticated && restore) await enterAdmin();
      else if (!result.authenticated && authenticated) location.replace('/');
    } catch {
      if (authenticated) location.replace('/');
    }
  }
  checkSession(true);
  setInterval(() => { if (authenticated) checkSession(); }, 30000);
  window.addEventListener('focus', () => { if (authenticated) checkSession(); });
})();
```

  ## 3. Penomoran statement dan cabang

  Nomor di bawah adalah model white-box untuk `createAdminAuth`. Setiap pernyataan eksekusi diberi satu ID. Kondisi loop/if perlu diperhatikan sebagai cabang tersendiri.

  | ID | Statement | Lokasi |
  |---|---|---|
  | S1 | Membaca konfigurasi environment/credentials | `server/admin-auth.mjs:11` |
  | S2 | Membuat pengirim email | `server/admin-auth.mjs:12` |
  | S3 | Membuat Map sesi | `server/admin-auth.mjs:13` |
  | S4 | Membuat Map percobaan login | `server/admin-auth.mjs:14` |
  | S5 | Menetapkan TTL delapan jam | `server/admin-auth.mjs:15` |
  | S6 | Membuat aplikasi Express | `server/admin-auth.mjs:16` |
  | S7 | Menonaktifkan header X-Powered-By | `server/admin-auth.mjs:17` |
  | S8 | Memasang parser JSON | `server/admin-auth.mjs:18` |
  | S9 | Menetapkan Cache-Control no-store | `server/admin-auth.mjs:20` |
  | S10 | Menetapkan X-Content-Type-Options | `server/admin-auth.mjs:21` |
  | S11 | Mengevaluasi guard origin/CORS | `server/admin-auth.mjs:22-23` |
  | S12 | Mengembalikan 403 untuk permintaan lintas asal | `server/admin-auth.mjs:24` |
  | S13 | Melanjutkan request ke middleware berikutnya | `server/admin-auth.mjs:26` |
  | S14 | Membaca token cookie bh_admin | `server/admin-auth.mjs:29` |
  | S15 | Membaca expiry token dari Map sesi | `server/admin-auth.mjs:30` |
  | S16 | Menghapus sesi tidak ada/kedaluwarsa | `server/admin-auth.mjs:31-32` |
  | S17 | Mengembalikan `null` untuk sesi tidak valid | `server/admin-auth.mjs:33` |
  | S18 | Mengembalikan token untuk sesi valid | `server/admin-auth.mjs:35` |
  | S19 | Membentuk string cookie | `server/admin-auth.mjs:38` |
  | S20 | Endpoint session mengembalikan status autentikasi | `server/admin-auth.mjs:40` |
  | S21 | Mengecek konfigurasi username/hash | `server/admin-auth.mjs:42` |
  | S22 | Mengembalikan 503 jika akun belum dikonfigurasi | `server/admin-auth.mjs:43` |
  | S23 | Membaca alamat remote untuk pembatasan percobaan | `server/admin-auth.mjs:44` |
  | S24 | Menghapus pencatatan percobaan yang kedaluwarsa | `server/admin-auth.mjs:45` |
  | S25 | Membaca atau membuat objek attempt | `server/admin-auth.mjs:46` |
  | S26 | Mengembalikan 429 saat jumlah percobaan mencapai batas | `server/admin-auth.mjs:47` |
  | S27 | Mengambil username dan password dari body | `server/admin-auth.mjs:48` |
  | S28 | Memvalidasi tipe dan panjang input | `server/admin-auth.mjs:49` |
  | S29 | Mengembalikan 400 untuk input tidak valid | `server/admin-auth.mjs:49` |
  | S30 | Memisahkan salt dan hash | `server/admin-auth.mjs:50` |
  | S31 | Menghitung hash dan membandingkan secara timing-safe | `server/admin-auth.mjs:51` |
  | S32 | Mengeksekusi cabang kredensial tidak valid | `server/admin-auth.mjs:52-55` |
  | S33 | Menambah dan menyimpan jumlah percobaan | `server/admin-auth.mjs:53-54` |
  | S34 | Mengembalikan 401 untuk kredensial salah | `server/admin-auth.mjs:55` |
  | S35 | Menghapus pencatatan percobaan setelah login berhasil | `server/admin-auth.mjs:57` |
  | S36 | Menghapus sesi kedaluwarsa | `server/admin-auth.mjs:58` |
  | S37 | Menghapus sesi lama milik cookie request | `server/admin-auth.mjs:59` |
  | S38 | Membuat token 32-byte acak | `server/admin-auth.mjs:60` |
  | S39 | Menyimpan sesi dan mengirim cookie | `server/admin-auth.mjs:61-62` |
  | S40 | Mengembalikan `{ authenticated: true }` | `server/admin-auth.mjs:63` |
  | S41 | Mengecek session pada endpoint panel | `server/admin-auth.mjs:65-66` |
  | S42 | Mengembalikan 401 jika tidak memiliki sesi valid | `server/admin-auth.mjs:66` |
  | S43 | Mengirim `server/admin-panel.html` | `server/admin-auth.mjs:67` |
  | S44 | Menghapus sesi pada logout | `server/admin-auth.mjs:72` |
  | S45 | Mengirim cookie penghapus sesi | `server/admin-auth.mjs:73` |
  | S46 | Mengembalikan `{ authenticated: false }` | `server/admin-auth.mjs:74` |
  | S47 | Mengirim log error API | `server/admin-auth.mjs:77` |
  | S48 | Memilih status error 413 atau 400 | `server/admin-auth.mjs:78-80` |
  | S49 | Mengembalikan pesan ukuran terlalu besar/tidak valid | `server/admin-auth.mjs:78-80` |
  | S50 | Mengembalikan objek aplikasi Express | `server/admin-auth.mjs:82` |

  Cabang utama:

  | ID | Kondisi | True | False |
  |---|---|---|---|
  | B1 | Credentials diberikan? | `credentials ??` memakai credentials; lanjut S1 | Membaca `.env.local` lalu process.env |
  | B2 | `req.method !== 'GET'` | Evaluasi origin guard; lanjut B3/B4 | Bypass guard; menuju S13 |
  | B3 | Header `sec-fetch-site === cross-site` | S12, 403 | Lanjut B4 |
  | B4 | Origin ada dan host origin beda host request | S12, 403 | S13 |
  | B5 | Token sesi ada? | B6 | S16-S17 |
  | B6 | Expiry ada dan expiry > now | S18, sesi valid | S16-S17 |
  | B7 | Cookie Secure aktif oleh socket atau env | Tambah `; Secure` | Tidak tambah `; Secure` |
  | B8 | Konfigurasi akun valid? | Lanjut login | S22, 503 |
  | B9 | Attempt kedaluwarsa saat cleanup loop | Hapus attempt | Tetap simpan attempt |
  | B10 | Attempt sudah ada? | Gunakan attempt lama | Buat attempt baru |
  | B11 | `attempt.count >= 5` | S26, 429 | Lanjut S27 |
  | B12 | Username bukan string | S29, 400 | Lanjut pengecekan password |
  | B13 | Password bukan string | S29, 400 | Lanjut pengecekan panjang |
  | B14 | Password > 256 karakter | S29, 400 | Lanjut S30 |
  | B15 | Hash valid dan username cocok | S35-S40, 200 | S32-S34, 401 |
  | B16 | Sesi kedaluwarsa saat login berhasil | Hapus sesi | Pertahankan sesi |
  | B17 | Session pada endpoint panel valid | S43, 200 | S42, 401 |
  | B18 | Error status 413 | Pesan ukuran terlalu besar | Pesan permintaan tidak valid |

  Cabang tambahan pada `public/js/admin/auth.js`:

  | ID | Kondisi | True | False |
  |---|---|---|---|
  | B19 | `response.ok` pada `request()` | Kembalikan response | Parse error dan lempar Error |
  | B20 | `busy` pada submit atau closeLogin | Tidak memproses | Proses aksi |
  | B21 | Login berhasil | Set busy false dan masuk panel | Tampilkan error, kosongkan password |
  | B22 | Sesi terautentikasi pada pengecekan | Masuk panel bila restore | Jika tidak ada sesi dan user sudah login, redirect |
  | B23 | `authenticated === true` pada register/logout/poll | Tidak membuka modal/logout redirect sesuai fungsi | Membuka modal atau melakukan pengecekan |
  | B24 | Logo diklik lima kali dalam 2500 ms | Reset hitungan dan buka modal | Tambah hitungan |
  | B25 | Escape/Tab pada modal | Tutup modal atau navigasi fokus | Tidak ada penanganan khusus |
  | B26 | `bookings` berupa array | Isi state dan render | Lempar error dan tampilkan toast |

  ## 4. Tabel test case

  Tabel berikut hanya memuat test Vitest yang benar-benar ada.

  | ID | Status/skenario | Input | Langkah | Expected result | Statement | Cabang |
  |---|---|---|---|---|---|---|
  | VIT-001 | Positif | Username/password fixture benar | POST login lalu GET `/session` dengan cookie | 200, cookie terlindungi, session true | S21, S23-S31, S35-S40 | B8 true, B11 false, B15 true |
  | VIT-002 | Negatif | Password salah | POST login | 401 dan tidak ada session | S32-S34 | B15 false |
  | VIT-003 | Negatif | Username salah dengan password benar | POST login | 401 | S32-S34 | B15 false |
  | VIT-004 | Negatif | Username angka/password null | POST login | 400 | S27-S29 | B12/B13 true |
  | VIT-005 | Negatif | Password 257 karakter | POST login | 400 | S27-S29 | B14 true |
  | VIT-006 | Negatif | Origin lintas host | POST login | 403 | S9-S13 | B2/B4 true |
  | VIT-007 | Negatif | `Sec-Fetch-Site: cross-site` | POST login | 403 | S9-S13 | B2/B3 true |
  | VIT-008 | Positif | `ADMIN_COOKIE_SECURE=true` | POST login | Cookie bertambah atribut Secure | S19, S38-S40 | B7 true |
  | VIT-009 | Negatif | Credentials `{}` | POST login | 503 | S21-S22 | B1/B8 false |
  | VIT-010 | Negatif/positif | Lima password salah lalu login setelah cooldown | POST berulang dan majukan clock 15 menit | 429 lalu 200 | S23-S26, S32-S40 | B9/B11 true |
  | VIT-011 | Negatif | Tanpa cookie | GET `/panel` dan `/session` | 401 dan authenticated false | S14-S17, S41-S42 | B5/B17 false |
  | VIT-012 | Negatif | Cookie 64 hex acak tidak terdaftar | GET `/panel` | 401 | S14-S17, S41-S42 | B5/B17 false |
  | VIT-013 | Positif/negatif | Login, panel, logout, panel lagi | POST dan GET berurutan | Panel 200 lalu 401 | S38-S46 | B17 true lalu false |
  | VIT-014 | Negatif | Login lalu clock lebih 8 jam | GET panel/session | 401 dan authenticated false | S14-S17, S41-S42 | B6/B17 false |
  | VIT-015 | Positif | Plugin dev dengan root sementara kosong | Pasang middleware pada fake server | Empat middleware terpasang | Plugin configure | Root sementara |
  | VIT-016 | Positif | Plugin preview dengan root sementara kosong | Pasang middleware pada fake server | Empat middleware terpasang | Plugin configure | Root sementara |
  | VIT-017 | Negatif | JSON `{bad-json` | POST `/login` | 400 permintaan tidak valid | S47-S49 | B18 false |
  | VIT-018 | Negatif | Body JSON lebih dari 8 MB | POST `/login` | 413 | S47-S49 | B18 true |
  | VIT-019 | Negatif | URL `/.env` | Panggil middleware plugin | 403 Forbidden | Plugin try/regex | Regex true |
  | VIT-020 | Negatif | URL `/server/x` | Panggil middleware plugin | 403 Forbidden | Plugin try/regex | Regex true |
  | VIT-021 | Negatif | URL `/bad%` | Panggil middleware plugin | 400 | Plugin catch | Decode false |
  | VIT-022 | Positif | URL `/customer/page` | Panggil middleware plugin | `next()` dipanggil | Plugin try/regex/next | Regex false |
  | VIT-023 | Positif | Login pertama, clock lebih 8 jam, langsung login kedua | Majukan clock lalu POST login kedua tanpa cookie/session/panel | Login kedua 200 | S35-S40 | B16 true |
  | VIT-024 | Negatif | POST `/login` tanpa body | POST tanpa body | 400 input kredensial tidak valid | S27-S29 | B12/B13 true |

  ## 5. Perhitungan coverage

  Analisis dibatasi pada `server/admin-auth.mjs`. Sumber perhitungan adalah eksekusi VIT-001 sampai VIT-024 dalam `npx vitest run --coverage`; tidak ada test Node pada bagian ini.

  ### 5.1 Hasil asli dari terminal

  ```text
  Statements   : 97.61% (82/84)
  Branches     : 94.64% (53/56)
  Functions    : 86.66% (13/15)
  Lines        : 100% (71/71)
  ```

  Tidak ada estimasi konservatif yang dipakai sebagai pengganti angka terminal.

  ### 5.2 Daftar eksekusi statement sumber dan bukti Vitest

  | Statement | Eksekusi | Outcome | Test Vitest |
  |---|---|---|---|
  | S1-S8 | Ya | Inisialisasi createAdminAuth | VIT-001 hingga VIT-024 |
  | S9-S10 | Ya | Header no-store/no-sniff diset | VIT-001 |
  | S11 | Ya | Guard origin dievaluasi | VIT-006, VIT-007 |
  | S12 | Ya | True pada origin/cross-site | VIT-006, VIT-007 |
  | S13 | Ya | False pada request biasa | VIT-001 |
  | S14-S15 | Ya | Cookie dibaca/expiry dicari | VIT-001, VIT-012, VIT-013 |
  | S16-S17 | Ya | True untuk cookie tidak ada/kedaluwarsa | VIT-011, VIT-012, VIT-014 |
  | S18 | Ya | True untuk sesi valid | VIT-001, VIT-013 |
  | S19 | Ya | Cookie normal dan Secure dibentuk | VIT-001, VIT-008 |
  | S20 | Ya | `/session` mengembalikan JSON | VIT-001, VIT-011 |
  | S21 | Ya | Kredensial fixture valid/tidak valid | VIT-001, VIT-009 |
  | S22 | Ya | True pada akun kosong | VIT-009 |
  | S23-S25 | Ya | Key dan counter percobaan dibentuk | VIT-002, VIT-010 |
  | S26 | Ya | True pada attempt ke-6 | VIT-010 |
  | S27-S28 | Ya | Body, tipe, dan panjang dievaluasi | VIT-004, VIT-005, VIT-024 |
  | S29 | Ya | True pada input tipe/ panjang invalid atau body kosong | VIT-004, VIT-005, VIT-024 |
  | S30-S31 | Ya | Hash password dihitung | VIT-001, VIT-002 |
  | S32-S34 | Ya | True pada username/password salah | VIT-002, VIT-003 |
  | S35 | Ya | Berhasil; counter login bersih | VIT-001, VIT-010, VIT-023 |
  | S36 | Ya | Loop sesi kedaluwarsa dijalankan saat relogin | VIT-023 |
  | S37 | Ya | Cookie lama sesi lain dihapus saat relogin | VIT-023 |
  | S38-S40 | Ya | Token dibuat, disimpan, dan response success | VIT-001, VIT-023 |
  | S41-S43 | Ya | Sesi panel valid dan tidak valid | VIT-011, VIT-013 |
  | S44-S46 | Ya | Logout menghapus sesi dan mengirim false | VIT-013 |
  | S47-S49 | Ya | Error malformed JSON 400 dan oversize 413 | VIT-017, VIT-018 |
  | S50 | Ya | `createAdminAuth` mengembalikan app Express | VIT-001 hingga VIT-024 |
  | Plugin `let root` | Tidak tercatat sebagai statement terlewat | Tidak terverifikasi line 90 pada laporan V8 | VIT-015, VIT-019 hingga VIT-022 |
  | Plugin try/decode | Ya, true dan catch dieksekusi | Path biasa dan `%` rusak | VIT-019 hingga VIT-022 |
  | Plugin regex path sensitif | Ya, true dan false | `/.env`, `/server/x`, `/customer/page` | VIT-019, VIT-020, VIT-022 |
  | Plugin `next()` | Ya | Path biasa | VIT-022 |

  VIT-023 memenuhi jalur relogin langsung: login pertama, clock maju lebih dari 8 jam, lalu login kedua tanpa cookie lama, `/session`, atau `/panel`. Jalur login kedua memasuki loop penghapusan sesi di baris 58.

  ### 5.3 Daftar outcome true/false setiap cabang utama

  | Cabang | True | False |
  |---|---|---|
  | B1 credentials | Fixture credentials dipakai: VIT-001 | `.env.local` tidak dipakai; credentials `{}`: VIT-009 |
  | B2 method bukan GET | POST dengan origin/cross-site: VIT-006, VIT-007 | GET dipakai pada test tanpa guard: VIT-011 |
  | B3 sec-fetch-site cross-site | VIT-007: 403 | Request tanpa header cross-site: VIT-006 |
  | B4 origin host berbeda | VIT-006: 403 | Request tanpa origin berbeda: VIT-001 |
  | B5 token ditemukan | VIT-001, VIT-013 | VIT-011, VIT-012 |
  | B6 expiry masih valid | VIT-001, VIT-013 | VIT-014, VIT-023 |
  | B7 Secure cookie | VIT-008: atribut Secure | VIT-001: tanpa Secure |
  | B8 konfigurasi valid | VIT-001 | VIT-009 |
  | B9 attempt kedaluwarsa | VIT-010 | Kunjungan dalam cooldown: VIT-010 |
  | B10 attempt sudah ada | VIT-010 | Percobaan pertama: VIT-002 |
  | B11 count >= 5 | VIT-010: 429 | Sebelum batas: VIT-002 |
  | B12 username bukan string | VIT-004: 400 | Username string: VIT-001 |
  | B13 password bukan string | VIT-004: 400 | Password string: VIT-001 |
  | B14 password > 256 | VIT-005: 400 | Password normal: VIT-001 |
  | B15 hash dan username cocok | VIT-001: 200 | VIT-002, VIT-003: 401 |
  | B16 cleanup expiry loop saat login | VIT-023: ada sesi lama yang kedaluwarsa; login kedua dijalankan | Tidak ada sesi lama kedaluwarsa: VIT-001 |
  | B17 panel session valid | VIT-013: 200 | VIT-011, VIT-012, VIT-014: 401 |
  | B18 error 413 | VIT-018: pesan 413 | Malformed JSON/JSON lain: VIT-017: 400 |
  | Plugin try/decode berhasil | VIT-019, VIT-020, VIT-022 | Tidak ada |
  | Plugin decode gagal | VIT-021: status 400 | VIT-022: next |
  | Plugin regex path sensitif | VIT-019, VIT-020: 403 | VIT-022: next |
  | Plugin normal next | VIT-022: next dipanggil | VIT-019, VIT-020: end dan tidak next |

  ### 5.4 Perhitungan manual

  ```text
  Statement Coverage = (82 / 84) x 100% = 97.61%
  Branch Coverage = (53 / 56) x 100% = 94.64%
  ```

  Dua statement node yang belum tercatat pada laporan V8 adalah line 48 dan 58 serta satu statement/fungsi pada line 90 untuk plugin; angka terminal 82/84 adalah hasil aktual, bukan estimasi.

  ## 6. Dependensi yang perlu diganti Test Double

  | Dependensi | Jenis Test Double | Alasan |
  |---|---|---|
  | `node:crypto` (`randomBytes`, `scryptSync`, `timingSafeEqual`) | Fixture hash deterministik; tidak ada mock crypto pada suite saat ini | Membuat test kredensial dapat direproduksi tanpa membaca rahasia |
  | Map `sessions` dan `attempts` | Dummy/fixture state in-memory bawaan Express | Mengontrol sesi tanpa database eksternal |
  | Parameter `now` | Stub/fake clock | Mengontrol TTL dan cooldown tanpa menunggu waktu nyata |
  | Cookie `req.headers.cookie` dan `req.socket` | Dummy request HTTP nyata dari fetch loopback | Menguji cookie tanpa TLS asli dan membentuk fixture cookie |
  | `readFileSync`/`resolve` untuk panel | Tidak ada Test Double pada test saat ini | Panel asli dibaca untuk menguji status/isi halaman |
  | `sendMail: vi.fn()` | Dummy | Argumen dummy disediakan dan tidak dipanggil oleh alur autentikasi |
  | `createEmailSender` | Stub module (`vi.mock`) | Mengganti modul email agar tidak ada koneksi SMTP |
  | `createAdminTournamentApi` dan `createAdminBookingApi` | Stub module/router pass-through | Fokus tes pada auth tanpa mengaktifkan database/router lain |
  | `express`/HTTP server | Test server lokal/in-memory Express | Sudah dilakukan dengan fetch pada port loopback; tidak perlu mock HTTP bila integrasi ringan |
  | `dotenv` dan environment | Credentials fixture | Jangan memuat `.env.local`/rahasia dalam test; sudah ada parameter `credentials` |
  | DOM `document`, `form`, `modal`, `window`, `fetch` pada `auth.js` | DOM mock/JSDOM + stub fetch | Menguji submit, close, fokus, timer, dan redirect tanpa browser sungguhan |
  | `location.assign/replace` | Stub lokasi browser | Menguji redirect tanpa berpindah halaman atau menutup proses test |
  | `setInterval` dan `Date.now()` | Fake timer/clock | Menguji poll 30 detik, lima klik dalam 2500 ms, dan pemulihan sesi |
  | `AppState`, `applyAdminView`, `renderAdminDashboard`, `showToast` | Stub global UI | Mengisolasi auth dari state/booking/dashboard |

  ## 7. Bagian kode yang sulit di-unit test

  - **Browser IIFE `public/js/admin/auth.js`**: memiliki banyak side effect langsung saat load (`checkSession(true)`, `setInterval`, event listener, `document.getElement`). Test VM saat ini sengaja melewati IIFE, sehingga cabang UI belum dieksekusi.
  - **Pemanggilan callback `timingSafeEqual`**: panjang salt/hash harus tetap valid; hash dari `Buffer.from(hash, 'hex')` harus dibuat fixture yang tepat.
  - **Async UI dan request**: `enterAdmin()`, `form submit`, dan `checkSession()` perlu sinkronisasi Promise serta stub response `ok/json/text`.
  - **Waktu TTL dan throttle**: bergantung pada `now()`, tetapi loop dan request nyata tetap dapat dirancang deterministik dengan clock injection.
  - **Random token**: token sukses harus dipantau sebagai pola, bukan dibandingkan dengan nilai acak tetap.
  - **Cookie parsing**: regex token 64 hex hanya mengambil cookie yang tepat; perlu fixture cookie valid, invalid, plus cookie ganda.
  - **Vite plugin**: `configureServer` dan `configurePreviewServer` memanggil middleware dan berkas/konfigurasi proses nyata; tetapi test serving sudah membuktikan boundary file sensitif.
  - **Origin**: `new URL(req.headers.origin)` dapat menghasilkan exception bila Origin tidak valid. Kode saat ini hanya memakai guard pada header origin setelah method; tidak ada error handling khusus untuk URL Origin malformed.


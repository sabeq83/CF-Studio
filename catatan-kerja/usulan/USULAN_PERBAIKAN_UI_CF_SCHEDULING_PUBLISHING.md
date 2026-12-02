# Usulan Perbaikan UI Halaman `/content-flow?view=publishing` (CF Scheduling)

Tanggal: 2 Desember 2026  
Menu terkait: **CF Scheduling** (`/content-flow?view=publishing`)  
Komponen utama saat ini: `app/content-flow/PublishingScheduler.js`, `lib/publishing-repository.js`, `app/api/v2/publishing/jobs/route.js`

---

## 1. Masalah Pembacaan Data Saat Ini (Hasil Audit Kode)

Setelah meninjau implementasi aktual di `PublishingScheduler.js` dan `lib/publishing-repository.js`, ada lima kendala utama yang membuat data penjadwalan sulit dibaca per hari, brand, dan produk:

1. **Belum ada filter Hari/Tanggal di tab Antrean dan Riwayat**  
   Endpoint `GET /api/v2/publishing/jobs` sebenarnya sudah mendukung `startDate` dan `endDate`, tetapi `PublishingScheduler.js` tidak mengirim parameter tanggal sama sekali. Untuk melihat jadwal pada hari tertentu, pengguna terpaksa membuka tab Kalender lalu klik satu per satu sel tanggal.
2. **Belum ada filter Produk dan kotak Pencarian di UI**  
   State `searchTerm` sudah dideklarasikan di `PublishingScheduler.js`, tetapi input pencariannya tidak ada di toolbar. Di sisi backend (`listPublishingJobs`), belum ada parameter filter `product`, dan query `search` belum mencari kolom `nama_produk` maupun `title_snapshot`.
3. **Kolom tabel menyembunyikan Brand dan Produk**  
   API sudah mengembalikan field `brand_profile` dan `product_name`, tetapi tabel saat ini (`Konten | Tujuan | Jadwal / Waktu | Status | Aksi`) hanya menampilkan judul konten dan `content_id`. Akibatnya, saat melihat banyak brand/produk sekaligus, pengguna harus menebak produk dari hook/judul video.
4. **4 Card Metrik tidak sinkron dengan "Hari Tertentu"**  
   Saat ini `metricsQuery` menghitung `Terjadwal` untuk semua hari sekaligus, dan `Published Hari Ini` terkunci ke hari ini (`NOW() AT TIME ZONE 'Asia/Jakarta'`). Jika pengguna ingin mengecek angka `Terjadwal`, `Published`, dan `Failed` untuk tanggal kemarin, besok, atau tanggal tertentu, angka pada card metrik tidak berubah mengikuti tanggal tersebut.
5. **Kalender terpotong batas 50 item dan masih memakai tanggal UTC**  
   `fetchJobs` memakai `limit = 50` default untuk `view = all`, sehingga kalender bulanan bisa kehilangan jadwal jika total job lebih dari 50. Selain itu, `calendarMonthData` mengelompokkan tanggal memakai `.slice(0, 10)` string ISO (UTC), bukan zona waktu WIB (`Asia/Jakarta`).

---

## 2. Arah Desain (Design Read)

Mengacu pada sistem tema `app/theme.css` (mendukung Light Mode & Dark Mode) serta prinsip kejelasan operasional:

- **ENERGY 1 (Calm)**: Tampilan fokus operasional dengan kontras jelas dan tanpa hiasan berlebihan, agar tim bisa memindai angka dan daftar jadwal dalam hitungan detik.
- **RHYTHM 2 (Balanced)**: Struktur halaman dibagi menjadi tiga lapis dengan peran berbeda (Bar Filter Konteks -> Strip Ringkasan Angka Terikat Filter -> Area Kerja Jadwal), bukan sekadar 4 kartu seragam + tabel generik.
- **MOTION 1 (Static/Minimal)**: Hanya transisi hover/fokus dan slide-over drawer detail, tanpa animasi berulang.

**Alasan satu baris per keputusan utama:**
- *Filter Hari, Brand, dan Produk diletakkan di satu bar atas*: pengguna selalu menjawab pertanyaan "hari apa, brand apa, produk apa" sebelum membaca angka atau daftar.
- *Strip ringkasan menggantikan label "Hari Ini" yang terkunci*: setiap angka (`Terjadwal`, `Published`, `Failed`, `Menunggu Retry`) harus selalu mencerminkan kombinasi filter yang sedang aktif agar tidak menyesatkan.
- *Kolom `Brand & Produk` dipisah jelas di tabel*: memindai status per produk jauh lebih cepat ketika nama brand dan nama produk punya tempat tetap, tidak tertimbun di bawah judul video.
- *Tampilan `Ringkas per Produk` sebagai mode pendamping daftar*: saat mengecek satu hari untuk satu brand, pengguna sering perlu melihat progres per produk tanpa menyortir tabel panjang.

---

## 3. Usulan Tata Letak UI (Wireframe Konsep)

Berikut usulan rancangan antarmuka untuk `/content-flow?view=publishing`.

### A. Tata Letak Utama (Desktop)

```text
+---------------------------------------------------------------------------------------------------+
| CF Scheduling                                    [Pause Worker] [Status Akun (12)] [+ Jadwalkan]  |
+---------------------------------------------------------------------------------------------------+
| FILTER JADWAL (WIB)                                                                               |
| Tanggal: [Semua] [Kemarin] [*Hari Ini*] [Besok]   [<] [ 2026-12-02 ] [>]                          |
| Brand:   [ Semua Brand v ]   Produk: [ Semua Produk v ]   Platform: [ Semua v ]   Status: [ All ] |
| Cari:    [ Cari judul, ID konten, nama produk, atau akun...                       ] [Reset Filter]|
+---------------------------------------------------------------------------------------------------+
| RINGKASAN SCOPE: Selasa, 2 Des 2026 (WIB) | @nutribake_id | Semua Produk                          |
| +--------------------+ +--------------------+ +--------------------+ +--------------------------+ |
| | TERJADWAL          | | PUBLISHED          | | FAILED             | | MENUNGGU RETRY           | |
| |        12          | |         8          | |         2          | |            1             | |
| | Antrean & proses   | | Berhasil tayang    | | Gagal / Needs rev. | | Jadwal coba ulang        | |
| +--------------------+ +--------------------+ +--------------------+ +--------------------------+ |
|  *Klik salah satu kotak ringkasan untuk menyaring daftar di bawah ke status tersebut              |
+---------------------------------------------------------------------------------------------------+
| Tab: [*Jadwal / Antrean (23)*]  [Kalender Bulanan]  [Riwayat Lengkap]                             |
| Mode baca: [*Daftar Kronologis*] [Ringkas per Produk]                           [Bersihkan Gagal] |
+---------------------------------------------------------------------------------------------------+
| WAKTU (WIB) | BRAND & PRODUK        | KONTEN & PLATFORM               | STATUS         | AKSI     |
|-------------+-----------------------+---------------------------------+----------------+----------|
| 09:00 WIB   | @nutribake_id         | "Sarapan Oat 3 Menit"           | [PUBLISHED]    | Link     |
| 2 Des       | Rolled Oat 500g       | mul_261201_abc | TikTok (Reels) | Tayang 09:02   | Detail   |
|-------------+-----------------------+---------------------------------+----------------+----------|
| 12:30 WIB   | @nutribake_id         | "Cokelat Hangat Tanpa Gula"     | [FAILED]       | Retry    |
| 2 Des       | Cocoa Powder 250g     | opc_261202_def | IG (Reels)     | Err: Media 400 | Hapus    |
|-------------+-----------------------+---------------------------------+----------------+----------|
| 16:00 WIB   | @nutribake_id         | "Resep Overnight Oats"          | [SCHEDULED]    | Ubah     |
| 2 Des       | Rolled Oat 500g       | mul_261202_ghi | FB (Reels)     | Live mode      | Batal    |
+---------------------------------------------------------------------------------------------------+
```

### B. Penjelasan Setiap Bagian Usulan

1. **Bar Filter Terpadu (Hari + Brand + Produk + Platform + Status + Cari)**
   - **Kontrol Hari/Tanggal (WIB)**:
     - Chip cepat: `Semua Hari`, `Kemarin`, `Hari Ini`, `Besok`.
     - Pemilih tanggal kalender (`<input type="date">`) diapit tombol `<` dan `>` untuk geser mundur/maju 1 hari secara cepat tanpa membuka kalender penuh.
     - Default awal saat halaman dibuka: bisa disetel ke **`Hari Ini`** (agar langsung ringkas) atau **`Semua Hari`** (agar perilaku awal tetap akrab, lalu pengguna tinggal klik `Hari Ini` / pilih tanggal). *Rekomendasi: sediakan pilihan eksplisit di keputusan sebelum mockup.*
   - **Dropdown Brand**: tetap tersinkron dua arah dengan tab brand di atas halaman (`/content-flow`).
   - **Dropdown Produk**: berisi daftar produk unik yang tersedia sesuai brand terpilih (misalnya `Rolled Oat 500g`, `Cocoa Powder 250g`, plus opsi `Tanpa Produk / Umum` jika ada konten non-produk). Jika brand diganti, daftar produk otomatis menyesuaikan.
   - **Input Cari**: mengaktifkan filter teks ke judul konten, `content_id`, nama produk, dan nama akun.
   - **Tombol `Reset Filter`**: muncul saat ada minimal 1 filter aktif agar kembali ke tampilan awal cukup 1 klik.

2. **Strip Ringkasan Angka Terikat Filter (`Terjadwal`, `Published`, `Failed`, `Menunggu Retry`)**
   - Header kecil di atas strip menyebutkan cakupan data yang sedang dihitung (contoh: `Selasa, 2 Des 2026 (WIB) | @nutribake_id | Rolled Oat 500g`).
   - **Terjadwal** (`--status-info`): menghitung job berstatus `scheduled`, `processing`, `creating_container`, `uploading_media`, `waiting_media`, `publishing`, `verifying` dalam cakupan filter aktif.
   - **Published** (`--status-success`): menghitung job berstatus `published` dalam cakupan filter aktif (berdasarkan tanggal tayang/jadwal sesuai filter hari, bukan lagi terkunci "Hari Ini").
   - **Failed** (`--status-danger`): menghitung job berstatus `failed` dan `needs_review` dalam cakupan filter aktif.
   - **Menunggu Retry** (`--status-warning`): tetap dipisah agar pengguna tahu mana yang masih akan dicoba ulang sistem dan mana yang benar-benar gagal/butuh tindakan manual.
   - **Interaktif**: mengklik salah satu dari 4 blok langsung menyaring daftar di bawah (dengan indikator border aktif), dan klik ulang akan mengembalikan ke semua status.

3. **Mode Baca Ganda: `Daftar Kronologis` vs `Ringkas per Produk`**
   - **Mode `Daftar Kronologis` (default untuk eksekusi cepat)**:
     - Tabel 5 kolom yang disusun ulang: `Waktu (WIB)` | `Brand & Produk` | `Konten & Platform` | `Status` | `Aksi`.
     - Pada status `Failed` / `Needs Review`, menampilkan 1 baris ringkasan error (`last_error`) di bawah badge agar pengguna langsung tahu penyebabnya sebelum membuka drawer detail.
   - **Mode `Ringkas per Produk` (opsional, toggle di atas tabel)**:
     - Mengelompokkan jadwal pada hari/filter aktif berdasarkan pasangan `Brand + Nama Produk`.
     - Setiap grup produk menampilkan header ringkas: nama produk, `@brand`, dan hitungan status grup itu (`2 Terjadwal | 3 Published | 1 Failed`), lalu daftar jadwal tiap platform di dalamnya.
     - Cocok ketika satu brand punya 3 sampai 6 produk aktif dalam satu hari dan pengguna ingin memastikan kuota harian per produk terpenuhi.

```text
Contoh Mode "Ringkas per Produk" (untuk Hari & Brand terpilih):
+---------------------------------------------------------------------------------------------------+
| v  Rolled Oat 500g (@nutribake_id)                   [2 Terjadwal]  [3 Published]  [0 Failed]     |
|    - 09:00 WIB | TikTok (@nutribake.id) | "Sarapan Oat 3 Menit"         | Published  | [Link]     |
|    - 12:00 WIB | IG (@nutribake.id)     | "Sarapan Oat 3 Menit"         | Published  | [Link]     |
|    - 16:00 WIB | FB (@nutribake.id)     | "Resep Overnight Oats"        | Scheduled  | [Ubah]     |
+---------------------------------------------------------------------------------------------------+
| v  Cocoa Powder 250g (@nutribake_id)                 [1 Terjadwal]  [0 Published]  [1 Failed]     |
|    - 12:30 WIB | IG (@nutribake.id)     | "Cokelat Hangat Tanpa Gula"   | Failed     | [Retry]    |
+---------------------------------------------------------------------------------------------------+
```

4. **Peningkatan Tab `Kalender Bulanan`**
   - Data kalender memuat jadwal satu bulan penuh (mengirim `startDate` awal bulan s.d. akhir bulan dalam WIB serta `limit` yang memadai agar tidak terpotong di 50 item).
   - Tiap sel tanggal di kalender menampilkan ringkasan kecil status harian (misal pill/indikator `T:2`, `P:3`, `F:1` hanya jika angkanya > 0) selain daftar pratinjau item, sehingga dari kalender bulanan pun langsung terlihat tanggal mana yang ada `Failed`.
   - Di dalam **Modal Detail Hari** (saat sel tanggal diklik), ditambahkan:
     - Ringkasan angka hari itu (`Terjadwal`, `Published`, `Failed`),
     - Filter cepat Brand/Produk di dalam modal (atau tombol **"Buka Hari Ini di Daftar Utama"** yang menutup modal dan mengunci filter tanggal utama ke hari tersebut).

5. **Responsif Mobile (Layar <= 640px)**
   - Bar filter bertumpuk vertikal dengan tinggi kontrol minimal 44px agar nyaman disentuh.
   - Strip 4 metrik berubah menjadi grid 2x2.
   - Tabel pada desktop otomatis berubah menjadi daftar kartu jadwal ringkas per item pada layar ponsel agar tidak terjadi scroll horizontal yang sempit.

6. **Empty, Loading, dan Error State yang Jelas**
   - **Empty State terfilter**: menyebutkan kombinasi filter aktif (misalnya *"Tidak ada jadwal untuk @nutribake_id produk Rolled Oat 500g pada 2 Des 2026"*), disertai tombol **"Reset Filter"** dan tombol **"Jadwalkan di Tanggal Ini"**.
   - **Loading State**: menampilkan indikator pemuatan yang jelas di area daftar/ringkasan.
   - **Error State**: menampilkan pesan kesalahan beserta tombol **"Coba Muat Ulang"**.

---

## 4. Perbedaan Peran dengan `CF Publishing` (`/content-flow?view=analytics`)

Agar tidak tumpang tindih dengan halaman `CF Publishing` yang sudah ada:
- **`CF Publishing` (`?view=analytics`)**: fokus pada **analitik pasca-tayang** (matriks publish harian lintas platform, coverage produk terhadap total aset, ekspor CSV laporan).
- **`CF Scheduling` (`?view=publishing`)**: fokus pada **pemantauan operasional jadwal tayang** (`Terjadwal` + `Published` + `Failed` + `Retry Wait`), pengecekan kuota jadwal per hari/brand/produk, serta aksi cepat (`Ubah`, `Batal`, `Retry`, `Jadwalkan`, `Bersihkan Gagal`).

---

## 5. Dampak Perubahan Teknis (Jika Usulan Disetujui)

Perubahan berada pada 3 area utama (tanpa perlu migrasi skema database):
1. **Backend Repository (`lib/publishing-repository.js`)**:
   - Tambah filter `date` / `startDate` & `endDate` berbasis zona WIB (`Asia/Jakarta`) untuk jadwal (`scheduled_at` dan/atau `published_at`).
   - Tambah filter `product` (pencocokan `nama_produk` dan fallback `Umum`).
   - Perluas `search` ke `c.nama_produk` dan `j.title_snapshot`.
   - Sesuaikan `metricsQuery` agar menghitung `scheduled`, `published`, `retryWait`, dan `failed` (`failed` + `needs_review`) mengikuti **seluruh filter aktif** termasuk tanggal dan produk.
   - Kembalikan daftar `availableProducts` (unik per scope brand aktif) di response API.
2. **API Route (`app/api/v2/publishing/jobs/route.js`)**:
   - Teruskan query parameter `product` serta dukung batas `limit` yang aman untuk tampilan kalender bulanan (misal hingga 500 per bulan) dan daftar harian.
3. **UI (`app/content-flow/PublishingScheduler.js`)**:
   - Terapkan bar filter tanggal/brand/produk/pencarian, strip ringkasan terikat filter, kolom tabel baru (`Brand & Produk` + cuplikan error gagal), toggle `Ringkas per Produk`, serta perbaikan kalender WIB.
   - Seluruh warna memakai semantic CSS token dari `app/theme.css`.

---

## 6. Poin Konfirmasi Sebelum Masuk Tahap Mockup HTML (Sudah Dijawab Pengguna - 2 Des 2026)

1. **Default tanggal saat pertama kali membuka `/content-flow?view=publishing`**: **Hari Ini (WIB)**.
2. **Patokan tanggal untuk hitungan `Published` pada hari tertentu**: **tanggal aktual terbit (`published_at` WIB)**, sedangkan `Terjadwal`, `Failed`, dan `Menunggu Retry` mengacu pada tanggal jadwalnya (`scheduled_at` WIB).
3. **Produk tidak perlu menjadi parameter filter**: cukup ditampilkan jelas pada kolom tabel (`Brand & Produk`), dan tetap bisa dicari lewat kotak `Cari`.
4. **Filter waktu memakai dropdown + calendar (Revisi 1)**: menggabungkan 1 dropdown `Waktu (WIB)` (`Hari Ini`, `Besok`, `Kemarin`, `Semua Hari`, `Pilih Tanggal (Kalender)`) yang memunculkan `<input type="date">` saat `Pilih Tanggal (Kalender)` dipilih, sehingga seluruh filter muat dalam satu baris ringkas.

Mockup interaktif sesuai keputusan di atas tersedia di [`public/mockup_cf_scheduling.html`](../../public/mockup_cf_scheduling.html) (`http://127.0.0.1:4199/mockup_cf_scheduling.html`).

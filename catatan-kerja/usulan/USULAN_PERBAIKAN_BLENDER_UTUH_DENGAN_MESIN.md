# Usulan Perbaikan: Blender (dan Alat Listrik Dapur) Selalu Muncul Tanpa Mesin

- **Tanggal:** 1 Desember 2026
- **Contoh Kasus (Dev):** Kampanye `opc_261201_1bz03h` (*watermelon smoothies*, Klip #4–#6)
- **Status:** Usulan perbaikan (menunggu persetujuan)

---

## 1. Jawaban Singkat: Apakah AI Tidak Bisa Menggambar Blender Utuh?

**Bisa.** AI bukannya tidak mampu menggambar blender utuh, melainkan **prompt dari CF Studio sendiri yang secara harfiah meminta "gelas blendernya saja"** tanpa mesin motor.

Dari pengecekan langsung data `opc_261201_1bz03h` di database Dev dan kode prompt builder:

1. **Akar Masalah #1 — Frasa `"transparent blender jar"` di `lib/recipe-production-adapter.js:377`**
   Pada `getCookwareKit` untuk kategori `minuman|smoothie|juice`:
   ```js
   pan_bakeware: 'small cast-iron warming pan or transparent blender jar',
   ```
   Gemini menyalin frasa ini mentah-mentah ke `(Cookware Truth: transparent blender jar)` pada **Klip #2, #3, #4, #5, #6, dan #7**. Dalam bahasa Inggris, *"blender jar"* berarti **hanya wadah gelasnya saja** yang dilepas dari mesin, sehingga AI T2I menggambar gelas blender berdiri langsung di atas meja tanpa dudukan motor.

2. **Akar Masalah #2 — Framing Makro Memotong Alas Mesin + Tidak Ada Aturan Tutup**
   Pada Klip #5 & #6 di `opc_261201_1bz03h`, `t2i_prompt` memakai `Shot C` (*Extreme texture macro: food fills 90-100% of frame*) untuk adegan memblender. Akibatnya:
   - Bagian bawah blender terpotong keluar frame.
   - Smoothie terlihat berputar sendiri di dalam gelas terbuka **tanpa tutup** dan **tanpa dudukan motor** di atas meja.
   - Efek samping lainnya: saat Omni Audio diminta menghasilkan suara blender, objek mesinnya tidak ada di layar sehingga suara terdengar seperti dengung aneh.

3. **Akar Masalah #3 — Jalur Non-Resep (`lib/prompts.js`) Belum Mengunci Kelengkapan Alat Listrik**
   Di `lib/prompts.js` (baris 4502, 4509, 4514), template `(Cookware Truth: [Specific artisanal vessel, pan, blender, or utensil...])` menyebut kata `"blender"` tanpa arahan bahwa peralatan listrik dapur harus dideskripsikan bersama **dudukan motor, tombol/dial, dan tutupnya**.

---

## 2. Usulan Perbaikan (4 Langkah Ringkas, Tanpa Migrasi DB)

### U1. Ganti `"transparent blender jar"` menjadi Deskripsi Blender Utuh di `lib/recipe-production-adapter.js`
Pada `getCookwareKit` (kategori minuman/smoothie), ubah definisi `pan_bakeware` menjadi satu unit blender meja yang lengkap dan konsisten:
- **Sebelum:** `'small cast-iron warming pan or transparent blender jar'`
- **Sesudah:** `'complete countertop blender (matte charcoal electric motor base with rotary dial, mounted clear glass blender pitcher, and fitted dark lid)'`

### U2. Tambah Aturan Kelengkapan Alat & Tahapan Fisik Blender (`recipe-production-adapter.js` & `recipe-visual-styles.js`)
Tambahkan aturan `APPLIANCE INTEGRITY` pada instruksi prompt resep:
- **Tahap isi bahan (Klip 2–4):** wadah kaca boleh berada di atas dudukan motor (tutup terbuka/dilepas di samping) sehingga alas mesin tetap terlihat jelas di bagian bawah frame.
- **Tahap memblender (Klip 5–6):** WAJIB memakai sudut kamera setinggi meja / 30° (*counter-height / 30deg*) yang memperlihatkan **dudukan motor listrik di atas meja + tombol kontrol + gelas kaca terpasang + tutup terpasang rapat**. **Dilarang** memakai bidikan makro ekstrem (`Shot C`) atau menggambar cairan berputar di gelas tanpa mesin dan tanpa tutup.
- **Tahap menuang ke gelas saji (Klip 7):** barulah tangan mengangkat **wadah gelas yang dilepas dari dudukannya** (*detached clear glass blender pitcher*) untuk menuang smoothie ke gelas saji.

### U3. Batasi Pemakaian `Shot C` untuk Adegan Blender di `lib/recipe-visual-styles.js`
Dalam daftar bidikan A–E (`warm_home_close_sequential`), tegaskan bahwa `Shot C (Extreme texture macro)` hanya untuk adegan bahan padat, tekstur adonan, atau close-up minuman di gelas saji — **bukan** untuk adegan proses memblender (gunakan bidikan sudut rendah/meja `B` atau `D`/`E` agar dudukan motor blender utuh terlihat).

### U4. Berlakukan Aturan Serupa di `lib/prompts.js` (Untuk Pillar, Product, dan Multiplier)
Tambahkan 1 baris aturan di `buildPillarSharedPromptContext()` ([lib/prompts.js](file:///Users/sabeqmmursyid/_cfstudio/lib/prompts.js)):
- Setiap adegan yang memakai peralatan listrik (`blender`, `chopper`, `food processor`, `stand mixer`) WAJIB mendeskripsikan **unit lengkap beserta dudukan motor (`electric motor base with control dial`) dan tutup (`fitted lid`)** di `(Cookware Truth: ...)`, kecuali saat adegan menuang dari wadah yang dilepas.

---

## 3. Rencana Verifikasi Jika Disetujui

1. Tambah unit test pada `tests/recipe-warm-home-adapter.test.js` dan `tests/recipe-visual-styles.test.js`: memastikan prompt minuman/smoothie memuat `electric motor base` & `fitted lid` (bukan lagi sekadar `transparent blender jar` telanjang) serta aturan `Shot C` tidak dipakai untuk mesin blender menyala.
2. Jalankan unit test (`PG_SEARCH_PATH=dev`) dan build lokal (`DISABLE_AUTO_MIGRATIONS=true PG_SEARCH_PATH=dev npm run build`).
3. Deploy ke Dev (`5020`), lalu uji 1 kampanye smoothie (mis. *watermelon smoothie* / *avocado smoothie*) dan cek grid start frame Klip #4–#6.

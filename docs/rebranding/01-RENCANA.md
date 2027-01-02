# Rencana rebranding dan animasi VentureGo

Tujuan: `app.venturego.id` memakai identitas dan gerak yang sama dengan `invoice.venturego.id`.
Singkatan: `INV` = `D:\VWorks\Mobile_Apps\invoice.venturego.id`, `FE` = `src/app/(frontend)`.
Aturan gerak dan form lengkap: `INV/docs/05-DESIGN-SYSTEM.md`.

## Hasil audit (commit `628bd9b`)

- Ukuran: ±1,5 MB kode tampilan, 234 `<button`, 212 `<input`, 122 `disabled={`, 30+ halaman.
- Warna: `#0b57d0` ditulis langsung 378 kali di `src/app`, `#0842a0` 31 kali, ditambah 22
  `rgba(11,87,208)`. Mengganti token saja tidak cukup.
- Logo roket: `orbit-mark.tsx`, `admin-dashboard.tsx:6051`, `profil/kartu:214`,
  `profil/tentang:58`, `offline:33`, favicon, ikon PWA, `sw.js`, dan SVG di
  `src/lib/registration-form-pdf.ts:75` serta `src/lib/template-surat-pdf.ts:21`.
- Loading: belum ada `loading.tsx`. `RocketLoader` hanya dipakai di `FE/page.tsx:2780`. Spinner
  bulat: `admin-dashboard.tsx:4504`, `:4766`, `installment-monitor.tsx:1152`. Skeleton:
  `SkeletonBlock` di `dashboard-ui.tsx:314`.
- Dialog bawaan browser: `admin-dashboard.tsx:1502`, `:1633`, `:5885`, `installment-monitor.tsx:608`.
- **Bug live:** `favicon.ico` dan `apple-touch-icon.png` berisi teks pointer Git LFS (129 byte),
  bukan gambar. Sebab: `.gitattributes` memasukkan `*.png` dan `*.ico` ke LFS. Logo PNG baru akan
  rusak dengan cara yang sama bila tidak dikecualikan.
- App ini tidak punya `lucide-react`. Ikon di komponen INV diganti SVG inline.

## Pemetaan token

| Token | Lama | Baru |
| ----- | ---- | ---- |
| `--primary` | `#0b57d0` | `#1f55e6` |
| `--primary-hover` (baru), `--hero-depth` | `#0842a0` | `#1744c2` |
| `--primary-soft` | `#e8f0fe` | `#eaf0fe` |
| `--hero-top` → `--hero-mid` → `--hero-deep` | `#4285f4` → `#1a73e8` → `#0b57d0` | `#3368ec` → `#1f55e6` → `#1744c2` |
| `--accent` | `#4285f4` | `#3368ec` |
| `--ink` | `#0f172a` | `#0b1533` |
| `--sun`, `--sun-soft` (baru) | – | `#ff5a3c`, `#ffece8` |
| `--muted` | `#8b9aae` | `#5d6680` |

Kontras terhadap putih: `#1f55e6` 6,0; `#3368ec` 4,85; `#1744c2` 7,95; `#5d6680` 5,7 (lolos AA).
`#ff5a3c` hanya 3,1, jadi **hanya untuk titik atau aksen**, bukan teks kecil dan bukan tombol.
Font judul: Poppins. Isi: tetap Inter. Google Sans dan Plus Jakarta Sans dilepas.

## Fase 1: Fondasi

- [x] 1.1 `.gitattributes`: kecualikan `public/favicon.ico`, `public/apple-touch-icon.png`, dan
      `public/brand/*.png` dari LFS (pola sama seperti `icon-192.png`).
- [x] 1.2 Salin `INV/public/brand/*` ke `public/brand/`. Buat ulang `favicon.svg`, `favicon.ico`,
      `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, dan versi maskable (V di area aman 80%).
- [x] 1.3 Token baru di `:root` `styles.css`, ditambah `--ease-out` dan `--ease-spring`.
- [x] 1.4 Skrip ganti warna di `src/app`: kelas Tailwind `[#0b57d0]` → `[var(--primary)]`,
      `[#0842a0]` dan `[#0847ae]` → `[var(--primary-hover)]`, `rgba(11,87,208,α)` → `rgba(31,85,230,α)`.
      Atribut SVG `stroke`/`fill` → `currentColor`. Periksa diff; jangan sentuh `src/lib` (Fase 7).
- [x] 1.5 Poppins lewat `next/font` di `layout.tsx`; arahkan pemakaian font lama ke token.
- [x] 1.6 `themeColor` dan `manifest.webmanifest` → `#1f55e6`. `sw.js`: daftar aset baru dan
      `CACHE_NAME` naik ke `vsv-cache-v3`, supaya pengguna PWA tidak tertahan logo lama.
- [x] 1.7 Tulis ulang `docs/DESAIN.md`.

Selesai bila: `git grep -i 0b57d0 -- src/app` kosong, `git check-attr filter` pada PNG baru bukan
`lfs`, dan `tsc` + build lulus.

Catatan hasil: `venturego-mark.svg` diganti `public/brand/mark.svg` (kotak biru) dan
`mark-on-dark.svg` (untuk latar biru). Satelit orbit masih ada sampai langkah 2.3. 404 global masih
memakai halaman bawaan Next.js karena `not-found.tsx` berada di dalam route group; tangani di 2.6.

## Fase 2: Animasi logo V dan loading

- [x] 2.1 `FE/_components/brand.tsx` dari `INV/src/components/brand.tsx`: `VMark`, `VLoader`,
      `VSuccess`, `Wordmark`, `LoadingBlock`.
- [x] 2.2 CSS `.v-loader`, `.v-once`, dan `prefers-reduced-motion` dari `INV/src/app/globals.css`
      (baris 437–530 dan 655–672). Siklus 1,6 detik: V tergambar, titik oranye terbit, ulang.
- [x] 2.3 Ganti `RocketLoader` dan `OrbitMark` dengan logo V. Hapus CSS orbit dan roket.
- [x] 2.4 Loading di semua titik: `loading.tsx` untuk `/dashboard` dan `/admin` (bentuk skeleton
      sama dengan halaman), `NavBar` + ikon menu berganti `VLoader` lewat `useLinkStatus`, tiga
      spinner bulat, serta logo V di skeleton.
- [x] 2.5 Halaman `/dev-ui` berisi semua komponen dan animasi tanpa login; `notFound()` bila
      `NODE_ENV === 'production'`.
- [x] 2.6 Logo V di halaman `offline`, `error`, dan `not-found`.

Hati-hati: commit `603ef99` dan `a26223a` pernah memperbaiki kedipan navigasi dan skeleton. Uji
pindah menu cepat di layar HP. Loader jangan menahan konten yang sudah siap.

Catatan hasil: komponen ada di `_components/brand.tsx` dan `_components/nav-progress.tsx`. Semua
`SkeletonBlock` otomatis memunculkan pil "Memuat data…" lewat `:has(.skeleton)` di `dashboard/layout.tsx`;
halaman baru tidak perlu menambah apa pun. `/dev-ui?view=admin` = kerangka admin. 404 global ditangani
`[...tidakDitemukan]`. `LinkPendingIcon` terpasang di navigasi bawah, tombol kembali, dan menu profil.
Untuk Fase 3: di `/dashboard/riwayat`, filter "Pembayaran" dan "Dokumen" terlihat berdempetan di 390px.

## Fase 3: Komponen interaksi bersama

Porting `INV/src/components/ui.tsx` ke `FE/_components/ui.tsx`, lalu tampilkan di `/dev-ui`.

| Pola | Komponen | Dipakai di app ini |
| ---- | -------- | ------------------ |
| 1. Toggle squash | `Switch` | 10 checkbox yang bersifat aktif/nonaktif (persetujuan hukum tetap checkbox) |
| 2. Tap pill glide | `Pills` | Filter riwayat, rentang dashboard admin, tab drawer, navigasi bawah |
| 3. Skeleton handoff | `.handoff` | Semua halaman dashboard dan admin |
| 4. Button to progress | `ProgressButton` | Semua tombol simpan, kirim, unggah |
| 5. Search expand | dari `INV/src/app/admin/dashboard-controls.tsx` | Pencarian admin, pintasan `/` |
| 6. Exaggerated feedback | `Burst`, `useShake`, `VSuccess` | Salin rekening, pengajuan terkirim, bukti terunggah, akad terbit |
| 7. Overall appeal | kelas kartu dan tombol | Semua |
| 8. Postel's law | `parseMoneyLoose`, `normalizePhoneId` | Nominal, nomor WA, NIK, nomor rekening |

- [x] 3.1 `Switch`, `Pills`, `ProgressButton`, `NavBar` + CSS
- [x] 3.2 `FieldError`, `FormAlert`, `DisabledReason`, `Burst`, `useShake`, `CopyButton`
- [x] 3.3 Fungsi input longgar di `src/lib`. Cek dulu `text-format.ts` agar tidak ganda; uji dengan
      `1,5jt`, `500rb`, `Rp 1.250.000`, `0812-…`, `+62 812 …`. Validasi server tetap berlaku.

Catatan hasil: cara pakai ada di `docs/DESAIN.md` § Komponen interaksi; contoh hidup di `/dev-ui`. Yang sudah
terpasang di halaman baru filter Aktivitas; sisanya di Fase 4–6. Parser nominal sengaja lebih ketat daripada INV
("1.250.00" dan "2M" ditolak). **Jangan hapus aturan global `font: inherit` begitu saja:** ukuran teks di ratusan
tombol akan berubah sekaligus; bila mau, jadikan langkah tersendiri dengan cek visual.

## Fase 4: Halaman awal dan wizard (`FE/page.tsx`, ±2.700 baris)

- [x] 4.1 Halaman awal: wordmark, logo V beranimasi, tombol Google
- [x] 4.2 Transisi antarlangkah wizard (geser + pudar, arah mengikuti maju/mundur)
- [x] 4.3 Label di atas input, "(opsional)", pesan error yang memberi cara memperbaiki
- [x] 4.4 Alasan tombol nonaktif; `VSuccess` saat pengajuan terkirim
- [x] 4.5 Halaman legal

## Fase 5: Dashboard siswa (satu sesi per 1–2 langkah)

- [x] 5.1 `dashboard-ui.tsx` dan navigasi bawah (pill meluncur). Berdampak ke semua halaman
- [x] 5.2 Beranda + `wallet-carousel`
- [x] 5.3 Angsuran: salin rekening, unggah bukti
- [x] 5.4 Pendaftaran
- [x] 5.5 Unggah berkas + dokumen
- [x] 5.6 Profil (8 halaman), termasuk logo kartu siswa
- [x] 5.7 Riwayat, notifikasi, layanan, simulasi, VIP, bantuan, modal alumni

## Fase 6: Admin (paling mahal; satu sesi per langkah)

- [x] 6.1 Sidebar, header, logo, pencarian
- [x] 6.2 Tab drawer dan tombol aksi (46 `disabled={`)
- [x] 6.3 `window.confirm` → `<dialog>` beranimasi yang menyebut akibatnya
- [x] 6.4 `installment-monitor.tsx`
- [x] 6.5 `vkb-finance-panel.tsx`
- [x] 6.6 Modal transfer, pengadaan, Full Cover, Murabahah, VIP

Hati-hati: admin memakai skala 80% (`admin-compact-scale`). Cek posisi indikator `Pills` di sana.
Jangan memecah `admin-dashboard.tsx` bersamaan dengan rebranding.

## Fase 7: Kop akad

Keputusan pemilik (2 Jan 2027): **hanya kop akad yang diganti; isi akad tidak boleh berubah.** Formulir
pendaftaran (`registration-form-pdf.ts`) dan surat (`template-surat-pdf.ts`) tidak termasuk.

- [x] 7.1 Logo dan warna kop di `src/lib/akad-document.ts` (`recolorHeaderLogo`, `headerTable`) dan
      header di `src/lib/akad-preview.ts` (baris ±1655–1670). Cek juga `murabahah-document.ts`.
- [x] 7.2 Bukti isi tidak berubah: buat DOCX contoh sebelum dan sesudah, lalu bandingkan
      `word/document.xml`; harus identik. Akad yang sudah terbit tidak dibuat ulang.

## Fase 8: Pemeriksaan akhir dan rilis

- [x] 8.1 `tsc` dan build lulus; semua rute dicek di 375px dan 1440px
- [x] 8.2 `prefers-reduced-motion`, navigasi keyboard, kontras
- [x] 8.3 Ikon di tab, Android, dan iPhone; PWA lama berganti ikon
- [x] 8.4 Preview Vercel hijau (login Google di preview belum dicoba). Login Google di preview butuh domain preview di Firebase Auth
- [ ] 8.5 Izin pemilik, gabung ke `main`, cek live: `favicon.ico` berukuran wajar dan login berhasil

Rilis bertahap disarankan: Fase 1–2 dulu, lalu 3–5, lalu 6. Bila bermasalah, kembalikan lewat
Vercel → Deployments → Instant Rollback, lalu `git revert`.

## Keputusan pemilik

| Pertanyaan | Dipakai bila belum dijawab |
| ---------- | -------------------------- |
| Kop akad ikut berganti logo? | **Dijawab:** ya, hanya kop; isi tetap |
| Nama "VentureGo VSV" tetap? | Tetap |
| Satelit hijau/kuning/merah dihapus? | Ya, diganti titik oranye |

# Panduan Desain VentureGo VSV

> Acuan tampilan seluruh app. **Halaman acuan: dashboard siswa (`/dashboard`)** dan halaman awal
> (`/`). Halaman baru atau yang diubah mengikuti pola di sini. Token warna ada di
> `src/app/(frontend)/styles.css` (`:root`).

## Arah

Identitas VentureGo (logo V + titik oranye "matahari terbit"), sama dengan `invoice.venturego.id`. Cerah dan ramah, tetap terasa **aman dan terpercaya**
seperti aplikasi keuangan: biru terang di atas, makin tua ke bawah; latar putih bersih.

## Warna

| Token | Nilai | Dipakai untuk |
| --- | --- | --- |
| `--primary` / `--primary-hover` | `#1f55e6` / `#1744c2` | Teks/ikon aksen, tombol solid, tautan / hover |
| `--primary-soft` | `#eaf0fe` | Latar chip/badge biru muda |
| `--accent` | `#3368ec` | Aksen sekunder |
| `--sun` / `--sun-soft` | `#ff5a3c` / `#ffece8` | Titik aksen saja; bukan teks kecil atau tombol (kontras 3,1 : 1) |
| `--ink` / `--muted` | `#0b1533` / `#5d6680` | Teks utama / sekunder |
| `--ink-2` / `--line` / `--line-strong` | `#3b4560` / `#e2e6ef` / `#c3c9d6` | Label / garis / tepi kolom isian |
| `--canvas` = `--surface-2` / `--surface-3` | `#f3f5fa` / `#e9edf5` | Latar halaman / panel netral |
| `--hero-top` → `--hero-mid` → `--hero-deep` | `#3368ec` → `#1f55e6` → `#1744c2` | Gradasi brand |
| `--hero-glow` | `#c2e7ff` | Cahaya lembut di atas biru |
| `--ease-out`, `--ease-spring` | cubic-bezier | Semua gerak baru |

- Palet Tailwind (`slate`, `blue`, `emerald`, `amber`, `red`, `rose`) sudah dipetakan ke token invoice lewat `@theme` di
  `styles.css`. `brand-surface` memakai gradasi yang sama: biru dengan cahaya oranye di kanan atas.
- **Jangan** menulis hex biru langsung di komponen; pakai `var(--primary)` atau kelas di bawah.
- Bayangan biru memakai `rgba(31, 85, 230, α)`.
- Bagian putih tetap putih (`#fff`) — jangan diberi warna.
- Teks di atas gradasi biru: **putih + bayangan halus** `rgba(11, 21, 51, …)`, kontras minimal
  **4,5 : 1** (WCAG AA). Hindari teks biru muda (`--hero-glow`) untuk tulisan kecil — kontrasnya
  hanya ±3,3 : 1.

## Gradasi (kelas siap pakai)

| Kelas           | Untuk                                                                      |
| --------------- | -------------------------------------------------------------------------- |
| `brand-surface` | Bidang besar: header dashboard                                             |
| `brand-card`    | Kartu biru (mis. "Ajukan Pembiayaan Baru", Simulasi, Bantuan, Kartu Siswa) |
| `brand-fill`    | Elemen kecil terisi biru (tombol aktif navigasi bawah)                     |

Tombol biasa solid `bg-[var(--primary)]` dengan sudut 12px (`rounded-xl`), bukan pil; gradasi hanya untuk bidang yang menonjol.

## Font

- Judul: **Poppins** lewat `var(--font-display)` (500–700). Isi: **Inter**.

## Logo (`public/brand/`)

- `mark.svg`: kotak biru, untuk latar terang. `mark-on-dark.svg`: V putih, untuk latar biru.
- `venturego-logo.png`: logo + tulisan. PNG dan ICO baru di `public/` harus dikecualikan dari Git LFS
  di `.gitattributes`; kalau tidak, Vercel menyajikan teks pointer, bukan gambar.
- Kop akad memakai salinan `venturego-logo.png` di `src/lib/akad-templates/kop-logo.ts`. Bila logonya
  berganti, perbarui salinan itu juga. Warna isi akad dan watermark tidak ikut tema.
- Mengganti ikon? Naikkan `CACHE_NAME` di `public/sw.js`.

## Gerak & interaksi

- **Logo V** (`_components/brand.tsx`): `VLoader` berulang 1,6 detik saat memuat; `VSuccess` sekali gambar
  untuk momen sukses; `BrandHero` di halaman awal (V digambar ulang tiap 6 detik, lalu garis tipis berbentuk tepi logo melebar; tanpa cincin atau hiasan lain, sesuai permintaan pemilik). Jangan beri `filter` pada logo; Chrome akan membuatnya kabur. Tulisan "venturego" pakai `WordType`. Jangan membuat spinner bulat baru.
- **Loading**: `BrandLoader` layar penuh (login, kirim pengajuan); `LoadingBlock` satu area; `SkeletonBlock`
  untuk data (pil "Memuat data…" muncul otomatis). Selalu sertakan teks yang menjelaskan prosesnya.
- **Pindah halaman**: bungkus ikon di dalam `<Link>` dengan `LinkPendingIcon`.
- **Pembaruan aplikasi** (`_components/app-update.tsx`): halaman yang dibuka sejak versi lama diajak memuat ulang;
  versinya dari `/api/version` (commit yang tayang). Pengguna lama diberi tahu sekali soal tampilan baru; naikkan
  `LOOK` hanya bila ada perubahan besar lain yang perlu diumumkan.
- **Katalog**: `/dev-ui`, hanya di mode pengembangan.
- **Tombol utama**: efek tekan ala Google — mengecil sedikit, lapisan terang, riak dari titik
  sentuh (`triggerRipple`).
- Selalu hormati `prefers-reduced-motion` (animasi dimatikan).

## Komponen interaksi (`_components/ui.tsx`)

| Pola | Komponen |
| --- | --- |
| Toggle squash | `Switch` (bukan untuk persetujuan hukum; itu tetap checkbox) |
| Tap pill glide | `Pills`, `fill` untuk bagi rata |
| Tap pill glide, menu/tab sendiri | `Glide` di induk `relative`, butir aktif diberi `data-active` |
| Skeleton handoff | kelas `.handoff` pada pembungkus konten yang menggantikan skeleton |
| Button to progress | `ProgressButton` dengan `pending`, `done`, `disabledReason` |
| Search expand | `SearchExpand`, pintasan `/`; cukup satu per halaman |
| Exaggerated feedback | `CopyButton`, `Burst`, `useShake`, `VSuccess`, kelas `.pop` |
| Hukum Postel | `RupiahInput`, `parseRupiahLoose`, `normalizePhoneId` (`src/lib/loose-input.ts`) |

- Label di atas input (`.field-label`, opsional diberi "(opsional)"). `FieldError` berisi cara memperbaiki.
- Pesan halaman memakai `FormAlert` (`tone` danger, warning, success). Daftar panjang memakai `Toast`. Lembar
  dari bawah diberi kelas `.sheet`; isi halaman dashboard `.dash-content` naik-pudar menggantikan skeleton.
- Konfirmasi: `useConfirm` atau `ConfirmDialog` (`_components/confirm-dialog.tsx`), **jangan** `window.confirm`/`prompt`.
  Isinya wajib menyebut akibat tindakan. `askReason` bila alasan wajib ditulis.
- Admin: panel dari kanan memakai `.side-panel`, modal tengah `.sheet`, isi menu `.menu-content`. Warna ungu dan
  teal hanya untuk label produk dan status, bukan hiasan.
- Tombol menyetujui atau mencatat uang masuk memakai `variant="success"`.
- Formulir panjang: `FormAlert` berisi jumlah galat, `FieldError live={false}` per kolom, fokus ke kolom
  pertama yang salah. Hitung galat dari isian, jangan disimpan, supaya hilang begitu diperbaiki.
- Nominal bermakna ganda ("1.25", "2M") ditolak, tidak ditebak. `RupiahInput` memberi `null` selama belum
  terbaca; formulir harus menolak `null`, jangan mengubahnya menjadi 0.
- Ukuran huruf Tailwind (`text-xs`, `font-bold`) **tidak berpengaruh** pada `button`, `input`, dan `select` karena
  aturan global `font: inherit`. Pakai kelas `.btn`, `.pill`, `.field-input`, atau bungkus teksnya dengan `<span>`.
- Uji logika input: `npm test`.

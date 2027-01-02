# Rebranding VentureGo: mulai di sini

Baca berkas ini dulu setiap sesi, lalu buka **hanya** bagian fase yang sedang dikerjakan di
`01-RENCANA.md`. Jangan mengaudit ulang repo; hasil audit sudah ada di sana.

## Prompt untuk melanjutkan di sesi baru

> Lanjutkan rebranding VentureGo. Baca `D:\VWorks\Mobile_Apps\app.venturego.id\docs\rebranding\00-MULAI-DI-SINI.md`
> dan kerjakan langkah pertama yang belum dicentang. Jangan push tanpa izin saya.

## Status

| Fase | Isi | Status |
| ---- | --- | ------ |
| 0 | Persiapan: clone, dependensi, baseline, login | Sebagian: `.env.local` belum |
| 1 | Fondasi: aset logo, token warna, font, ikon PWA | **Selesai** 2 Jan 2027, di-push ke branch; preview Vercel Ready, belum live |
| 2 | Animasi logo V + semua layar loading | **Selesai** 2 Jan 2027, di-push ke branch |
| 3 | Komponen interaksi bersama | **Selesai** 2 Jan 2027, di-push ke branch |
| 4 | Halaman awal dan wizard pengajuan | **Selesai** 2 Jan 2027, di-push ke branch |
| 5 | Dashboard siswa | **Selesai** 2 Jan 2027, di-push ke branch |
| 6 | Admin | **Selesai** 2 Jan 2027, di-push ke branch |
| 7 | Kop akad saja (isi tidak berubah) | **Selesai** 2 Jan 2027, di-push ke branch |
| 8 | Pemeriksaan akhir dan rilis | Pemeriksaan **selesai** 2 Jan 2027; rilis menunggu izin pemilik |

**Langkah berikutnya:** 8.5, izin pemilik lalu gabung ke `main` (branch `rebranding/fondasi`).

### Fase 0

- [x] Clone bersih `vworksofficial/apps.venturego.id` (commit dasar `628bd9b`, 27 Des 2026)
- [x] Identitas git khusus repo ini: `vworksofficial <vworksofficial@gmail.com>`
- [x] `pnpm install`; baseline `tsc` dan `next build` lulus (2 Jan 2027)
- [x] Login GitHub `vworksofficial` (`git push --dry-run` berhasil)
- [x] Login Vercel `vworksofficial` (cek: `vercel whoami -Q C:\Users\user\.vercel-vworks`)
  - Bila push ditolak "You must have push access to verify locks": Git LFS tidak mengirim login karena repo
    publik. Solusi (sudah dipasang di folder ini):
    `git config --local lfs.https://github.com/vworksofficial/apps.venturego.id.git/info/lfs.access basic`
- [ ] Salin `.env.local` (lihat "Aturan aman")
- [x] Buat branch `rebranding/fondasi`

## Repo dan akun yang benar

| Hal | Nilai |
| --- | ----- |
| Folder kerja | `D:\VWorks\Mobile_Apps\app.venturego.id` |
| GitHub | `vworksofficial/apps.venturego.id`, branch `main` (repo **publik**) |
| Vercel | tim `vworksofficials-projects`, project `apps-venturego-id` |
| Live | https://app.venturego.id, deploy otomatis dari `main` |
| Acuan desain | `D:\VWorks\Mobile_Apps\invoice.venturego.id` (hanya dibaca) |
| Berkas logo | `D:\VWorks\Media\Logo VentureGo-png` |

**Jangan bekerja di `D:\VWorks\Mobile_Apps\apps.venturego.id`.** Folder itu mengarah ke repo lama
`Panutdoang/apps.venturego.id`, tertinggal 169 commit, dan akun Vercel-nya berstatus
"Account is blocked" sejak 12 Nov 2026.

## Aturan aman

1. Push ke `main` = langsung live. Kerjakan di branch, push branch untuk preview, minta izin
   pemilik, baru gabungkan ke `main`.
2. Sebelum commit pertama, pastikan `git config user.email` = `vworksofficial@gmail.com`.
3. `.env.local` menghubungkan app lokal ke **Firebase dan Google Drive produksi**. Saat uji
   lokal jangan mengirim formulir, mengunggah berkas, atau mengubah status. Uji tampilan lewat
   halaman `/dev-ui` (langkah 2.5).
4. Jangan mengubah logika bisnis, isi akad, server action, API, atau Firestore dalam rebranding.
5. Repo publik: jangan menulis rahasia atau data siswa di kode, dokumen, maupun screenshot.
6. Setiap perubahan UI wajib dicatat di `DOKUMENTASI_ALUR_KERJA.md` pada commit yang sama
   (aturan `AGENTS.md`).
7. Sebelum mulai tiap sesi: `git pull --ff-only` di `main`, karena repo ini aktif dikembangkan.

## Cara hemat token

- `admin-dashboard.tsx` ±125 ribu token. **Jangan dibaca utuh**; pakai `grep -n`, lalu baca
  potongan 100–200 baris.
- `page.tsx` ±30 ribu dan `styles.css` ±16 ribu token: baca per bagian.
- Ganti warna massal dengan skrip, bukan edit satu per satu.
- Satu sesi = satu fase (Fase 5 dan 6 dibagi per langkah). Satu langkah = satu commit.
- Di akhir sesi: centang langkah, perbarui "Langkah berikutnya", tulis satu baris di log.

## Log sesi

| Tanggal | Hasil |
| ------- | ----- |
| 2 Jan 2027 | Audit, clone, baseline, dan rencana. |
| 2 Jan 2027 | Fase 1 selesai: token, Poppins, logo V, ikon, PWA. `tsc` + build lulus; cek visual tanpa login. Halaman admin dan data siswa belum dilihat. |
| 2 Jan 2027 | Fase 2 selesai: animasi logo V, loading, bilah navigasi, 404, `/dev-ui`. Build lulus; frame animasi dan pindah menu dicek. Admin dengan data asli belum dilihat. |
| 2 Jan 2027 | Fase 3 selesai: komponen interaksi, parser nominal + uji (`npm test`), filter Aktivitas. Interaksi diuji otomatis di browser. |
| 2 Jan 2027 | Fase 4 selesai: galat per kolom, transisi langkah, nominal longgar, momen sukses, halaman legal. Aturan baru dibandingkan dengan kode lama pada 300.000 isian acak: 0 beda. Belum dicek: kirim sungguhan dan wizard alumni dengan akun alumni. |
| 2 Jan 2027 | Fase 5 selesai: nav meluncur, pesan seragam, lembar, toast, pembayaran. Semua halaman dicek dengan data palsu (salinan repo di luar folder ini: `firebase/auth` dan server action diganti tiruan). Belum dilihat: akun siswa asli. `user-alumni-application-modal.tsx` tidak dipakai di mana pun, sengaja tidak disentuh. |
| 2 Jan 2027 | Fase 6 selesai: sorotan menu dan tab meluncur, dialog konfirmasi menggantikan semua dialog bawaan browser, tombol progres, pesan seragam. Dicek dengan data palsu pada skala 80% dan HP. Belum dilihat: data admin asli. `alumni-financing-modal.tsx` tidak dipakai di mana pun; hanya warnanya disamakan. |
| 2 Jan 2027 | Fase 7 selesai: logo dan biru kop akad. 24 pasang DOCX lama/baru dibandingkan: hanya `header1.xml` dan gambar logo yang berbeda. Di Word, pembagian halaman Dana Keberangkatan dan Modal Usaha sama. Temuan lama: template Full Cover (`akad-templates/jualah.ts`) ditolak Microsoft Word karena pemisah halaman tersimpan di dalam paragraf; diperbaiki lewat `liftNestedPageBreaks` tanpa mengubah teks. |
| 2 Jan 2027 | Fase 8 (8.1–8.4) diperiksa: semua rute di 375px dan 1440px dengan data palsu, kontras, fokus keyboard, gerak dikurangi, ikon, PWA lama. Diperbaiki: teks pucat jadi `--muted`, label formulir pendaftaran terhubung ke kolomnya, judul utama halaman, denyut berhenti saat gerak dikurangi. Sengaja dibiarkan: tulisan putih di punggung kartu siswa (desain kartu). Belum dicek: HP fisik, login Google, data asli. |
| 2 Jan 2027 | Masukan pemilik: halaman awal, warna, tombol, dan sidebar admin disamakan dengan invoice. Login di preview gagal karena domain preview belum ada di Firebase Authorized domains; `NEXT_PUBLIC_GOOGLE_CLIENT_ID` hanya ada di Production, jadi preview memakai popup Firebase. |
| 2 Jan 2027 | Pemilik mengizinkan gabung ke `main`. Ditambah popup pembaruan aplikasi. Login di preview berhasil; kegagalan sebelumnya karena pemblokir iklan mengganti `window.open`. Versi live sebelum rilis: commit `628bd9b`. |

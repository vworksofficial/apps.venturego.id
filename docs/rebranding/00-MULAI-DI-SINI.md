# Rebranding VentureGo: mulai di sini

Baca berkas ini dulu setiap sesi, lalu buka **hanya** bagian fase yang sedang dikerjakan di
`01-RENCANA.md`. Jangan mengaudit ulang repo; hasil audit sudah ada di sana.

## Prompt untuk melanjutkan di sesi baru

> Lanjutkan rebranding VentureGo. Baca `D:\VWorks\Mobile_Apps\app.venturego.id\docs\rebranding\00-MULAI-DI-SINI.md`
> dan kerjakan langkah pertama yang belum dicentang. Jangan push tanpa izin saya.

## Status

| Fase | Isi | Status |
| ---- | --- | ------ |
| 0 | Persiapan: clone, dependensi, baseline, login | Sebagian: push GitHub dan `.env.local` belum |
| 1 | Fondasi: aset logo, token warna, font, ikon PWA | **Selesai** 2 Jan 2027, belum di-push |
| 2 | Animasi logo V + semua layar loading | Belum |
| 3 | Komponen interaksi bersama | Belum |
| 4 | Halaman awal dan wizard pengajuan | Belum |
| 5 | Dashboard siswa | Belum |
| 6 | Admin | Belum |
| 7 | Kop akad saja (isi tidak berubah) | Belum |
| 8 | Pemeriksaan akhir dan rilis | Belum |

**Langkah berikutnya:** langkah 2.1 (branch `rebranding/fondasi`).

### Fase 0

- [x] Clone bersih `vworksofficial/apps.venturego.id` (commit dasar `628bd9b`, 27 Des 2026)
- [x] Identitas git khusus repo ini: `vworksofficial <vworksofficial@gmail.com>`
- [x] `pnpm install`; baseline `tsc` dan `next build` lulus (2 Jan 2027)
- [ ] Login GitHub `vworksofficial`: akun terdaftar, tetapi `git push --dry-run` masih ditolak
      ("You must have push access"). Selesai hanya bila dry-run berhasil.
- [x] Login Vercel `vworksofficial` (cek: `vercel whoami -Q C:\Users\user\.vercel-vworks`)
  - 2 Jan 2027: percobaan pertama masuk sebagai AdamDoni karena browser login dengan akun itu.
    Di browser, keluar dulu dari GitHub dan Vercel (atau pakai profil lain), masuk sebagai
    `vworksofficial`, lalu jalankan di PowerShell:
    `git credential-manager github login --username vworksofficial --browser --force`
    `vercel login -Q C:\Users\user\.vercel-vworks`
  - Login GitHub wajib untuk push. Login Vercel hanya untuk membaca log; deploy berjalan dari GitHub.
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

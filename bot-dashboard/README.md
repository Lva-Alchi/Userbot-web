# Userbot Web

Dashboard multi-tenant untuk menjalankan bot WhatsApp (Baileys) dan Telegram (grammY) dari satu tempat.
Repo ini dipisah menjadi dua bagian yang berdiri sendiri:

```
bot-dashboard/
├── frontend/          # Next.js 15 — UI, tidak butuh kode backend untuk di-build
└── backend/           # API + worker + paket bersama (pnpm workspace)
    ├── api/           # NestJS REST + Socket.IO
    ├── worker/        # Proses bot: Baileys, grammY, lock, heartbeat
    ├── packages/
    │   ├── shared/    # Registry fitur, skema Zod, kripto AES-256-GCM
    │   └── db/        # Prisma schema, migrasi, seed
    ├── scripts/       # dev-native.sh, test-api.sh, publish.sh
    └── docker-compose.yml
```

## Kenapa dipisah begini

- **`frontend/` mandiri.** Tidak meng-import `@bot/shared`; tipe (`Bot`, `Plan`, `FeatureMeta`) didefinisikan di `src/lib/api.ts`. Bisa di-deploy ke Vercel tanpa menyertakan backend.
- **`backend/` satu workspace pnpm.** `api` dan `worker` berbagi `shared` dan `db` lewat `workspace:*`, jadi skema validasi dan tipe database tidak pernah duplikat.
- **Frontend tidak memanggil API lintas origin.** `next.config.ts` mem-proxy `/api/*` dan `/socket.io/*` ke backend, sehingga cookie sesi (`SameSite=Lax`) ikut terkirim. Tanpa ini setiap request REST akan 403.

## Frontend

```bash
cd frontend
npm install
cp .env.example .env.local     # API_URL=http://127.0.0.1:4000
npm run dev                    # http://localhost:3000
```

Halaman: `/login`, `/dashboard`, `/bots/[id]`, `/plans`, `/admin`.

## Backend

```bash
cd backend
pnpm install
cp .env.example .env           # DATABASE_URL, REDIS_URL, kredensial Google, ENC_KEY_V1

pnpm --filter @bot/shared build
pnpm --filter @bot/db build
pnpm --filter @bot/db generate
pnpm --filter @bot/db exec prisma migrate dev
pnpm --filter @bot/db exec prisma db seed

pnpm --filter @bot/api start:dev      # :4000
pnpm --filter @bot/worker start:dev   # proses bot
```

Tanpa Docker (sandbox/PRoot): `./scripts/dev-native.sh` menyalakan Postgres + Redis lokal di `.sandbox/`.

## Test & typecheck

```bash
# Backend — per paket, hindari `pnpm -r` (OOM di mesin kecil)
cd backend
pnpm --filter @bot/shared test
pnpm --filter @bot/api test        # butuh Postgres + Redis hidup
./scripts/test-api.sh              # nyalakan DB+Redis, test, matikan otomatis

cd frontend && npx tsc --noEmit
```

## Variabel lingkungan wajib

| Variabel | Dipakai | Catatan |
| --- | --- | --- |
| `DATABASE_URL` | api, worker, packages/db | Postgres 16 |
| `REDIS_URL` | api, worker | lock, queue, pub/sub |
| `GOOGLE_CLIENT_ID` / `_SECRET` | api | OAuth, redirect ke `/auth/google/callback` |
| `SESSION_SECRET` | api | HMAC cookie sesi, minimal 32 karakter |
| `ENC_KEY_V1` | api, worker | AES-256-GCM untuk token & session bot — **harus sama** di keduanya |
| `ENC_KEY_V2` | api, worker | isi untuk rotasi kunci |
| `API_URL` | frontend | target proxy, server-side saja |

## Catatan keamanan

- Login Google menolak email yang belum terverifikasi (`email_verified !== true`).
- `state` OAuth selalu dibuat server-side; nilai dari query diabaikan.
- Setiap mutasi (termasuk logout) lewat `CsrfGuard`.
- Token Telegram tidak pernah dikirim ke klien — respons hanya berisi `"configured"`.
- Session bot disimpan terenkripsi di DB, kunci tidak pernah keluar dari env.

## Push ke GitHub

```bash
./backend/scripts/publish.sh git@github.com:USERNAME/REPO.git "feat: userbot web"
```

Skrip menyetel remote, commit bila ada perubahan, lalu `git push -u origin HEAD`.

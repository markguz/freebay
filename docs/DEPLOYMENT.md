# Deployment, Database & OAuth Setup

## Required Environment Variables

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (`?schema=public`, add `&sslmode=require` in production) |
| `NEXTAUTH_URL` | Yes | Canonical public URL (e.g., `https://freebay.example.com`), also used to validate HTTPS redirects |
| `NEXTAUTH_SECRET` | Yes | Random 32+ byte secret (`openssl rand -base64 32`) |
| `POSTGRES_PASSWORD` | Prod Docker | Database password (no fallback allowed in `docker-compose.prod.yml`) |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth 2.0 Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth 2.0 Web Client Secret |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Seed only | Initial admin credentials used by `npx prisma db seed` |

## Google OAuth Setup
1. In Google Cloud Console, create a Web Application OAuth 2.0 Client ID.
2. Add authorized redirect URI: `<NEXTAUTH_URL>/api/auth/callback/google`.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local` or production environment variables.

## Database Migrations & Seeding
```bash
npx prisma migrate deploy
npx prisma db seed
```
If `ADMIN_PASSWORD` is omitted when seeding a fresh database, a 16-character random password is generated and logged once.

## Production Docker Compose
```bash
export POSTGRES_PASSWORD="strong-db-password"
export NEXTAUTH_SECRET="$(openssl rand -base64 32)"
export NEXTAUTH_URL="https://freebay.example.com"
docker compose -f docker-compose.prod.yml up -d --build
```
- PostgreSQL stays isolated on `freebay-prod-network` (not bound to host ports).
- Health checks use built-in Node `fetch` against `/api/health`.
- Uploaded images are persisted on the `app_uploads` Docker volume (`/app/public/uploads`).

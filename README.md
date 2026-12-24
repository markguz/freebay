# FreeBay

An internal marketplace and auction platform built with Next.js 14 (App Router), TypeScript, Prisma, PostgreSQL, and NextAuth v5.

## Features

- **Auctions, Buy-It-Now & Free Items**: Supports competitive bidding (`AUCTION`), instant purchase (`BUY_IT_NOW`), hybrid (`BOTH`), and automatic `$0` free-item claims.
- **Authentication**: Email/password credentials (bcrypt cost 12) and Google OAuth 2.0 via NextAuth v5 JWT sessions with verified account linking.
- **Role-Based Access Control (RBAC)**: Database-backed `BUYER`, `SELLER`, and `ADMIN` roles with granular permissions and live DB verification on admin endpoints.
- **Image Galleries**: Multi-image uploads with binary magic-byte validation, UUID filenames, and drag-and-drop reordering.
- **Admin Dashboard**: User search/filtering, pagination, role assignment, and live marketplace metrics.

## Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL 16 (or Docker / Docker Compose)

### 1. Install Dependencies
```bash
npm ci
```

### 2. Configure Environment
```bash
cp .env.local.example .env.local
```
Set `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, and (optionally) `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

### 3. Run Database Migrations & Seed
```bash
npx prisma migrate deploy
npx prisma db seed
```

### 4. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

## Docker Usage

- **Development**: `docker compose up --build` (app on port `3003`, Postgres on `5433`)
- **Production**: Set required secrets (`POSTGRES_PASSWORD`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`) and run:
  ```bash
  docker compose -f docker-compose.prod.yml up -d --build
  ```

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm start` | Start production server |
| `npm test` | Run Jest unit & security test suite |
| `npm run test:e2e` | Run Playwright end-to-end tests |

## Documentation

- [Architecture & Security Overview](./docs/ARCHITECTURE.md)
- [RBAC Roles & Permissions](./docs/RBAC.md)
- [Deployment, OAuth & Database Setup](./docs/DEPLOYMENT.md)
- [Testing Guide](./docs/TESTING.md)

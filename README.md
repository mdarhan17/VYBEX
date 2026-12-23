# VYBEX

Chat. Create. Connect. Go Viral.

A meme-first social app: React Native (Expo) app, Node.js API and React admin panel in one repository. **Phase 1 and the main Phase 2 features are built.** Phases 3 and 4 are not: see [PROGRESS.md](PROGRESS.md) for exactly what works.

| Folder | What it is |
|---|---|
| apps/mobile | Expo SDK 58 app for Android and iOS. The browser version is a preview for development. |
| apps/server | Express 5 API, Socket.IO, BullMQ jobs, MongoDB, Redis |
| apps/admin | React admin panel |
| packages/shared | Types, constants and the socket contract |
| packages/validation | Zod rules used by both the app and the server |
| tests/e2e.mjs | End-to-end test of the app in a browser |

## Start on Windows (PowerShell)

You need [Node.js 22.12 or newer](https://nodejs.org), [Docker Desktop](https://www.docker.com/products/docker-desktop/) and FFmpeg (only for video uploads).

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
# Close and reopen PowerShell after installing, then go to this folder:
cd vybex
npm ci
npm run setup
npm run infra:up
npm run seed
npm run dev:server
```

Keep that window open. In a second window:

```powershell
cd vybex
npm run web -w @vybex/mobile
```

The browser preview opens on http://localhost:8081. In a third window, for the admin panel on http://localhost:5173:

```powershell
cd vybex
npm run dev:admin
```

macOS and Linux use the same npm commands.

If PowerShell says that scripts are disabled, run this once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

## Demo accounts

Password for all: **vybexdemo1**. They exist only after `npm run seed`, which refuses to run in production.

| Username | Use |
|---|---|
| demo | The app |
| vybex_admin | Admin panel, all pages |
| vybex_mod | Admin panel, moderator pages |

## On a phone or emulator

See [docs/SETUP.md](docs/SETUP.md).

## Commands

| Command | What it does |
|---|---|
| npm test | Server tests. Needs MongoDB and Redis running. Uses its own database, vybex_test. |
| npm run test:e2e | Browser test. Needs the seeded server and the web preview running. |
| npm run typecheck | Checks types in all projects |
| npm run seed:reset | **Erases the database** and creates the demo data again |
| npm run build:server, npm run build:admin | Production builds |

API docs: http://localhost:4000/docs while the server runs, or [docs/openapi.json](docs/openapi.json).

More: [Database](docs/DATABASE.md), [Security and privacy](docs/SECURITY.md), [Deployment](docs/DEPLOYMENT.md)

<div align="center">

# Skirnir — Core

A small guardian for moving files between browsers.

**End-to-end encrypted · Peer-to-peer · No accounts · No size cap**

[![Live demo](https://img.shields.io/badge/Live_demo-skirnir.vercel.app-CC7B5C?style=for-the-badge&logo=vercel&logoColor=white)](https://skirnir.vercel.app/)

[Live demo](https://skirnir.vercel.app/) · [Features](#features) · [Quick start](#quick-start) · [Architecture](#architecture) · [Core modules](#core-modules) · [Configuration](#configuration) · [License](#license)

</div>

---

## What is Skirnir

Skirnir is a browser-only peer-to-peer file transfer engine. Two browsers exchange a six-character code, open a direct WebRTC channel, and stream files between each other. Nothing ever lands on a server — the signaling layer only swaps connection metadata, never bytes of your file.

Named after **Skírnir**, the messenger of Freyr in Norse mythology. The mascot is **Vörðr** — a guardian wisp that watches over each transfer.

> **This repository is the headless core.** It contains the transfer engine, signaling client, state stores, and types — everything except the presentation layer. The UI, theme, mascot, animations, routing, and translations are intentionally omitted. Wire these modules into your own React UI, or use them as a reference implementation for browser P2P transfer.

## Features

### Transfer

- **Drop-to-share** — hand the engine any number of `File` objects, get a six-character code
- **Peer-to-peer** — files stream directly browser-to-browser over WebRTC data channels
- **End-to-end encrypted** — DTLS encryption is automatic on every WebRTC channel
- **No size limit** — limited only by the sender's available memory and the connection speed
- **Broadcast mode** — keep the share code alive and serve the same files to many receivers in a row
- **Resume-free** — small batches stream in seconds; large transfers stay live as long as both tabs are open
- **Auto-download** (toggleable) — received files save to the browser's download folder as they arrive

### Privacy

- **No accounts** — nothing to sign up for
- **No tracking** — no analytics, no third-party scripts in the core
- **Ephemeral signaling** — the share code maps to a peer ID for only as long as the sender's tab is open

## Quick start

### Prerequisites

- **Node.js 20.19+**
- A **Supabase** project (free tier is plenty) — used only as a lookup table for signaling

### Install

```bash
git clone <your-fork-url> skirnir
cd skirnir
npm install
```

### Configure

The modules read configuration from `import.meta.env` (Vite convention). Copy `.env.example` to `.env` and fill in your Supabase credentials:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Then run the SQL in `supabase/migration.sql` against your Supabase project (SQL Editor → New query → paste → run).

> Skirnir falls back gracefully when Supabase is unavailable — it uses the raw PeerJS peer ID as the share code. The Supabase layer just makes the codes short and human-readable.

### Use in your app

The two hooks drive everything. Drop them into your own components:

```ts
import { useSender } from '@/hooks/useSender'
import { useReceiver } from '@/hooks/useReceiver'

// Sender
const { start, stop, shareCode, progress, view } = useSender()
start(files) // File[] → publishes a code, hosts a WebRTC channel

// Receiver
const { start: join, progress, receivedFiles, view } = useReceiver()
join(code) // six-character code → connects + streams files in
```

Or call the transport layer directly without React — see [`lib/peer.ts`](src/lib/peer.ts) (`hostFiles`, `fetchFromHost`).

### Typecheck & lint

```bash
npm run build   # tsc -b — type-checks the core (no bundle; there is no UI entry)
npm run lint    # eslint
```

## Architecture

```
┌──────────────┐     1. POST {code → peer_id}     ┌──────────────┐
│              │  ───────────────────────────▶    │              │
│  Sender tab  │                                  │  Supabase    │
│              │  ◀────────────────────────────   │  (signaling) │
│              │     2. GET peer_id for code      │              │
└──────┬───────┘                                  └──────────────┘
       │                                                 ▲
       │  3. WebRTC                                      │
       │  offer/answer                                   │
       │  (via PeerJS                                    │
       │   broker)                                       │
       ▼                                                 │
┌──────────────┐  4. Direct DTLS-encrypted data   ┌──────────────┐
│              │ ◀──────────────────────────────▶ │              │
│ Sender data  │     channel — files flow here    │ Receiver tab │
│   channel    │     and never leave the tabs     │              │
└──────────────┘                                  └──────────────┘
```

| Layer | Module | Purpose |
|------|-----------|---------|
| Transport | `lib/peer.ts` (PeerJS) | WebRTC offer/answer + data channel |
| Signaling | `lib/supabase.ts` | Code → peer-ID lookup |
| State | `store/{sender,receiver,settings}-store.ts` (Zustand) | View state, files, progress |
| Hooks | `hooks/{useSender,useReceiver}.ts` | Drive transports + reconcile to stores |

### State machines

**Sender** flows: `idle → sharing → transferring → success` (with optional broadcast loop that stays on `sharing`).

**Receiver** flows: `idle → connecting → previewing → receiving → success` (or `error` on any failure).

Both stores expose a `reset()` so a finished transfer drops cleanly back to `idle`.

## Core modules

```
src/
├── lib/
│   ├── peer.ts            # PeerJS host + client wrapper (WebRTC transport)
│   ├── supabase.ts        # Session create / lookup / broadcast / status
│   ├── eta.ts             # Speed averager + ETA formatter
│   ├── format.ts          # Bytes, speed, share code, downloadBlob
│   └── forms.ts           # Anonymous Support/Contact form delivery (optional)
│
├── hooks/
│   ├── useSender.ts       # Drives host transport → sender store
│   └── useReceiver.ts     # Drives client transport → receiver store
│
├── store/
│   ├── sender-store.ts
│   ├── receiver-store.ts
│   └── settings-store.ts  # Persisted to localStorage
│
└── types/
    └── index.ts           # SenderView, ReceiverView, TransferProgress, ...

supabase/
└── migration.sql          # transfer_sessions table + RLS policies
```

## Configuration

### Environment

| Variable | Required | Purpose |
|----------|:--------:|---------|
| `VITE_SUPABASE_URL` | yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | yes | Supabase anon public key |
| `VITE_WEB3FORMS_KEY` | no | Web3Forms access key for `lib/forms.ts` |
| `VITE_FORMSUBMIT_ID` | no | FormSubmit alias for `lib/forms.ts` |

### Supabase schema

Apply `supabase/migration.sql`. It creates a single `transfer_sessions` table:

| Column | Type |
|--------|------|
| `code` | text, primary key |
| `peer_id` | text |
| `file_name` | text |
| `file_size` | bigint |
| `file_type` | text |
| `status` | text default `pending` |
| `created_at` | timestamptz default `now()` |

Row Level Security policies should allow anonymous read of one row by code and anonymous insert/update of the sender's own row. The migration script wires this for you.

## Development

| Command | Purpose |
|---------|---------|
| `npm run build` | Type-check the core with `tsc -b` |
| `npm run lint` | Run ESLint |

### Code style

- TypeScript strict mode
- Functional components / hooks for state
- Each source file carries an `// SPDX-License-Identifier: AGPL-3.0-or-later` header

## Roadmap

- [ ] WebTransport fallback when WebRTC is blocked
- [ ] Group rooms (n-to-n share)
- [ ] In-browser zip of multi-file receives
- [ ] Chunked streaming to disk for receives larger than memory

## License

GNU Affero General Public License v3.0 or later. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE) for attribution.

If you deploy a modified version that interacts with users over a network, AGPL requires that you also publish the corresponding source.

To pull the full license text into your repo:

```bash
curl -sL https://www.gnu.org/licenses/agpl-3.0.txt -o LICENSE
```

## Credits

- **Norse mythology** — Skírnir (messenger of Freyr), Vörðr (guardian spirit)
- **[PeerJS](https://peerjs.com/)** — WebRTC abstraction
- **[Supabase](https://supabase.com/)** — signaling layer
- **[Zustand](https://github.com/pmndrs/zustand)** — state management

---

<div align="center">
<sub>Built for moving bytes between two windows, nothing else.</sub>
</div>

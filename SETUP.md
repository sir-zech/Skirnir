# FileShare — Setup Guide

## 1. Supabase Setup (Free Tier)

1. Go to [supabase.com](https://supabase.com) and create a free account
2. Create a new project
3. Go to **SQL Editor** and run the contents of `supabase/migration.sql`
4. Go to **Settings > API** and copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY`

## 2. Environment Variables

Copy `.env.example` to `.env` and fill in your Supabase credentials:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

## 3. Run Development Server

```bash
npm install
npm run dev
```

Open http://localhost:5173

## 4. How It Works

1. **Sender** drops a file → app creates a PeerJS connection and a 6-char share code
2. Share code is stored in Supabase (maps code → PeerJS peer ID)
3. **Receiver** enters the code → looks up peer ID → WebRTC connects directly
4. File transfers peer-to-peer via WebRTC data channels
5. Files never touch any server — encrypted end-to-end

## 5. Deploy (Free Options)

- **Vercel**: `npm run build` → deploy `dist/` folder
- **Netlify**: Connect repo, build command `npm run build`, publish `dist`
- **Cloudflare Pages**: Same as Netlify

## Tech Stack

- React 19 + TypeScript + Vite
- PeerJS (WebRTC P2P)
- Supabase (signaling/session storage)
- TailwindCSS v4
- Zustand (state management)
- Framer Motion (animations)

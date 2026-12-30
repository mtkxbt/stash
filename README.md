# Stash

A minimal personal ledger for logging purchases, prices, warranties, serial numbers, and receipts, synced across devices.

## Stack

- React + TypeScript + Vite + Tailwind CSS
- Supabase Auth, Postgres with Row Level Security, and a private `receipts` Storage bucket
- Client-side zero-knowledge E2EE using the native Web Crypto API (AES-256-GCM + PBKDF2-SHA-256)
- Locally bundled Google Sans Flex typography

## Local Setup

**Prerequisites:** Node.js `^20.19.0` or `>=22.12.0`

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. For an existing project, run [`supabase/migrations/002_e2ee_vault.sql`](supabase/migrations/002_e2ee_vault.sql) instead.
3. In Supabase Authentication settings:
   - Disable email confirmation so sign-up returns an active session immediately.
   - Add your local and production URLs (plus Cloudflare Pages preview URLs) to the allowed redirect URLs for password reset emails.
4. Copy `.env.example` to `.env` and fill in:
   ```bash
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   ```
   Use only the public anon/publishable key in client code. Never expose a `service_role` or secret key.
5. Start the app:
   ```bash
   npm run dev
   ```

## Zero-Knowledge Vault

- On sign up or first vault setup, Stash derives a wrapping key from your Supabase login password to protect a random vault key, then shows a one-time Recovery Key. Store the Recovery Key offline; it is the only way to recover vault access if your password changes or is forgotten.
- Signing in automatically unlocks your vault in the background using the login password. The unwrapped vault key is cached in `localStorage` so refreshes and closed/reopened tabs stay unlocked as long as you remain signed into Supabase; it is never stored in cookies.
- If a password reset or change prevents the new login password from unwrapping the vault, Stash immediately shows the Recovery Key prompt. A valid Recovery Key (or the previous password) unwraps the vault key, which is automatically re-wrapped with your current login password in Supabase and cached locally before entering the app.
- Signing out immediately clears the vault key from memory and `localStorage`.
- Sensitive item and category fields, receipt metadata, and uploaded receipt files are encrypted locally before being sent to Supabase. Search, filtering, and sorting run client-side on decrypted data in memory.
- Supabase stores only wrapped encryption keys, salts, IVs, ciphertext, and non-sensitive vault metadata. Your login password is never stored in vault metadata, and your Recovery Key and unwrapped encryption key are never sent to or stored on the server.
- Existing plaintext records can be encrypted with the optional migration prompt/banner after creating a vault.

## Deploy to Cloudflare Pages

1. Push this repository to GitHub.
2. In Cloudflare Pages, connect the repository and configure:
   - **Framework preset:** None / Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Node version:** `22` or newer (Vite 8 requires `^20.19.0` or `>=22.12.0`)
3. Add the following environment variables in Cloudflare Pages for Production and Preview:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. In Supabase Authentication → URL Configuration, add:
   - The Cloudflare Pages production URL (for example `https://stash.pages.dev`)
   - Any preview URLs you use (for example `https://<branch>.stash.pages.dev` or `https://<hash>.stash.pages.dev`)
   - `http://localhost:3000` for local development
5. Redeploy after updating environment variables. No client-side routing rewrite is required because Stash is a single-page app served from `/`.

## Scripts

- `npm run dev` — start the Vite dev server
- `npm run build` — create the production bundle in `dist/`
- `npm run preview` — preview the production bundle locally
- `npm run lint` — TypeScript typecheck (`tsc --noEmit`)
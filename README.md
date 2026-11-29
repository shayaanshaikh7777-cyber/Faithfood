# 🕌 Faith Food Industries — Hajj Catering Operations Platform

**Production-ready web + PWA platform** for 30-building Hajj catering management in Azizia, Makkah. Serving Hujjaj-e-Kiram of Hajj Committee of India 2026.

**Live URL:** https://faithfood.shayaanshaikh7777.workers.dev  
**GitHub:** https://github.com/shayaanshaikh7777-cyber/Faithfood

---

## 🏗️ Tech Stack

| Layer | Tech |
|---|---|
| Framework | Next.js 16 (App Router, TypeScript) |
| Deployment | Cloudflare Workers (`@opennextjs/cloudflare`) |
| Database & Realtime | Supabase (`@supabase/supabase-js` v2) |
| Styling | Tailwind CSS + Framer Motion |
| Maps | Google Maps JavaScript API |
| PWA | Custom Service Worker + Web Manifest |

---

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Copy env variables
cp .env.example .env.local

# Run dev server
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000)

---

## ⚙️ Environment Variables

Add these to `.env.local` (and Cloudflare Workers secrets for production):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=AIzaSy...
NEXT_PUBLIC_ADMIN_PIN=7860
```

> **Cloudflare Workers:** Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as **environment variables** in your Cloudflare Workers dashboard (not in `wrangler.jsonc` — these are sensitive).

---

## 📦 Supabase Database Setup

Run migrations in order:

```bash
# Using Supabase CLI (after `supabase login && supabase link`)
supabase db push
```

Or manually run the SQL files in `supabase/migrations/` in your Supabase SQL Editor:

1. `20261129000000_init_faith_food.sql` — Core tables + RLS + Realtime publication
2. `20261129000001_alert_supplier_tracking.sql` — Claimed-by tracking columns
3. `20261129000002_requester_gps_and_duty.sql` — GPS + duty tracking columns

---

## 🌐 Deploy to Cloudflare Workers

```bash
# Build for Cloudflare Workers
npm run build

# Deploy
npx wrangler deploy
```

---

## 📱 App Interfaces

| Route | Description | Access |
|---|---|---|
| `/` | Public Home Page (Hajj 2026 info, menu, reviews, partners) | Public |
| `/review` | Hajji Meal Feedback Form (4 languages + voice mic) | Public QR |
| `/staff` | Staff Field App (PIN login, emergency alarm, GPS) | Staff PIN |
| `/admin` | Admin Command Center (7 tabs) | PIN `7860` |

---

## 🛡️ Admin Panel (`/admin`) — 7 Tabs

| Tab | URL | Description |
|---|---|---|
| Emergency Alarms | `?tab=alarms` | Live 30-building shortage command board |
| Website & Menu CMS | `?tab=cms` | Logo, text, menu, bank details editor |
| Inventory & Wastage | `?tab=inventory` | 30-building food ledger |
| Headcount & Analytics | `?tab=analytics` | Smart kitchen auto-indent, 5-Day Mina pause |
| Live GPS Map | `?tab=gps` | Real-time staff tracking (Google Maps) |
| Staff & Roles | `?tab=staff` | Add/edit/deactivate staff, assign 4-digit PINs |
| Reviews, QR & WhatsApp | `?tab=reviews` | Supervisor QR cards, CSV export, WhatsApp report |

---

## 🚨 Emergency Alarm System

- **Sender Exclusion** — Alarm never rings on the requester's own device
- **Zomato-style Geofencing** — Wave 1 (0–300m, 0–15s) → Wave 2 (all, 15s+)
- **Haversine Distance** — Real GPS-based nearest-staff priority dispatch
- **Dual-tone Web Audio Siren** — Continuous until claimed, with WakeLock
- **Immutable Locked Cards** — Request cannot be edited after submission
- **Optimistic Claim Lock** — 409 conflict if two staff claim simultaneously

---

## 🗄️ Key Architecture

- **Zero Node.js `fs`** — Cloudflare Workers constraint: all state via Supabase + in-memory KV
- **Supabase Realtime** — `postgres_changes` on `faith_food_state` (global row) + `staff_locations`
- **CMS Config** — Separate `id = 'cms_config'` row in `faith_food_state`, synced via `useCmsConfig` hook + `BroadcastChannel` for cross-tab sync
- **Saudi AST Time** — Auto-detected via `Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh' })`
- **Offline Queue** — IndexedDB + localStorage queue auto-flushes when back online

---

## 📋 Business Details

**Faith Food Industries**  
Anand Heights, Supa-Parner Road, Parner, Ahilyanagar, Maharashtra – 414302  
📞 +91 8793939393 | 📧 faithfoodindustries@gmail.com

**Directors:**  
- Dr. Mudasseer Rafik Sayyed (+91 8793939393)  
- Mr. Zahir Ali Pathan (+91 9764444044)

**Bank:** Bank of Maharashtra | A/C: 60510251469 | IFSC: MAHB0001834

**Ref:** Maharashtra State Haj Committee (MSHC/B-356)

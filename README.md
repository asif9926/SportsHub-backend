# Z-SPORTS 🏏⚽
**Cricket & Football Live Scoring Platform**

---

## Tech Stack

| Layer     | Technology                              |
|-----------|-----------------------------------------|
| Backend   | Node.js, Express, MongoDB (Mongoose), Socket.IO |
| Frontend  | Next.js (App Router), Tailwind CSS     |
| Storage   | Cloudinary                              |
| Database  | MongoDB Atlas Free Tier (M0)           |

---

## ⚠️ MongoDB M0 সীমাবদ্ধতা

- Storage: **512 MB**
- Transaction: **নেই**
- Change Streams: **নেই**
- Connection limit: **500**

---

## Project Structure

```
backend/
├── modules/
│   ├── auth/           # Login, Register, OTP, Google OAuth
│   ├── user/           # User profile
│   ├── tournaments/    # Tournament, Team, Match controllers
│   ├── scores/         # Score updates
│   ├── fanwall/        # Fan posts
│   ├── frame/          # Photo frames
│   ├── news/           # News module
│   ├── admin/          # Admin panel
│   └── visitor/        # Visitor tracking
├── middlewares/
├── utils/
└── index.js
```

---

## Local Development Setup

### ১. Repository clone করো

```bash
git clone https://github.com/your-username/z-sports.git
cd z-sports
```

### ২. Backend dependencies install করো

```bash
cd backend
npm install
```

### ৩. Environment file তৈরি করো

```bash
cp .env.local.example .env.local
```

`.env.local` খুলে নিচের values fill করো:

| Variable | কোথায় পাবে |
|----------|-------------|
| `MONGODB_URI` | MongoDB Atlas → Connect → Drivers |
| `ACCESS_TOKEN_SECRET` | যেকোনো random 64-char string |
| `REFRESH_TOKEN_SECRET` | আরেকটি random 64-char string |
| `CLOUDINARY_*` | Cloudinary Dashboard |
| `GOOGLE_CLIENT_ID` | Google Cloud Console → OAuth 2.0 |

### ৪. Backend চালাও

```bash
npm run dev
# Server চলবে: http://localhost:5000
```

### ৫. Frontend চালাও

```bash
cd ../frontend
npm install
cp .env.local.example .env.local
npm run dev
# App চলবে: http://localhost:3000
```

---

## MongoDB Atlas — ৩টি আলাদা Cluster

| Environment | Cluster Name       | .env file         |
|-------------|--------------------|--------------------|
| Development | zsports-dev        | `.env.local`      |
| Staging     | zsports-staging    | `.env.staging`    |
| Production  | zsports-prod       | `.env.production` |

> ⚠️ একই Atlas org-এ ৩টি free cluster তৈরি করা যাবে।

---

## Git Branch Strategy

```
main        ← Production-ready code (protected)
dev         ← Active development
feature/*   ← নতুন feature
fix/*       ← Bug fix
```

---

## Known Bugs (Phase 0 Code Review)

| ID     | Severity | Description | Phase |
|--------|----------|-------------|-------|
| C-01   | 🔴 Critical | `undoLastBall` — Team player stats reverse হচ্ছে না | Phase 2 |
| C-02   | 🔴 Critical | `io.emit()` global — সব client-এ event যাচ্ছে (match_`id` room-এ নয়) | Phase 2 |
| C-03   | 🔴 Critical | `updateMatch` — `req.body` সরাসরি DB-তে যাচ্ছে, whitelist নেই | Phase 2 |
| C-04   | 🔴 Critical | Frontend `handleBall` — double-tap এ duplicate ball যাচ্ছে | Phase 2 |
| M-02   | 🔴 Critical | `ballNumber` / `overNumber` — off-by-one error | Phase 2 |
| M-03   | 🔴 Critical | No-ball + runs: extras total ভুল (`extras = runs` হচ্ছে, `1 + runs` হওয়া উচিত) | Phase 2 |
| NRR-01 | 🔴 Critical | NRR formula — `oversFaced` float দিয়ে divide হচ্ছে, `ballsFaced` দিয়ে হওয়া উচিত | Phase 3 |

---

## Deploy

| Service  | Platform        |
|----------|-----------------|
| Frontend | Vercel (free)   |
| Backend  | Railway / Render (free) |
| Database | MongoDB Atlas M0 (free) |

---

## Roadmap

16 Phases | 87 Tasks | ~18-24 সপ্তাহ

বিস্তারিত: `Z_SPORTS_Roadmap_TEXT.md`

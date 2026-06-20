<h1 align="center">
  <img src="./assets/images/icon.png" width="80" alt="OllOyHi icon" /><br/>
  OllOyHi
</h1>

<p align="center">
  A full-stack social mobile app built with React Native & Expo.<br/>
  Real-time chat · Social feed · Leaderboard · Stories · Gamification
</p>

<p align="center">
  <img alt="React Native" src="https://img.shields.io/badge/React%20Native-0.76-61DAFB?logo=react&logoColor=white&style=flat-square"/>
  <img alt="Expo" src="https://img.shields.io/badge/Expo-SDK%2052-000020?logo=expo&logoColor=white&style=flat-square"/>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white&style=flat-square"/>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-Express%205-339933?logo=node.js&logoColor=white&style=flat-square"/>
  <img alt="Appwrite" src="https://img.shields.io/badge/Appwrite-Cloud-FD366E?logo=appwrite&logoColor=white&style=flat-square"/>
</p>

---

## What is OllOyHi?

OllOyHi is a cross-platform social application for iOS and Android. Users can create accounts, post photo/video content, follow friends, chat in real time, and compete on a global XP leaderboard. The name is a playful greeting — the app is built around the idea of casual, friendly connection.

---

## Key Features

| Feature | Description |
|---|---|
| 🔐 **Auth** | Email/password login, username-based login resolution, forgot-password flow |
| 💬 **Real-time Chat** | Socket.IO powered 1-to-1 messaging with typing indicators, read receipts, and reply threading |
| 🏆 **XP Leaderboard** | Gamified points system with exact rank calculation across all users |
| 📸 **Social Feed** | Photo & video posts with reactions, comments, and nested comment reactions |
| 📖 **Stories** | 24-hour ephemeral stories with media upload |
| 👥 **Friends** | Friend requests, friend list, block/unblock, and profile discovery |
| 🔔 **Notifications** | In-app notification system tied to social actions |
| 🛡️ **Content Moderation** | Server-side text moderation on every chat message |
| 👤 **Account Management** | Profile editing, avatar upload, 15-day grace-period account deletion |
| 📡 **Presence** | Live online/offline status and last-seen timestamps via heartbeat |

---

## Tech Stack

### Frontend
- **React Native** + **Expo SDK 52** (file-based routing via Expo Router)
- **TypeScript** throughout
- **react-native-appwrite** — Appwrite client SDK for auth, database, storage
- **Cloudinary** — image & video upload with unsigned presets

### Backend
- **Node.js** + **Express 5** — REST API + business logic
- **Socket.IO 4** — WebSocket real-time layer
- **SQLite** (via `sqlite3` + `sqlite`) — local high-speed cache/read layer
- **Appwrite Cloud** — source-of-truth BaaS (auth, database, file storage)
- **node-appwrite** — server-side Appwrite SDK for admin operations

### Infrastructure
- Appwrite Cloud (hosted BaaS)
- EAS Build (Expo Application Services) for iOS & Android builds
- Cloudinary (media CDN)

---

## Architecture Overview

```
Mobile App (Expo/RN)
    │
    ├─► Appwrite Cloud ─────── Auth, Profile DB, Posts, Friendships, Notifications
    │
    └─► Node.js Server ──────── Socket.IO (chat), REST API (leaderboard, presence, XP)
              │
              └─► SQLite ─────── Local cache for fast leaderboard & chat reads
              │
              └─► Appwrite ──── Hourly sync, XP write-back, presence updates
```

The backend uses a **dual-write / lazy-sync pattern**: messages and presence data are written to SQLite instantly (low latency), then synced back to Appwrite on an hourly interval or on user heartbeat.

---

## Getting Started

### Prerequisites

- Node.js 18+
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- [Expo Go](https://expo.dev/go) app on your phone (for local testing)
- An [Appwrite Cloud](https://cloud.appwrite.io) project
- A [Cloudinary](https://cloudinary.com) account (free tier works)

### 1 — Clone & Install

```bash
git clone https://github.com/your-username/OllOyHi.git
cd OllOyHi
npm install
```

### 2 — Configure Environment Variables

```bash
# Root .env (frontend)
cp .env.example .env

# Server .env (backend)
cp server/.env.example server/.env
```

Open both files and fill in your credentials. See each file for descriptions of every variable.

> **Tip:** For local mobile testing, set `EXPO_PUBLIC_BACKEND_URL` to your machine's LAN IP:
> ```
> EXPO_PUBLIC_BACKEND_URL=http://192.168.x.x:3001
> ```

### 3 — Start the Backend

```bash
cd server
npm install
npm start
# Server starts on http://localhost:3001
```

### 4 — Start the Expo App

```bash
# Back in the root directory
npm start
```

Scan the QR code with Expo Go on your phone, or press `a` for Android emulator / `i` for iOS simulator.

---

## Project Structure

```
OllOyHi/
├── app/                    # Expo Router screens (file-based routes)
│   ├── (tabs)/             # Bottom-tab screens (feed, create, explore, profile)
│   ├── chat/               # Chat room screens
│   ├── friends/            # Friend list & requests
│   ├── user/               # Public user profile view
│   ├── signin.tsx          # Auth screens
│   └── signup.tsx
├── components/             # Shared UI components
├── constants/
│   ├── AppwriteConfig.ts   # Centralised Appwrite IDs (from env)
│   └── theme.ts            # Design tokens (colours, spacing, typography)
├── context/                # React Context providers (auth, etc.)
├── hooks/                  # Custom React hooks
├── lib/
│   ├── appwrite.ts         # Appwrite client initialisation
│   └── moderation.ts       # Frontend moderation helper
├── server/                 # Node.js backend
│   ├── index.js            # Express + Socket.IO entry point
│   ├── db.js               # SQLite schema & connection
│   ├── sync.js             # Appwrite ↔ SQLite sync engine
│   ├── moderation.js       # Server-side content moderation
│   └── .env.example        # Backend env template
├── assets/                 # Images, icons, fonts
├── .env.example            # Frontend env template
├── app.json                # Expo app config
└── eas.json                # EAS build profiles
```

---

## Interesting Technical Decisions

### Dual-Layer Data Architecture
Rather than routing all chat reads through Appwrite (which adds latency), the backend maintains a SQLite mirror. Messages are written locally first, delivered over Socket.IO, then synced to Appwrite asynchronously. This keeps chat feeling instant even under poor network conditions.

### Username-Based Login
Appwrite natively supports email login only. OllOyHi adds a `/api/auth/resolve-identifier` endpoint that accepts either an email or `@username`, looks it up in SQLite (fast path) or Appwrite (fallback), and returns the corresponding email — allowing seamless username-based login without modifying the auth provider.

### XP Leaderboard with Exact Rank
The leaderboard fetches the top 100 users from SQLite in a single fast query. If the requesting user falls outside the top 100, a second query counts all users with strictly greater XP to derive their exact rank — without paginating through the entire table.

### 15-Day Account Deletion Grace Period
Rather than immediate deletion, accounts are flagged `deletion_scheduled_at`. The hourly sync engine checks this flag and permanently removes the Appwrite auth user, profile document, and local SQLite record only after 15 days — giving users a window to cancel.

---

## Appwrite Setup Notes

1. Create a project in [Appwrite Cloud](https://cloud.appwrite.io)
2. Create a database with ID `main` (or update `APPWRITE_DATABASE_ID`)
3. Create the following collections: `profiles`, `posts`, `rooms`, `messages`, `friendships`, `notifications`, `reactions`, `comments`, `comment_reactions`, `message_reactions`, `stories`, `blocks`
4. Enable **Email/Password** authentication under Auth → Settings
5. Create a **Server API Key** with `databases.read`, `databases.write`, `users.read`, `users.delete` scopes for the backend
6. Add your bundle ID (`com.your.app`) as a platform under Project → Platforms

---

## License

MIT © Emmanuel Ajokubi
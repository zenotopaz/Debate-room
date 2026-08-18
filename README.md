# Zeno's Debate Room

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Firebase-Firestore%20%2B%20Auth-FFCA28?style=for-the-badge&logo=firebase" alt="Firebase" />
  <img src="https://img.shields.io/badge/WebRTC-Real-time%20Media-7C3AED?style=for-the-badge" alt="WebRTC" />
  <img src="https://img.shields.io/badge/Express-Node.js-000000?style=for-the-badge&logo=express" alt="Express" />
</p>

<p align="center">
  <strong>Live debate, speech, judging, and showcase platform for collegiate and public speaking events.</strong>
</p>

<p align="center">
  <img width="1200" src="https://placehold.co/1200x700/0f172a/ffffff?text=Zeno's+Debate+Room" alt="Zeno's Debate Room preview" />
</p>

## Overview

Zeno's Debate Room is a full-stack debate arena application designed for live speaking events, match simulation, team-based competition, and judging workflows. It combines a modern React interface with Firebase Authentication and Firestore persistence, while also supporting real-time WebRTC media and signaling.

## Highlights

- Live arena dashboard for debate and public speaking
- Firebase auth and user registration flow
- Firestore-backed live state syncing for participants, teams, speeches, and matches
- Admin-only authority model
- Judges panel with passcode enforcement
- Practice room for rehearsal and solo drills
- Leaderboard, showcase, and match records
- WebRTC + TURN/STUN media relay support for live streaming scenarios

## Tech Stack

- React 19
- TypeScript
- Vite
- Express
- Firebase Authentication
- Firestore
- WebRTC
- Lucide Icons
- Tailwind CSS

## Architecture

```text
Frontend (React + Vite)
        │
        ├── Firebase Auth
        ├── Firestore database
        ├── Local state sync
        └── WebRTC signaling + TURN transport
                │
                └── Express server
```

## Screenshots

### Arena Dashboard

![Arena Dashboard](https://placehold.co/1200x700/0f172a/f59e0b?text=Arena+Dashboard)

### Live Debate Room

![Live Debate Room](https://placehold.co/1200x700/0f172a/38bdf8?text=Live+Debate+Room)

### Admin & Judges Panels

![Admin and Judges Panels](https://placehold.co/1200x700/0f172a/34d399?text=Admin+%26+Judges+Panels)

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- A Firebase project
- Firestore enabled
- Firebase Authentication enabled

### 1) Install dependencies

```bash
npm install
```

### 2) Configure environment variables

Copy the example template:

```bash
cp .env.example .env.local
```

Then update the values in `.env.local` to match your Firebase project and WebRTC credentials.

Example config keys:

```bash
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=localhost
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id
VITE_FIREBASE_FIRESTORE_DB_ID=default
```

### 3) Firebase setup

In your Firebase Console:

1. Enable Authentication
2. Enable Firestore
3. Add authorized domains:
   - `localhost`
   - `127.0.0.1`
   - your production domain
4. Ensure your project settings match the values in `.env.local`

### 4) Run the app locally

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Production Build

```bash
npm run build
```

Then start the built app:

```bash
npm run start
```

## Project Scripts

```bash
npm run dev      # start local development server
npm run build    # build frontend and backend assets
npm run start    # run the production build
npm run lint     # TypeScript validation
npm test         # regression checks
```

## Common Issue

If sign-in fails with:

```text
Firebase: Error (auth/unauthorized-domain)
```

then add the current domain to Firebase Console > Authentication > Settings > Authorized domains.

This includes:

- `localhost`
- `127.0.0.1`
- your deployed frontend domain

## Notes

- Firestore is used as the live app database for participants, teams, speeches, and match state.
- The application includes a WebRTC signaling relay and TURN configuration for real-time peer communication.
- Local storage remains as a fallback for offline or seeded UI state.

## License

This project is currently intended for local development and project-specific use within the app's assigned scope.

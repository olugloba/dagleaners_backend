# Dagleaners Minimal Backend (Node.js + Express + SQLite)

This is a minimal example backend implementing the endpoints expected by the Dagleaners Flutter starter.
**It is intended for development and testing only.** Do not run this in production without securing it properly.

## Endpoints implemented

- POST /login
  - body: { email, password }
  - returns: { access, refresh }

- POST /token/refresh
  - body: { refresh }
  - returns: { access }

- GET /posts
  - returns array of posts

- GET /posts/:id
  - returns single post

- GET /chatrooms/:id/messages
  - returns array of messages for room

- POST /chatrooms/:id/messages
  - body: { text }
  - returns saved message

- POST /auth/google
  - body: { idToken }
  - placeholder exchange: returns JWT for the provided idToken (no real verification)

## Setup (local)

1. Install Node.js (v16+ recommended).
2. Install dependencies: `npm install`
3. Start server: `npm start`
4. Server runs on port 3000 by default. You can change `PORT` env var.

## Notes

- This backend uses SQLite (file `data/db.sqlite`) for persistence.
- For real Google Sign-in, verify `idToken` with Google API on the server side before issuing your own JWT.
- Replace `JWT_SECRET` with a secure random value in production.

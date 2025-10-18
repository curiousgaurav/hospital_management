# Hospital Auth Backend (Node/Express + PostgreSQL)

## Setup
1. `cd backend`
2. `cp .env.example .env` and edit values
3. Create database and run `sql/schema.sql` in PostgreSQL.
4. `npm install`
5. `npm run dev`

## Routes
- `POST /api/auth/signup` { name, email, password, role: "patient"|"doctor"|"management" }
- `POST /api/auth/signin` { email, password }
- `GET /api/auth/me` (Authorization: Bearer <token>)

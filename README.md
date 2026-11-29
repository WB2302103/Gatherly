# Gatherly — Event Management System

Gatherly is an event management platform with a responsive React frontend and a Node.js/Express API backed by PostgreSQL.

## Midterm technologies

- React.js
- Tailwind CSS
- React Router DOM
- React Hooks (`useState`, `useMemo`)
- Responsive UI design

## Available routes

- `/` — landing page
- `/events` — searchable events catalogue
- `/events/:eventTitle` — event details
- `/about` — project overview
- `/contact` — contact form
- `/login` — sign-in form
- `/signup` — account creation form

## Run locally

```bash
npm install
npm --prefix server install
npm run dev
```

With PostgreSQL configured in `server/.env`, start the API in a separate
terminal with `npm --prefix server run dev`. The Vite development server
proxies frontend `/api` requests to `http://localhost:3001`.

Create a production build with:

```bash
npm run build
```

Login/signup and contact forms use the API. Event pages load database events
when available and clearly indicate when they are showing preview data instead.
Saving and booking are available for events stored in the database. Paid
bookings have a currency-selecting checkout: BDT routes to SSLCOMMERZ and other
currencies route to HitPay in sandbox mode. Local demo mode can simulate success
or failure and never charges real money or collects card details. Provider
sandbox credentials are optional and must remain in `server/.env`.

## Backend API

The backend API, JWT authentication, PostgreSQL schema, and migration history
are in `server/`. Follow [server/README.md](./server/README.md) to configure a
local database, apply migrations, run the API, and review its routes. The event
UI uses preview data when the database has no events; add event records through
the admin API to demonstrate database-backed browsing and booking.

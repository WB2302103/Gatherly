# Gatherly — Event Management System

Gatherly is an event management platform with a responsive React frontend and a Node.js/Express API backed by PostgreSQL.

## Midterm technologies

- React.js
- Tailwind CSS
- React Router DOM
- React Hooks (`useState`, `useMemo`)
- Responsive UI design

## Project structure

The frontend application and its build configuration live in `Frontend/`.
The API lives in `Backend/`; PostgreSQL migration files are in `Database/`.

```text
Frontend/
  src/
    assets/       Event and shared images
    components/   Reusable interface components
    data/         Local preview event data
    hooks/        Shared React hooks
    lib/          Frontend API helpers
    pages/        Application pages
    App.jsx       Frontend routes
    main.jsx      React entry point
    styles.css    Global and Tailwind styles
  index.html      Vite HTML entry point
  package.json    Frontend dependencies and scripts
  vite.config.js  Vite development server and API proxy
Backend/
  src/
    routes/     HTTP API endpoints
    db/         PostgreSQL connection and migration runner
    payments/   Currency and gateway logic
    middleware/ Authentication and request middleware
  test/         Backend tests
Database/
  migrations/   Ordered PostgreSQL schema changes
postman/        API testing resources
```

PostgreSQL runs as a separate database service; the repository stores its
schema history in `Database/migrations/`, not the database itself.
`Frontend/dist/` is generated build output, and `node_modules/` contains
installed dependencies.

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
npm install --prefix Frontend
npm install --prefix Backend
npm --prefix Frontend run dev
```

With PostgreSQL configured in `Backend/.env`, start the API in a separate
terminal with `npm --prefix Backend run dev`. The Vite development server
proxies frontend `/api` requests to `http://localhost:3001`.

Create a production build with:

```bash
npm --prefix Frontend run build
```

Login/signup and contact forms use the API. Event pages load database events
when available and clearly indicate when they are showing preview data instead.
Saving and booking are available for events stored in the database. Paid
bookings have a currency-selecting checkout: BDT routes to SSLCOMMERZ and other
currencies route to HitPay in sandbox mode. Local demo mode can simulate success
or failure and never charges real money or collects card details. Provider
sandbox credentials are optional and must remain in `Backend/.env`.

## Backend API

The backend API and JWT authentication are in `Backend/`; database migrations
are in `Database/migrations/`. Follow [Backend/README.md](./Backend/README.md) to configure a
local database, apply migrations, run the API, and review its routes. The event
UI uses preview data when the database has no events; add event records through
the admin API to demonstrate database-backed browsing and booking.

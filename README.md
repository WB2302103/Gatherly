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
npm run dev
```

Create a production build with:

```bash
npm run build
```

The current frontend event data is mock data. The backend APIs are available,
but frontend/API integration and user/admin dashboards are not complete yet.

## Backend API

The backend API, JWT authentication, PostgreSQL schema, and migration history
are in `server/`. Follow [server/README.md](./server/README.md) to configure a
local database, apply migrations, run the API, and review its routes. The
frontend still uses mock event data; connecting the UI to the API is a separate
step.

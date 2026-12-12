# BillPro — Production Deployment & Environment Guide

This guide covers deploying **BillPro** across **MongoDB Atlas** (database), **Render** (Node.js/Express API), and **Vercel** (React/Vite PWA frontend) over HTTPS.

---

## 1. Architecture Overview

- **Frontend (Vercel)**: `frontend/` built with Vite (`dist/`), SPA rewrites configured in `frontend/vercel.json`, security headers, and `sw.js` served with `no-cache`.
- **Backend (Render)**: `backend/` built with TypeScript (`tsc`) and started via `npm run start`, configured in `render.yaml` with health check `/api/v1/health`.
- **Database (MongoDB Atlas)**: Replica set cluster (required for MongoDB multi-document transactions in POS checkout, stock adjustments, purchases, and double-entry accounting).

---

## 2. Environment Variables

### Backend (`backend/.env` / Render Environment)

| Variable | Required in Prod | Default (Dev Only) | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes (`production`) | `development` | Enables production secret enforcement and secure cookies |
| `PORT` | No | `5000` (`4000` in `render.yaml`) | HTTP listen port |
| `MONGODB_URI` | No (Yes in prod) | `mongodb://127.0.0.1:27017/billpro` | MongoDB Atlas SRV connection string (`mongodb+srv://...`) |
| `JWT_ACCESS_SECRET` | Yes (min 32 chars) | Required (no default) | HMAC secret for short-lived access JWTs |
| `JWT_REFRESH_SECRET` | Yes (min 32 chars) | Required (no default) | HMAC secret for rotating refresh JWTs |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_DAYS` | No | `7` (`30` in `render.yaml`) | Refresh token session TTL in days |
| `BILLING_WEBHOOK_SECRET` | Yes (non-default) | Dev fallback rejected in prod | HMAC-SHA256 secret (`x-billpro-signature`) for billing webhooks |
| `CORS_ORIGIN` | Yes | `http://localhost:5173` | Comma-separated allowed frontend origins (e.g. `https://app.billpro.in`) |
| `COOKIE_DOMAIN` | Optional | Empty | Set to shared parent domain if frontend & API share a root domain (e.g. `.billpro.in`) |
| `BCRYPT_ROUNDS` | No | `12` | Bcrypt password hashing cost factor |
| `BREVO_API_KEY` | Yes for live OTP | Empty | Brevo v3 Transactional Email API key (`x-api-key`) for 6-digit email OTP verification |
| `BREVO_SENDER_EMAIL` | No | `noreply@billpro.in` | Verified sender email configured in Brevo |
| `BREVO_SENDER_NAME` | No | `BILLPRO` | Sender display name in OTP emails |

> **Security Enforcement**: `backend/src/config/env.ts` validates all variables with Zod at startup and **refuses to boot** in `NODE_ENV=production` if `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, or `BILLING_WEBHOOK_SECRET` still use development defaults.

### Frontend (`frontend/.env` / Vercel Environment)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | Yes in prod | `/api/v1` | Full backend API base URL (e.g. `https://api.billpro.in/api/v1`) |

---

## 3. Step-by-Step Deployment

### A. MongoDB Atlas Setup
1. Create an **M10+** (or M0/M2 for staging; replica set is enabled by default on Atlas) cluster in the region closest to your Render service (e.g. Mumbai `ap-south-1`).
2. Create a dedicated database user with `readWrite` privileges on the `billpro` database only.
3. Configure **Network Access**: Add `0.0.0.0/0` (Allow Access From Anywhere) for Render's dynamic outbound IPs, or configure VPC peering / Render static outbound IPs.
4. Copy the `mongodb+srv://` URI with `retryWrites=true&w=majority` (if your password contains `@` or special characters, URL-encode them, e.g. `@` -> `%40`).

### B. Render Backend Deployment
1. Connect your repository to Render using `render.yaml` (Blueprint) or create a Web Service with **Root Directory** = `backend`.
2. Set **Build Command** = `npm ci && npm run build` and **Start Command** = `npm run start` (do **not** use `yarn` or `npm run dev`).
3. Configure all secret environment variables (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BILLING_WEBHOOK_SECRET`, `CORS_ORIGIN`).
4. Verify HTTPS and health check at `GET https://<your-api-domain>/api/v1/health` (must return `200` with `"status": "healthy"`).

### C. Vercel Frontend Deployment
1. Import the repository into Vercel and set **Root Directory** to `frontend`.
2. `frontend/vercel.json` configures Vite build, SPA rewrites (`/(.*) -> /index.html`), security headers, and service worker cache headers.
3. Set `VITE_API_URL` to your Render HTTPS URL (`https://<your-api-domain>/api/v1`).
4. Deploy and confirm `CORS_ORIGIN` on Render includes the exact Vercel production domain.

---

## 4. Monitoring, Error Tracking & CI/CD

- **CI/CD**: `.github/workflows/ci.yml` automatically runs backend TypeScript build + Vitest suite and frontend Vite production build on every push and pull request to `main`.
- **Health Monitoring**: Poll `GET /api/v1/health` every 60 seconds via Render health checks or an external uptime monitor.
- **Structured Request Logging**: Backend logs method, path, status, and latency via `requestLogger` in `backend/src/middleware/`.
- **Error Tracking**: Connect Render log drains (e.g., Datadog, Better Stack, or Logtail) and optionally add `@sentry/node` / `@sentry/react` DSNs before opening public traffic.

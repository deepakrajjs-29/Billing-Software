# Billingg — Deployment Preparation & Operations Guide

> **Important Security Notice:** Billingg v1 has **no built-in user authentication or role-based access control**. Do not deploy it directly to a public internet endpoint without adding an access-control layer (e.g., VPN, IP allowlist, Cloudflare Access, or reverse-proxy Basic/OIDC authentication).

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description | Example |
| :--- | :--- | :--- |
| `APP_NAME` | FastAPI application title | `Billingg API` |
| `APP_ENV` | Runtime environment (`development` / `production`) | `production` |
| `DATABASE_URL` | PostgreSQL connection string (`psycopg` v3 driver) | `postgresql+psycopg://user:pass@host:5432/billingg` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins (never `*` in prod) | `https://billing.example.com` |

### Frontend (`frontend/.env`)
| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Base URL of the Billingg API | `https://api.billing.example.com/api` |

---

## Pre-Deployment Checklist

1. **Secrets Handling:** Never commit `.env` files (`.gitignore` excludes `.env`). Inject `DATABASE_URL` via your host's secret manager or environment variables.
2. **Database Migrations:** Run `alembic upgrade head` against the target PostgreSQL database before starting the API server. Never run `pytest` against a production or development database.
3. **CORS & HTTPS:** Serve both frontend and backend over HTTPS via a reverse proxy (Nginx, Caddy, or managed load balancer) and restrict `CORS_ORIGINS` to your exact frontend HTTPS origin.
4. **Production Build & Startup:**
   - **Frontend:** `cd frontend && npm ci && npm run build` -> serve `frontend/dist/` as static files (with SPA fallback to `index.html`).
   - **Backend:** `cd backend && .\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000 --workers 2` (or `uvicorn` behind Gunicorn/Nginx on Linux).

---

## Database Backup & Restore

- **Daily Automated Backups:** Schedule `pg_dump -Fc -f billingg_$(date +%F).dump "$DATABASE_URL"` (or enable managed RDS/PaaS automated snapshots with 7–30 day retention).
- **Restore Verification:** Periodically test restores into an isolated scratch database using `pg_restore -d billingg_restore billingg_YYYY-MM-DD.dump`.

---

## Hosting Options & Estimated Monthly Costs (Reference Only)

| Option | Stack | Estimated Cost | Trade-offs |
| :--- | :--- | :--- | :--- |
| **A. Single VPS** | EC2 `t3.small` / Lightsail + Docker + PostgreSQL + Caddy | ~$10–$20 / mo | Low fixed cost; requires manual OS/DB backups & patching |
| **B. Managed PaaS** | Render / Railway / Fly.io (FastAPI + Managed Postgres + Static site) | ~$15–$30 / mo | Minimal ops, automatic TLS & managed DB backups |
| **C. AWS Managed** | App Runner / ECS Fargate + RDS PostgreSQL (`db.t4g.micro`) + S3/CloudFront | ~$35–$65+ / mo | High reliability & IAM integration; higher baseline cost |

---

## Deployment Limitations (v1)
- No multi-tenant isolation or user login/RBAC.
- Single-currency (`INR` / `₹`) in v1.
- No automated PDF/email receipt delivery or live payment gateway webhook integration.

# Deployment Guide — Amdavad Heritage Trails

The system has two deployable halves:

- **Frontend** — a static React PWA (`frontend/dist/`) served by any static host
  or web server. It needs **HTTPS** for service workers, Cache Storage and
  installability.
- **Backend** — a Django + DRF API (`backend/`) served by a WSGI server behind
  the same domain (recommended) so the PWA can call `/api/` same-origin.

```
                       ┌────────────────────────────┐
   Browser  ──HTTPS──▶ │  nginx / Caddy / any host  │
                       │  • frontend/dist (PWA)     │
                       │  • /media/  (uploaded)     │
                       │  • /api/ ──proxy──▶ Django │
                       └──────────────┬─────────────┘
                                      │ WSGI
                              ┌───────▼───────┐
                              │ Django + DRF  │
                              │ PostgreSQL    │
                              └───────────────┘
```

---

## 1. Prerequisites

- Python 3.10+, Node.js 20+.
- PostgreSQL 14+ (the project also falls back to SQLite if `DATABASE_URL` is
  unset, but PostgreSQL is recommended for production).
- A web server (nginx or Caddy recommended) for TLS + static files.
- A WSGI server: **Waitress** (works on Windows *and* Linux) or **Gunicorn**
  (Linux).

---

## 2. Backend production setup

```powershell
cd backend
pip install -r requirements.txt            # django, djangorestframework,
                                           # simplejwt, pillow, django-environ,
                                           # django-cors-headers, whitenoise,
                                           # psycopg, waitress (or gunicorn)
copy .env.example .env                     # then edit for production:
```

Production `.env` (see `backend/.env.example` for the full list):

```ini
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=<long-random-string>
DJANGO_ALLOWED_HOSTS=heritage.example.com,www.heritage.example.com
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/ahmedabad_heritage
CORS_ORIGINS=https://heritage.example.com
JWT_ACCESS_LIFETIME_HOURS=24
JWT_REFRESH_LIFETIME_DAYS=7
MAX_IMAGE_UPLOAD_MB=10
MAX_AUDIO_UPLOAD_MB=15
SECURE_SSL_REDIRECT=True
```

Then migrate, seed and collect static files:

```powershell
python manage.py migrate
python manage.py seed_heritage --admin-password "YourAdminPassword!" --volunteer-password "YourVolunteerPassword!"   # idempotent — safe to re-run; set real passwords (not hard-coded in docs)
python manage.py collectstatic --noinput   # Whitenoise serves STATIC_ROOT
```

Run the WSGI server:

```powershell
# Waitress (cross-platform)
waitress-serve --listen=127.0.0.1:8000 config.wsgi:application

# — or Gunicorn (Linux) —
gunicorn config.wsgi:application --bind 127.0.0.1:8000 --workers 3
```

> **Media files:** uploaded photographs/audio live in `backend/media/`
> (`MEDIA_ROOT`). Serve them from the web server (next section) or let Django
> serve them in a pinch. They are user-uploaded, so back them up.

---

## 3. Frontend production build

```powershell
cd frontend
npm ci                 # reproducible install from package-lock.json
npm run build          # → frontend/dist (index.html, assets, sw.js, manifest)
```

Key build outputs to confirm:
- `dist/index.html`, `dist/assets/*.js|css|woff2`
- `dist/sw.js` + `dist/workbox-*.js` (the service worker)
- `dist/manifest.webmanifest` + `dist/icons/*.png` (PWA icons)

If the API is on a **different origin** than the frontend, set the API base at
build time so the PWA calls the right host:

```powershell
$env:VITE_API_URL = "https://api.heritage.example.com"
npm run build
```

(Leave it unset for same-origin `/api/` — the default.)

---

## 4. Serving both halves (recommended: nginx)

Point nginx at the frontend build and proxy `/api/` + `/media/` to Django:

```nginx
server {
    listen 443 ssl http2;
    server_name heritage.example.com;

    ssl_certificate     /etc/letsencrypt/live/heritage.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/heritage.example.com/privkey.pem;

    # Frontend PWA (static build)
    root /var/www/aheritage/frontend/dist;
    index index.html;

    # SPA fallback so client-side routes (/trails/…, /walk/…) resolve
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Django API
    location /api/ {
        proxy_pass         http://127.0.0.1:8000;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }

    # Uploaded media (photos + audio)
    location /media/ {
        alias /path/to/backend/media/;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # Django admin static (collected by Whitenoise)
    location /static/ {
        alias /path/to/backend/staticfiles/;
        expires 30d;
    }
}

server {
    listen 80;
    server_name heritage.example.com;
    return 301 https://$host$request_uri;   # PWA needs HTTPS
}
```

Reload nginx: `sudo nginx -s reload`.

### Alternative: single-server (Django serves everything)

If you'd rather run one process, copy the frontend build into Django's static
tree and let Whitenoise serve it:

```powershell
# From frontend/, after npm run build:
Copy-Item -Recurse dist\* ..\backend\static\
cd ..\backend
python manage.py collectstatic --noinput
waitress-serve --listen=0.0.0.0:8000 config.wsgi:application
```

Then the PWA is served at `/` by Django and `/api/` + `/media/` are same-origin.
(Whitenoise is already in `MIDDLEWARE`.) This is fine for a small deployment;
nginx is preferred under load.

---

## 5. PWA / HTTPS requirements

Service workers, Cache Storage and the install prompt require a **secure
context**:
- Serve over **HTTPS** (localhost is exempt for development).
- The manifest + icons must be reachable (they are, from `dist/`).
- After first load, the service worker precaches the app shell; downloaded
  trails then work offline.

---

## 6. Post-deploy smoke checks

```powershell
# API + manifest reachable over HTTPS
curl https://heritage.example.com/api/landmarks/
curl "https://heritage.example.com/api/trails/old-ahmedabad-heritage-walk/manifest/"

# PWA artifacts served
curl -I https://heritage.example.com/                # 200, index.html
curl -I https://heritage.example.com/sw.js           # 200 (service worker)
curl -I https://heritage.example.com/manifest.webmanifest
```

Then in a browser: open the site, **install** it (address-bar install icon),
download a trail, and confirm it still opens with the network disabled.

---

## 7. Backups & operations notes

- **Database:** `pg_dump ahmedabad_heritage` on a schedule. Trail versions are
  immutable, so old versions persist until you prune them.
- **Media:** back up `backend/media/` (uploaded photos + narrations). Asset
  filenames are unique (never overwritten), so backups stay consistent with
  published versions.
- **Logs:** point the WSGI server's stdout/stderr at your log collector; Django
  logs to stdout by default.
- **Secrets:** keep `DJANGO_SECRET_KEY` and `DATABASE_URL` in the environment
  (never in the repo — `backend/.env` is gitignored).
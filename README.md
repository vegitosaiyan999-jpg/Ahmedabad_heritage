# Amdavad Heritage Trails · અમદાવાદ હેરિટેજ ટ્રેલ્સ

A **bilingual (English + Gujarati), offline-first heritage-walking PWA** for the
historic city of Ahmedabad. Visitors download a trail once over Wi-Fi, then walk
it fully offline — photographs, bilingual directions and audio narration all
work in airplane mode. Volunteers and admins author and publish trails from a
built-in panel.

> **UNESCO anchor:** Ahmedabad was inscribed as the *Historic City of Ahmadabad*
> on the World Heritage List in 2017 (criteria ii & v). The city was founded in
> 1411 by Sultan Ahmed Shah. ([whc.unesco.org/en/list/1551](https://whc.unesco.org/en/list/1551))

---

## Features

**Visitor site**
- Home, Trails, Landmarks, Walking experience, Downloads, Search, About.
- Nine profiled heritage landmarks with bilingual text, timelines, facts and
  etiquette notes.
- Four curated trail collections (Old Ahmedabad Heritage Walk, Kalupur–Asarwa
  collection, Gandhi Heritage experience, Sarkhej heritage experience).
- Guided **walking screen**: stop-by-stop navigation, next-stop photo, bilingual
  directions, transport-transfer notes, and per-language audio narration.
- **One-click offline download** with sha256 integrity verification.
- **Bilingual UI** (English / ગુજરાતી) with a high-contrast outdoor mode.
- Offline **feedback queue** that syncs when connectivity returns.

**Volunteer / admin panel**
- JWT sign-in, dashboard statistics with route-verification and readiness summaries.
- Trail & stop editor: bilingual fields, drag-to-reorder stops, image upload, and
  **route-verification fields** (status, verified-by, verified-on, notes).
- **In-browser audio recording** (MediaRecorder) *or* file upload, per language,
  with per-narration size tracking and a `compress_audio` command for compressed
  audio (keeps the offline download small).
- **Submission Readiness dashboard** tracking real-world tasks (physical-device
  testing, native-speaker review, field verification, filmed demo) with evidence.
- **Role-based permissions**: volunteers author content; admins additionally manage
  author profiles/roles and may delete trails/landmarks.
- Publish workflow that creates a new **immutable trail version** — existing
  offline downloads keep working.

**Offline engine**
- PWA with a Workbox service worker (precache app shell, runtime-cache API +
  media).
- Cache Storage for trail assets; IndexedDB (Dexie) for downloads, progress,
  bookmarks and the feedback queue.
- Immutable trail versioning so updates never break a download in progress.

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Backend | Django 5.2, Django REST Framework, SimpleJWT, Pillow, Whitenoise, PostgreSQL (SQLite fallback) |
| Frontend | React 19, TypeScript, Vite 6, vite-plugin-pwa (Workbox), Dexie (IndexedDB), react-router 7 |
| Testing | Vitest (unit), Django test runner (API), Playwright (E2E offline) |

---

## Project structure

```
Ahmedabad_heritage/
├── backend/                 # Django API + admin
│   ├── config/settings.py   # reads backend/.env (django-environ)
│   ├── trails/              # models, serializers, views, urls, tests, seed command
│   ├── .env.example         # copy to .env and adjust
│   └── manage.py
├── frontend/                # React PWA
│   ├── src/
│   │   ├── i18n/            # en.ts / gu.ts + LanguageProvider
│   │   ├── api/             # JWT client + typed API
│   │   ├── offline/         # Dexie db + download manager
│   │   ├── components/      # cards, audio player, labels
│   │   ├── pages/           # visitor pages
│   │   └── pages/admin/     # volunteer/admin panel
│   ├── public/icons/        # PWA icons (regenerate: python scripts/generate-icons.py)
│   ├── tests/e2e/           # Playwright offline test
│   └── scripts/             # icon generator
├── docs/                    # ER diagram, demo script, testing, deployment
├── DATABASE_CREDENTIALS.md  # local DB connection details (gitignored)
└── README.md
```

---

## Getting started

### Prerequisites
- **Node.js** 20+ and **npm**
- **Python** 3.10+
- **PostgreSQL** (recommended) — or leave `DATABASE_URL` empty for a zero-config
  SQLite fallback.

### 1. Backend

```powershell
cd backend
python -m venv .venv & .\.venv\Scripts\Activate.ps1   # optional
pip install -r requirements.txt                        # if present, else pip install django djangorestframework djangorestframework-simplejwt pillow django-environ django-cors-headers whitenoise psycopg
copy .env.example .env                                 # then edit DATABASE_URL / SECRET_KEY
python manage.py migrate
python manage.py seed_heritage                         # idempotent: 9 landmarks, 4 trails, 19 stops, readiness items
python manage.py runserver 127.0.0.1:8000
```

Demo author accounts are created by the seed command. No credentials are
hard-coded in the public docs — set the passwords via the command's options:

```powershell
python manage.py seed_heritage --admin-password "YourAdminPassword!" --volunteer-password "YourVolunteerPassword!"
```

The seed creates one `admin`-role account (`admin`) and one `volunteer`-role
account (`volunteer`); change these passwords before any real deployment.

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev            # Vite dev server on http://localhost:5173 (proxies /api + /media to :8000)
```

### 3. Build the PWA (production preview)

```powershell
cd frontend
npm run build          # tsc + vite build → frontend/dist (service worker + manifest)
npm run preview        # serves dist on http://localhost:4173 (also proxies to :8000)
```

---

## Testing

```powershell
# Backend API tests (42 tests, incl. role-based permissions + readiness)
cd backend ; python manage.py test

# Frontend unit tests (60 tests: i18n parity, label helpers, download helpers)
cd frontend ; npm test

# End-to-end suites — need Django on :8000 + `npm run preview` on :4173
cd frontend
node tests/e2e/offline.mjs   # offline walking experience (16 checks)
node tests/e2e/admin.mjs     # volunteer/admin panel: login → dashboard → editor (9 checks)
node tests/e2e/pages.mjs     # every visitor + admin route renders (10 checks)
```

More E2E suites: `photos.mjs` (real photographs render — 3 checks) and `resume.mjs` (10-round position resume — 10/10).

Full evidence-based requirement audit: **[docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md)**. Manual airplane-mode steps: **[docs/TESTING.md](docs/TESTING.md)**.

---

## Documentation

- **[docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md)** — database entity-relationship diagram.
- **[docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)** — 3-minute demo video script.
- **[docs/TESTING.md](docs/TESTING.md)** — offline & automated testing guide.
- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** — production deployment instructions.
- **[DATABASE_CREDENTIALS.md](DATABASE_CREDENTIALS.md)** — local database connection details.

---

## Honest content notes

- **Photographs:** the nine landmarks ship with **real photographs** supplied in
  the project `images/` folder (imported as original JPEG + optimized WebP with
  bilingual captions). Trail stops reuse the landmark photograph where a stop is
  tied to a landmark; the seven stops without an attached landmark still use the
  designed placeholder image (sandstone gradient + three-arch jali motif) until a
  real photograph is supplied. The admin panel's **image upload** workflow replaces
  any of them without a code change.
- **Audio narration:** all seeded narration is clearly labelled
  `source: synthetic_placeholder` — a synthetic tone, **not** a real recording.
  The admin panel supports **real browser recording** (MediaRecorder) and **file
  upload**, so genuine human narrations can be recorded and published without a
  code change. A `compress_audio` command downsamples the placeholder audio to
  keep the offline download small (≈10.2 MB for the 12-stop trail). No narration
  has yet been human-recorded.
- **Route verification:** every stop's directions carry
  `verification_status: "draft"`; distances/durations are left `null` where not
  field-verified. Use the admin **route-verification** fields (verified-by,
  verified-on, notes) after an actual site walk.
- **Real-world testing:** automated offline testing passes (see Testing below),
  but **physical-device testing, native-speaker review, field route verification,
  human audio recording and a filmed demo are still pending** — they are tracked
  on the admin **Submission Readiness** dashboard.

## Out of scope (per the brief)
GPS / geofencing, live maps, payments, and AR are intentionally **not** included.
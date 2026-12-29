# Testing Guide — Amdavad Heritage Trails

This project is tested at three levels: **unit**, **API**, and **end-to-end
offline**. The headline requirement — *download a trail online, switch to
airplane mode, and the trail still works* — is covered by both an automated
Playwright test and a manual checklist below.

---

## 1. Automated tests

### Backend API tests (Django)

```powershell
cd backend
python manage.py test
```

**42 tests** covering:
- Public endpoints: landmark list/detail/404, trail list (published only),
  trail detail, manifest (default + `?version=N` + bad-version 400/404),
  version history, search (EN + Gujarati), feedback create.
- Auth: JWT login (success + bad credentials).
- Authoring: dashboard, JWT-gated access, publish (new version + blocked
  without stops), preview, stop reorder (including the unique-constraint-safe
  renumber), landmark create, image/audio upload validation.
- Role-based permissions: volunteer vs admin access to author management and
  destructive actions (authors endpoint, trail/landmark delete).
- Submission readiness: list/update items, complete-requires-evidence
  validation, dashboard readiness summary.

### Frontend unit tests (Vitest)

```powershell
cd frontend
npm test
```

**60 tests** covering:
- `src/i18n/i18n.test.ts` — English/Gujarati **key parity** and that primary
  Gujarati strings actually use the Gujarati script (U+0A80–U+0AFF).
- `src/components/labels.test.ts` — `formatBytes`, `formatDuration`,
  `formatTime`, `pick`, `categoryLabel`, `difficultyLabel`, `statusLabel`.
- `src/offline/downloadManager.test.ts` — `contentTypeFor` and `sha256Hex`
  (browser-dependent imports are mocked so the pure helpers run under Node).

### End-to-end OFFLINE test (Playwright + system Chrome)

This is the most important test — it proves the offline requirement.

```powershell
# Terminal 1 — backend + built PWA
cd backend ; python manage.py runserver 127.0.0.1:8000
cd frontend ; npm run build ; npm run preview   # preview serves dist on :4173

# Terminal 2 — run the E2E test
cd frontend
node tests/e2e/offline.mjs
```

**16 checks**, including:
1. Homepage renders + language switcher present.
2. Trail downloads → **IndexedDB `downloads` record reaches `complete`**
   (polls the store, so it can't false-positive on the "Not downloaded" badge).
3. Airplane mode → app shell still loads.
4. Walk screen renders offline + current stop number shown.
5. Next/Previous navigation works offline.
6. Directions section + next-stop photograph present offline.
7. Audio player present + narration has a source (blob/local).
8. Progress restored after an offline reload.
9. Gujarati heading renders offline.
10. No unexpected console errors (network-level `net::ERR_*` failures are
    expected offline and filtered out).

> The test launches system Chrome headless (`channel: "chrome"`). It sets
> offline via the Playwright context, so no real airplane mode is needed.

### Other E2E suites (Playwright + system Chrome)

```powershell
cd frontend
node tests/e2e/admin.mjs    # volunteer/admin panel: login → dashboard → editor (9 checks)
node tests/e2e/pages.mjs    # every visitor + admin route renders (10 checks)
node tests/e2e/photos.mjs   # real photographs render on landmark + walk pages (3 checks)
node tests/e2e/resume.mjs   # 10-round position-restore test (10/10)
```

---

## 2. Manual offline testing (airplane mode)

Use this to verify on a real device or a browser you control.

### Prerequisites
- Backend running on `:8000`, frontend built and previewed on `:4173`
  (or `npm run dev` on `:5173`).
- A browser that supports service workers + Cache Storage + IndexedDB
  (Chrome, Edge, Safari, Firefox — all current versions).

### Steps

1. **Open the app online.** Visit the preview URL (e.g.
   `http://localhost:4173`). Confirm the homepage loads.
2. **Download a trail.** Go to **Trails** → open a trail → click
   **Download for Offline**. Wait for it to finish (the button becomes a
   "Downloaded" link, or the **Offline** page lists it).
   - *Tip:* open DevTools → Application → Cache Storage → `aheritage-assets`
     to see the cached photographs/audio, and → IndexedDB → `aheritage` →
     `downloads` to see the record.
3. **Go offline.** Either:
   - **Real device:** enable **Airplane mode** (or turn off Wi-Fi + mobile
     data), then reload the app; **or**
   - **Desktop browser:** DevTools → Network → set throttling to **Offline**,
     then reload.
4. **Verify the app still works offline:**
   - The app shell loads (service worker serves the precached shell).
   - The downloaded trail opens; the **walking screen** shows the stop,
     photograph, bilingual text and directions.
   - **Next / Previous** navigation works.
   - **Audio narration** plays (served from Cache Storage as a blob URL).
   - Switch the language to **ગુજરાતી** — the UI switches offline.
   - Reload the page — your **position is restored** (IndexedDB progress).
5. **Verify feedback queues offline.** On a stop, report an issue. It should be
   saved locally (queued). Reconnect and confirm it syncs (the feedback queue
   drains when online).
6. **Verify versioning.** In the admin panel, edit a trail and **Publish**
   (creates v-new). An existing download of the older version keeps working;
   the **Offline** page shows "Update available" and you can re-download.

### What "working offline" means here
- **App shell:** precached by the service worker (Workbox `generateSW`).
- **Trail assets** (photos, audio): stored in Cache Storage
  (`aheritage-assets`) during download, CacheFirst at runtime.
- **Trail content** (manifest, stops, narrations): stored in IndexedDB so the
  walking screen needs no network.
- **Progress / downloads / feedback queue:** IndexedDB (`aheritage`).

---

## 3. Quick sanity checks (no browser)

```powershell
# Backend is up and seeded
curl http://127.0.0.1:8000/api/landmarks/        # → JSON array of 9 landmarks
curl http://127.0.0.1:8000/api/trails/           # → JSON array of published trails
curl "http://127.0.0.1:8000/api/trails/old-ahmedabad-heritage-walk/manifest/"  # → manifest

# Frontend build + PWA artifacts exist
cd frontend ; npm run build
# → dist/sw.js, dist/workbox-*.js, dist/manifest.webmanifest, dist/icons/*.png
```

---

## 4. Known limitations of the automated E2E test

- It runs in **headless Chrome** with Playwright's simulated offline mode — it
  does not toggle a real device's radio. The manual checklist above covers real
  airplane mode.
- It does not assert **speaker output**; it asserts the audio element has a
  resolvable `src` (blob/local) offline.
- Native-install / home-screen PWA behaviour is not asserted (the manifest +
  icons are present and verified by the build, but installation is a device
  action).
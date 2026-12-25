# BAGWIS — Bagyo Weather Information System

BAGWIS is an IOAS-developed web application prototype for tropical cyclone information, thunderstorm monitoring research, radar visualization, satellite imagery references, point weather analysis, and historical cyclone records.

## Build

**UI / data connector build:** v0.9.1 — CARTO local fix (repair build)

## What's connected in this build

### Open-Meteo — point weather

- No API key or account is required for eligible free non-commercial use.
- The app requests model-derived current conditions and 12-hour hourly forecast values for a selected map point.
- The default query point is a clearly labelled Metro Manila reference point. Clicking anywhere on the map requests data for that coordinate.
- Values include temperature, relative humidity, precipitation for the current model step, cloud cover, mean sea-level pressure, 10 m wind and gusts, plus hourly precipitation and CAPE when returned.
- This is numerical-model output, not a weather-station observation and not an official warning.
- Open-Meteo data requires attribution under CC BY 4.0. The free API is intended for non-commercial use and fair use; check its terms before wider or commercial deployment.

Provider: https://open-meteo.com/  
Documentation: https://open-meteo.com/en/docs

### RainViewer — radar timeline and map overlay

- No API key or registration is required for the documented public endpoint.
- BAGWIS loads the provider's past radar frame list (up to about two hours at 10-minute steps) and can place a selected composite reflectivity tile layer over the map.
- The displayed frame timestamp is the provider frame-generation time, not necessarily the exact observation / scan time.
- Radar tiles are only displayed when the user chooses **Show radar on map**.
- Coverage is not guaranteed everywhere. Empty or unavailable tiles must not be interpreted as evidence of clear weather.
- Radar reflectivity (dBZ) is not rainfall rate (mm/h). No automatic storm-cell detection or Z–R rainfall conversion is implemented.
- RainViewer attribution is displayed. The provider describes its free API as intended for personal, educational, and small-scale community use, with no uptime SLA; check its terms before broader deployment.

Provider: https://www.rainviewer.com/  
API documentation: https://www.rainviewer.com/api.html

## Reference links — not parsed as live feeds in this build

- **PAGASA tropical cyclone bulletin:** linked for manual review. BAGWIS does not scrape or parse live bulletin data.
- **JMA RSMC Tokyo:** linked for western North Pacific tropical cyclone analysis and forecast information. It is a reference source, not a replacement for PAGASA's official Philippine warnings.
- **JMA Himawari:** its real-time viewer is linked externally. Imagery is not yet embedded or programmatically ingested inside BAGWIS. The Southeast Asia 2 region covers 105°E–140°E and 0°–30°N, including the Philippines.
- **NOAA IBTrACS:** linked as a global best-track archive for historical analysis. It is updated three times weekly and is not a real-time warning feed.

## Project structure

```text
BAGWIS/
├── index.html
├── start-local.bat
├── README.md
├── DATA-SOURCES.md
├── VERSION.txt
├── assets/
│   ├── favicon.svg
│   └── ioas-youth-banner.webp
├── css/
│   ├── style.css
│   └── settings.css
└── js/
    ├── settings-bootstrap.js
    ├── settings.js
    ├── copyright-gate.js
    ├── intro.js
    ├── data-services.js
    ├── config.js
    ├── config.local.example.js   (template; config.local.js itself is never committed)
    └── app.js
```

## Run locally

**Do not open `index.html` by double-clicking it.** That loads the page from `file://`, and the map will be blank because of how CARTO restricts its basemap keys (see below).

1. Make sure `js/config.local.js` exists and holds the CARTO key restricted to `localhost` and `127.0.0.1`. If it is missing, copy `js/config.local.example.js` to `js/config.local.js` and add that key. Never commit `js/config.local.js` (it is already in `.gitignore`).
2. Double-click **`start-local.bat`** in this folder. It starts a static server for this folder on port 8000 and opens the browser at `http://localhost:8000/`. Keep the minimized "BAGWIS local server" window open while testing; close it to stop the server.

Manual equivalent, from this folder:

```bash
python -m http.server 8000
```

Then open http://localhost:8000 or http://127.0.0.1:8000. Both work; the local key is accepted on either hostname.

A working internet connection is required for the map tiles and connected provider endpoints.

### Why `file://` gives a blank map

CARTO basemap keys are restricted by hostname. The local key accepts only the `localhost` and `127.0.0.1` referrers; the production key accepts only `nevsalced-dotcom.github.io`. A page opened from `file://` sends no hostname referrer and has an empty hostname, so:

- the production key is the only one loaded, and CARTO answers every tile request with **HTTP 403** (`text/plain`, "a valid, authorized API key is required");
- even the local key would be refused from `file://`, because CARTO cannot see a `localhost` referrer there;
- Leaflet still initializes, so the blank map can be dragged and zoomed, which makes it look like a rendering bug rather than a rejected tile request.

If BAGWIS is opened from `file://`, the map now shows a notice explaining this and linking to `http://localhost:8000/` instead of failing silently.

### Basemap diagnostics

When CARTO tiles fail, BAGWIS now:

- shows an on-map notice with the specific cause — opened from `file://`, local key file missing, key rejected (HTTP 401/403), API-key watermark tile, rate limit (429), CARTO server error (5xx), or CARTO unreachable — plus Retry / Reload buttons;
- logs one `console.warn` line with the same cause (never the key value);
- logs `CARTO basemap tiles loaded ...` only when tiles really loaded, and detects CARTO's HTTP 200 API-key placeholder image (which is not a real tile);
- exposes a read-only state object at `window.BAGWISBasemap.getState()` (`outcome`, `reason`, `httpStatus`, `tilesLoaded`, `tileErrors`, `environment`) for debugging.

The tile URL follows CARTO's documented raster format, including the `{r}` retina suffix: `https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png?key=...`.

## GitHub Pages

This build is static and can be hosted on GitHub Pages. The integrated Open-Meteo and RainViewer requests are made directly by the visitor's browser and use no secret credentials. Do not add private API keys to frontend files.

## Important limitations

- BAGWIS is not an official warning service and does not replace PAGASA.
- Open-Meteo values are model-derived. They must not be labelled as direct observations.
- RainViewer imagery is a composite radar product with variable source coverage; this build does not detect and track individual convective cells.
- PAGASA and JMA cyclone information is linked for reference but not automatically normalized into storm markers or forecasts.
- JMA satellite imagery currently opens in the official external viewer; it is not embedded into the BAGWIS map.
- NOAA IBTrACS is an archive, not an operational real-time feed.
- No private API secrets are required by the connected Open-Meteo and RainViewer feeds. The restricted CARTO Basemaps key is browser-visible by design and must remain referrer-restricted.

## v0.9.1 — CARTO local fix (repair build)

- Root cause of the still-blank map: the build was being opened directly from disk (`file:///.../BAGWIS/index.html`), not through the local server. On `file://` the local key is not loaded, no localhost referrer is sent, and CARTO rejects every tile with HTTP 403; Leaflet still pans, so the page looks like a broken map. Opening the same build through `http://localhost:8000/` or `http://127.0.0.1:8000/` renders CARTO tiles normally with the local key.
- Added `start-local.bat`: starts the static server for this folder on port 8000 (reusing it if already running) and opens `http://localhost:8000/` in the browser.
- Added on-map basemap diagnostics in `js/app.js` (notice + one-line console warning + `window.BAGWISBasemap.getState()`) that separate: opened from `file://`, missing `js/config.local.js`, rejected key (HTTP 401/403), CARTO's HTTP 200 API-key watermark placeholder, HTTP 404, HTTP 429, HTTP 5xx, timeout, and unreachable network. Retry and Reload actions included; the key is never printed.
- Fixed the misleading `CARTO basemap tiles loaded.` log that previously fired even when every tile had failed.
- Tile URL now follows CARTO's documented raster format with the optional retina suffix: `.../light_all/{z}/{x}/{y}{r}.png?key=...`.
- Local and production keys remain separate: `js/config.js` (production, restricted to `nevsalced-dotcom.github.io`) and git-ignored `js/config.local.js` (restricted to `localhost` / `127.0.0.1`), loaded only on those two hostnames.
- Restored the missing favicon (`assets/favicon.svg`) to remove the only 404 when served locally.
- The on-map diagnostics notice is hidden when tiles load normally; intro, settings, IOAS banner, copyright gate, About page, Open-Meteo, RainViewer, attribution, and the grayscale map filters are unchanged.

## v0.9.0 — Settings and personalization

- Added a circular hamburger settings control in the upper-left corner.
- Added a blurred backdrop and sliding rectangular settings drawer.
- Added live appearance, theme, accent color, panel opacity, border contrast, text size, font family, text weight, and high-contrast controls.
- Added workspace layout controls for toolbar position, panel side and width, density, labels, status, map caption, and map controls.
- Added map grayscale, brightness, contrast, and wash controls.
- Added animation enable/disable, motion accessibility, global speed, easing, drawer and page transitions, intro fade/hold, and mosaic tile timing controls.
- Added metric/imperial units, 12/24-hour clock, default map zoom, and configurable point-weather/radar refresh intervals.
- Added local settings persistence, import/export, reset, and opening-sequence replay.
- Settings are stored in the visitor's browser and are not transmitted to IOAS.



## v0.8.1 — Copyright gate reliability fix

- Copyright notice text is now present directly in the HTML, rather than being injected by the main application script.
- The Continue button is handled by a small standalone `js/copyright-gate.js` script, independent of Leaflet and weather-data scripts.
- The same notice is copied into the About page when the gate controller loads.
- Added an explicit `[hidden]` CSS rule so the closed gate is removed from display.


## v0.8.2 — CARTO basemap configuration

The CARTO Basemaps key is read from `window.BAGWIS_CONFIG.CARTO_BASEMAP_KEY` in `js/config.js` and added to the raster tile URL by `js/app.js`. CARTO Basemaps keys are intended to be sent with browser tile requests, so visitors can inspect the key in the browser. Restrict the key to the allowed development and production referrer hosts in the CARTO Basemaps dashboard. Keep private server credentials out of all frontend files.

**No real keys are committed to this repository.** `js/config.js` contains the placeholder `YOUR_CARTO_BASEMAP_KEY`, `js/config.local.example.js` contains the placeholder `YOUR_LOCALHOST_RESTRICTED_CARTO_KEY`, and `js/config.local.js` (the file for a developer's own localhost-restricted key) is excluded by `.gitignore`. To run this copy, supply your own keys in those files. Never commit the real values.

The copyright gate is embedded directly in `index.html`; `js/copyright-gate.js` controls the Continue action and copies the same notice into the About page.

## CARTO local development key

`js/config.js` holds the placeholder value `YOUR_CARTO_BASEMAP_KEY`; replace it with your own key restricted to your production hostname. For local development, the site loads
`js/config.local.js` only when the hostname is `localhost` or `127.0.0.1`. This local
file is excluded by `.gitignore`; do not commit it. A template is provided as
`js/config.local.example.js` (placeholder `YOUR_LOCALHOST_RESTRICTED_CARTO_KEY`); copy it
to `js/config.local.js` and add your own localhost/127.0.0.1-restricted key.
Double-click `start-local.bat`, or run
`python -m http.server 8000` in this folder, and open `http://localhost:8000/` or
`http://127.0.0.1:8000/`.

Opening `index.html` directly from disk (`file://`) cannot show the CARTO map: CARTO's
hostname restriction cannot be satisfied from a local file, so every tile is refused
with HTTP 403. The page now says so on the map and links to `http://localhost:8000/`.


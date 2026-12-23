# BAGWIS — Bagyo Weather Information System

| | |
|---|---|
| **PROJECT** | BAGWIS — Bagyo Weather Information System |
| **DEVELOPED BY** | IOAS — Independent Organization of Atmospheric Studies |
| **CURRENT VERSION** | v0.8.2 — CARTO Integrated |
| **STATUS** | Early Public Preview — Active Development |
| **REPOSITORY** | <https://github.com/nevsalced-dotcom/BAGWIS> |
| **LIVE APPLICATION** | <https://nevsalced-dotcom.github.io/BAGWIS/> |

## Description

BAGWIS is a meteorological web application designed for tropical cyclone monitoring,
thunderstorm monitoring, radar visualization, satellite analysis, and environmental
weather information. It is a static, browser-only application developed by IOAS. It is
an early public preview: some modules are connected to live public data services, while
others are clearly labelled as not yet implemented.

> **Official warning disclaimer.** BAGWIS is not an official warning service. It is not
> affiliated with, endorsed by, sponsored by, or operated by PAGASA, JMA, NOAA, or any
> other meteorological agency or data provider. For official warnings, advisories, and
> evacuation instructions, always refer to PAGASA and your local disaster risk reduction
> and management office. Do not make life-safety decisions based on BAGWIS.

## What is in this build (v0.8.2)

### Connected in the browser

- **Open-Meteo — point weather.** Model-derived current conditions and hourly forecast
  values for a selected map point. The default query point is a clearly labelled Metro
  Manila reference point; clicking anywhere on the map requests data for that coordinate.
  Values include temperature, relative humidity, precipitation for the current model step,
  cloud cover, mean sea-level pressure, 10 m wind and gusts, plus hourly precipitation and
  CAPE when returned. The feed is numerical-model output, not a weather-station observation
  and not an official warning.
  Provider: <https://open-meteo.com/> · Documentation: <https://open-meteo.com/en/docs>
- **RainViewer — radar timeline and map overlay.** BAGWIS loads the provider's past radar
  frame list (up to about two hours at 10-minute steps) and can place a selected composite
  reflectivity tile layer over the map when the user chooses **Show radar on map**. The
  displayed frame timestamp is the provider frame-generation time, not necessarily the
  exact scan time. Radar reflectivity (dBZ) is not rainfall rate (mm/h), and no automatic
  storm-cell detection or Z–R rainfall conversion is implemented.
  Provider: <https://www.rainviewer.com/> · API documentation: <https://www.rainviewer.com/api.html>
- **CARTO Basemaps — geographic basemap.** Light raster basemap tiles (`light_all`) with
  OpenStreetMap and CARTO attribution shown in the map corner. The CARTO Basemaps key is a
  browser-facing credential stored in `js/config.js`; it is visible to visitors by design
  and must be restricted to the BAGWIS referrers in the CARTO dashboard. No private server
  credential is used or included. Terms: <https://carto.com/basemaps/apikey/> ·
  <https://carto.com/legal/basemap-terms/>

### Linked as source references, not ingested

- **PAGASA tropical cyclone bulletin** — linked for manual review. BAGWIS does not scrape
  or parse live bulletin data.
- **JMA RSMC Tokyo** — linked for western North Pacific tropical cyclone analysis and
  forecast information. It is a reference source, not a replacement for PAGASA's official
  Philippine warnings.
- **JMA Himawari** — its real-time viewer is linked externally. Imagery is not yet embedded
  or programmatically ingested inside BAGWIS. The Southeast Asia 2 region covers
  105°E–140°E and 0°–30°N, including the Philippines.
- **NOAA IBTrACS** — linked as a global best-track archive for historical analysis. It is
  updated three times weekly and is not a real-time warning feed.

### Not implemented in this build

- Automated cyclone position or forecast-track ingestion and map plotting.
- Radar-derived thunderstorm cell detection, tracking, or rainfall-rate estimation.
- Satellite imagery embedded in the BAGWIS map.
- Historical archive import and filtering (the Archive controls are present but no records
  are loaded).
- Sea-surface temperature, vertical wind shear, and any user accounts, subscriptions, or
  notifications.
- Any server-side or Python backend. BAGWIS runs entirely in the visitor's browser.

## Project structure

```text
BAGWIS/
├── index.html
├── README.md
├── DATA-SOURCES.md
├── VERSION.txt
├── .gitignore
├── .nojekyll
├── assets/
│   ├── favicon.svg
│   └── ioas-youth-banner.webp
├── css/
│   └── style.css
└── js/
    ├── config.js          # browser-facing CARTO Basemaps key
    ├── copyright-gate.js  # entry notice + About-page copy
    ├── intro.js           # IOAS opening sequence
    ├── data-services.js   # Open-Meteo and RainViewer requests
    └── app.js             # map, panels, weather and radar UI
```

`DATA-SOURCES.md` is the detailed data-source register, including interpretation rules
for every connected and referenced source.

## Technology stack

- **Markup and styling:** HTML5, CSS3 (no framework; responsive layout with
  `prefers-reduced-motion` support).
- **Application logic:** vanilla JavaScript (ES2020-era browser features such as optional
  chaining, `fetch`, and `AbortController`), no bundler, no build step.
- **Map library:** Leaflet 1.9.4, loaded from unpkg with Subresource Integrity hashes.
- **Basemap:** CARTO Basemaps raster tiles with OpenStreetMap data, subject to CARTO's and
  OpenStreetMap's terms and attribution requirements.
- **Weather and radar APIs:** Open-Meteo Forecast API and RainViewer Weather Maps API,
  called directly from the browser.
- **Hosting:** GitHub Pages (static files only, branch `main`, directory `/`).
- **Local development only:** any static file server, such as Python's
  `http.server` or `npx serve`. Python is never required at runtime or on GitHub Pages.

## Installation and local development

There is nothing to install or build: BAGWIS is a static site. A working internet
connection is required at runtime for the Leaflet CDN, CARTO basemap tiles, and the
Open-Meteo and RainViewer requests.

### Option A — serve locally (recommended)

1. Clone the repository (or download the source archive):

   ```bash
   git clone https://github.com/nevsalced-dotcom/BAGWIS.git
   cd BAGWIS
   ```

2. Start any static file server from the repository root, for example:

   ```bash
   python -m http.server 8000 --bind 127.0.0.1
   ```

   or, with Node.js:

   ```bash
   npx serve -l 8000 .
   ```

   `python -m http.server` is used here only as a convenient local static file server.
   GitHub Pages does not execute Python, and no Python backend exists in this project.

3. Open <http://localhost:8000/>. The page also works under a subdirectory path such as
   `http://localhost:8000/BAGWIS/`, matching the GitHub Pages deployment style.

### Option B — open the file directly

You can open `index.html` in a modern browser without a server. Serving over HTTP is
recommended because some browsers restrict certain web features on `file://` origins.

### Editing the CARTO basemap key

The browser-facing CARTO Basemaps key lives in `js/config.js`:

```js
window.BAGWIS_CONFIG = Object.freeze({
  CARTO_BASEMAP_KEY: '<your-carto-basemaps-key>'
});
```

Keep the key limited in the CARTO dashboard to the BAGWIS referrers (the GitHub Pages
origin and, if used, the local development origin). Never place private server
credentials, account API keys, or tokens in this file or in any other file in this
repository.

## Deployment — GitHub Pages

BAGWIS is hosted as a project site at <https://nevsalced-dotcom.github.io/BAGWIS/>.

| Setting | Value |
|---|---|
| Source | Deploy from a branch |
| Branch | `main` |
| Directory | `/` (root) |

- All asset references are relative, so the site works from the `/BAGWIS/` subdirectory
  without a build step.
- GitHub Pages serves static files only. It cannot run the local Python static server or
  any other backend process.
- No `.env` file, private configuration file, or server credential is deployed.

## Data source acknowledgements

BAGWIS thanks and credits the following providers. Their products remain subject to their
own terms, licences, and attribution requirements. Use of these sources does not imply
any partnership, sponsorship, endorsement, or official affiliation with IOAS or BAGWIS.

| Provider | Use in BAGWIS | Connection | Attribution / terms |
|---|---|---|---|
| **Open-Meteo** | Model-derived point weather, hourly precipitation and CAPE context | Live, browser-side | Weather data by Open-Meteo, CC BY 4.0; attribution and link shown in the UI |
| **CARTO Basemaps** and **OpenStreetMap contributors** | Light geographic basemap tiles | Live, browser-side | OpenStreetMap and CARTO attribution shown in the map corner; CARTO Basemaps terms apply |
| **RainViewer** | Past composite radar frame list and optional tile overlay | Live, browser-side | Visible RainViewer credit and link; free access is described by the provider as intended for personal, educational, and small-community use |
| **JMA Himawari** (JMA, with NOAA/NESDIS and CSU/CIRA attribution as applicable) | Real-time satellite viewer reference | External link only | JMA product terms; no agency endorsement implied |
| **PAGASA** | Official Philippine tropical cyclone bulletins and warnings | External link only | PAGASA is the Philippine warning authority |
| **JMA RSMC Tokyo** | Western North Pacific cyclone analysis and forecast reference | External link only | JMA notes its RSMC information is not the official warning for each affected country |
| **NOAA NCEI IBTrACS** | Historical / best-track cyclone archive | External link only | Archive updated three times weekly; not a real-time warning feed |
| **Leaflet** | Open-source map library (BSD-2-Clause) | Loaded from unpkg | Leaflet's own licence applies to the library |

See [`DATA-SOURCES.md`](DATA-SOURCES.md) for endpoints, status, and interpretation rules.

## Current limitations

- BAGWIS is in early public preview and under active development; interfaces and
  availability may change.
- BAGWIS is not an official warning service and does not replace PAGASA or any other
  responsible meteorological agency.
- Open-Meteo values are numerical-model output. They must not be labelled or treated as
  direct surface-station observations or official warnings.
- RainViewer imagery is a composite radar product with variable source coverage and no
  uptime guarantee. A blank tile does not prove that no rain is occurring.
- Thunderstorm cells are not detected, tracked, or measured in this build; no radar
  reflectivity–rainfall conversion is performed.
- Tropical cyclone positions, tracks, and forecasts from PAGASA, JMA, or IBTrACS are not
  automatically parsed or drawn on the map. Agency pages open as external links.
- Satellite imagery is not embedded in the BAGWIS map; the JMA Himawari viewer opens
  separately.
- Historical archive records are not imported; the Archive view is intentionally empty.
- Sea-surface temperature and vertical wind shear are not provided by the connected feed.
- Third-party services depend on external networks and may be unavailable, rate-limited,
  or changed by their providers.
- CARTO basemap availability depends on the basemap key and the referrer restrictions
  configured for it in the CARTO dashboard.
- The site is a static front end; there is no backend, database, user account system, or
  server-side processing.

## Version history

### v0.8.2 — CARTO Integrated

- CARTO Basemaps key moved into `js/config.js` and read by `js/app.js`; the tile URL uses
  `encodeURIComponent` and the documented OpenStreetMap and CARTO attribution links.
- About page and `DATA-SOURCES.md` updated to describe the CARTO basemap source.
- Copyright and use notice moved directly into `index.html`; `js/copyright-gate.js`
  handles the Continue action independently of Leaflet and the weather scripts, and copies
  the same notice into the About page.
- Explicit `[hidden]` rule added for the closed copyright gate.
- Publication preparation: minor HTML accessibility/validity fixes (semantic landmarks and
  a non-`<time>` clock element), a small SVG favicon using the existing "B" monogram
  (prevents a `/favicon.ico` 404), updated README, and added `.gitignore` and `.nojekyll`.

### v0.8.1 — Copyright gate reliability fix

- Copyright notice text is present directly in the HTML rather than being injected by the
  main application script.
- The standalone `js/copyright-gate.js` controls the gate; the same notice is copied into
  the About page when the controller loads.

### v0.8 — Public Data Connector Build

- Open-Meteo browser-side point weather requests.
- RainViewer past-radar metadata and optional Leaflet overlay.
- Reference links for PAGASA, JMA RSMC Tokyo, JMA Himawari, and NOAA IBTrACS; none are
  machine-ingested in this build.

## Security

- No private API keys, secret tokens, `.env` files, passwords, or private server
  credentials are included in this repository. `.gitignore` excludes `.env` files, private
  configuration, keys, and local tooling.
- The only credential in the client is the browser-facing CARTO Basemaps key in
  `js/config.js`. It is sent with tile requests by design and is therefore visible to any
  visitor. It is not a private server credential. The key must be limited in the CARTO
  dashboard to the BAGWIS referrers (for example `https://nevsalced-dotcom.github.io/BAGWIS/*`
  and, if used, `http://localhost:8000/*`).
- Open-Meteo and RainViewer are called without API keys. Requests use `credentials: 'omit'`.
- If you discover a security issue, please report it to IOAS through its official
  communication channels rather than posting sensitive details publicly.

## Copyright and use notice

© 2026 Independent Organization of Atmospheric Studies (IOAS). All rights reserved in
original BAGWIS materials owned by or lawfully controlled by IOAS.

BAGWIS — Bagyo Weather Information System — is an IOAS project. The full copyright and
use notice is shown inside the application before the weather desk is entered and is
reproduced on the About page. In summary:

- Please do not copy, republish, redistribute, sell, or adapt original BAGWIS code, written
  material, graphics, branding, or other protected expression as though it were your own,
  or use it outside the permission or licence that applies.
- Taking inspiration from BAGWIS is welcome; please write your own implementation and use
  your own code, text, graphics, and identity.
- Third-party libraries, map tiles, geographic data, weather observations, satellite and
  radar products, agency names, and agency materials remain subject to the terms and
  attribution requirements of their respective providers.
- References to PAGASA, JMA, NOAA, OpenStreetMap, CARTO, Leaflet, or other providers
  identify technologies or data sources where used; they do not imply endorsement,
  partnership, sponsorship, or ownership by IOAS.
- For permission to reuse original BAGWIS materials, seek written authorization from IOAS
  through its official communication channels.
- This notice is a project notice, not legal advice, and does not replace any rights or
  exceptions provided by law (in the Philippines, Republic Act No. 8293, as amended).

**No open-source licence is granted for original BAGWIS materials by publishing this
repository.** The presence of this repository in public does not grant permission to reuse
IOAS's original work beyond applicable law.

## Official warning disclaimer

BAGWIS is an information and research platform developed by IOAS. It is **not** an
official meteorological warning service and is **not** affiliated with, endorsed by, or
operated by PAGASA, JMA, NOAA, Open-Meteo, CARTO, RainViewer, OpenStreetMap, or any other
agency or provider. Model output, radar imagery, and linked agency pages may be delayed,
incomplete, or inaccurate. Always consult PAGASA and local authorities for official
weather warnings, advisories, and emergency instructions.

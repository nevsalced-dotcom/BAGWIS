(() => {
  'use strict';

  const pages = Array.from(document.querySelectorAll('.page'));
  const navItems = Array.from(document.querySelectorAll('[data-page]'));
  const mapElement = document.getElementById('overviewMap');
  const localClock = document.getElementById('localClock');
  const CARTO_BASEMAP_KEY = window.BAGWIS_CONFIG?.CARTO_BASEMAP_KEY || '';
  const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1']);
  // Documented CARTO raster URL: https://carto.com/basemaps/ ({r} becomes "@2x" on
  // high-density screens and is empty otherwise).
  const CARTO_TILE_TEMPLATE = 'https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png?key=';
  // CARTO answers HTTP 200 with this 256x256 placeholder PNG when a tile request has
  // no key or a key it does not recognise, so Leaflet reports a successful tile load
  // even though no map imagery was returned.
  const CARTO_PLACEHOLDER_BYTES = 2049;
  const CARTO_PLACEHOLDER_SHA256 = '69be4aecf9f814ba45d585801a5aa41e79b16fc88eafec5b1954a9f06a69e6be';
  // An unkeyed tile always answers 200 with CORS enabled. It is used only to tell
  // "CARTO is unreachable" apart from "CARTO refused this keyed request".
  const CARTO_REACHABILITY_URL = 'https://basemaps.cartocdn.com/rastertiles/light_all/0/0/0.png';

  let mapInstance = null;
  let cartoLayer = null;
  let selectedPointMarker = null;
  let weatherRequestController = null;
  let radarLayer = null;
  let radarFrames = [];
  let radarHost = '';
  let selectedRadarIndex = -1;
  let radarMetadataFetchedAt = 0;
  let radarVisible = false;
  let selectedPointLabel = 'Metro Manila reference point';
  let lastWeatherRequestAt = 0;

  function showPage(pageName) {
    const target = document.getElementById(`page-${pageName}`);
    if (!target) return;

    pages.forEach((page) => page.classList.toggle('active', page === target));
    navItems.forEach((item) => {
      const selected = item.dataset.page === pageName;
      item.classList.toggle('active', selected);
      if (selected) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });

    history.replaceState(null, '', `#${pageName}`);
    if (mapInstance) window.setTimeout(() => mapInstance.invalidateSize(), 80);
    if (pageName === 'radar') loadRadarMetadata();
  }

  navItems.forEach((item) => item.addEventListener('click', () => showPage(item.dataset.page)));

  function updateClock() {
    if (!localClock) return;
    const now = new Date();
    const clockFormat = window.BAGWISSettings?.read?.().clockFormat || '24';
    localClock.textContent = `${new Intl.DateTimeFormat('en-PH', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: clockFormat === '12',
      timeZone: 'Asia/Manila'
    }).format(now)} PHT`;
  }
  updateClock();
  window.setInterval(updateClock, 1000);

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function number(value, digits = 1) {
    if (value === null || value === undefined || value === '') return '—';
    return Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : '—';
  }

  function formatLatLon(latitude, longitude) {
    const latHemisphere = latitude < 0 ? 'S' : 'N';
    const lonHemisphere = longitude < 0 ? 'W' : 'E';
    return `${number(Math.abs(latitude), 3)}°${latHemisphere}, ${number(Math.abs(longitude), 3)}°${lonHemisphere}`;
  }

  function compassDirection(degrees) {
    if (!Number.isFinite(Number(degrees))) return '—';
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return directions[Math.round((((Number(degrees) % 360) + 360) % 360) / 22.5) % 16];
  }

  function weatherDescription(code) {
    const descriptions = {
      0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
      45: 'Fog', 48: 'Depositing rime fog', 51: 'Light drizzle', 53: 'Moderate drizzle',
      55: 'Dense drizzle', 56: 'Light freezing drizzle', 57: 'Dense freezing drizzle',
      61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
      66: 'Light freezing rain', 67: 'Heavy freezing rain', 71: 'Slight snowfall',
      73: 'Moderate snowfall', 75: 'Heavy snowfall', 77: 'Snow grains',
      80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
      85: 'Slight snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm',
      96: 'Thunderstorm with slight hail', 99: 'Thunderstorm with heavy hail'
    };
    return descriptions[Number(code)] || 'Weather code unavailable';
  }

  function findCurrentHourIndex(hourly, currentTime) {
    if (!Array.isArray(hourly?.time) || !hourly.time.length) return 0;
    const exact = hourly.time.indexOf(currentTime);
    if (exact >= 0) return exact;
    const target = Date.parse(currentTime);
    if (!Number.isFinite(target)) return 0;
    let best = 0;
    let bestDelta = Infinity;
    hourly.time.forEach((time, index) => {
      const value = Date.parse(time);
      if (!Number.isFinite(value)) return;
      const delta = Math.abs(value - target);
      if (delta < bestDelta) { best = index; bestDelta = delta; }
    });
    return best;
  }

  function setWeatherStatus(message, state = 'neutral') {
    const status = document.getElementById('weatherStatus');
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state;
  }

  function updateWeatherPanels(data) {
    const current = data.current;
    const hourly = data.hourly;
    const units = data.currentUnits || {};
    const hourlyUnits = data.hourlyUnits || {};
    const temperatureUnit = units.temperature_2m || '°C';
    const windUnit = units.wind_speed_10m || 'km/h';
    const precipitationUnit = units.precipitation || 'mm';
    const index = findCurrentHourIndex(hourly, current.time);
    const precipitationSeries = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
    const nextSixHours = precipitationSeries.slice(index, index + 6).filter(Number.isFinite);
    const sixHourTotal = nextSixHours.length ? nextSixHours.reduce((sum, value) => sum + value, 0) : null;

    setText('weatherLocation', selectedPointLabel);
    setText('weatherCoordinates', `Model grid: ${formatLatLon(data.grid.latitude, data.grid.longitude)}`);
    setText('weatherRequestedCoordinates', `${number(data.requested.latitude, 4)}, ${number(data.requested.longitude, 4)}`);
    setText('weatherTemperature', `${number(current.temperature_2m)} ${temperatureUnit}`);
    setText('weatherCondition', weatherDescription(current.weather_code));
    setText('weatherWind', `${number(current.wind_speed_10m)} ${windUnit} ${compassDirection(current.wind_direction_10m)}`);
    setText('weatherGusts', `${number(current.wind_gusts_10m)} ${units.wind_gusts_10m || windUnit}`);
    setText('weatherHumidity', `${number(current.relative_humidity_2m, 0)} %`);
    setText('weatherPressure', `${number(current.pressure_msl, 0)} hPa`);
    setText('weatherCloud', `${number(current.cloud_cover, 0)} %`);
    setText('weatherPrecip', `${number(current.precipitation)} ${units.precipitation || precipitationUnit}`);
    setText('weatherPrecipMetric', `${number(current.precipitation)} ${units.precipitation || precipitationUnit}`);
    setText('weatherSixHourRain', sixHourTotal === null ? '—' : `${number(sixHourTotal)} ${hourlyUnits.precipitation || precipitationUnit}`);
    setText('weatherModelTime', `${current.time || 'Time unavailable'} PHT`);
    setText('weatherFetchedAt', `Retrieved ${new Intl.DateTimeFormat('en-PH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Manila' }).format(new Date(data.fetchedAt))} PHT`);

    setText('analysisHumidity', `${number(current.relative_humidity_2m, 0)} %`);
    setText('analysisCloud', `${number(current.cloud_cover, 0)} %`);
    setText('analysisPressure', `${number(current.pressure_msl, 0)} hPa`);
    setText('analysisWind', `${number(current.wind_speed_10m)} ${windUnit} ${compassDirection(current.wind_direction_10m)}`);
    setText('analysisPrecip', `${number(current.precipitation)} ${units.precipitation || precipitationUnit} / current model step`);
    const cape = Array.isArray(hourly.cape) ? hourly.cape[index] : null;
    setText('analysisCape', Number.isFinite(cape) ? `${number(cape, 0)} J/kg` : 'Unavailable');
    setText('analysisPoint', `${number(data.requested.latitude, 4)}, ${number(data.requested.longitude, 4)}`);
    setText('analysisValidTime', `${current.time || 'Unavailable'} PHT`);

    const conditionNote = document.getElementById('weatherModelNote');
    if (conditionNote) conditionNote.textContent = 'Model-derived current conditions and forecast values. These are not surface-station observations or official warnings.';
    setWeatherStatus('MODEL DATA CONNECTED', 'success');
  }

  async function loadWeatherForPoint(latitude, longitude) {
    if (!window.BAGWISData) {
      setWeatherStatus('DATA MODULE UNAVAILABLE', 'error');
      return;
    }
    if (weatherRequestController) weatherRequestController.abort();
    weatherRequestController = new AbortController();
    lastWeatherRequestAt = Date.now();
    setWeatherStatus('REQUESTING MODEL DATA…', 'loading');
    setText('weatherCondition', 'Loading forecast data…');

    try {
      const unitSystem = window.BAGWISSettings?.read?.().unitSystem || 'metric';
      const data = await window.BAGWISData.getPointWeather(latitude, longitude, { signal: weatherRequestController.signal, unitSystem });
      updateWeatherPanels(data);
    } catch (error) {
      if (error.name === 'AbortError') return;
      setWeatherStatus('DATA UNAVAILABLE', 'error');
      setText('weatherCondition', 'Could not retrieve model data. Try again later.');
      setText('weatherTemperature', '—');
      setText('weatherWind', '—');
      setText('weatherHumidity', '—');
      setText('weatherPressure', '—');
      setText('weatherCloud', '—');
      setText('weatherPrecip', '—');
      setText('weatherSixHourRain', '—');
      setText('weatherFetchedAt', 'No successful retrieval');
      console.warn('BAGWIS Open-Meteo request failed:', error);
    }
  }

  function formatRadarTime(unixTime) {
    return new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila'
    }).format(new Date(unixTime * 1000)) + ' PHT';
  }

  function setRadarStatus(message, state = 'neutral') {
    const status = document.getElementById('radarStatus');
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state;
  }

  function applyRadarFrame(index) {
    if (!mapInstance || !radarFrames.length || !radarHost) return;
    const boundedIndex = Math.max(0, Math.min(index, radarFrames.length - 1));
    selectedRadarIndex = boundedIndex;
    const frame = radarFrames[boundedIndex];
    const slider = document.getElementById('radarFrameRange');
    if (slider) {
      slider.min = '0';
      slider.max = String(radarFrames.length - 1);
      slider.value = String(boundedIndex);
      slider.disabled = false;
    }
    setText('radarFrameTime', formatRadarTime(frame.time));
    setText('radarFrameCounter', `FRAME ${boundedIndex + 1} / ${radarFrames.length}`);

    if (radarLayer) mapInstance.removeLayer(radarLayer);
    const tileUrl = `${radarHost}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;
    radarLayer = L.tileLayer(tileUrl, {
      attribution: 'Radar tiles &copy; <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>',
      opacity: 0.68,
      maxNativeZoom: 7,
      maxZoom: 13,
      minZoom: 2,
      crossOrigin: true,
      updateWhenIdle: true,
      keepBuffer: 2
    });
    if (radarVisible) radarLayer.addTo(mapInstance);
  }

  async function loadRadarMetadata(force = false) {
    if (!window.BAGWISData) return;
    const now = Date.now();
    if (!force && radarFrames.length && (now - radarMetadataFetchedAt) < 5 * 60 * 1000) return;
    radarMetadataFetchedAt = now;
    setRadarStatus('REQUESTING RADAR TIMELINE…', 'loading');
    try {
      const data = await window.BAGWISData.getRadarFrames();
      radarFrames = data.frames;
      radarHost = data.host;
      applyRadarFrame(radarFrames.length - 1);
      const generated = data.generated ? formatRadarTime(data.generated) : 'Timestamp unavailable';
      setText('radarGeneratedAt', `Timeline metadata generated: ${generated}`);
      setRadarStatus(`${radarFrames.length} PAST FRAMES AVAILABLE`, 'success');
      const toggle = document.getElementById('toggleRadarLayer');
      if (toggle) toggle.disabled = false;
    } catch (error) {
      setRadarStatus('RADAR TIMELINE UNAVAILABLE', 'error');
      setText('radarFrameTime', 'No radar frame retrieved');
      setText('radarGeneratedAt', 'Check your connection or open RainViewer directly.');
      console.warn('BAGWIS RainViewer request failed:', error);
    }
  }

  function toggleRadarLayer() {
    if (!mapInstance || !radarLayer) return;
    radarVisible = !radarVisible;
    if (radarVisible) radarLayer.addTo(mapInstance);
    else mapInstance.removeLayer(radarLayer);
    const button = document.getElementById('toggleRadarLayer');
    if (button) button.textContent = radarVisible ? 'Hide radar from map' : 'Show radar on map';
  }

  /* ---------------------------------------------------------------------------
   * CARTO basemap diagnostics
   * A blank Leaflet map can be panned like a working one, so tile failures are
   * diagnosed explicitly. The key is never written to the page, console, or DOM;
   * only the reason, HTTP status, and tile counters are reported.
   * ------------------------------------------------------------------------- */
  const basemapDiag = {
    timer: 0,
    ready: false,
    outcome: 'pending', // pending | ok | failed | watermark
    reason: null,
    httpStatus: null,
    loadedCount: 0,
    errorCount: 0,
    cycleLoaded: 0,
    cycleErrors: 0,
    lastFailedTileUrl: '',
    watermarkCheckStarted: false,
    watermarkCheck: null,
    checkedTileSrc: '',
    diagnosisSeq: 0,
    warningLoggedFor: '',
    noticeEl: null,
    noticeTitle: null,
    noticeBody: null,
    noticeActions: null,
    noticeDismissed: false,
    dismissedReason: null
  };

  function cartoTileTemplate() {
    return `${CARTO_TILE_TEMPLATE}${encodeURIComponent(CARTO_BASEMAP_KEY)}`;
  }

  function basemapEnvironment() {
    const hostname = window.location.hostname;
    return {
      protocol: window.location.protocol,
      hostname: hostname || '(none)',
      localHost: LOCAL_HOSTNAMES.has(hostname),
      localConfigLoaded: Boolean(window.BAGWIS_ENV?.localConfigLoaded),
      hasKey: Boolean(CARTO_BASEMAP_KEY)
    };
  }

  function looksLikeCartoPlaceholder(buffer) {
    if (!buffer || buffer.byteLength !== CARTO_PLACEHOLDER_BYTES) return false;
    const bytes = new Uint8Array(buffer, 0, 8);
    if (!(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a)) return false;
    const view = new DataView(buffer);
    return view.getUint32(16) === 256 && view.getUint32(20) === 256;
  }

  async function isCartoWatermarkTile(buffer) {
    if (!looksLikeCartoPlaceholder(buffer)) return false;
    if (!window.crypto?.subtle) return true;
    try {
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      return hex === CARTO_PLACEHOLDER_SHA256;
    } catch (error) {
      return true;
    }
  }

  function ensureTileNotice() {
    if (basemapDiag.noticeEl) return basemapDiag.noticeEl;
    const shell = document.getElementById('appShell');
    if (!shell) return null;

    const notice = document.createElement('aside');
    notice.id = 'mapTileNotice';
    notice.className = 'map-tile-notice';
    notice.setAttribute('role', 'alert');
    notice.setAttribute('aria-labelledby', 'mapTileNoticeTitle');
    notice.setAttribute('aria-describedby', 'mapTileNoticeBody');
    notice.hidden = true;

    const head = document.createElement('div');
    head.className = 'map-tile-notice-head';
    const mark = document.createElement('span');
    mark.className = 'map-tile-notice-mark';
    mark.setAttribute('aria-hidden', 'true');
    const title = document.createElement('strong');
    title.id = 'mapTileNoticeTitle';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'map-tile-notice-close';
    close.setAttribute('aria-label', 'Dismiss basemap notice');
    close.textContent = '×';
    close.addEventListener('click', () => {
      notice.hidden = true;
      basemapDiag.noticeDismissed = true;
      basemapDiag.dismissedReason = basemapDiag.reason;
    });
    head.append(mark, title, close);

    const body = document.createElement('p');
    body.id = 'mapTileNoticeBody';
    body.className = 'map-tile-notice-body';
    const actions = document.createElement('div');
    actions.className = 'map-tile-notice-actions';

    notice.append(head, body, actions);
    shell.appendChild(notice);
    basemapDiag.noticeEl = notice;
    basemapDiag.noticeTitle = title;
    basemapDiag.noticeBody = body;
    basemapDiag.noticeActions = actions;
    return notice;
  }

  function tileNoticeContent(result, env) {
    const status = result.status;
    switch (result.reason) {
      case 'file-protocol':
        return {
          title: 'Map tiles blocked: BAGWIS was opened as a local file',
          body: [
            'This page is running from ', { code: 'file://' },
            ', where the browser sends no localhost referrer, so CARTO refuses every tile (HTTP 403) and the map stays blank. Start the local server with ',
            { code: 'start-local.bat' }, ' in the BAGWIS folder (or run ', { code: 'python -m http.server 8000' },
            ' there), then open ', { code: 'http://localhost:8000/' }, '.'
          ],
          actions: [{ kind: 'link', label: 'Open http://localhost:8000/', href: 'http://localhost:8000/' }]
        };
      case 'local-config-missing':
        return {
          title: 'Local CARTO key not loaded',
          body: [
            { code: 'js/config.local.js' },
            ' is missing or failed to load, so the production key (restricted to nevsalced-dotcom.github.io) was used and CARTO refused the tiles. Copy ',
            { code: 'js/config.local.example.js' }, ' to ', { code: 'js/config.local.js' },
            ', add the CARTO key restricted to localhost and 127.0.0.1, then reload.'
          ],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'no-key':
        return {
          title: 'CARTO basemap key is missing',
          body: [
            'No ', { code: 'CARTO_BASEMAP_KEY' }, ' was found in ', { code: 'window.BAGWIS_CONFIG' },
            '. Check ', { code: 'js/config.js' }, ' (production) or ', { code: 'js/config.local.js' },
            ' (localhost / 127.0.0.1), then reload.'
          ],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'placeholder':
        return {
          title: 'CARTO returned its API-key watermark',
          body: [
            'CARTO answered HTTP 200, but the image is its API-key placeholder instead of map tiles. The browser sent no key or a key CARTO does not recognise. Check ',
            { code: 'CARTO_BASEMAP_KEY' }, ' in ', { code: 'js/config.js' }, ' (production) or ', { code: 'js/config.local.js' },
            ' (localhost / 127.0.0.1), then reload.'
          ],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'unauthorized':
        if (env.localHost) {
          return {
            title: 'Local CARTO key was rejected',
            body: [
              'CARTO refused the tile request for this local page (HTTP 401/403). Confirm ', { code: 'js/config.local.js' },
              ' holds the key restricted to localhost and 127.0.0.1 — the production key is restricted to nevsalced-dotcom.github.io and cannot load here. Use ',
              { code: 'http://localhost:8000/' }, ' or ', { code: 'http://127.0.0.1:8000/' }, '.'
            ],
            actions: [{ kind: 'retry', label: 'Retry' }]
          };
        }
        return {
          title: 'CARTO key was rejected for this site',
          body: [
            'CARTO refused the tile request (HTTP 401/403). Confirm the key in ', { code: 'js/config.js' },
            ' is allowed to be used on ', { code: 'nevsalced-dotcom.github.io' }, ' and that the site is opened at that address.'
          ],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'rate-limited':
        return {
          title: 'CARTO is rate-limiting tile requests',
          body: ['CARTO answered HTTP 429. Wait a moment, then press Retry.'],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'server-error':
        return {
          title: 'CARTO tile server error',
          body: [`CARTO answered HTTP ${status}. The fault is on CARTO's side; press Retry in a moment.`],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'not-found':
        return {
          title: 'CARTO tile URL was not found',
          body: [
            'CARTO answered HTTP 404 for the basemap tile URL. The style name or URL template may have changed (expected: ',
            { code: 'basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png' }, ').'
          ],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'timeout':
        return {
          title: 'CARTO tile requests timed out',
          body: ['basemaps.cartocdn.com did not answer in time. Check the internet connection, then press Retry.'],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'network':
        return {
          title: 'CARTO tile server is unreachable',
          body: [
            'Could not reach ', { code: 'basemaps.cartocdn.com' },
            '. Check the internet connection, DNS, VPN, firewall, or a content blocker that blocks cartocdn.com, then press Retry.'
          ],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      case 'tiles-blocked':
        return {
          title: 'Browser blocked the CARTO tiles',
          body: [
            'CARTO answered normally when probed, but the browser could not display the tile images. A browser extension, content blocker, proxy, or strict privacy setting may be interfering. Allow ',
            { code: 'basemaps.cartocdn.com' }, ' for this page and reload.'
          ],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
      default:
        return {
          title: 'CARTO basemap tiles failed to load',
          body: [status ? `CARTO answered HTTP ${status}. Press Retry; if the problem persists, check the key and CARTO service status.` : 'Press Retry; if the problem persists, check the key, allowed hostnames, and network access.'],
          actions: [{ kind: 'retry', label: 'Retry' }]
        };
    }
  }

  function tileLogSummary(result, env) {
    const status = result.status ? ` (HTTP ${result.status})` : '';
    switch (result.reason) {
      case 'file-protocol':
        return 'the page is opened from file://; CARTO only accepts the local key from http://localhost or http://127.0.0.1. Run start-local.bat and open http://localhost:8000/.';
      case 'local-config-missing':
        return 'js/config.local.js did not load on this local host, so the production key was used. Copy js/config.local.example.js to js/config.local.js and add the localhost-restricted key.';
      case 'no-key':
        return 'no CARTO_BASEMAP_KEY was found in js/config.js or js/config.local.js.';
      case 'placeholder':
        return 'CARTO returned its API-key watermark placeholder instead of map tiles. Check CARTO_BASEMAP_KEY in the config file for this environment.';
      case 'unauthorized':
        return env.localHost
          ? 'CARTO refused the keyed tile request for this local host (HTTP 401/403). Use the local key restricted to localhost and 127.0.0.1 in js/config.local.js, and open the site via localhost or 127.0.0.1.'
          : 'CARTO refused the keyed tile request for this host (HTTP 401/403). Confirm the production key allows nevsalced-dotcom.github.io.';
      case 'rate-limited':
        return `CARTO is rate-limiting tile requests${status}. Wait and retry.`;
      case 'server-error':
        return `CARTO tile server returned an error${status}. Retry shortly.`;
      case 'not-found':
        return `the tile URL returned HTTP 404${status}. Check the CARTO style name and URL template.`;
      case 'timeout':
        return 'the CARTO tile request timed out.';
      case 'network':
        return 'basemaps.cartocdn.com is unreachable. Check the connection or a blocker for cartocdn.com.';
      case 'tiles-blocked':
        return 'CARTO answered a probe normally, but the browser could not display the tile images. Check content blockers, extensions, or proxy settings.';
      default:
        return `tile requests are failing${status}.`;
    }
  }

  function hideTileNotice() {
    if (basemapDiag.noticeEl) basemapDiag.noticeEl.hidden = true;
    basemapDiag.noticeDismissed = false;
    basemapDiag.dismissedReason = null;
  }

  function retryBasemapTiles() {
    basemapDiag.diagnosisSeq += 1;
    basemapDiag.outcome = 'pending';
    basemapDiag.reason = null;
    basemapDiag.httpStatus = null;
    basemapDiag.cycleLoaded = 0;
    basemapDiag.cycleErrors = 0;
    basemapDiag.lastFailedTileUrl = '';
    basemapDiag.watermarkCheckStarted = false;
    basemapDiag.watermarkCheck = null;
    basemapDiag.checkedTileSrc = '';
    basemapDiag.warningLoggedFor = '';
    hideTileNotice();
    if (mapInstance) mapInstance.invalidateSize();
    if (cartoLayer) cartoLayer.redraw();
  }

  function renderTileNotice(result, env) {
    if (result.reason === 'ok') return;
    const notice = ensureTileNotice();
    if (!notice) return;
    if (basemapDiag.noticeDismissed && basemapDiag.dismissedReason === result.reason) return;
    const content = tileNoticeContent(result, env);
    basemapDiag.noticeTitle.textContent = content.title;

    const body = basemapDiag.noticeBody;
    body.textContent = '';
    content.body.forEach((part) => {
      if (typeof part === 'string') {
        body.appendChild(document.createTextNode(part));
      } else if (part.code) {
        const code = document.createElement('code');
        code.textContent = part.code;
        body.appendChild(code);
      }
    });

    const actions = basemapDiag.noticeActions;
    actions.textContent = '';
    content.actions.forEach((action) => {
      let control;
      if (action.kind === 'link') {
        control = document.createElement('a');
        control.href = action.href;
      } else {
        control = document.createElement('button');
        control.type = 'button';
        control.className = 'secondary';
        control.addEventListener('click', retryBasemapTiles);
      }
      control.textContent = action.label;
      actions.appendChild(control);
    });
    if (!content.actions.some((action) => action.kind === 'link')) {
      const reload = document.createElement('button');
      reload.type = 'button';
      reload.className = 'secondary';
      reload.textContent = 'Reload page';
      reload.addEventListener('click', () => window.location.reload());
      actions.appendChild(reload);
    }
    notice.hidden = false;
  }

  function applyTileDiagnosis(result) {
    const env = basemapEnvironment();
    basemapDiag.reason = result.reason;
    basemapDiag.httpStatus = result.status ?? null;
    if (result.reason === 'placeholder') basemapDiag.outcome = 'watermark';
    else if (result.reason !== 'ok') basemapDiag.outcome = 'failed';

    const logKey = `${result.reason}:${result.status ?? ''}`;
    if (basemapDiag.warningLoggedFor !== logKey) {
      basemapDiag.warningLoggedFor = logKey;
      if (result.reason === 'placeholder') {
        console.warn(`BAGWIS: CARTO basemap is showing the API-key watermark instead of map tiles — ${tileLogSummary(result, env)}`);
      } else {
        console.warn(`BAGWIS: CARTO basemap tiles are not loading — ${tileLogSummary(result, env)}`);
      }
    }
    renderTileNotice(result, env);
  }

  function scheduleTileDiagnosis(delay = 300) {
    if (!basemapDiag.ready || basemapDiag.timer) return;
    basemapDiag.timer = window.setTimeout(() => {
      basemapDiag.timer = 0;
      runTileDiagnosis();
    }, delay);
  }

  function currentProbeUrl() {
    if (basemapDiag.lastFailedTileUrl) return basemapDiag.lastFailedTileUrl;
    try {
      if (mapInstance && cartoLayer) {
        const tileZoom = Math.min(mapInstance.getZoom(), Number(cartoLayer.options.maxNativeZoom) || 18);
        const center = mapInstance.project(mapInstance.getCenter(), tileZoom).divideBy(256).floor();
        return L.Util.template(cartoTileTemplate(), {
          r: L.Browser.retina ? '@2x' : '',
          x: center.x,
          y: center.y,
          z: tileZoom
        });
      }
    } catch (error) { /* fall through */ }
    return '';
  }

  async function probeCartoTile(url) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: controller.signal });
      let watermark = false;
      if (response.ok) {
        const buffer = await response.arrayBuffer();
        watermark = await isCartoWatermarkTile(buffer);
      }
      return { status: response.status, ok: response.ok, watermark, reachable: true, timedOut: false };
    } catch (error) {
      // CARTO's 401/403 replies carry no CORS headers, so fetch() reports them as a
      // network error. The unkeyed tile always answers 200 with CORS enabled: if that
      // probe succeeds, CARTO is reachable and the keyed request was refused.
      let reachable = false;
      try {
        const ping = await fetch(CARTO_REACHABILITY_URL, { mode: 'cors', credentials: 'omit', cache: 'no-store' });
        reachable = ping.ok;
      } catch (pingError) {
        reachable = false;
      }
      return { status: null, ok: false, watermark: false, reachable, timedOut: error?.name === 'AbortError' };
    } finally {
      window.clearTimeout(timer);
    }
  }

  function classifyCartoProbe(probe, env) {
    if (env.protocol === 'file:') return { reason: 'file-protocol', status: null };
    if (!env.hasKey) return { reason: 'no-key', status: null };
    if (env.localHost && !env.localConfigLoaded) return { reason: 'local-config-missing', status: null };
    if (probe.timedOut) return { reason: 'timeout', status: null };
    if (probe.ok) return probe.watermark ? { reason: 'placeholder', status: probe.status } : { reason: 'ok', status: probe.status };
    if (probe.reachable && probe.status === null) return { reason: 'unauthorized', status: null };
    if (probe.status === 401 || probe.status === 403) return { reason: 'unauthorized', status: probe.status };
    if (probe.status === 404) return { reason: 'not-found', status: probe.status };
    if (probe.status === 429) return { reason: 'rate-limited', status: probe.status };
    if (probe.status >= 500) return { reason: 'server-error', status: probe.status };
    if (probe.status) return { reason: 'http-error', status: probe.status };
    return { reason: 'network', status: null };
  }

  async function runTileDiagnosis() {
    if (!basemapDiag.ready) return;
    const seq = ++basemapDiag.diagnosisSeq;
    const env = basemapEnvironment();
    let result;

    if (env.protocol === 'file:' || !env.hasKey || (env.localHost && !env.localConfigLoaded)) {
      // No network probe is needed: the cause is known from the page environment.
      result = classifyCartoProbe({ status: null, ok: false, watermark: false, reachable: false, timedOut: false }, env);
    } else {
      const url = currentProbeUrl();
      const probe = url ? await probeCartoTile(url) : { status: null, ok: false, watermark: false, reachable: false, timedOut: false };
      result = classifyCartoProbe(probe, env);
    }
    if (seq !== basemapDiag.diagnosisSeq) return;

    if (result.reason === 'ok') {
      if (basemapDiag.cycleLoaded === 0 && basemapDiag.cycleErrors > 0) {
        result = { reason: 'tiles-blocked', status: 200 };
      } else {
        console.warn('BAGWIS: a CARTO tile failed to load, but a follow-up request succeeded. Treating it as a transient tile error.');
        return;
      }
    }
    applyTileDiagnosis(result);
  }

  function verifyLoadedTile(tile) {
    if (!tile?.src || basemapDiag.watermarkCheckStarted || basemapDiag.outcome === 'watermark') return;
    basemapDiag.watermarkCheckStarted = true;
    basemapDiag.checkedTileSrc = tile.src;
    basemapDiag.watermarkCheck = (async () => {
      try {
        const response = await fetch(tile.src, { mode: 'cors', credentials: 'omit', cache: 'no-store' });
        if (!response.ok) return;
        const buffer = await response.arrayBuffer();
        if (await isCartoWatermarkTile(buffer)) {
          basemapDiag.lastFailedTileUrl = '';
          applyTileDiagnosis({ reason: 'placeholder', status: response.status });
        }
      } catch (error) {
        // The check is best-effort and must never interfere with the map itself.
      }
    })();
  }

  function settleSuccessfulCycle(cycleLoaded) {
    if (basemapDiag.cycleLoaded !== cycleLoaded) return;
    if (basemapDiag.outcome === 'watermark' || basemapDiag.cycleErrors > 0) return;
    const firstSuccess = basemapDiag.outcome !== 'ok';
    basemapDiag.outcome = 'ok';
    basemapDiag.reason = null;
    basemapDiag.httpStatus = null;
    hideTileNotice();
    if (firstSuccess || basemapDiag.warningLoggedFor) {
      basemapDiag.warningLoggedFor = '';
      console.info(`BAGWIS: CARTO basemap tiles loaded (${cycleLoaded} tiles this view, ${basemapDiag.errorCount} failed since page load).`);
    }
  }

  function finishTileCycle() {
    if (!basemapDiag.ready) return;
    if (basemapDiag.cycleErrors > 0) {
      scheduleTileDiagnosis(0);
      return;
    }
    if (basemapDiag.cycleLoaded <= 0) return;
    const cycleLoaded = basemapDiag.cycleLoaded;
    // Wait for the first tile's watermark check so a placeholder response is never
    // announced as a successful load.
    if (basemapDiag.watermarkCheck) {
      basemapDiag.watermarkCheck.finally(() => settleSuccessfulCycle(cycleLoaded));
    } else {
      settleSuccessfulCycle(cycleLoaded);
    }
  }

  function initializeMap() {
    if (!mapElement || !window.L) {
      if (mapElement) mapElement.innerHTML = '<div class="map-fallback">Map unavailable. Check the internet connection and reload.</div>';
      return;
    }

    const defaultZoom = Number(window.BAGWISSettings?.read?.().mapDefaultZoom || 5);
    mapInstance = L.map(mapElement, {
      center: [12.2, 122.0],
      zoom: defaultZoom,
      minZoom: 3,
      maxZoom: 13,
      zoomControl: false,
      scrollWheelZoom: true,
      worldCopyJump: true
    });

    cartoLayer = L.tileLayer(cartoTileTemplate(), {
      className: 'bagwis-basemap-tiles',
      minZoom: 0,
      maxNativeZoom: 18,
      maxZoom: 20,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'
    });

    cartoLayer.on('loading', () => {
      basemapDiag.cycleLoaded = 0;
      basemapDiag.cycleErrors = 0;
    });
    cartoLayer.on('tileload', (event) => {
      basemapDiag.loadedCount += 1;
      basemapDiag.cycleLoaded += 1;
      verifyLoadedTile(event?.tile);
    });
    cartoLayer.on('tileerror', (event) => {
      basemapDiag.errorCount += 1;
      basemapDiag.cycleErrors += 1;
      if (event?.tile?.src) basemapDiag.lastFailedTileUrl = event.tile.src;
      scheduleTileDiagnosis(280);
    });
    cartoLayer.on('load', finishTileCycle);
    cartoLayer.addTo(mapInstance);
    basemapDiag.ready = true;

    mapInstance.on('click', (event) => {
      const { lat, lng } = event.latlng;
      if (selectedPointMarker) mapInstance.removeLayer(selectedPointMarker);
      selectedPointMarker = L.circleMarker([lat, lng], {
        radius: 6,
        color: '#111111',
        weight: 2,
        opacity: 1,
        fillColor: '#ffffff',
        fillOpacity: 1
      }).addTo(mapInstance);
      selectedPointLabel = 'Map-selected point';
      selectedPointMarker.bindTooltip('Weather query point · not a storm position', { direction: 'top' }).openTooltip();
      setText('weatherRequestedCoordinates', `${number(lat, 4)}, ${number(lng, 4)}`);
      loadWeatherForPoint(lat, lng);
    });

    document.getElementById('zoomIn')?.addEventListener('click', () => mapInstance.zoomIn());
    document.getElementById('zoomOut')?.addEventListener('click', () => mapInstance.zoomOut());
    document.getElementById('resetMap')?.addEventListener('click', () => mapInstance.setView([12.2, 122.0], Number(window.BAGWISSettings?.read?.().mapDefaultZoom || 5)));

    const defaultPoint = { lat: 14.5995, lng: 120.9842 };
    selectedPointMarker = L.circleMarker([defaultPoint.lat, defaultPoint.lng], {
      radius: 6, color: '#111111', weight: 2, opacity: 1, fillColor: '#ffffff', fillOpacity: 1
    }).addTo(mapInstance);
    selectedPointMarker.bindTooltip('Weather query point · Metro Manila reference · not a storm position', { direction: 'top' });
    setText('weatherRequestedCoordinates', `${number(defaultPoint.lat, 4)}, ${number(defaultPoint.lng, 4)}`);
    loadWeatherForPoint(defaultPoint.lat, defaultPoint.lng);

    document.getElementById('refreshWeather')?.addEventListener('click', () => {
      const point = selectedPointMarker?.getLatLng();
      if (point) loadWeatherForPoint(point.lat, point.lng);
      else setWeatherStatus('SELECT A MAP POINT FIRST', 'neutral');
    });
  }

  function initializeRadarControls() {
    document.getElementById('loadRadar')?.addEventListener('click', () => loadRadarMetadata(true));
    document.getElementById('toggleRadarLayer')?.addEventListener('click', toggleRadarLayer);
    document.getElementById('radarFrameRange')?.addEventListener('input', (event) => {
      applyRadarFrame(Number(event.target.value));
    });
  }

  function routeFromHash() {
    const requested = window.location.hash.replace('#', '').trim();
    const validPages = new Set(pages.map((page) => page.id.replace('page-', '')));
    if (validPages.has(requested)) showPage(requested);
  }

  initializeMap();
  initializeRadarControls();
  routeFromHash();
  window.setInterval(() => {
    const preferences = window.BAGWISSettings?.read?.() || {};
    if (preferences.weatherAutoRefresh === false) return;
    const interval = Math.max(5, Number(preferences.weatherRefreshMinutes) || 30) * 60 * 1000;
    if (lastWeatherRequestAt && Date.now() - lastWeatherRequestAt < interval) return;
    const point = selectedPointMarker?.getLatLng();
    if (point) loadWeatherForPoint(point.lat, point.lng);
  }, 30 * 1000);
  window.setInterval(() => {
    const preferences = window.BAGWISSettings?.read?.() || {};
    if (preferences.radarAutoRefresh === false) return;
    const interval = Math.max(1, Number(preferences.radarRefreshMinutes) || 5) * 60 * 1000;
    const radarPage = document.getElementById('page-radar');
    if (radarPage?.classList.contains('active') && radarFrames.length && Date.now() - radarMetadataFetchedAt >= interval) loadRadarMetadata(true);
  }, 30 * 1000);
  window.addEventListener('bagwis-display-preference-change', (event) => {
    if (event.detail?.key === 'clockFormat') updateClock();
    if (event.detail?.key === 'mapDefaultZoom' && mapInstance) mapInstance.setZoom(Number(event.detail.value));
    if (event.detail?.key === 'unitSystem') {
      const point = selectedPointMarker?.getLatLng();
      if (point) loadWeatherForPoint(point.lat, point.lng);
    }
  });
  window.addEventListener('hashchange', routeFromHash);
  window.addEventListener('resize', () => {
    if (mapInstance) mapInstance.invalidateSize();
  });

  // Small, read-only diagnostic surface for future debugging (no key is exposed).
  window.BAGWISBasemap = Object.freeze({
    getState() {
      return {
        outcome: basemapDiag.outcome,
        reason: basemapDiag.reason,
        httpStatus: basemapDiag.httpStatus,
        tilesLoaded: basemapDiag.loadedCount,
        tileErrors: basemapDiag.errorCount,
        environment: basemapEnvironment()
      };
    },
    retry: retryBasemapTiles
  });
})();

(() => {
  'use strict';

  const pages = Array.from(document.querySelectorAll('.page'));
  const navItems = Array.from(document.querySelectorAll('[data-page]'));
  const mapElement = document.getElementById('overviewMap');
  const localClock = document.getElementById('localClock');
  const CARTO_BASEMAP_KEY = window.BAGWIS_CONFIG?.CARTO_BASEMAP_KEY || '';

  let mapInstance = null;
  let selectedPointMarker = null;
  let weatherRequestController = null;
  let radarLayer = null;
  let radarFrames = [];
  let radarHost = '';
  let selectedRadarIndex = -1;
  let radarMetadataFetchedAt = 0;
  let radarVisible = false;
  let selectedPointLabel = 'Metro Manila reference point';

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
    localClock.textContent = `${new Intl.DateTimeFormat('en-PH', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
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
    const index = findCurrentHourIndex(hourly, current.time);
    const precipitationSeries = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
    const nextSixHours = precipitationSeries.slice(index, index + 6).filter(Number.isFinite);
    const sixHourTotal = nextSixHours.length ? nextSixHours.reduce((sum, value) => sum + value, 0) : null;

    setText('weatherLocation', selectedPointLabel);
    setText('weatherCoordinates', `Model grid: ${formatLatLon(data.grid.latitude, data.grid.longitude)}`);
    setText('weatherRequestedCoordinates', `${number(data.requested.latitude, 4)}, ${number(data.requested.longitude, 4)}`);
    setText('weatherTemperature', `${number(current.temperature_2m)} °C`);
    setText('weatherCondition', weatherDescription(current.weather_code));
    setText('weatherWind', `${number(current.wind_speed_10m)} km/h ${compassDirection(current.wind_direction_10m)}`);
    setText('weatherGusts', `${number(current.wind_gusts_10m)} km/h`);
    setText('weatherHumidity', `${number(current.relative_humidity_2m, 0)} %`);
    setText('weatherPressure', `${number(current.pressure_msl, 0)} hPa`);
    setText('weatherCloud', `${number(current.cloud_cover, 0)} %`);
    setText('weatherPrecip', `${number(current.precipitation)} mm`);
    setText('weatherPrecipMetric', `${number(current.precipitation)} mm`);
    setText('weatherSixHourRain', sixHourTotal === null ? '—' : `${number(sixHourTotal)} mm`);
    setText('weatherModelTime', `${current.time || 'Time unavailable'} PHT`);
    setText('weatherFetchedAt', `Retrieved ${new Intl.DateTimeFormat('en-PH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Manila' }).format(new Date(data.fetchedAt))} PHT`);

    setText('analysisHumidity', `${number(current.relative_humidity_2m, 0)} %`);
    setText('analysisCloud', `${number(current.cloud_cover, 0)} %`);
    setText('analysisPressure', `${number(current.pressure_msl, 0)} hPa`);
    setText('analysisWind', `${number(current.wind_speed_10m)} km/h ${compassDirection(current.wind_direction_10m)}`);
    setText('analysisPrecip', `${number(current.precipitation)} mm / current model step`);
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
    setWeatherStatus('REQUESTING MODEL DATA…', 'loading');
    setText('weatherCondition', 'Loading forecast data…');

    try {
      const data = await window.BAGWISData.getPointWeather(latitude, longitude, { signal: weatherRequestController.signal });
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
    setRadarStatus('REQUESTING RADAR TIMELINE…', 'loading');
    try {
      const data = await window.BAGWISData.getRadarFrames();
      radarFrames = data.frames;
      radarHost = data.host;
      radarMetadataFetchedAt = now;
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

  function initializeMap() {
    if (!mapElement || !window.L) {
      if (mapElement) mapElement.innerHTML = '<div class="map-fallback">Map unavailable. Check the internet connection and reload.</div>';
      return;
    }

    mapInstance = L.map(mapElement, {
      center: [12.2, 122.0],
      zoom: 5,
      minZoom: 3,
      maxZoom: 13,
      zoomControl: false,
      scrollWheelZoom: true,
      worldCopyJump: true
    });

    const cartoTileUrl = `https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_BASEMAP_KEY)}`;
    L.tileLayer(cartoTileUrl, {
      minZoom: 0,
      maxZoom: 20,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'
    }).addTo(mapInstance);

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
    document.getElementById('resetMap')?.addEventListener('click', () => mapInstance.setView([12.2, 122.0], 5));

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
    const point = selectedPointMarker?.getLatLng();
    if (point) loadWeatherForPoint(point.lat, point.lng);
  }, 30 * 60 * 1000);
  window.setInterval(() => {
    const radarPage = document.getElementById('page-radar');
    if (radarPage?.classList.contains('active') && radarFrames.length) loadRadarMetadata(true);
  }, 5 * 60 * 1000);
  window.addEventListener('hashchange', routeFromHash);
  window.addEventListener('resize', () => {
    if (mapInstance) mapInstance.invalidateSize();
  });
})();

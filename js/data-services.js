(() => {
  'use strict';

  const OPEN_METEO_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
  const RAINVIEWER_ENDPOINT = 'https://api.rainviewer.com/public/weather-maps.json';

  async function fetchJson(url, { signal, timeoutMs = 15000 } = {}) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    try {
      const response = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-cache',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function getPointWeather(latitude, longitude, options = {}) {
    const { signal, unitSystem = 'metric' } = options;
    const imperial = unitSystem === 'imperial';
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new TypeError('A valid latitude and longitude are required.');
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new RangeError('Coordinates are outside valid geographic bounds.');
    }

    const params = new URLSearchParams({
      latitude: latitude.toFixed(4),
      longitude: longitude.toFixed(4),
      current: [
        'temperature_2m', 'relative_humidity_2m', 'precipitation', 'rain', 'showers',
        'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m',
        'wind_direction_10m', 'wind_gusts_10m'
      ].join(','),
      hourly: [
        'temperature_2m', 'relative_humidity_2m', 'dew_point_2m',
        'precipitation_probability', 'precipitation', 'cloud_cover',
        'pressure_msl', 'cape'
      ].join(','),
      forecast_hours: '12',
      timezone: 'Asia/Manila',
      wind_speed_unit: imperial ? 'mph' : 'kmh',
      temperature_unit: imperial ? 'fahrenheit' : 'celsius',
      precipitation_unit: imperial ? 'inch' : 'mm'
    });

    const data = await fetchJson(`${OPEN_METEO_ENDPOINT}?${params.toString()}`, { signal });
    if (!data || !data.current || !data.hourly || !Array.isArray(data.hourly.time)) {
      throw new Error('Open-Meteo returned an incomplete weather response.');
    }

    return {
      provider: 'Open-Meteo',
      fetchedAt: new Date().toISOString(),
      requested: { latitude, longitude },
      grid: { latitude: data.latitude, longitude: data.longitude },
      timezone: data.timezone || 'Asia/Manila',
      current: data.current,
      currentUnits: data.current_units || {},
      hourly: data.hourly,
      hourlyUnits: data.hourly_units || {}
    };
  }

  async function getRadarFrames(options = {}) {
    const payload = await fetchJson(RAINVIEWER_ENDPOINT, options);
    const host = payload && typeof payload.host === 'string' ? new URL(payload.host) : null;
    if (!host || host.protocol !== 'https:' || host.hostname !== 'tilecache.rainviewer.com') {
      throw new Error('RainViewer returned an unrecognised tile host.');
    }

    const frames = Array.isArray(payload?.radar?.past) ? payload.radar.past : [];
    const validFrames = frames.filter((frame) => (
      Number.isFinite(frame?.time) &&
      typeof frame?.path === 'string' &&
      /^\/v2\/radar\/[a-zA-Z0-9_-]+$/.test(frame.path)
    ));

    if (!validFrames.length) throw new Error('No past radar frames are currently listed.');

    return {
      provider: 'RainViewer',
      generated: Number.isFinite(payload.generated) ? payload.generated : null,
      host: host.origin,
      frames: validFrames
    };
  }

  window.BAGWISData = Object.freeze({
    getPointWeather,
    getRadarFrames
  });
})();

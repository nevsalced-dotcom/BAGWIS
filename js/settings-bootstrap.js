(() => {
  'use strict';

  const STORAGE_KEY = 'bagwis.preferences.v1';
  const defaults = {
    theme: 'light', accentColor: '#171717', panelOpacity: 96, borderContrast: 70,
    fontScale: 100, fontFamily: 'system', fontWeight: 'regular', highContrast: false,
    density: 'comfortable', panelPosition: 'left', panelWidth: 'standard',
    toolbarPosition: 'center', toolbarLabels: true, showStatus: true,
    showMapCaption: true, showMapControls: true,
    mapGrayscale: 100, mapBrightness: 103, mapContrast: 96, mapWash: 12,
    animationsEnabled: true, motionMode: 'system', animationSpeed: 100,
    animationEasing: 'smooth', drawerAnimation: true, pageTransitions: true,
    introFade: 4.2, introHold: 5.9, tileDuration: 1.2, tileStagger: 1.5,
    unitSystem: 'metric', clockFormat: '24', mapDefaultZoom: 5,
    weatherAutoRefresh: true, weatherRefreshMinutes: 30, radarAutoRefresh: true, radarRefreshMinutes: 5,
  };

  const enumValues = {
    theme: ['light', 'dark', 'warm'],
    fontFamily: ['system', 'editorial', 'mono'],
    fontWeight: ['regular', 'medium', 'bold'],
    density: ['comfortable', 'compact'],
    panelPosition: ['left', 'right'],
    panelWidth: ['standard', 'wide', 'compact'],
    toolbarPosition: ['left', 'center', 'right'],
    motionMode: ['system', 'reduced', 'full'],
    animationEasing: ['smooth', 'soft', 'snappy'],
    unitSystem: ['metric', 'imperial'],
    clockFormat: ['12', '24'],
  };

  const numberRanges = {
    panelOpacity: [84, 100], borderContrast: [20, 100], fontScale: [85, 130],
    mapGrayscale: [0, 100], mapBrightness: [80, 120], mapContrast: [80, 125],
    mapWash: [0, 35], animationSpeed: [60, 160], introFade: [2, 8],
    introHold: [2, 10], tileDuration: [0.5, 2.2], tileStagger: [0, 3],
    mapDefaultZoom: [3, 8], weatherRefreshMinutes: [5, 120], radarRefreshMinutes: [1, 30],
  };

  function read() {
    let saved = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw) || {};
    } catch (error) {
      console.warn('BAGWIS settings could not be read:', error);
    }
    const result = { ...defaults };
    Object.keys(enumValues).forEach((key) => {
      if (enumValues[key].includes(saved[key])) result[key] = saved[key];
    });
    Object.entries(numberRanges).forEach(([key, [min, max]]) => {
      const value = Number(saved[key]);
      if (Number.isFinite(value)) result[key] = Math.min(max, Math.max(min, value));
    });
    Object.keys(defaults).filter((key) => typeof defaults[key] === 'boolean').forEach((key) => {
      if (typeof saved[key] === 'boolean') result[key] = saved[key];
    });
    if (typeof saved.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.accentColor)) {
      result.accentColor = saved.accentColor;
    }
    return result;
  }

  function apply(settings) {
    const root = document.documentElement;
    const motionPreference = settings.motionMode === 'system'
      ? (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full')
      : settings.motionMode;
    const grayscale = settings.mapGrayscale / 100;
    root.dataset.theme = settings.theme;
    root.dataset.density = settings.density;
    root.dataset.panelPosition = settings.panelPosition;
    root.dataset.panelWidth = settings.panelWidth;
    root.dataset.toolbarPosition = settings.toolbarPosition;
    root.dataset.motion = motionPreference;
    root.dataset.animations = settings.animationsEnabled ? 'on' : 'off';
    root.dataset.drawerAnimation = settings.drawerAnimation ? 'on' : 'off';
    root.dataset.pageAnimation = settings.pageTransitions ? 'on' : 'off';
    root.dataset.toolbarLabels = settings.toolbarLabels ? 'on' : 'off';
    root.dataset.showStatus = settings.showStatus ? 'on' : 'off';
    root.dataset.showMapCaption = settings.showMapCaption ? 'on' : 'off';
    root.dataset.showMapControls = settings.showMapControls ? 'on' : 'off';
    root.dataset.highContrast = settings.highContrast ? 'on' : 'off';
    root.dataset.fontFamily = settings.fontFamily;
    root.dataset.fontWeight = settings.fontWeight;
    let effectiveAccent = settings.accentColor;
    if (settings.theme === 'dark' && effectiveAccent.toLowerCase() === '#171717') effectiveAccent = '#f0f1f2';
    const channels = effectiveAccent.match(/[0-9a-f]{2}/gi)?.map((part) => parseInt(part, 16) / 255) || [0, 0, 0];
    const linear = channels.map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    const luminance = .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
    root.style.setProperty('--ui-accent', effectiveAccent);
    root.style.setProperty('--ui-accent-text', luminance > .48 ? '#111111' : '#ffffff');
    root.style.setProperty('--text-scale', String(settings.fontScale / 100));
    root.style.setProperty('--panel-opacity', String(settings.panelOpacity / 100));
    root.style.setProperty('--border-strength', String(settings.borderContrast / 100));
    root.style.setProperty('--map-grayscale', String(grayscale));
    root.style.setProperty('--map-brightness', String(settings.mapBrightness / 100));
    root.style.setProperty('--map-contrast', String(settings.mapContrast / 100));
    root.style.setProperty('--map-wash-opacity', String(settings.mapWash / 100));
    root.style.setProperty('--animation-speed', String(100 / settings.animationSpeed));
    const easings = {
      smooth: 'cubic-bezier(.22,.7,.18,1)',
      soft: 'cubic-bezier(.25,.1,.25,1)',
      snappy: 'cubic-bezier(.2,.85,.25,1)',
    };
    root.style.setProperty('--animation-easing', easings[settings.animationEasing] || easings.smooth);
    const introSpeedFactor = 100 / settings.animationSpeed;
    root.style.setProperty('--intro-fade-duration', `${settings.introFade * introSpeedFactor}s`);
    root.style.setProperty('--intro-tile-duration', `${settings.tileDuration * introSpeedFactor}s`);
  }

  function save(patch) {
    const next = { ...read() };
    Object.keys(defaults).forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(patch, key)) next[key] = patch[key];
    });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); }
    catch (error) { console.warn('BAGWIS settings could not be saved:', error); }
    const current = read();
    apply(current);
    window.dispatchEvent(new CustomEvent('bagwis-settings-change', { detail: current }));
    return current;
  }

  function reset() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (error) { /* storage may be blocked */ }
    const current = read();
    apply(current);
    window.dispatchEvent(new CustomEvent('bagwis-settings-change', { detail: current }));
    return current;
  }

  window.BAGWISSettings = Object.freeze({ key: STORAGE_KEY, defaults, read, save, reset, apply });
  apply(read());
})();

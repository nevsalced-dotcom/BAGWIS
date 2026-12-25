(() => {
  'use strict';

  const api = window.BAGWISSettings;
  const drawer = document.getElementById('settingsDrawer');
  const backdrop = document.getElementById('settingsBackdrop');
  const trigger = document.getElementById('settingsToggle');
  const closeButton = document.getElementById('settingsClose');
  if (!api || !drawer || !backdrop || !trigger) return;

  const controls = [
    'theme','accentColor','panelOpacity','borderContrast','fontScale','fontFamily','fontWeight','highContrast','density',
    'panelPosition','panelWidth','toolbarPosition','toolbarLabels','showStatus','showMapCaption','showMapControls',
    'mapGrayscale','mapBrightness','mapContrast','mapWash',
    'animationsEnabled','motionMode','animationSpeed','animationEasing','drawerAnimation','pageTransitions',
    'introFade','introHold','tileDuration','tileStagger','unitSystem','clockFormat','mapDefaultZoom','weatherAutoRefresh','weatherRefreshMinutes','radarAutoRefresh','radarRefreshMinutes'
  ];
  const rangeLabels = {
    panelOpacity: (v) => `${v}%`, borderContrast: (v) => `${v}%`, fontScale: (v) => `${v}%`,
    mapGrayscale: (v) => `${v}%`, mapBrightness: (v) => `${v}%`, mapContrast: (v) => `${v}%`,
    mapWash: (v) => `${v}%`, animationSpeed: (v) => `${v}%`, introFade: (v) => `${Number(v).toFixed(1)} s`,
    introHold: (v) => `${Number(v).toFixed(1)} s`, tileDuration: (v) => `${Number(v).toFixed(1)} s`,
    tileStagger: (v) => `${Number(v).toFixed(1)} s`,
  };
  let lastFocus = null;
  let closingTimer = null;

  function updateOutput(key, value) {
    const output = document.querySelector(`[data-output="${key}"]`);
    if (output) output.textContent = rangeLabels[key] ? rangeLabels[key](value) : String(value);
  }

  function render(settings) {
    controls.forEach((key) => {
      const element = document.getElementById(`setting-${key}`);
      if (!element) return;
      if (element.type === 'checkbox') element.checked = Boolean(settings[key]);
      else element.value = String(settings[key]);
      if (element.type === 'range') updateOutput(key, element.value);
    });
  }

  function openDrawer() {
    if (!drawer.hidden && drawer.classList.contains('is-open')) return;
    window.clearTimeout(closingTimer);
    lastFocus = document.activeElement;
    drawer.hidden = false;
    backdrop.hidden = false;
    drawer.inert = false;
    drawer.setAttribute('aria-hidden', 'false');
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      drawer.classList.add('is-open');
      backdrop.classList.add('is-visible');
      document.getElementById('setting-theme')?.focus({ preventScroll: true });
    });
  }

  function closeDrawer() {
    if (drawer.hidden || !drawer.classList.contains('is-open')) return;
    drawer.classList.remove('is-open');
    backdrop.classList.remove('is-visible');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.inert = true;
    trigger.setAttribute('aria-expanded', 'false');
    closingTimer = window.setTimeout(() => {
      drawer.hidden = true;
      backdrop.hidden = true;
      (lastFocus?.isConnected ? lastFocus : trigger).focus({ preventScroll: true });
    }, document.documentElement.dataset.drawerAnimation === 'off' || document.documentElement.dataset.animations === 'off' ? 0 : 460);
  }

  trigger.addEventListener('click', openDrawer);
  closeButton?.addEventListener('click', closeDrawer);
  document.getElementById('settingsDone')?.addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (event) => {
    if (!drawer.classList.contains('is-open')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key === 'Tab') {
      const focusable = Array.from(drawer.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'))
        .filter((element) => !element.hidden && element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });

  controls.forEach((key) => {
    const element = document.getElementById(`setting-${key}`);
    if (!element) return;
    const eventName = element.type === 'range' || element.type === 'color' ? 'input' : 'change';
    element.addEventListener(eventName, () => {
      const value = element.type === 'checkbox'
        ? element.checked
        : (element.type === 'range' ? Number(element.value) : element.value);
      const updated = api.save({ [key]: value });
      if (element.type === 'range') updateOutput(key, element.value);
      if (key === 'unitSystem' || key === 'clockFormat' || key === 'mapDefaultZoom') {
        window.dispatchEvent(new CustomEvent('bagwis-display-preference-change', { detail: { key, value, settings: updated } }));
      }
      const status = document.getElementById('settingsSaveStatus');
      if (status) status.textContent = 'Preference saved on this device';
    });
  });

  function notifyDisplayPreferences(settings) {
    ['unitSystem', 'clockFormat', 'mapDefaultZoom'].forEach((key) => {
      window.dispatchEvent(new CustomEvent('bagwis-display-preference-change', {
        detail: { key, value: settings[key], settings }
      }));
    });
  }

  document.getElementById('settingsReset')?.addEventListener('click', () => {
    const current = api.reset();
    render(current);
    notifyDisplayPreferences(current);
    const status = document.getElementById('settingsSaveStatus');
    if (status) status.textContent = 'All preferences restored to defaults';
  });

  document.getElementById('settingsReplayIntro')?.addEventListener('click', () => {
    closeDrawer();
    window.setTimeout(() => window.location.reload(), 220);
  });

  document.querySelectorAll('[data-settings-jump]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const target = document.getElementById(link.dataset.settingsJump);
      target?.scrollIntoView({ behavior: document.documentElement.dataset.motion === 'reduced' || document.documentElement.dataset.animations === 'off' ? 'auto' : 'smooth', block: 'start' });
    });
  });

  document.getElementById('settingsExport')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(api.read(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bagwis-settings.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });

  const importInput = document.getElementById('settingsImportFile');
  document.getElementById('settingsImport')?.addEventListener('click', () => importInput?.click());
  importInput?.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      if (file.size > 32 * 1024) throw new Error('Settings file is too large.');
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid settings file.');
      const imported = api.save(parsed);
      render(imported);
      notifyDisplayPreferences(imported);
      const status = document.getElementById('settingsSaveStatus');
      if (status) status.textContent = 'Settings imported successfully';
    } catch (error) {
      const status = document.getElementById('settingsSaveStatus');
      if (status) status.textContent = error.message || 'Could not import settings';
    } finally {
      importInput.value = '';
    }
  });

  render(api.read());
})();

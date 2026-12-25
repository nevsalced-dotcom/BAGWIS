(() => {
  'use strict';

  const intro = document.getElementById('intro');
  const mosaic = document.getElementById('introMosaic');
  const skip = document.getElementById('skipIntro');
  const image = document.querySelector('.intro-image');
  if (!intro || !mosaic) return;

  let finished = false;
  const timers = [];
  const preferences = window.BAGWISSettings?.read?.() || {};
  const systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reducedMotion = preferences.animationsEnabled === false || preferences.motionMode === 'reduced' || (preferences.motionMode !== 'full' && systemReducedMotion);
  const speedFactor = 100 / (Number(preferences.animationSpeed) || 100);
  const schedule = (callback, delay) => timers.push(window.setTimeout(callback, delay));

  // Ensure the IOAS banner is visible even if the map library or its CDN is unavailable.
  intro.classList.add('phase-photo');
  if (image) {
    image.addEventListener('error', () => {
      image.alt = 'IOAS Youth Members banner could not be loaded.';
      image.style.display = 'none';
      intro.classList.add('banner-load-error');
    }, { once: true });
  }

  function finishIntro() {
    if (finished) return;
    finished = true;
    timers.forEach(window.clearTimeout);
    intro.classList.add('is-ending');
    window.setTimeout(() => intro.remove(), 960);
  }

  skip?.addEventListener('click', finishIntro, { once: true });

  const tileCount = 96;
  const order = Array.from({ length: tileCount }, (_, index) => index);
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [order[index], order[swapIndex]] = [order[swapIndex], order[index]];
  }
  const maxStagger = reducedMotion ? 70 : Math.round((Number(preferences.tileStagger) || 1.5) * 1000 * speedFactor);
  const tileDuration = reducedMotion ? 120 : Math.round((Number(preferences.tileDuration) || 1.2) * 1000 * speedFactor);
  const delays = new Array(tileCount);
  order.forEach((tileIndex, rank) => {
    delays[tileIndex] = Math.round((rank / tileCount) * maxStagger);
  });
  for (let index = 0; index < tileCount; index += 1) {
    const tile = document.createElement('span');
    tile.className = 'mosaic-tile';
    tile.style.setProperty('--tile-delay', `${delays[index]}ms`);
    tile.style.setProperty('--tile-rotate', `${index % 2 === 0 ? 1 : -1}deg`);
    mosaic.appendChild(tile);
  }

  // Full sequence: banner -> navy statement -> white tile reveal -> application.
  // Give the banner time to become fully visible before transitioning away.
  // The normal sequence is intentionally deliberate: long banner reveal,
  // slightly quicker navy transition, readable message, then slower tiles.
  const introFade = Number(preferences.introFade) || 4.2;
  const requestedHold = Number(preferences.introHold) || 5.9;
  const bannerHold = reducedMotion ? 420 : Math.round(Math.max(requestedHold * 1000, introFade * 1000 + 700) * speedFactor);
  const messageHold = reducedMotion ? 520 : Math.round(3600 * speedFactor);
  const mosaicStart = bannerHold + messageHold;
  const finishAt = mosaicStart + maxStagger + tileDuration + 140;

  schedule(() => intro.classList.add('phase-message'), bannerHold);
  schedule(() => intro.classList.add('phase-mosaic'), mosaicStart);
  schedule(finishIntro, finishAt);
})();

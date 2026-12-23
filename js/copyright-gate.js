(() => {
  'use strict';

  const gate = document.getElementById('copyrightGate');
  const gateContent = document.getElementById('copyrightGateContent');
  const appShell = document.getElementById('appShell');
  const continueButton = document.getElementById('continueToBagwis');
  const aboutMount = document.getElementById('copyrightAboutMount');

  // Keep the About-page copy synchronized with the exact notice shown at entry.
  const notice = gateContent?.querySelector('.copyright-notice-body');
  if (notice && aboutMount && !aboutMount.hasChildNodes()) {
    aboutMount.appendChild(notice.cloneNode(true));
  }

  if (!gate || !appShell || !continueButton) return;

  let dismissed = false;
  function dismissCopyrightGate() {
    if (dismissed) return;
    dismissed = true;
    continueButton.disabled = true;
    appShell.classList.remove('is-copyright-locked');
    appShell.removeAttribute('inert');
    appShell.setAttribute('aria-hidden', 'false');
    gate.classList.add('is-closing');

    window.setTimeout(() => {
      gate.hidden = true;
      gate.setAttribute('aria-hidden', 'true');
      // Return keyboard focus to the application after the notice closes.
      document.querySelector('.tool-brand, [data-page="overview"]')?.focus({ preventScroll: true });
    }, 360);
  }

  continueButton.addEventListener('click', dismissCopyrightGate);
  continueButton.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      dismissCopyrightGate();
    }
  });
})();

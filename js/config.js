/*
 * BAGWIS public frontend configuration.
 * CARTO Basemaps keys are sent with browser tile requests and are visible to visitors.
 * Restrict the key to the allowed BAGWIS referrers in the CARTO dashboard.
 * Do not place private server credentials in this file.
 *
 * The value below is a documented placeholder. No real CARTO key is committed to
 * this repository. Replace it with your own CARTO Basemaps key, restricted to the
 * hostnames this copy of BAGWIS is served from, before deploying or testing.
 */
window.BAGWIS_CONFIG = Object.freeze({
  CARTO_BASEMAP_KEY: 'YOUR_CARTO_BASEMAP_KEY'
});

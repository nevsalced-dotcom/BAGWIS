# BAGWIS data-source register

Last reviewed: 23 December 2026

## 1. Connected in the browser

### Open-Meteo Forecast API
- Endpoint: `https://api.open-meteo.com/v1/forecast`
- Authentication: none for eligible free non-commercial usage.
- Usage in BAGWIS: model-derived point weather and hourly precipitation/CAPE context.
- Attribution: Open-Meteo, with link; data licence CC BY 4.0.
- Important: output is numerical weather model data, not a station observation or official warning.
- Terms and documentation: https://open-meteo.com/en/docs

### RainViewer Weather Maps API
- Metadata endpoint: `https://api.rainviewer.com/public/weather-maps.json`
- Authentication: no registration or API key for documented public use.
- Usage in BAGWIS: retrieve the past radar frame list and add a user-enabled composite reflectivity tile overlay.
- Attribution: visible RainViewer credit and link.
- Important: best-effort availability; the provider gives no uptime SLA and says its free use is for personal, educational, and small-scale community projects. Coverage depends on local contributing radars. Tiles do not constitute verified storm-cell detections.
- Terms and documentation: https://www.rainviewer.com/api.html

## 2. Linked as source references, not ingested

### PAGASA tropical cyclone bulletins
- URL: https://bagong.pagasa.dost.gov.ph/tropical-cyclone-bulletin-iframe
- Use: official Philippine cyclone bulletins and warnings for manual reference.
- Status: no automated parsing or storm-position ingestion in this build.

### JMA RSMC Tokyo Typhoon Center
- URL: https://www.jma.go.jp/jma/jma-eng/jma-center/rsmc-hp-pub-eg/RSMC_HP.htm
- Use: western North Pacific and South China Sea tropical cyclone analysis and forecast reference.
- Status: external source link; not automatically normalized into BAGWIS.
- Important: JMA notes that its RSMC information is not itself the official warning for each affected country.

### JMA Himawari real-time imagery
- URL: https://www.data.jma.go.jp/mscweb/data/himawari/sat_img.php
- Use: external official satellite image viewer. Select Southeast Asia 2 for a region that includes the Philippines.
- Status: not embedded or ingested as raw imagery in this build.
- Attribution: JMA, NOAA/NESDIS, CSU/CIRA as required by the applicable JMA product terms. Do not imply endorsement.
- Dataset / cadence information: https://registry.opendata.aws/noaa-himawari/

### NOAA IBTrACS
- URL: https://www.ncei.noaa.gov/products/international-best-track-archive
- Active CSV subset: https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.ACTIVE.list.v04r01.csv
- Use: historical and best-track tropical cyclone analysis.
- Status: linked, not parsed or drawn as current storm positions in this build.
- Important: archive updates are scheduled three times weekly; this is not a real-time warning feed.

## 3. Interpretation rules

- Never describe Open-Meteo model output as a surface observation.
- Never infer that an area is rain-free from a blank RainViewer tile.
- Never convert radar reflectivity (dBZ) to rainfall rate (mm/h) without a documented and appropriate conversion method.
- Do not display automatically detected thunderstorm cells until an explicit detection algorithm has been implemented and validated against suitable source data.
- Do not draw cyclone positions from historical or delayed archive data as though they are live operational positions.
- Preserve provider, product, timestamp, units, spatial resolution where available, and processing method for every derived value.


### CARTO Basemaps
- Service: CARTO raster basemaps (`light_all` / Positron-style light map).
- Authentication: CARTO Basemaps key configured in `js/config.js` and appended as `?key=` to the tile URL. This key is client-visible by design; restrict allowed referrer hosts in CARTO's dashboard. Do not put private server credentials in frontend code.
- Attribution: OpenStreetMap contributors and CARTO attribution are shown in the map.
- Official key and terms: https://carto.com/basemaps/apikey/ and https://carto.com/legal/basemap-terms/


## v0.9.0 user preferences

BAGWIS settings are stored locally in the visitor browser using localStorage. Theme, layout, text, map rendering, animation, and display-unit preferences do not require sending personal settings to data providers.

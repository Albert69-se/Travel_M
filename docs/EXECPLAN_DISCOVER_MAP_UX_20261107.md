# Discover controls and map experience

## Implementation brief
Objective: polish dropdowns and pagination; make Discover's map readable, useful with GPS, satellite imagery, and on phones.
Relevant files: public/catalog/{index.html,catalog.css,catalog-app.mjs}; new map controller and pure clustering helper; Discover iframe permissions; shared location adapter; browser checks.
Current behavior: embedded catalog uses every-place red pins, no GPS, duplicated browse cards beside a narrow map; existing uncommitted pagination/photo work must be preserved.
Target: spacious custom select arrows, accessible styled page navigation, full-width map with category markers and zoomable clusters, compact selection preview, satellite toggle, fit-results and explicit location controls, mobile map workspace with reachable exit and details.
Constraints: retain catalog/account/itinerary architecture and existing work; no new dependencies, secrets or production configuration changes.

## Steps and success criteria
- [x] Inspect current implementation and existing edits.
- [x] Polish controls and replace map rendering with a separately owned controller.
- [x] Integrate map-only workspace, compact place preview, live GPS with accuracy and cleanup, satellite and fit controls.
- [x] Validate clustering/location logic, full tests, lint/build, desktop and phone browser flows; review diff.

## Validation and risks
Use deterministic mocked map/geolocation browser checks plus actual Google Maps rendering if available. Test empty filters, clustered zoom, selection, preview/details return, permission failures, location stop/recenter, satellite, pagination, responsive containment and preserved saves. Physical GPS accuracy and external imagery depend on device/provider and must be reported honestly.

## Progress
- Inspected Discover iframe and catalog. Existing photo/pagination edits and manifest remain in place.
- Implemented select arrow insets, rounded pagination with a phone-sized page window, full-width map workspace, category markers/names, collision-aware clustering and co-located place selection. Satellite imagery is the default; map style remains selectable.
- Reused the existing location adapter through a shared public module; enabled same-origin iframe geolocation. GPS has a blue dot, accuracy circle, coarse-fix warning, retry/recenter/stop, and cleanup. Updates do not repeatedly recenter the camera.
- Real Google Maps browser checks passed at 1440, 768, 390 and 320 px: groups zoom, previews/details/back, satellite, mobile filters/empty results, pagination containment, simulated accurate/coarse GPS and permission denial. Blocked-script failure preserves browsing; retry recovers the real map. No browser page errors.
- Existing responsive browser checks passed at 1440, 768 and 390 px, including signed-in save synchronization.
- Validation: 81 unit tests, 8 production static-server tests, production build, and git diff whitespace checks passed. Lint has zero errors and the same five pre-existing warnings.
- Reviewed final changes; no new dependencies or production configuration changes. Changes remain local and uncommitted. Physical device GPS accuracy was not tested; browser GPS was simulated.

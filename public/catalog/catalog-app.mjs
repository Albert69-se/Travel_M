import { filtersFromSearch } from './catalog-navigation.mjs';
import { observePhotos } from './catalog-photos.mjs';
import { paginate, pageNumbers, photosFirst } from './catalog-pagination.mjs';
import { createCatalogMap } from './catalog-map.mjs';
import { categoryStyle } from './catalog-map-model.mjs';
import { watchLocation } from './catalog-location.mjs';
import {
  validateCatalog, searchCatalog, toggleSave, isSaved,
  currentUser, ownedTrips, addToItinerary, mergeKnownPlace
} from './catalog-core.mjs';

const $ = id => document.getElementById(id);
const state = { places: [], ...filtersFromSearch(location.search),
  page: 1, pageSize: 24, photos: {}, selectedId: null, previewId: null, view: 'list', map: null, mapReady: false, mapKey: '', mapType: 'hybrid' };
let mapController, mapSignature = '', stopWatch, userPoint, centerNextFix = false;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, x =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x])
);
const byId = id => state.places.find(p => p.id === id) || null;
const osmUrl = p => {
  const m = p.id.match(/^osm-([nwr])(\d+)$/);
  const kind = ({ n: 'node', w: 'way', r: 'relation' })[m?.[1]];
  return kind ? `https://www.openstreetmap.org/${kind}/${m[2]}` : 'https://www.openstreetmap.org';
};
const googleMapsUrl = p => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.latitude + ',' + p.longitude)}`;
function toast(message) {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(toast.timeout);
  toast.timeout = setTimeout(() => { $('notice').hidden = true; }, 4000);
}
function matches() {
  return photosFirst(searchCatalog(state.places, state), state.photos);
}
function renderResults() {
  const filtered = matches();
  $('clear-filters').hidden = !state.query && state.province === 'All' && state.category === 'All';
  const result = paginate(filtered, state.page, state.pageSize);
  state.page = result.page;
  $('status').textContent = state.view === 'map' ? `${filtered.length} places on the map · zoom in to explore` : filtered.length ? `Showing ${result.start + 1}–${result.end} of ${filtered.length} places` : 'No matching places';
  if (state.selectedId && !filtered.some(p => p.id === state.selectedId)) {
    if (state.view === 'map') { state.selectedId = null; $('details').innerHTML = ''; syncLayout(); }
    else closeDetails();
  }
  if (state.previewId && !filtered.some(p => p.id === state.previewId)) clearMapPreview();
  $('result-count').textContent = `${filtered.length} matching attractions`;
  $('category-hint').textContent = state.province === 'All' ? 'Chiang Mai & Chiang Rai' : state.province.replace(' Province', '');
  const visible = result.items;
  $('items').innerHTML = visible.map(p => {
    const icon = p.category === 'Nature' ? '♧' : p.category === 'Food' ? '♨' : '⌂';
    const ptag = p.category === 'Nature' ? 'nature' : p.category === 'Food' ? 'food' : '';
    return `<article class="place-row ${p.id === state.selectedId ? 'selected' : ''}" data-id="${p.id}">
      <div class="place-symbol place-photo ${ptag}" data-photo="${p.id}"><span class="photo-placeholder"><span aria-hidden="true">${icon}</span><small>Photo unavailable</small></span></div>
      <div class="place-body">
        <button class="place-title" type="button" data-select="${p.id}" aria-pressed="${p.id === state.selectedId}">${escapeHTML(p.name)}</button>
        <div class="place-meta">${escapeHTML(p.administrativeArea.replace(' Province', ''))} · ${escapeHTML(p.category)}</div>
        <div class="place-subtitle">Explore this place <span aria-hidden="true">↗</span></div>
      </div>
      <button class="save-mini ${isSaved(localStorage, p.id) ? 'saved' : ''}"
        type="button" data-save="${p.id}" aria-label="${isSaved(localStorage, p.id) ? 'Remove' : 'Save'} ${escapeHTML(p.name)}"
        aria-pressed="${isSaved(localStorage, p.id)}" title="${isSaved(localStorage, p.id) ? 'Remove from saved places' : 'Save place'}">☆</button>
    </article>`;
  }).join('');
  observePhotos(document, state.places);
  $('empty').hidden = filtered.length !== 0;
  const pagination = $('pagination');
  pagination.hidden = result.pages <= 1;
  pagination.innerHTML = result.pages <= 1 ? '' : `<span class="pagination-summary">Page ${result.page} of ${result.pages}</span><div class="pagination-controls"><button class="page-direction" type="button" data-page="${result.page - 1}" aria-label="Previous page" ${result.page === 1 ? 'disabled' : ''}><span aria-hidden="true">←</span><span class="page-direction-label">Previous</span></button><div class="page-numbers">${pageNumbers(result.page, result.pages, matchMedia('(max-width:720px)').matches ? 1 : 2).map(page => page === null ? '<span class="page-gap" aria-hidden="true">…</span>' : `<button type="button" data-page="${page}" aria-label="Page ${page}" ${page === result.page ? 'aria-current="page"' : ''}>${page}</button>`).join('')}</div><button class="page-direction" type="button" data-page="${result.page + 1}" aria-label="Next page" ${result.page === result.pages ? 'disabled' : ''}><span class="page-direction-label">Next</span><span aria-hidden="true">→</span></button></div>`;
  if (state.mapReady) renderMapMarkers(filtered);
}
function syncLayout() {
  const open = Boolean(state.selectedId) || state.view === 'map';
  document.querySelector('.detail-column').hidden = !open;
  document.querySelector('.content-layout').classList.toggle('has-detail', open);
  document.querySelector('.content-layout').classList.toggle('mobile-detail', open);
  document.documentElement.classList.toggle('map-view', state.view === 'map');
  document.documentElement.classList.toggle('map-detail', state.view === 'map' && Boolean(state.selectedId));
  $('details').hidden = !state.selectedId;
  $('map-preview').hidden = Boolean(state.selectedId) || !state.previewId;
  $('back-results').textContent = state.view === 'map' && state.selectedId ? '← Back to map' : '← Back to browsing';
  const panel = open && matchMedia('(max-width:720px)').matches;
  document.documentElement.classList.toggle('panel-open', panel);
  if (window.parent !== window) parent.postMessage({ type: 'travelm:catalog-panel', open: panel }, location.origin);
  requestAnimationFrame(() => mapController?.resize());
}
function closeDetails() {
  const previous = state.selectedId;
  state.selectedId = null;
  setView('list');
  const url = new URL(location.href);
  url.searchParams.delete('place');
  history.replaceState(null, '', url);
  $('details').innerHTML = '';
  syncLayout();
  document.querySelectorAll('.place-row.selected').forEach(el => el.classList.remove('selected'));
  document.querySelectorAll('[data-select]').forEach(el => el.setAttribute('aria-pressed', 'false'));
  if (previous) document.querySelector(`[data-select="${previous}"]`)?.focus({ preventScroll: true });
}
function selectPlace(id) {
  const p = byId(id);
  if (!p) return;
  state.selectedId = id;
  document.documentElement.classList.remove('map-filters-open');
  $('map-filters').setAttribute('aria-expanded', 'false');
  syncLayout();
  const q = new URL(window.location.href);
  q.searchParams.set('place', id);
  history.replaceState(null, '', q);
  const trips = ownedTrips(localStorage);
  $('details').innerHTML = `
    <p class="detail-category">${escapeHTML(p.category)} · ${escapeHTML(p.administrativeArea.replace(' Province', ''))}</p>
    <h2 class="detail-title" tabindex="-1">${escapeHTML(p.name)}</h2>
    <p class="detail-province">${escapeHTML(p.locality || p.administrativeArea)} · Thailand</p>
    <div class="place-photo photo-hero" data-photo="${p.id}"><span>Photo unavailable — no matched licensed image yet.</span></div>
    <div class="coordinates"><strong>Location</strong><br>${p.latitude.toFixed(6)}° N, ${p.longitude.toFixed(6)}° E
    <br><a target="_blank" rel="noopener noreferrer" href="${googleMapsUrl(p)}">View exact pin in Google Maps ↗</a></div>
    <p class="detail-heading">About this place</p>
    <p class="detail-copy">${escapeHTML(p.description)}</p>
    <div class="fact-grid">
      <div class="fact"><span>Opening hours</span><b>Not verified</b></div>
      <div class="fact"><span>Entrance fee</span><b>Unknown</b></div>
      <div class="fact"><span>Information status</span><b>Imported / unverified</b></div>
      <div class="fact"><span>OSM extract date</span><b>${escapeHTML(p.lastCheckedAt)}</b></div>
    </div>
    <div class="detail-actions">
      <button class="btn primary" type="button" id="save-detail">${isSaved(localStorage, p.id) ? '★ Saved — remove' : '☆ Save place'}</button>
      <a class="btn" id="full-details" href="/discover/${encodeURIComponent(p.id)}">TravelM place details</a>
      <button class="btn" type="button" id="add-trip">Add to trip</button>
    </div>
    <div id="trip-form" hidden></div>
    <p class="source"><strong>Source:</strong> <a href="${osmUrl(p)}" target="_blank" rel="noopener noreferrer">${escapeHTML(p.sourceReference)} ↗</a><br>
    <strong>Last source extract:</strong> ${escapeHTML(p.lastCheckedAt)}. This is not a site visit or a live verification.<br>
    <strong>Note:</strong> Check official operators for current hours, fees and accessibility before travelling.</p>`;
  $('save-detail').addEventListener('click', () => {
    try {
      const result = toggleSave(localStorage, p);
      toast(result.ok ? (result.saved ? 'Saved to your TravelM account.' : 'Removed from saved places.') : result.message);
      renderResults(); selectPlace(p.id);
    } catch { toast('Could not save. Check browser storage settings.'); }
  });
  $('full-details').addEventListener('click', () => {
    try { mergeKnownPlace(localStorage, p); }
    catch { toast('Browser storage is unavailable. The destination may not load in legacy TravelM.'); }
  });
  $('add-trip').addEventListener('click', () => {
    const form = $('trip-form');
    if (!form.hidden) { form.hidden = true; return; }
    form.hidden = false;
    if (!currentUser(localStorage)) {
      form.innerHTML = '<div class="itinerary-form"><p>Sign in to your TravelM account first, then return to add this place to a trip.</p><a class="btn" href="/signin">Sign in</a></div>';
      return;
    }
    if (!trips.length) {
      form.innerHTML = '<div class="itinerary-form"><p>Create a trip in TravelM, then add this place to a travel day.</p><a class="btn" href="/trips">Create trip</a></div>';
      return;
    }
    form.innerHTML = `<form class="itinerary-form" id="itinerary-form">
      <label for="trip-choice">Choose trip</label>
      <select id="trip-choice" required>${trips.map(t => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.name)} · ${escapeHTML(t.startDate)} to ${escapeHTML(t.endDate)}</option>`).join('')}</select>
      <label for="trip-date">Day in itinerary</label>
      <input id="trip-date" type="date" required>
      <button type="submit" class="btn primary">Add to itinerary</button>
    </form>`;
    const choice = $('trip-choice'), dateInput = $('trip-date');
    const updateRange = () => {
      const trip = trips.find(t => t.id === choice.value);
      if (trip) { dateInput.min = trip.startDate; dateInput.max = trip.endDate; dateInput.value = trip.startDate; }
    };
    choice.addEventListener('change', updateRange);
    updateRange();
    $('itinerary-form').addEventListener('submit', event => {
      event.preventDefault();
      try {
        const result = addToItinerary(localStorage, { place: p, tripId: choice.value, date: dateInput.value });
        toast(result.ok ? 'Added to your trip itinerary.' : result.message);
        if (result.ok) form.hidden = true;
      } catch { toast('Could not save itinerary. Check browser storage settings.'); }
    });
  });
  renderResults();
  $('map-wrapper').hidden = false;
  showGoogleMap(p);
  $('details').querySelector('h2')?.focus({ preventScroll: true });
  if (matchMedia('(max-width:720px)').matches) window.scrollTo(0, 0);
}
let mapsPromise;
function mapFailure(message) {
  stopLocation();
  mapController?.destroy(); mapController = null;
  state.map = null; state.mapReady = false; mapSignature = '';
  $('map-error-copy').textContent = message;
  $('map-error').hidden = false;
  $('map-caption').textContent = 'Google Maps is unavailable. You can still browse places and open their Google Maps links.';
}
function loadGoogleMaps() {
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (!state.mapKey) return Promise.reject(Error('Google Maps is not configured for this website.'));
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = message => { clearTimeout(timer); script.remove(); reject(Error(message)); };
    const timer = setTimeout(() => fail('Google Maps timed out. Check your connection and try again.'), 12000);
    window.__catalogMapsReady = () => { clearTimeout(timer); resolve(window.google.maps); };
    window.gm_authFailure = () => {
      const message = 'Google Maps rejected this key or website. Open the place in Google Maps instead.';
      fail(message); mapFailure(message);
    };
    script.onerror = () => fail('Google Maps could not load. Check your connection and try again.');
    const url = new URL('https://maps.googleapis.com/maps/api/js');
    url.searchParams.set('key', state.mapKey);
    url.searchParams.set('loading', 'async');
    url.searchParams.set('callback', '__catalogMapsReady');
    script.src = url.toString(); script.async = true; document.head.append(script);
  }).catch(error => { mapsPromise = null; throw error; });
  return mapsPromise;
}
function renderMapMarkers(places, fit = false) {
  if (!state.mapReady || !mapController) return;
  const signature = places.map(p => p.id).join(',');
  if (signature === mapSignature && !fit) return;
  const changed = signature !== mapSignature;
  mapSignature = signature;
  mapController.update(places, { fit: fit || changed });
}
function clearMapPreview() {
  state.previewId = null;
  $('map-preview').hidden = true;
  mapController?.select(null);
}
function showMapPreview(place) {
  if (!place) return;
  state.previewId = place.id;
  state.selectedId = null;
  const url = new URL(location.href); url.searchParams.delete('place'); history.replaceState(null, '', url);
  syncLayout();
  const style = categoryStyle(place.category);
  $('map-preview').innerHTML = `<button class="preview-close" type="button" aria-label="Close place preview">×</button>
    <p class="preview-category" style="--marker-color:${style.color}">${style.icon} ${escapeHTML(style.label)}</p>
    <h2>${escapeHTML(place.name)}</h2><p>${escapeHTML(place.administrativeArea.replace(' Province', ''))}</p>
    <div class="preview-actions"><button class="btn primary" type="button" data-map-details="${place.id}">View place →</button><a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.latitude + ',' + place.longitude)}">Directions ↗</a></div>`;
  $('map-preview').hidden = false;
  mapController?.select(place.id);
}
function showMapGroup(places) {
  state.previewId = places[0].id;
  $('map-preview').innerHTML = '<button class="preview-close" type="button" aria-label="Close place preview">×</button><h2>Places at this spot</h2><div class="map-group-list">' +
    places.map(p => `<button class="btn" type="button" data-map-preview="${p.id}">${escapeHTML(p.name)} · ${escapeHTML(p.category)}</button>`).join('') + '</div>';
  $('map-preview').hidden = false;
}
function stopLocation() {
  stopWatch?.(); stopWatch = null; userPoint = null; centerNextFix = false;
  mapController?.clearLocation();
  $('locate-map').textContent = '⌖ My location';
  $('locate-map').disabled = false;
  $('stop-location').hidden = true;
  $('location-status').hidden = true;
}
function locate() {
  if (!mapController || !state.mapReady) {
    $('location-status').hidden = false;
    $('location-status').textContent = 'Wait for the map to load, then try your location again.';
    return;
  }
  if (userPoint) { mapController.showLocation(userPoint, true); return; }
  stopWatch?.();
  centerNextFix = true;
  $('locate-map').disabled = true;
  $('locate-map').textContent = 'Locating…';
  $('stop-location').hidden = false;
  $('location-status').hidden = false;
  $('location-status').textContent = 'Allow location access in your browser. Waiting for a fresh position…';
  stopWatch = watchLocation(navigator.geolocation, window.isSecureContext, point => {
    userPoint = point;
    mapController?.showLocation(point, centerNextFix);
    centerNextFix = false;
    $('locate-map').disabled = false;
    $('locate-map').textContent = '⌖ Recenter';
    $('location-status').textContent = `Live location · ±${Math.round(point.accuracy)} m${point.accuracy > 500 ? ' · approximate; device location may be imprecise' : ''}. Position is not saved.`;
  }, (error, recovering = false) => {
    userPoint = null;
    mapController?.clearLocation();
    $('locate-map').disabled = false;
    $('locate-map').textContent = '⌖ Retry location';
    $('stop-location').hidden = !recovering;
    $('location-status').textContent = error.message + (recovering ? ' Waiting for a new fix.' : '');
    // Recovery updates the dot without pulling the camera away from a manual pan.
  });
}
async function showGoogleMap(place = null) {
  $('map-wrapper').hidden = false;
  $('map-error').hidden = true;
  $('map-caption').textContent = 'Loading Google Maps…';
  try {
    const maps = await loadGoogleMaps();
    if (!state.selectedId && state.view !== 'map') return;
    if (!mapController) {
      mapController = createCatalogMap(maps, $('map'), {
        onSelect: place => state.view === 'map' ? showMapPreview(place) : selectPlace(place.id), onGroup: showMapGroup,
        onCount: ({ total, visible }) => {
          $('map-caption').textContent = total ? `${visible} of ${total} places in view · select a group to zoom in, or a place to preview.` : 'No places match your filters. Change or clear the filters to explore.';
        },
      });
      state.map = mapController.map;
      mapController.setType(state.mapType);
    }
    state.mapReady = true;
    renderMapMarkers(matches());
    mapController.resize();
    // A later user action wins over a stale map-loading request.
    const current = byId(state.selectedId);
    if (place && current?.id === place.id) mapController.focus(current);
  } catch (error) { mapFailure(error.message); }
}
function showMap() {
  state.view = 'map';
  state.selectedId = null;
  clearMapPreview();
  $('map-mode').classList.add('active'); $('map-mode').setAttribute('aria-pressed', 'true');
  $('list-mode').classList.remove('active'); $('list-mode').setAttribute('aria-pressed', 'false');
  syncLayout();
  renderResults();
  showGoogleMap();
}
function setView(view) {
  if (view === 'map') { showMap(); return; }
  state.view = 'list';
  stopLocation();
  clearMapPreview();
  document.documentElement.classList.remove('map-filters-open');
  $('map-filters').setAttribute('aria-expanded', 'false');
  syncLayout();
  $('map-wrapper').hidden = !state.selectedId;
  $('list-mode').classList.add('active'); $('list-mode').setAttribute('aria-pressed', 'true');
  $('map-mode').classList.remove('active'); $('map-mode').setAttribute('aria-pressed', 'false');
  renderResults();
}
function backFromPanel() {
  if (state.view === 'map' && state.selectedId) {
    const place = byId(state.selectedId);
    state.selectedId = null;
    const url = new URL(location.href); url.searchParams.delete('place'); history.replaceState(null, '', url);
    syncLayout();
    if (place) showMapPreview(place);
    requestAnimationFrame(() => mapController?.resize());
  } else closeDetails();
}
window.addEventListener('pagehide', () => { stopLocation(); mapController?.destroy(); mapController = null; state.mapReady = false; });
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== parent) return;
  if (event.data?.type === 'travelm:fr-debug') {
    document.documentElement.classList.toggle('fr-debug', event.data.enabled === true);
    return;
  }
  if (event.data?.type !== 'travelm:map-config') return;
  state.mapKey = typeof event.data.key === 'string' ? event.data.key : '';
  if (state.selectedId || state.view === 'map') showGoogleMap(byId(state.selectedId));
});
matchMedia('(max-width:720px)').addEventListener('change', () => { syncLayout(); renderResults(); });
function bindEvents() {
  $('query').value = state.query;
  $('province').value = state.province;
  $('category').value = state.category;
  for (const [id, type] of [['roadmap-type', 'roadmap'], ['satellite-type', 'hybrid']]) {
    $(id).addEventListener('click', () => {
      state.mapType = type;
      mapController?.setType(type);
      $('roadmap-type').setAttribute('aria-pressed', String(type === 'roadmap'));
      $('satellite-type').setAttribute('aria-pressed', String(type === 'hybrid'));
    });
  }
  $('back-results').addEventListener('click', backFromPanel);
  $('browse-fallback').addEventListener('click', closeDetails);
  $('retry-map').addEventListener('click', () => showGoogleMap(byId(state.selectedId)));
  $('fit-map').addEventListener('click', () => mapController?.fit());
  $('locate-map').addEventListener('click', locate);
  $('stop-location').addEventListener('click', stopLocation);
  $('map-filters').addEventListener('click', () => {
    const open = document.documentElement.classList.toggle('map-filters-open');
    $('map-filters').setAttribute('aria-expanded', String(open));
    if (open) $('query').focus();
  });
  $('map-preview').addEventListener('click', event => {
    if (event.target.closest('.preview-close')) { clearMapPreview(); return; }
    const detail = event.target.closest('[data-map-details]');
    if (detail) selectPlace(detail.dataset.mapDetails);
    const preview = event.target.closest('[data-map-preview]');
    if (preview) {
      if (state.view === 'map') showMapPreview(byId(preview.dataset.mapPreview));
      else selectPlace(preview.dataset.mapPreview);
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (document.documentElement.classList.contains('map-filters-open')) {
      document.documentElement.classList.remove('map-filters-open');
      $('map-filters').setAttribute('aria-expanded', 'false'); $('map-filters').focus();
    } else if (state.previewId && !state.selectedId) clearMapPreview();
    else backFromPanel();
  });
  $('clear-filters').addEventListener('click', () => {
    state.query = ''; state.province = 'All'; state.category = 'All'; state.page = 1;
    $('query').value = ''; $('province').value = 'All'; $('category').value = 'All';
    renderResults(); $('query').focus();
  });
  $('query').addEventListener('input', event => { state.query = event.target.value; state.page = 1; renderResults(); });
  for (const id of ['province', 'category']) {
    $(id).addEventListener('change', event => {
      state[id] = event.target.value; state.page = 1; renderResults();
    });
  }
  $('result-limit').addEventListener('change', event => { state.pageSize = Number(event.target.value); state.page = 1; renderResults(); });
  for (const layout of ['grid', 'list']) $(layout + '-layout').addEventListener('click', () => {
    $('items').classList.toggle('list-layout', layout === 'list');
    for (const option of ['grid', 'list']) $(option + '-layout').setAttribute('aria-pressed', String(option === layout));
  });
  $('pagination').addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button || button.disabled) return;
    state.page = Number(button.dataset.page);
    renderResults();
    const listing = document.querySelector('.listing');
    if (window.frameElement) {
      const top = parent.scrollY + window.frameElement.getBoundingClientRect().top + listing.getBoundingClientRect().top - 20;
      parent.scrollTo({ top, behavior: 'smooth' });
    } else listing.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('result-count').focus({ preventScroll: true });
  });
  $('list-mode').addEventListener('click', () => setView('list'));
  $('map-mode').addEventListener('click', () => setView('map'));
  $('items').addEventListener('click', event => {
    const savedButton = event.target.closest('[data-save]');
    if (savedButton) {
      const place = byId(savedButton.dataset.save);
      if (!place) return;
      try {
        const result = toggleSave(localStorage, place);
        toast(result.ok ? (result.saved ? 'Place saved.' : 'Place removed.') : result.message);
        renderResults();
        if (state.selectedId === place.id) selectPlace(place.id);
      } catch { toast('Browser storage unavailable.'); }
      return;
    }
    const choice = event.target.closest('[data-select]');
    if (choice) selectPlace(choice.dataset.select);
  });
  window.addEventListener('storage', () => { if (state.places.length) { renderResults(); if (state.selectedId) selectPlace(state.selectedId); } });
}
async function start() {
  bindEvents();
  try {
    const files = await Promise.all(['/data/chiang-mai-curated.json', '/data/chiang-rai-curated.json'].map(async url => {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (!resp.ok) throw Error(`Catalog HTTP ${resp.status}`);
      return resp.json();
    }));
    state.places = validateCatalog(files);
    state.photos = await fetch('/data/catalog-photos.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    $('status').textContent = '200 sourced attractions · 100 Chiang Mai · 100 Chiang Rai · source extract 16 Oct 2026';
    renderResults();
    const direct = new URLSearchParams(location.search).get('place');
    if (byId(direct)) selectPlace(direct);
  } catch (e) {
    $('status').textContent = 'Catalog unavailable: ' + e.message + '. Your existing TravelM data was not changed.';
    $('items').textContent = '';
  }
}
start();

// Fit the catalog to the app's scrolling surface; never create a second page scroll.
if (window.parent !== window) {
  let resizeTimer;
  const reportSize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!document.documentElement.classList.contains('panel-open')) parent.postMessage({ type: 'travelm:catalog-height', height: Math.ceil(document.body.getBoundingClientRect().height) }, location.origin);
    }, 100);
  };
  new ResizeObserver(reportSize).observe(document.body);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link && !link.target && new URL(link.href).origin === location.origin) link.target = '_top';
  });
  reportSize();
}

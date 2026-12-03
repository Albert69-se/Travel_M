import { groupMapPlaces, categoryStyle } from './catalog-map-model.mjs';

/** Owns map overlays and GPS. Catalog rendering never resets the user's camera. */
export function createCatalogMap(maps, host, { onSelect, onGroup, onCount }) {
  const map = new maps.Map(host, {
    center: { lat: 19.4, lng: 99.4 }, zoom: 8, mapTypeId: 'hybrid',
    mapTypeControl: false, streetViewControl: false, fullscreenControl: false,
    zoomControl: true, cameraControl: false,
    gestureHandling: matchMedia('(max-width:720px)').matches ? 'greedy' : 'cooperative', clickableIcons: false,
    zoomControlOptions: { position: maps.ControlPosition.RIGHT_CENTER },
    styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }],
  });
  let places = [], selectedId = null, locationMarker, accuracyCircle;
  const overlay = new maps.OverlayView();
  const layer = document.createElement('div');
  layer.className = 'catalog-marker-layer';
  const stopEvents = event => event.stopPropagation();
  layer.addEventListener('pointerdown', stopEvents);
  layer.addEventListener('dblclick', stopEvents);
  overlay.onAdd = () => overlay.getPanes().overlayMouseTarget.append(layer);
  overlay.onRemove = () => layer.remove();
  let signature = '';
  overlay.draw = () => {
    const projection = overlay.getProjection();
    if (!projection) return;
    const zoom = map.getZoom() || 8;
    const bounds = map.getBounds();
    const groups = groupMapPlaces(places, zoom).filter(group => !bounds || bounds.contains({ lat: group.latitude, lng: group.longitude }));
    const nextSignature = JSON.stringify([Math.floor(zoom), groups.map(g => g.places.map(p => p.id))]);
    if (signature !== nextSignature) {
      signature = nextSignature;
      layer.replaceChildren();
      groups.forEach(group => {
        const p = group.places[0], clustered = group.places.length > 1;
        const style = categoryStyle(p.category);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `catalog-marker${clustered ? ' is-cluster' : ''}${group.places.some(p => p.id === selectedId) ? ' is-selected' : ''}`;
        button.style.setProperty('--marker-color', style.color);
        button.setAttribute('aria-label', clustered ? `${group.places.length} places. Zoom in to explore` : `${p.name} · ${style.label}`);
        button.title = clustered ? `${group.places.length} places — zoom in` : `${p.name} · ${style.label}`;
        const symbol = document.createElement('span');
        symbol.className = 'marker-symbol';
        symbol.textContent = clustered ? group.places.length : style.icon;
        symbol.setAttribute('aria-hidden', 'true');
        button.append(symbol);
        if (!clustered && zoom >= 12) {
          const label = document.createElement('span');
          label.className = 'marker-name'; label.textContent = p.name;
          button.append(label);
        }
        button.addEventListener('click', event => {
          event.stopPropagation();
          if (!clustered) { onSelect(p); return; }
          if (zoom >= 19) { onGroup(group.places); return; }
          host.tabIndex = 0; host.focus({ preventScroll: true });
          map.setCenter({ lat: group.latitude, lng: group.longitude });
          map.setZoom(Math.min(19, zoom + 2));
        });
        layer.append(button);
      });
    }
    groups.forEach((group, i) => {
      const point = projection.fromLatLngToDivPixel(new maps.LatLng(group.latitude, group.longitude));
      const button = layer.children[i];
      button.classList.toggle('is-selected', group.places.some(p => p.id === selectedId));
      button.setAttribute('aria-pressed', String(group.places.some(p => p.id === selectedId)));
      button.style.left = `${point.x}px`; button.style.top = `${point.y}px`;
    });
  };
  overlay.setMap(map);
  const countVisible = () => {
    const bounds = map.getBounds();
    onCount({ total: places.length, visible: bounds ? places.filter(p => bounds.contains({ lat: p.latitude, lng: p.longitude })).length : places.length });
  };
  const idle = map.addListener('idle', countVisible);
  const fit = () => {
    if (!places.length) return;
    const bounds = new maps.LatLngBounds();
    places.forEach(p => bounds.extend({ lat: p.latitude, lng: p.longitude }));
    map.fitBounds(bounds, 64);
    if (places.length === 1) map.setZoom(14);
  };
  return {
    map,
    update(next, { fit: shouldFit = false } = {}) {
      places = next; signature = ''; overlay.draw(); countVisible();
      if (shouldFit) fit();
    },
    select(id) { selectedId = id; overlay.draw(); },
    focus(place) {
      selectedId = place.id; signature = '';
      map.setCenter({ lat: place.latitude, lng: place.longitude }); map.setZoom(15);
    },
    fit,
    resize() { map.setOptions({ gestureHandling: matchMedia('(max-width:720px)').matches ? 'greedy' : 'cooperative' }); maps.event.trigger(map, 'resize'); countVisible(); },
    setType(type) { map.setMapTypeId(type); },
    showLocation(point, center = true) {
      const position = { lat: point.latitude, lng: point.longitude };
      if (!locationMarker) {
        locationMarker = new maps.Marker({ map, position, title: 'Your location', zIndex: 10000,
          icon: { path: maps.SymbolPath.CIRCLE, scale: 8, fillColor: '#2563eb', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } });
        accuracyCircle = new maps.Circle({ map, center: position, radius: point.accuracy,
          strokeColor: '#2563eb', strokeWeight: 1, fillColor: '#2563eb', fillOpacity: 0.12, clickable: false });
      } else {
        locationMarker.setMap(map); locationMarker.setPosition(position);
        accuracyCircle.setMap(map); accuracyCircle.setCenter(position); accuracyCircle.setRadius(point.accuracy);
      }
      if (center) {
        map.setCenter(position);
        // A coarse laptop/network fix must not masquerade as street-level GPS.
        map.setZoom(point.accuracy > 5000 ? 10 : point.accuracy > 500 ? 13 : 16);
      }
    },
    clearLocation() { locationMarker?.setMap(null); accuracyCircle?.setMap(null); },
    destroy() {
      idle.remove(); overlay.setMap(null);
      locationMarker?.setMap(null); accuracyCircle?.setMap(null);
      maps.event.clearInstanceListeners(map);
    },
  };
}

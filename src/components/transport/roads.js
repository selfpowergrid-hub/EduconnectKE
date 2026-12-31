// The road map itself: MapLibre, with the free maps of OpenFreeMap (no key, no account, no promise
// that it is always there). Only useRoads and PlaceWindow load this, when a map is opened.
import { Map, Marker, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(workerUrl);
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export function roadsIn(container, view, onDrawn) {
  // interactive: false, as the drawing on top moves it. attributionControl: the drawing names its makers.
  const map = new Map({ container, style: STYLE, ...view, interactive: false, attributionControl: false, fadeDuration: 0 });
  map.once('load', onDrawn);
  return complete(map);
}

// The style asks for a few little pictures that it does not have: nothing is drawn for them.
function complete(map) {
  map.setMissingStyleImageResolver((id) => { if (!map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) }); });
  return map;
}

// A map to move about, to choose a place on.
//   start   { latitude, longitude, zoom }, the middle to begin with
//   others  [{ name, latitude, longitude, isSchool }]: small signs
//   onMoved gets the new middle, as start
export function pickerIn(container, start, others, { onDrawn, onFailed, onMoved }) {
  const map = new Map({
    container, style: STYLE, center: [Number(start.longitude), Number(start.latitude)], zoom: start.zoom, minZoom: 5, maxZoom: 19,
    attributionControl: false, fadeDuration: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    locale: { 'Map.Title': 'Map. The arrow keys move it, plus and minus go closer and away.' },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  let isDrawn = false;
  map.once('load', () => { isDrawn = true; onDrawn(); });
  map.on('error', () => { if (!isDrawn) onFailed(); });
  map.on('moveend', () => { const { lat, lng } = map.getCenter(); onMoved({ latitude: lat, longitude: lng, zoom: map.getZoom() }); });
  map.on('click', ({ lngLat }) => map.easeTo({ center: lngLat }));
  others.forEach((one) => {
    const sign = document.createElement('span');
    sign.className = `tr-sign${one.isSchool ? ' is-school' : ''}`;
    sign.textContent = one.name;
    new Marker({ element: sign, anchor: 'left', offset: [-6, 0] }).setLngLat([Number(one.longitude), Number(one.latitude)]).addTo(map);
  });
  return complete(map);
}

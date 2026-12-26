const colors = { fish: '#087369', shrimp: '#af5928', crab: '#72529d' };

function loadMaps(key, onAuthFailure) {
  return new Promise((resolve, reject) => {
    const url = new URL('https://maps.googleapis.com/maps/api/js');
    url.search = new URLSearchParams({
      key, v: 'weekly', language: 'vi', loading: 'async', callback: 'atlasGoogleMapsReady',
    });
    const script = document.createElement('script');
    script.src = url.href;
    script.async = true;
    const timeout = setTimeout(() => reject(new Error('Google Maps timeout')), 15000);
    window.atlasGoogleMapsReady = () => {
      clearTimeout(timeout);
      resolve(window.google.maps);
      delete window.atlasGoogleMapsReady;
    };
    window.gm_authFailure = () => {
      clearTimeout(timeout);
      onAuthFailure();
      reject(new Error('Google Maps authentication failed'));
    };
    script.onerror = () => {
      clearTimeout(timeout);
      reject(new Error('Google Maps could not be loaded'));
    };
    document.head.append(script);
  });
}

export function addGoogleBasemaps({ canvas, target, picker, status, onRecord }) {
  const key = document.querySelector('meta[name="atlas-google-maps-key"]')?.content.trim();
  if (!key) return null;
  const panel = canvas.parentElement;
  const naturalControls = panel.querySelectorAll('.map-zoom, .map-credit');
  picker.parentElement.hidden = false;
  let records = [];
  let selected;
  let map;
  let maps;
  let library;
  let change = 0;
  let failed = false;

  function showGoogle(enabled) {
    canvas.hidden = enabled;
    target.hidden = !enabled;
    naturalControls.forEach(element => { element.hidden = enabled; });
    panel.classList.toggle('google-active', enabled);
  }

  function failure() {
    ++change;
    failed = true;
    picker.value = 'natural';
    showGoogle(false);
    status.hidden = false;
    status.textContent = 'Không tải được nền Google. Đang hiển thị nền Natural Earth.';
  }

  function drawRecords() {
    if (!map) return;
    map.data.forEach(feature => map.data.remove(feature));
    const features = records.map(({ record, species }) => new maps.Data.Feature({
      id: String(record.id),
      geometry: new maps.Data.Point({ lat: record.lat, lng: record.lon }),
      properties: { category: species.group },
    }));
    for (const feature of features) map.data.add(feature);
  }

  function drawStyle() {
    map?.data.setStyle(feature => {
      const active = feature.getId() === selected;
      return { zIndex: active ? 2 : 1, icon: {
        path: maps.SymbolPath.CIRCLE, scale: active ? 7 : 4,
        fillColor: colors[feature.getProperty('category')], fillOpacity: 1,
        strokeColor: '#fff', strokeWeight: active ? 2 : 1,
      } };
    });
  }

  picker.addEventListener('change', async () => {
    const version = ++change;
    const type = picker.value;
    if (type === 'natural') {
      showGoogle(false);
      if (!failed) status.hidden = true;
      return;
    }
    if (failed) {
      failure();
      return;
    }
    status.hidden = false;
    status.textContent = 'Đang tải nền Google…';
    try {
      library ??= loadMaps(key, failure);
      maps = await library;
      if (version !== change) return;
      showGoogle(true);
      if (!map) {
        map = new maps.Map(target, {
          center: { lat: 15.3, lng: 107.7 }, zoom: 5,
          mapTypeId: type, mapTypeControl: false, streetViewControl: false,
          fullscreenControl: false, gestureHandling: 'cooperative',
        });
        map.data.addListener('click', event => {
          const item = records.find(({ record }) => String(record.id) === event.feature.getId());
          if (item) onRecord(item);
        });
        drawRecords();
        drawStyle();
      }
      map.setMapTypeId(type);
      status.hidden = true;
    } catch {
      if (version === change) failure();
    }
  });

  return {
    setRecords(items) {
      records = items;
      selected = undefined;
      drawRecords();
    },
    select(record, focus) {
      selected = String(record.id);
      drawStyle();
      if (focus && !target.hidden) map?.panTo({ lat: record.lat, lng: record.lon });
    },
  };
}

import { AtlasMap } from './map.js';
import { addGoogleBasemaps } from './google-map.js';
import './auth.js';

const groups = { all: 'Tất cả', fish: 'Cá', shrimp: 'Tôm', crab: 'Cua' };
const number = new Intl.NumberFormat('vi-VN');
const byId = id => document.getElementById(id);
const speciesUrl = key => 'https://www.gbif.org/species/' + encodeURIComponent(key);
const recordUrl = id => 'https://www.gbif.org/occurrence/' + encodeURIComponent(id);
const datasetUrl = key => 'https://www.gbif.org/dataset/' + encodeURIComponent(key);
const external = (url, label) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
const pointLabel = record => record.place || `${record.lat.toFixed(3)}, ${record.lon.toFixed(3)}`;
const imageSrc = image => !image ? '' : /\.(webp|jpe?g|png)$/i.test(image)
  ? './assets/' + image.split('/').map(encodeURIComponent).join('/')
  : './assets/' + encodeURIComponent(image) + '.webp';
const LITERATURE_DATASET = '00000000-0000-0000-0000-000000000000';

function escapeHtml(value) {
  const characters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, char => characters[char]);
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

function searchable(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

function csvValue(value) {
  if (value == null) return '""';
  let text = String(value);
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function downloadRecords(occurrences, datasets, updated) {
  const columns = ['gbifID', 'scientificName', 'vietnameseName', 'group', 'decimalLatitude',
    'decimalLongitude', 'year', 'locality', 'basisOfRecord', 'recordedBy', 'license',
    'datasetKey', 'datasetTitle', 'datasetCitation', 'datasetDOI', 'occurrenceURL', 'snapshotDate'];
  const rows = occurrences.map(({ record, species }) => {
    const dataset = datasets[record.datasetKey];
    return [record.id, species.accepted || species.scientific, species.name, groups[species.group],
      record.lat, record.lon, record.year, record.place, record.basis, record.recorder,
      record.license, record.datasetKey, dataset?.title, dataset?.citation, dataset?.doi, recordUrl(record.id), updated];
  });
  const file = new Blob(['\uFEFF', [columns, ...rows].map(row => row.map(csvValue).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'atlas-thuy-sinh-gbif.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createCard(species) {
  const group = `<span class="badge">${groups[species.group]}</span>`;
  const media = species.image ? `<div class="card-media"><img src="${imageSrc(species.image)}" alt="" width="724" height="724">${group}<span class="photo-note">Ảnh minh họa</span></div>` : '';
  return `<article class="card">
    ${media}<div class="card-body">${media ? '' : group}
      <h3>${escapeHtml(species.name)}</h3>
      <i>${escapeHtml(species.accepted || species.scientific)}</i>
      <div class="card-meta"><span>${number.format(species.records.length)} bản ghi demo</span>
        <button class="text-button" data-species="${species.key}" aria-label="Xem chi tiết ${escapeHtml(species.name)}">Xem chi tiết →</button>
      </div>
    </div>
  </article>`;
}

function morphologyRows(m) {
  const rows = [];
  const add = (label, value) => {
    if (value !== undefined && value !== null && value !== '') rows.push(`<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`);
  };
  const range = (min, max) => min != null && max != null ? `${min}–${max}` : (min ?? max);
  add('Trạng thái tại Việt Nam', m.status);
  add('Tên đồng danh / ghi nhận cũ', m.synonyms);
  add('Nhóm sinh thái', m.guild);
  add('Chiều dài vỏ CL (mm)', m.cl || range(m.clMin, m.clMax));
  add('Chiều dài toàn phần TL (mm)', m.tl);
  add('Tỷ lệ chủy / CL', m.rlCl || range(m.rlClMin, m.rlClMax));
  add('Công thức răng chủy', m.rostrum || m.rostrumFormula);
  add('P1 carpus L/W', range(m.p1CarpusLWMin, m.p1CarpusLWMax));
  add('P2 carpus L/W', range(m.p2CarpusLWMin, m.p2CarpusLWMax));
  add('Gai đốt ngón P3', m.p3Spines);
  add('Gai đốt ngón P5', m.p5Spines);
  add('Gai diaeresis', m.diaeresisSpines);
  add('Kích thước trứng (mm)', m.eggLength != null && m.eggWidth != null ? `${m.eggLength} × ${m.eggWidth}` : (m.eggLength ?? m.eggWidth));
  add('Sức sinh sản (số trứng)', m.fecundity);
  add('Phân bố tại Việt Nam', m.distribution);
  add('Độ cao phân bố (m)', m.elevation || m.ecoElevation);
  add('Sinh cảnh / nền đáy', m.habitat);
  add('Nhiệt độ nước (°C)', m.waterTemp);
  add('pH', m.ph);
  add('DO (mg/L)', m.do);
  add('Độ mặn (ppt)', m.salinity);
  add('Chất lượng nước', m.waterQuality);
  add('Vòng đời / phát triển', m.lifeCycle);
  add('Dinh dưỡng & đánh giá IUCN', m.nutritionIucn);
  add('Ghi chú bảo tồn', m.conservation);
  add('Nguồn', [m.source, m.ecoSource].filter(Boolean).join('; ') || null);
  return rows.join('');
}

function renderSpeciesDetail(species) {
  const scientific = species.accepted || species.scientific;
  const rows = species.records.map(record => `<li>${external(recordUrl(record.id), pointLabel(record))} ${record.year ? '· ' + escapeHtml(record.year) : ''}</li>`).join('');
  const morphology = species.morphology ? `<h3>Chỉ số hình thái & sinh thái</h3><dl class="morphology">${morphologyRows(species.morphology)}</dl>` : '';
  byId('dialog-content').innerHTML = `
    <span class="badge">${groups[species.group]}</span>
    <h2 id="dialog-title">${escapeHtml(species.name)}</h2>
    <p><i>${escapeHtml(scientific)}</i></p>
    <dl>
      <dt>Họ</dt><dd>${escapeHtml(species.family || 'Chưa rõ')}</dd>
      <dt>Bộ</dt><dd>${escapeHtml(species.order || 'Chưa rõ')}</dd>
      <dt>Mã GBIF</dt><dd>${external(speciesUrl(species.key), species.key)}</dd>
    </dl>
    ${morphology}
    <h3>Bản ghi phân bố</h3>
    <p class="muted">${number.format(species.records.length)} bản ghi trong bộ dữ liệu · ${number.format(species.count)} bản ghi GBIF toàn cầu (tham khảo)</p>
    ${rows ? '<ul class="dialog-records">' + rows + '</ul><button class="outline" id="species-map">Xem nhóm trên bản đồ →</button>' : '<p>Chưa có bản ghi GBIF khớp bộ lọc cho loài này.</p>'}
    <p>${external(speciesUrl(species.key), 'Hồ sơ phân loại trên GBIF ↗')}</p>`;
}

function initialize(data) {
  const { species, datasets, updated } = data;
  const occurrences = species.flatMap(item => item.records.map(record => ({ record, species: item })));
  const grid = byId('species-grid');
  const query = byId('query');
  const filters = byId('group-filters');
  const more = byId('more');
  const dialog = byId('species-dialog');
  const mapGroup = byId('map-group');
  const recordList = byId('record-list');
  const speciesByKey = new Map(species.map(item => [String(item.key), item]));
  const occurrenceById = new Map(occurrences.map(item => [String(item.record.id), item]));
  let group = 'all';
  let search = '';
  let expanded = false;
  let selectedRecord = null;
  let map;
  let googleMap;

  function renderCards() {
    const words = searchable(search).trim().split(/\s+/).filter(Boolean);
    const matching = species.filter(item => {
      const haystack = searchable([item.name, item.scientific, item.accepted, item.family].filter(Boolean).join(' '));
      return (group === 'all' || item.group === group) && words.every(word => haystack.includes(word));
    });
    const showAll = expanded || group !== 'all' || words.length > 0;
    const visible = showAll ? matching : matching.slice(0, 3);
    grid.innerHTML = visible.map(createCard).join('') || '<p class="empty">Không tìm thấy loài. Hãy thử tên khác hoặc chọn Tất cả.</p>';
    grid.setAttribute('aria-busy', 'false');
    byId('search-status').textContent = search || group !== 'all'
      ? `${number.format(matching.length)} loài${search ? ' khớp với “' + search + '”' : ''}` : '';
    more.hidden = showAll || matching.length <= 3;
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.group === group));
    }
  }

  function renderMapRecords() {
    selectedRecord = null;
    byId('map-selection').replaceChildren();
    const matching = occurrences.filter(item => mapGroup.value === 'all' || item.species.group === mapGroup.value);
    byId('map-summary').textContent = `${number.format(matching.length)} bản ghi demo có tọa độ`;
    recordList.innerHTML = matching.map(({ record, species: item }) => `
      <button type="button" class="record-button" data-record="${record.id}" aria-pressed="false">
        <strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(pointLabel(record))}${record.year ? ' · ' + escapeHtml(record.year) : ''}</span>
      </button>`).join('');
    recordList.scrollTop = 0;
    map?.setRecords(matching);
    googleMap?.setRecords(matching);
    return matching;
  }

  function selectRecord(item, focusMap = false) {
    const { record, species: itemSpecies } = item;
    const dataset = datasets[record.datasetKey];
    selectedRecord?.setAttribute('aria-pressed', 'false');
    selectedRecord = recordList.querySelector(`[data-record="${record.id}"]`);
    selectedRecord?.setAttribute('aria-pressed', 'true');
    if (selectedRecord) recordList.scrollTop = selectedRecord.offsetTop - recordList.firstElementChild.offsetTop;
    byId('map-selection').innerHTML = `<div class="selection"><strong>${escapeHtml(itemSpecies.name)}</strong>
      <br>${escapeHtml(pointLabel(record))}${record.year ? ' · ' + escapeHtml(record.year) : ''}
      <br>${external(recordUrl(record.id), 'Bản ghi GBIF ↗')} · ${record.datasetKey === LITERATURE_DATASET ? escapeHtml(dataset?.title || 'Bản ghi từ tài liệu') : external(datasetUrl(record.datasetKey), dataset?.title || 'Bộ dữ liệu')}
      ${record.recorder ? '<br>Người ghi nhận · ' + escapeHtml(record.recorder) : ''}
      ${record.license ? '<br>Giấy phép · ' + escapeHtml(record.license.includes('/by/') ? 'CC BY 4.0' : 'CC0') : ''}
      </div>`;
    map?.select(record, focusMap);
    googleMap?.select(record, focusMap);
  }

  byId('search').addEventListener('submit', event => {
    event.preventDefault();
    search = query.value.trim();
    group = 'all';
    renderCards();
    window.location.hash = 'loai';
  });
  query.addEventListener('search', () => {
    if (!query.value) {
      search = '';
      renderCards();
    }
  });
  filters.addEventListener('click', event => {
    const button = event.target.closest('[data-group]');
    if (!button) return;
    group = button.dataset.group;
    renderCards();
  });
  more.addEventListener('click', () => {
    expanded = true;
    renderCards();
    grid.querySelectorAll('.text-button')[3]?.focus();
  });
  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-species]');
    if (!button) return;
    const item = speciesByKey.get(button.dataset.species);
    renderSpeciesDetail(item);
    byId('species-map')?.addEventListener('click', () => {
      dialog.close();
      mapGroup.value = item.group;
      renderMapRecords();
      window.location.hash = 'ban-do';
      mapGroup.focus({ preventScroll: true });
    });
    dialog.showModal();
  });
  mapGroup.addEventListener('change', renderMapRecords);
  recordList.addEventListener('click', event => {
    const button = event.target.closest('[data-record]');
    if (button) selectRecord(occurrenceById.get(button.dataset.record), true);
  });
  byId('species-total').textContent = number.format(species.length);
  byId('record-total').textContent = number.format(occurrences.length);
  byId('dataset-total').textContent = number.format(Object.keys(datasets).length);
  byId('snapshot-date').textContent = 'Ngày tải dữ liệu ' + new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(updated));
  const citations = Object.entries(datasets).sort(([, a], [, b]) => a.title.localeCompare(b.title))
    .map(([key, dataset]) => `<li>${external(datasetUrl(key), dataset.title)}
      ${dataset.doi ? ' · ' + external('https://doi.org/' + encodeURI(dataset.doi), 'DOI ' + dataset.doi) : ''}
      ${dataset.citation ? '<br>' + escapeHtml(dataset.citation) : ''}</li>`).join('');
  byId('datasets').innerHTML = `<p>CSV chứa mẫu bản ghi lấy từ API GBIF và kèm nguồn, giấy phép và ngày tải. Khi công bố nghiên cứu, tạo bản tải có DOI trên GBIF để trích dẫn theo ${external('https://www.gbif.org/citation-guidelines', 'hướng dẫn của GBIF')}.</p><ul>${citations}</ul>`;
  const download = byId('download');
  download.disabled = !occurrences.length;
  download.addEventListener('click', () => downloadRecords(occurrences, datasets, updated));

  renderCards();
  renderMapRecords();
  map = new AtlasMap(byId('map'), item => selectRecord(item));
  googleMap = addGoogleBasemaps({
    canvas: byId('map'), target: byId('google-map'), picker: byId('map-base'),
    status: byId('map-base-status'), onRecord: item => selectRecord(item),
  });
  renderMapRecords();
  byId('zoom-in').addEventListener('click', () => map.zoom(1.38));
  byId('zoom-out').addEventListener('click', () => map.zoom(1 / 1.38));
  byId('zoom-reset').addEventListener('click', () => map.reset());
  load('./data/region.json').then(region => map.setRegion(region)).catch(() => {
    byId('map-summary').append(' · Nền bản đồ hiện không tải được');
  });
}

async function loadAtlas() {
  const backend = document.querySelector('meta[name="atlas-api-origin"]')?.content;
  const endpoint = new URL('./api/v1/atlas', backend || import.meta.url);
  const response = await fetch(endpoint);
  if (!backend && response.status === 404) return load('./data/snapshot.json');
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

loadAtlas().then(initialize).catch(error => {
  console.error(error);
  byId('species-grid').setAttribute('aria-busy', 'false');
  byId('species-grid').textContent = 'Không tải được danh mục. Hãy tải lại trang hoặc tra cứu trực tiếp trên GBIF.';
  byId('map-summary').textContent = 'Không tải được bản ghi.';
});

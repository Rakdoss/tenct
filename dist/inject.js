// Generado por scripts/build.js: no editar.
(function () {
// TizenBrew puede inyectar el script varias veces: solo debe actuar una.
if (window.__hlaTv) return;
window.__hlaTv = true;
var module; // evita que core.js exporte en el navegador
// Logica pura (sin DOM): se prueba con node. ES5 porque las teles viejas usan Chromium 47.
var ORIGIN_HOST = /^(?:www\.)?hentaila\.com$/i;
var SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/i;
var HLS_EMBED = /^https:\/\/cdn\.dotanborito\.net\/play\/([0-9a-f]{32})$/i;
var HLS_BASE = 'https://cdn.dotanborito.net/m3u8/';
var COVER_BASE = 'https://cdn.hentaila.com/covers/';

function has(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

// SvelteKit sirve los datos de cada pagina en /__data.json, un array plano en el que los
// numeros son referencias a otros indices (formato devalue). Aqui se reconstruye el objeto.
function unflatten(list) {
  var cache = [];
  function resolve(index) {
    if (has(cache, index)) return cache[index];
    var value = list[index];
    if (value === null || typeof value !== 'object') {
      cache[index] = value;
      return value;
    }
    if (Array.isArray(value)) {
      var array = [];
      cache[index] = array;
      for (var i = 0; i < value.length; i++) array[i] = resolve(value[i]);
      return array;
    }
    var object = {};
    cache[index] = object;
    for (var key in value) if (has(value, key)) object[key] = resolve(value[key]);
    return object;
  }
  return resolve(0);
}

function decodeData(text) {
  var json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return null;
  }
  var nodes = json && json.nodes;
  if (!Array.isArray(nodes)) return null;
  for (var i = nodes.length - 1; i >= 0; i--) {
    var node = nodes[i];
    if (!node || node.type !== 'data' || !Array.isArray(node.data)) continue;
    try {
      return unflatten(node.data);
    } catch (e2) {
      return null;
    }
  }
  return null;
}

function toInt(value) {
  var n = typeof value === 'number' ? value : parseInt(value, 10);
  return isFinite(n) && n > 0 && n < 100000 ? Math.floor(n) : 0;
}

function isSlug(value) {
  return typeof value === 'string' && SLUG_RE.test(value);
}

function coverUrl(id) {
  var n = toInt(id);
  return n ? COVER_BASE + n + '.jpg' : '';
}

// El reproductor propio del sitio recibe .../play/<hash> y saca el HLS de .../m3u8/<hash>.
function m3u8Url(embedUrl) {
  var m = HLS_EMBED.exec(String(embedUrl || ''));
  return m ? HLS_BASE + m[1].toLowerCase() : null;
}

// De los servidores del episodio, el unico directo y sin anuncios es VIP (CDN propio, 1080p).
function pickSource(embeds) {
  if (!embeds || typeof embeds !== 'object') return null;
  var variants = ['SUB', 'LAT', 'DUB'];
  var order = variants.concat(Object.keys(embeds));
  for (var k = 0; k < order.length; k++) {
    var list = embeds[order[k]];
    if (!Array.isArray(list)) continue;
    var chosen = null;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || typeof item.url !== 'string') continue;
      var url = m3u8Url(item.url);
      if (!url) continue;
      chosen = { server: String(item.server || 'VIP'), url: url, label: '1080p', variant: order[k] };
      if (item.server === 'VIP') break;
    }
    if (chosen) return chosen;
  }
  return null;
}

function cleanTitle(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

// Portada del hub: los ultimos episodios, con el numero y la serie a la que pertenecen.
function parseLatestEpisodes(data) {
  var list = data && Array.isArray(data.latestEpisodes) ? data.latestEpisodes : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var episode = list[i];
    var media = episode && episode.media;
    var number = toInt(episode && episode.number);
    if (!media || !isSlug(media.slug) || !number) continue;
    out.push({
      slug: media.slug,
      number: number,
      title: cleanTitle(media.title),
      cover: coverUrl(media.id)
    });
  }
  return out;
}

// Series (portada, novedades y catalogo): id, slug y titulo; la portada se deduce del id.
function parseMediaList(list) {
  if (!Array.isArray(list)) return [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var media = list[i];
    if (!media || !isSlug(media.slug)) continue;
    out.push({
      slug: media.slug,
      title: cleanTitle(media.title),
      cover: coverUrl(media.id),
      synopsis: cleanTitle(media.synopsis)
    });
  }
  return out;
}

function parseCatalog(data) {
  var pagination = (data && data.pagination) || {};
  return {
    media: parseMediaList(data && data.results),
    page: toInt(pagination.currentPage) || 1,
    pages: toInt(pagination.totalPages) || 1
  };
}

function parseSeries(data) {
  var media = (data && data.media) || {};
  var list = Array.isArray(media.episodes) ? media.episodes : [];
  var episodes = [];
  for (var i = 0; i < list.length; i++) {
    var number = toInt(list[i] && list[i].number);
    if (number) episodes.push({ number: number });
  }
  episodes.sort(function (a, b) { return a.number - b.number; });
  return {
    slug: isSlug(media.slug) ? media.slug : '',
    title: cleanTitle(media.title),
    cover: coverUrl(media.id),
    synopsis: cleanTitle(media.synopsis),
    episodes: episodes
  };
}

function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--';
  var s = Math.floor(seconds);
  var h = Math.floor(s / 3600);
  var m = Math.floor((s % 3600) / 60);
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
}

// rects: {left, top, width, height}. Devuelve el indice del mejor vecino en esa direccion, o -1.
function pickNext(current, rects, dir) {
  var horizontal = dir === 'left' || dir === 'right';
  var sign = dir === 'left' || dir === 'up' ? -1 : 1;
  var best = -1;
  var bestScore = Infinity;
  var cx = current.left + current.width / 2;
  var cy = current.top + current.height / 2;
  for (var i = 0; i < rects.length; i++) {
    var r = rects[i];
    var dx = r.left + r.width / 2 - cx;
    var dy = r.top + r.height / 2 - cy;
    var main = (horizontal ? dx : dy) * sign;
    if (main <= 1) continue;
    var gap = horizontal
      ? Math.max(0, r.top - (current.top + current.height), current.top - (r.top + r.height))
      : Math.max(0, r.left - (current.left + current.width), current.left - (r.left + r.width));
    var off = Math.abs(horizontal ? dy : dx);
    var score = main + gap * 5 + off * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

if (typeof module !== 'undefined') {
  module.exports = {
    ORIGIN_HOST: ORIGIN_HOST, unflatten: unflatten, decodeData: decodeData, toInt: toInt,
    isSlug: isSlug, coverUrl: coverUrl, m3u8Url: m3u8Url, pickSource: pickSource,
    parseLatestEpisodes: parseLatestEpisodes, parseMediaList: parseMediaList,
    parseCatalog: parseCatalog, parseSeries: parseSeries, formatTime: formatTime, pickNext: pickNext
  };
}

// Peticiones al propio sitio (mismo origen). XMLHttpRequest manda las cookies tambien en teles viejas.
function get(url, done) {
  var xhr = new XMLHttpRequest();
  xhr.open('GET', url);
  xhr.timeout = 20000;
  xhr.setRequestHeader('Accept', 'application/json');
  xhr.onload = function () {
    if (xhr.status === 200) done(null, xhr.responseText);
    else done('error ' + xhr.status);
  };
  xhr.onerror = xhr.ontimeout = function () { done('sin conexión'); };
  xhr.send();
}

function getData(url, done) {
  get(url, function (error, text) {
    if (error) return done(error);
    var data = decodeData(text);
    if (!data) return done('respuesta no válida');
    done(null, data);
  });
}

function catalogUrl(list) {
  var parts = ['page=' + (toInt(list && list.page) || 1)];
  if (list && list.search) parts.push('search=' + encodeURIComponent(list.search));
  if (list && list.genre) parts.push('genre=' + encodeURIComponent(list.genre));
  return '/catalogo/__data.json?' + parts.join('&');
}

function fetchHub(done) {
  getData('/hub/__data.json', function (error, data) {
    if (error) return done(error);
    done(null, {
      featured: parseMediaList(data.featured),
      episodes: parseLatestEpisodes(data),
      series: parseMediaList(data.latestMedia)
    });
  });
}

function fetchCatalog(list, done) {
  getData(catalogUrl(list), function (error, data) {
    if (error) return done(error);
    done(null, parseCatalog(data), toInt(data && data.pagination && data.pagination.totalPages) || 1);
  });
}

function fetchSeries(slug, done) {
  if (!isSlug(slug)) return done('serie no válida');
  getData('/media/' + encodeURIComponent(slug) + '/__data.json', function (error, data) {
    if (error) return done(error);
    var series = parseSeries(data);
    if (!series.slug) return done('la web ha cambiado');
    done(null, series);
  });
}

function fetchEpisode(slug, number, done) {
  var n = toInt(number);
  if (!isSlug(slug) || !n) return done('episodio no válido');
  getData('/media/' + encodeURIComponent(slug) + '/' + n + '/__data.json', function (error, data) {
    if (error) return done(error);
    var source = pickSource(data && data.embeds);
    if (!source) return done('sin fuente disponible');
    done(null, source);
  });
}

// Interfaz de tele: pestanas, generos, buscador, rejilla y lista de episodios con las flechas.
var KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
  PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412,
  IME_DONE: 65376, IME_CANCEL: 65385
};
var ARROWS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };

var TABS = [
  { name: 'Últimos', kind: 'episodes', title: 'Últimos episodios' },
  { name: 'Series', kind: 'seriesList', title: 'Series recientes' },
  { name: 'Catálogo', kind: 'catalog', title: 'Catálogo' },
  { name: 'Destacados', kind: 'featured', title: 'Destacados' }
];
var GENRES = [
  ['Tetonas', 'tetonas'], ['Anal', 'anal'], ['Ahegao', 'ahegao'], ['Escolares', 'escolares'],
  ['Casadas', 'casadas'], ['Milfs', 'milfs'], ['Incesto', 'incesto'], ['Harem', 'harem'],
  ['Netorare', 'netorare'], ['Romance', 'romance'], ['Vanilla', 'vanilla'], ['Futanari', 'futanari'],
  ['Yuri', 'yuri'], ['3D', '3d'], ['Tentáculos', 'tentaculos'], ['Paizuri', 'paizuri']
];

var UI_CSS = [
  'html,body{margin:0;padding:0;background:#0f0f12;color:#eee;font-family:sans-serif}',
  '*{box-sizing:border-box;outline:none}',
  '::-webkit-scrollbar{display:none}',
  '#tv-head{padding:1.4vw 2vw 0}',
  '.tv-row{display:flex;flex-wrap:wrap;align-items:center;margin-bottom:.6vw}',
  '.tv-chip{margin:0 .5vw .5vw 0;padding:.45vw .9vw;font-size:1.2vw;border:.2vw solid transparent;border-radius:2vw;background:#24242b;cursor:pointer}',
  '.tv-chip.on{background:#b0124a}',
  '#tv-search{width:24vw;margin:0 .6vw .6vw 0;padding:.5vw 1.1vw;font-size:1.25vw;color:#fff;background:#1b1b21;border:.2vw solid #444;border-radius:2vw}',
  '#tv-title{padding:0 2vw;font-size:1.5vw;margin:.4vw 0 1vw}',
  '#tv-grid{display:flex;flex-wrap:wrap;padding:0 1.5vw 4vw}',
  '.tv-card{width:25%;padding:.5vw;cursor:pointer}',
  '.tv-card>div{border:.3vw solid transparent;border-radius:.8vw;padding:.3vw;background:#18181d}',
  '.tv-thumb{position:relative;width:100%;padding-top:56.25%;background:#222;border-radius:.5vw;overflow:hidden}',
  '.tv-thumb img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover}',
  '.tv-len{position:absolute;right:.4vw;bottom:.4vw;padding:.1vw .5vw;font-size:1.1vw;background:rgba(0,0,0,.8);border-radius:.3vw}',
  '.tv-name{height:2.8vw;margin-top:.4vw;font-size:1.15vw;line-height:1.4vw;overflow:hidden}',
  '.tv-ep{margin:.5vw;padding:1.2vw 1.8vw;font-size:1.6vw;background:#24242b;border:.2vw solid transparent;border-radius:.8vw;cursor:pointer}',
  '.tv-chip:focus{border-color:#ffb300;background:#3a3a44}',
  '.tv-chip.on:focus{background:#d61b5e}',
  '.tv-ep:focus{border-color:#ffb300;background:#3a3a44}',
  '#tv-search:focus{border-color:#ffb300}',
  '.tv-card:focus>div{border-color:#ffb300;background:#33333d}',
  '#tv-player{position:fixed;top:0;left:0;width:100vw;height:100vh;background:#000;z-index:10}',
  '#tv-player video{width:100%;height:100%}',
  '#tv-hud{position:absolute;left:4%;right:4%;bottom:6%;padding:1vw 1.5vw;font-size:1.5vw;text-align:center;background:rgba(0,0,0,.75);border-radius:.6vw}'
].join('\n');

var state = {
  view: { kind: 'episodes', search: '', genre: '' }, title: '', page: 1, pages: 1,
  loading: false, request: 0, hub: null, screen: 'grid', series: null
};
var ui = { tabs: [] };

function el(tag, id, className, text) {
  var node = document.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function chip(label, onClick) {
  var node = el('div', '', 'tv-chip', label);
  node.tabIndex = 0;
  node.onclick = onClick;
  return node;
}

function isVisible(node) {
  return !!(node && (node.offsetWidth || node.offsetHeight || node.getClientRects().length));
}

function isCard(node) {
  return !!node && (node.className.indexOf('tv-card') !== -1 || node.className.indexOf('tv-ep') !== -1);
}

function activate(node) {
  var on = document.querySelectorAll('.tv-chip.on');
  for (var i = 0; i < on.length; i++) on[i].classList.remove('on');
  if (node) {
    node.classList.add('on');
    ui.search.value = '';
    ui.searched = '';
  }
}

function buildUi() {
  document.documentElement.lang = 'es';
  var head = document.head || document.documentElement.insertBefore(el('head'), document.body);
  var style = el('style');
  style.textContent = UI_CSS;
  head.appendChild(style);
  document.title = 'HentaiLA TV';
  document.body.removeAttribute('style');
  document.body.textContent = '';

  var header = el('div', 'tv-head');
  var tabs = el('div', '', 'tv-row');
  var genres = el('div', '', 'tv-row');
  var search = el('input', 'tv-search');
  search.type = 'text';
  search.placeholder = 'Buscar…';
  search.setAttribute('autocomplete', 'off');
  tabs.appendChild(search);
  TABS.forEach(function (tab) {
    var node = chip(tab.name, function () { activate(node); showTab(tab.kind, tab.title); });
    ui.tabs.push(node);
    tabs.appendChild(node);
  });
  GENRES.forEach(function (genre) {
    var node = chip(genre[0], function () {
      activate(node);
      showCatalog({ genre: genre[1] }, genre[0] + ' · catálogo');
    });
    genres.appendChild(node);
  });
  header.appendChild(tabs);
  header.appendChild(genres);
  ui.title = el('div', 'tv-title');
  ui.grid = el('div', 'tv-grid');
  ui.episodes = el('div', 'tv-grid');
  ui.episodes.style.display = 'none';
  ui.search = search;
  document.body.appendChild(header);
  document.body.appendChild(ui.title);
  document.body.appendChild(ui.grid);
  document.body.appendChild(ui.episodes);
}

function showTab(kind, title) {
  state.screen = 'grid';
  state.view = { kind: kind, search: '', genre: '' };
  state.page = 1;
  state.pages = 1;
  state.title = title;
  ui.episodes.style.display = 'none';
  ui.grid.style.display = 'flex';
  ui.episodes.textContent = '';
  loadGrid(false);
}

function showCatalog(opts, title) {
  state.screen = 'grid';
  state.view = { kind: 'catalog', search: opts.search || '', genre: opts.genre || '' };
  state.page = 1;
  state.pages = 1;
  state.title = title;
  ui.episodes.style.display = 'none';
  ui.grid.style.display = 'flex';
  ui.episodes.textContent = '';
  loadGrid(false);
}

function ensureHub(done) {
  if (state.hub) return done(null, state.hub);
  fetchHub(function (error, hub) {
    if (!error) state.hub = hub;
    done(error, hub);
  });
}

function loadGrid(append) {
  var request = ++state.request;
  var page = state.view.kind === 'catalog' ? state.page : 1;
  state.loading = true;
  if (!append) {
    ui.grid.textContent = '';
    ui.title.textContent = state.title + ' · cargando…';
  }

  function finish(error, items) {
    if (request !== state.request) return;
    state.loading = false;
    if (error) {
      if (append) state.page = Math.max(1, state.page - 1);
      ui.searched = '';
      ui.title.textContent = state.title + ' · no se ha podido cargar (' + error + '). Pulsa OK para reintentar.';
      return;
    }
    var first = !append && !isCard(document.activeElement);
    ui.title.textContent = state.title + (items.length || append || page > 1 ? '' : ' · sin resultados');
    for (var i = 0; i < items.length; i++) {
      ui.grid.appendChild(state.view.kind === 'episodes' ? episodeCard(items[i]) : mediaCard(items[i]));
    }
    if (first && ui.grid.firstChild) focusNode(ui.grid.firstChild);
  }

  if (state.view.kind === 'catalog') {
    fetchCatalog({ page: page, search: state.view.search, genre: state.view.genre }, function (error, result) {
      if (!error) state.pages = result.pages;
      finish(error, error ? [] : result.media);
    });
    return;
  }
  ensureHub(function (error, hub) {
    if (error) return finish(error, []);
    var items = state.view.kind === 'episodes' ? hub.episodes : state.view.kind === 'seriesList' ? hub.series : hub.featured;
    finish(null, items);
  });
}

function loadMore() {
  if (state.loading || state.view.kind !== 'catalog' || state.page >= state.pages) return;
  state.page++;
  loadGrid(true);
}

function mediaCard(media) {
  var node = el('div', '', 'tv-card');
  var inner = el('div');
  var thumb = el('div', '', 'tv-thumb');
  node.tabIndex = 0;
  if (media.cover) {
    var image = el('img');
    image.alt = '';
    image.src = media.cover;
    thumb.appendChild(image);
  }
  inner.appendChild(thumb);
  inner.appendChild(el('div', '', 'tv-name', media.title));
  node.appendChild(inner);
  node.onclick = function () { openSeries(media, node); };
  return node;
}

function episodeCard(item) {
  var node = el('div', '', 'tv-card');
  var inner = el('div');
  var thumb = el('div', '', 'tv-thumb');
  node.tabIndex = 0;
  if (item.cover) {
    var image = el('img');
    image.alt = '';
    image.src = item.cover;
    thumb.appendChild(image);
  }
  thumb.appendChild(el('span', '', 'tv-len', 'Ep. ' + item.number));
  inner.appendChild(thumb);
  inner.appendChild(el('div', '', 'tv-name', item.title));
  node.appendChild(inner);
  node.onclick = function () {
    openPlayer({ slug: item.slug, number: item.number, title: item.title + ' · Ep. ' + item.number },
      function () { focusNode(node); });
  };
  return node;
}

function episodeChip(series, episode) {
  var node = el('div', '', 'tv-ep', 'Episodio ' + episode.number);
  node.tabIndex = 0;
  node.onclick = function () {
    openPlayer({ slug: series.slug, number: episode.number, title: series.title + ' · Episodio ' + episode.number },
      function () { focusNode(node); });
  };
  return node;
}

function openSeries(media, opener) {
  var request = ++state.request;
  state.loading = true;
  ui.title.textContent = (media.title || 'Serie') + ' · cargando episodios…';
  fetchSeries(media.slug, function (error, series) {
    if (request !== state.request) return;
    state.loading = false;
    if (error) {
      ui.title.textContent = (media.title || 'Serie') + ' · no se ha podido cargar (' + error + ')';
      return;
    }
    renderSeries(series, opener, media.title);
  });
}

function renderSeries(series, opener, fallbackTitle) {
  var title = series.title || fallbackTitle || 'Serie';
  state.screen = 'series';
  state.series = { slug: series.slug, title: title, opener: opener };
  ui.episodes.textContent = '';
  for (var i = 0; i < series.episodes.length; i++) ui.episodes.appendChild(episodeChip(series, series.episodes[i]));
  ui.title.textContent = title + (series.episodes.length
    ? ' · ' + series.episodes.length + ' episodio' + (series.episodes.length === 1 ? '' : 's')
    : ' · sin episodios todavía');
  ui.grid.style.display = 'none';
  ui.episodes.style.display = 'flex';
  if (ui.episodes.firstChild) focusNode(ui.episodes.firstChild);
  else if (ui.tabs.length) ui.tabs[0].focus();
}

function backFromSeries() {
  state.screen = 'grid';
  ui.episodes.style.display = 'none';
  ui.grid.style.display = 'flex';
  ui.title.textContent = state.title;
  var opener = state.series && state.series.opener;
  if (isVisible(opener)) focusNode(opener);
  else if (ui.grid.firstChild) focusNode(ui.grid.firstChild);
}

function focusNode(node) {
  node.focus();
  var r = node.getBoundingClientRect();
  // La primera fila de la rejilla sube hasta arriba del todo para que se vean las pestanas.
  if (node.parentNode === ui.grid && node.offsetTop < ui.grid.offsetTop + r.height) window.scrollTo(0, 0);
  else if (r.top < 40 || r.bottom > window.innerHeight - 40) window.scrollBy(0, r.top + r.height / 2 - window.innerHeight / 2);
  if (node.parentNode === ui.grid && state.view.kind === 'catalog') {
    var index = Array.prototype.indexOf.call(ui.grid.children, node);
    if (index >= ui.grid.children.length - 8) loadMore();
  }
}

function visibleNodes() {
  var nodes = document.querySelectorAll('#tv-search, .tv-chip, .tv-card, .tv-ep');
  var out = [];
  for (var i = 0; i < nodes.length; i++) if (isVisible(nodes[i])) out.push(nodes[i]);
  return out;
}

function moveFocus(dir) {
  var all = visibleNodes();
  var active = document.activeElement;
  if (all.indexOf(active) === -1) {
    var first = null;
    for (var i = 0; i < all.length; i++) if (isCard(all[i])) { first = all[i]; break; }
    if (first) focusNode(first);
    return;
  }
  var others = [];
  var rects = [];
  for (var k = 0; k < all.length; k++) {
    if (all[k] === active) continue;
    others.push(all[k]);
    rects.push(all[k].getBoundingClientRect());
  }
  var index = pickNext(active.getBoundingClientRect(), rects, dir);
  if (index >= 0) focusNode(others[index]);
  else if (dir === 'down') loadMore();
}

function submitSearch() {
  var query = ui.search.value.trim();
  ui.search.blur();
  ui.searched = query;
  if (query) {
    activate(null);
    showCatalog({ search: query }, 'Resultados de «' + query + '»');
  }
}

function onKey(e) {
  var code = e.keyCode;
  if (player) {
    e.preventDefault();
    onPlayerKey(code);
    return;
  }
  var active = document.activeElement;
  if (active === ui.search) {
    if (code === KEY.ENTER || code === KEY.IME_DONE) {
      // OK busca un texto nuevo; vacio o ya buscado, la tele abre el teclado para escribir.
      var query = ui.search.value.trim();
      if (query && (code === KEY.IME_DONE || query !== ui.searched)) {
        e.preventDefault();
        submitSearch();
      }
      return;
    }
    if (code === KEY.IME_CANCEL) return ui.search.blur();
    if ((code === KEY.LEFT || code === KEY.RIGHT) && ui.search.value) return;
  }
  if (ARROWS[code]) {
    e.preventDefault();
    moveFocus(ARROWS[code]);
  } else if (code === KEY.ENTER) {
    e.preventDefault();
    if (active && active.onclick) active.onclick();
    else if (!state.loading && !ui.grid.firstChild) loadGrid(false);
  } else if (code === KEY.BACK || code === KEY.ESC) {
    e.preventDefault();
    // Primero de la serie a la rejilla y despues arriba; una ultima vez sale a TizenBrew.
    if (state.screen === 'series') backFromSeries();
    else if (window.pageYOffset > 0 && ui.grid.firstChild) focusNode(ui.grid.firstChild);
    else window.history.back();
  }
}

function start() {
  buildUi();
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && player) player.video.pause();
  });
  activate(ui.tabs[0]);
  showTab(TABS[0].kind, TABS[0].title);
}

// Reproductor propio: un <video> a pantalla completa con el HLS del CDN del sitio (1080p, sin anuncios).
// Las teles Samsung reproducen HLS de forma nativa (incluido fMP4/#EXT-X-MAP desde Tizen 3.0).
var player = null;

function openPlayer(item, onClose) {
  var box = el('div', 'tv-player');
  var video = document.createElement('video');
  var hud = el('div', 'tv-hud');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  box.appendChild(video);
  box.appendChild(hud);
  document.body.appendChild(box);

  var p = player = {
    box: box, video: video, hud: hud, source: null, item: item, onClose: onClose,
    closed: false, hudTimer: null, retried: false, watchdog: null
  };

  video.addEventListener('error', function () { if (!p.closed) failed(p); });
  video.addEventListener('playing', function () {
    clearTimeout(p.watchdog);
    showHud(quality(p) + '  ·  OK: pausa  ·  ◀▶ 10 s  ·  ⏪⏩ 60 s  ·  ▲▼ 5 min  ·  Atrás: salir');
  }, false);
  video.addEventListener('ended', closePlayer);
  // Si a los 30 s no hay ni metadatos, la tele no esta entendiendo el HLS: se avisa.
  p.watchdog = setTimeout(function () {
    if (!p.closed && p.video.readyState < 1) showHud('No arranca. Prueba otro episodio  ·  Atrás: volver', true);
  }, 30000);
  showHud('Cargando…', true);
  loadSource(p);
}

function quality(p) {
  return p.source && p.source.label ? p.source.label : 'HD';
}

function loadSource(p) {
  fetchEpisode(p.item.slug, p.item.number, function (error, source) {
    if (p.closed) return;
    if (error) return showHud('No se puede ver: ' + error + '  ·  Atrás: volver', true);
    p.source = source;
    p.video.src = source.url;
    var promise = p.video.play();
    if (promise && promise.catch) promise.catch(function () {
      if (!p.closed) showHud('Pulsa OK para reproducir  ·  Atrás: volver', true);
    });
  });
}

// Un fallo puede ser pasajero: se piden otra vez los datos una vez. Si sigue, se avisa.
function failed(p) {
  if (p.retried) return showHud('No se puede reproducir en esta tele  ·  Atrás: volver', true);
  p.retried = true;
  loadSource(p);
}

function showHud(text, keep) {
  var p = player;
  p.hud.textContent = text;
  p.hud.style.display = 'block';
  clearTimeout(p.hudTimer);
  if (!keep) p.hudTimer = setTimeout(function () { p.hud.style.display = 'none'; }, 4000);
}

function showStatus() {
  var v = player.video;
  showHud((v.paused ? '❚❚  ' : '▶  ') + formatTime(v.currentTime) + ' / ' + formatTime(v.duration) +
    '   ·   ' + quality(player), v.paused);
}

function seek(delta) {
  var v = player.video;
  if (!isFinite(v.duration)) return;
  v.currentTime = Math.max(0, Math.min(v.duration - 1, v.currentTime + delta));
}

function closePlayer() {
  var p = player;
  if (!p) return;
  p.closed = true;
  player = null;
  clearTimeout(p.hudTimer);
  clearTimeout(p.watchdog);
  // Soltar la fuente libera el descodificador de la tele y corta la descarga.
  p.video.removeAttribute('src');
  p.video.load();
  document.body.removeChild(p.box);
  p.onClose();
}

function onPlayerKey(code) {
  if (code === KEY.BACK || code === KEY.STOP || code === KEY.ESC) return closePlayer();
  if (!player.source) return;
  var v = player.video;
  if (code === KEY.ENTER || code === KEY.PLAYPAUSE) {
    if (v.paused) v.play();
    else v.pause();
  } else if (code === KEY.PLAY) v.play();
  else if (code === KEY.PAUSE) v.pause();
  else if (code === KEY.LEFT) seek(-10);
  else if (code === KEY.RIGHT) seek(10);
  else if (code === KEY.RW) seek(-60);
  else if (code === KEY.FF) seek(60);
  else if (code === KEY.UP) seek(300);
  else if (code === KEY.DOWN) seek(-300);
  showStatus();
}

// Solo actúa en la pagina vacia que abre el modulo (no en la interfaz de TizenBrew ni en iframes).
if (window === window.top && ORIGIN_HOST.test(window.location.hostname) && window.location.pathname === '/robots.txt') {
  // TizenBrew puede inyectar antes de que exista el documento.
  (function wait() {
    if (document.body && document.readyState !== 'loading') start();
    else setTimeout(wait, 50);
  })();
}

})();

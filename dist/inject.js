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
var MEDIA_URL = /\.(m3u8|mp4)(?:[?#]|$)/i;
var BAD_MEDIA = /(?:preview|sample|trailer|sprite|thumb)/i;
// Dominios de anuncios y de videos de prueba que nunca deben reproducirse.
var AD_HOST = /(?:^|\.)(?:test-videos\.co\.uk|adtng\.com|novalepythons\.com|arkitedauber\.com|sxlzbz\.com|ccopyright\.org|googletagmanager\.com|googlesyndication\.com|doubleclick\.net|exoclick\.com|juicyads\.com|trafficjunky\.net|propellerads\.com|tsyndicate\.com|popads\.net|popcash\.net|mgid\.com|revcontent\.com|taboola\.com|outbrain\.com)$/i;
// Cadena de servidores limpios: el CDN propio y, si falla, el MP4 de MP4Upload.
// YourUpload exige su propio Referer; StreamWish/VidHide pegan anuncios dentro del video.
var GOOD_SERVERS = ['VIP', 'MP4Upload'];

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

// Pagina real de la serie en el sitio: desde ahi se ve la ficha, los episodios y los comentarios.
function seriesUrl(slug) {
  return isSlug(slug) ? '/media/' + encodeURIComponent(slug) : '';
}

// /media/<slug>/<numero> -> { slug, number }; cualquier otra ruta, null.
function parseEpisodePath(path) {
  var m = /^\/media\/([a-z0-9][a-z0-9-]{0,119})\/(\d{1,6})\/?$/i.exec(String(path || ''));
  if (!m) return null;
  var number = toInt(m[2]);
  return number ? { slug: m[1].toLowerCase(), number: number } : null;
}

// Los episodios elegidos en la web real se ven en la pagina limpia del modulo, igual que desde
// la portada: encima de la web (con sus videos de anuncios) la tele deja la imagen en negro.
function watchUrl(slug, number) {
  var n = toInt(number);
  return isSlug(slug) && n ? '/robots.txt#ver/' + slug + '/' + n : '';
}

function parseWatchHash(hash) {
  var text = String(hash || '');
  return text.indexOf('#ver/') === 0 ? parseEpisodePath('/media/' + text.slice(5)) : null;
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

function safeHost(url) {
  try {
    var parsed = new URL(String(url));
    return parsed.protocol === 'https:' ? parsed.hostname : '';
  } catch (e) {
    return '';
  }
}

function isMediaUrl(url) {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url) || !MEDIA_URL.test(url)) return false;
  if (BAD_MEDIA.test(url)) return false;
  var host = safeHost(url);
  return !!host && !AD_HOST.test(host);
}

function resolveUrl(base, ref) {
  try {
    return new URL(String(ref), String(base)).href;
  } catch (e) {
    return '';
  }
}

// De una lista de calidades HLS elige la de mayor BANDWIDTH.
function bestVariant(text, baseUrl) {
  var lines = String(text || '').split(/\r?\n/);
  var best = '';
  var bestBandwidth = -1;
  for (var i = 0; i < lines.length; i++) {
    var m = /#EXT-X-STREAM-INF:.*?BANDWIDTH=(\d+)/i.exec(lines[i]);
    if (!m) continue;
    var uri = '';
    for (var j = i + 1; j < lines.length; j++) {
      if (!lines[j]) continue;
      if (lines[j].charAt(0) !== '#') {
        uri = lines[j].trim();
        break;
      }
    }
    var bandwidth = parseInt(m[1], 10);
    if (uri && bandwidth > bestBandwidth) {
      bestBandwidth = bandwidth;
      best = resolveUrl(baseUrl, uri);
    }
  }
  return best;
}

// Todos los servidores que se pueden usar, en orden. Los embeds se abren ocultos y de ellos
// se saca el video directo; los anuncios no llegan a verse.
function parseServers(embeds) {
  if (!embeds || typeof embeds !== 'object') return [];
  var variants = ['SUB', 'LAT', 'DUB'];
  var order = variants.concat(Object.keys(embeds));
  var found = {};
  for (var k = 0; k < order.length; k++) {
    var list = embeds[order[k]];
    if (!Array.isArray(list)) continue;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || typeof item.server !== 'string' || typeof item.url !== 'string') continue;
      var name = item.server;
      if (found[name] || GOOD_SERVERS.indexOf(name) === -1) continue;
      if (name === 'VIP') {
        var hls = m3u8Url(item.url);
        if (hls) found[name] = { name: name, kind: 'direct', url: hls, label: '1080p' };
      } else if (/^https:\/\//i.test(item.url)) {
        found[name] = { name: name, kind: 'embed', embed: item.url };
      }
    }
  }
  var out = [];
  for (var j = 0; j < GOOD_SERVERS.length; j++) if (found[GOOD_SERVERS[j]]) out.push(found[GOOD_SERVERS[j]]);
  return out;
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
    isSlug: isSlug, coverUrl: coverUrl, seriesUrl: seriesUrl, parseEpisodePath: parseEpisodePath,
    watchUrl: watchUrl, parseWatchHash: parseWatchHash,
    m3u8Url: m3u8Url, pickSource: pickSource,
    isMediaUrl: isMediaUrl, resolveUrl: resolveUrl, bestVariant: bestVariant, parseServers: parseServers,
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
    var sources = parseServers(data && data.embeds);
    if (!sources.length) return done('sin fuente disponible');
    done(null, sources);
  });
}

// Interfaz de tele: pestanas, generos, buscador, rejilla y lista de episodios con las flechas.
var KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
  PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412,
  BLUE: 406, IME_DONE: 65376, IME_CANCEL: 65385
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
  // MP4Upload rechaza el video si llega con Referer de hentaila: la pagina no manda Referer.
  var referrer = el('meta');
  referrer.name = 'referrer';
  referrer.content = 'no-referrer';
  head.insertBefore(referrer, head.firstChild);
  var style = el('style');
  style.textContent = UI_CSS;
  head.appendChild(style);
  document.title = 'Tenct';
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
  if (ui.leaving) return e.preventDefault();
  if (player) {
    e.preventDefault();
    onPlayerKey(code, e.repeat);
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

// Episodio pedido desde la web real: solo el reproductor, y al cerrarlo se vuelve alli.
function startWatch(episode) {
  openPlayer({ slug: episode.slug, number: episode.number, fromSite: true },
    function () {
      // La tele tarda en volver: otro Atras mientras tanto saltaria una pagina de mas.
      ui.leaving = true;
      window.history.back();
    });
}

function start() {
  buildUi();
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && player) player.video.pause();
  });
  var episode = parseWatchHash(window.location.hash);
  if (episode) return startWatch(episode);
  activate(ui.tabs[0]);
  showTab(TABS[0].kind, TABS[0].title);
}

// Este archivo se ejecuta dentro del iframe oculto de un servidor (MP4Upload, StreamWish...).
// Alli saca la direccion directa del video y se la pasa a la pagina principal; nunca se ve el iframe.
var frameStarted = false;

// Solo en un iframe hijo directo de la pagina del modulo (los anuncios van mas adentro).
function isFrameTarget() {
  return window !== window.top && window.parent === window.top;
}

function fakeWindow() {
  return { closed: false, focus: function () {}, blur: function () {}, close: function () {}, location: {} };
}

function blockPopups() {
  try {
    Object.defineProperty(window, 'open', { get: function () { return fakeWindow; }, set: function () {} });
    window.alert = function () {};
    window.confirm = function () { return false; };
    document.addEventListener('click', function (e) {
      var link = e.target && e.target.closest ? e.target.closest('a[target]') : null;
      if (link && !/^_(self|top|parent)$/i.test(link.getAttribute('target') || '')) e.preventDefault();
    }, true);
  } catch (e) {}
}

// Algunos reproductores meten "debugger" en bucle para frenar el depurador; se quita antes de correr.
function defuseDebuggerTraps() {
  try {
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        for (var j = 0; j < records[i].addedNodes.length; j++) {
          var node = records[i].addedNodes[j];
          var script = node.nodeName === 'SCRIPT' ? node : node.parentNode;
          if (script && script.nodeName === 'SCRIPT' && !script.src && /\bdebugger\b/.test(script.textContent)) {
            script.textContent = script.textContent.replace(/\bdebugger\b/g, '');
          }
        }
      }
    }).observe(document, { childList: true, subtree: true });
  } catch (e) {}
}

function startFrame() {
  if (frameStarted) return;
  frameStarted = true;
  blockPopups();
  defuseDebuggerTraps();

  var done = false;
  var parsing = false;

  function post(url) {
    if (done || !url) return;
    done = true;
    try { window.parent.postMessage({ __hla: 'media', url: url }, '*'); } catch (e) {}
  }

  function consider(raw) {
    if (done || parsing) return;
    var url;
    try { url = new URL(String(raw), location.href).href; } catch (e) { return; }
    if (!isMediaUrl(url)) return;
    if (/\.m3u8(?:[?#]|$)/i.test(url)) {
      // De la lista de calidades, la mejor; si no se puede leer, se manda tal cual.
      parsing = true;
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.timeout = 5000;
      xhr.onload = function () {
        parsing = false;
        post(xhr.status === 200 ? (bestVariant(xhr.responseText, url) || url) : url);
      };
      xhr.onerror = xhr.ontimeout = function () { parsing = false; post(url); };
      xhr.send();
    } else {
      post(url);
    }
  }

  var open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    consider(url);
    return open.apply(this, arguments);
  };
  var realFetch = window.fetch;
  if (realFetch) {
    window.fetch = function (input) {
      consider(typeof input === 'string' ? input : (input && input.url));
      return realFetch.apply(this, arguments);
    };
  }

  var scan = setInterval(function () {
    if (done) {
      clearInterval(scan);
      return;
    }
    var nodes = document.querySelectorAll('video, source');
    for (var i = 0; i < nodes.length; i++) {
      var src = nodes[i].currentSrc || nodes[i].src || nodes[i].getAttribute('src');
      if (src) consider(src);
    }
  }, 400);
}

// Reproductor propio: un <video> a pantalla completa. Intenta el servidor propio del sitio
// (HLS 1080p) y, si no va, saca el MP4 de MP4Upload desde un iframe oculto (sin ver anuncios).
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
    box: box, video: video, hud: hud, item: item, onClose: onClose, sources: [], index: 0,
    source: null, playing: false, closed: false, resume: 0, hudTimer: null, startTimer: null,
    frame: null, frameTimer: null, onMessage: null, hold: null
  };

  video.addEventListener('error', function () { if (!p.closed) tryNext(p); }, false);
  video.addEventListener('loadedmetadata', function () {
    if (p.resume && isFinite(video.duration)) {
      video.currentTime = Math.max(0, Math.min(video.duration - 1, p.resume));
    }
    p.resume = 0;
  }, false);
  video.addEventListener('playing', function () {
    p.playing = true;
    clearTimeout(p.startTimer);
    showHud(playingLabel(p), false);
  }, false);
  video.addEventListener('ended', closePlayer);

  // Al soltar OK se cancela el atajo de "mantener para abrir la ficha".
  p.keyup = function (e) { if (e.keyCode === KEY.ENTER) clearTimeout(p.hold); };
  document.addEventListener('keyup', p.keyup, true);

  showHud('Cargando…', true);
  fetchEpisode(item.slug, item.number, function (error, sources) {
    if (p.closed) return;
    if (error) return showHud('No se puede ver: ' + error + '  ·  Atrás: volver', true);
    p.sources = sources;
    startSource(p, 0);
  });
}

function quality(p) {
  return p.video.videoHeight ? p.video.videoHeight + 'p' : (p.source && p.source.label ? p.source.label : 'HD');
}

function playingLabel(p) {
  return (p.source ? p.source.name + ' · ' : '') + quality(p) +
    '  ·  OK: pausa  ·  ◀▶ 10 s  ·  ⏪⏩ 60 s  ·  ▲▼ servidor  ·  Mantén OK: ficha  ·  Atrás: salir';
}

// Sale del reproductor y abre la ficha de la serie en la web (mismo origen).
// Se puede con el botón azul o manteniendo OK (por si el mando no tiene colores).
function openSite(p) {
  // Si se vino de la web, cerrar ya devuelve a la pagina de la que se partio.
  if (p.item.fromSite) return closePlayer();
  var url = seriesUrl(p.item.slug);
  if (!url) return showHud('No se puede abrir la ficha  ·  Atrás: volver', true);
  window.location.href = url;
}

function togglePlay(p) {
  if (p.video.paused) p.video.play();
  else p.video.pause();
}

function startSource(p, index) {
  if (p.closed) return;
  if (index >= p.sources.length) return showHud('Ningún servidor ha funcionado  ·  Atrás: volver', true);
  if (p.video.currentTime > 0) p.resume = p.video.currentTime;
  stopCapture(p);
  clearTimeout(p.startTimer);
  p.index = index;
  p.source = p.sources[index];
  p.playing = false;
  p.video.removeAttribute('src');
  p.video.load();
  showHud('Probando ' + p.source.name + ' (' + (index + 1) + '/' + p.sources.length + ')…', true);
  if (p.source.kind === 'direct') beginPlayback(p, p.source.url);
  else captureFrom(p, p.source.embed, function (url) {
    if (p.closed) return;
    if (!url) return tryNext(p);
    beginPlayback(p, url);
  });
}

function beginPlayback(p, url) {
  p.video.src = url;
  var promise = p.video.play();
  if (promise && promise.catch) promise.catch(function () {
    clearTimeout(p.startTimer);
    if (!p.closed) showHud('Pulsa OK para reproducir  ·  Atrás: volver', true);
  });
  clearTimeout(p.startTimer);
  p.startTimer = setTimeout(function () {
    if (!p.closed && !p.playing) tryNext(p);
  }, 20000);
}

function tryNext(p) {
  startSource(p, p.index + 1);
}

// Cambio manual de servidor con ▲▼ (sin salir de la lista).
function cycleSource(p, delta) {
  var index = p.index + delta;
  if (index < 0) return showHud('Primer servidor: ' + p.source.name, false);
  if (index >= p.sources.length) return showHud('Último servidor: ' + p.source.name, false);
  startSource(p, index);
}

// Iframe oculto: dentro corre este mismo modulo, saca el video directo y lo manda por postMessage.
function captureFrom(p, embed, done) {
  var frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
  frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;border:0;';
  frame.src = embed;
  p.frame = frame;
  var finished = false;

  function finish(url) {
    if (finished) return;
    finished = true;
    stopCapture(p);
    done(url || '');
  }

  p.onMessage = function (event) {
    if (event.source !== frame.contentWindow) return;
    var data = event.data;
    if (!data || data.__hla !== 'media' || !isMediaUrl(data.url)) return;
    finish(data.url);
  };
  window.addEventListener('message', p.onMessage, false);
  p.frameTimer = setTimeout(function () { finish(''); }, 15000);
  document.body.appendChild(frame);
}

function stopCapture(p) {
  clearTimeout(p.frameTimer);
  p.frameTimer = null;
  if (p.onMessage) {
    window.removeEventListener('message', p.onMessage, false);
    p.onMessage = null;
  }
  if (p.frame && p.frame.parentNode) p.frame.parentNode.removeChild(p.frame);
  p.frame = null;
}

function showHud(text, keep) {
  var p = player;
  if (!p) return;
  p.hud.textContent = text;
  p.hud.style.display = 'block';
  clearTimeout(p.hudTimer);
  if (!keep) p.hudTimer = setTimeout(function () { p.hud.style.display = 'none'; }, 4000);
}

function showStatus() {
  var p = player;
  if (!p) return;
  var v = p.video;
  showHud((v.paused ? '❚❚  ' : '▶  ') + formatTime(v.currentTime) + ' / ' + formatTime(v.duration) +
    '   ·   ' + (p.source ? p.source.name + ' · ' : '') + quality(p) +
    (v.paused ? '   ·   Mantén OK: ficha' : ''), v.paused);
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
  clearTimeout(p.startTimer);
  clearTimeout(p.hold);
  if (p.keyup) document.removeEventListener('keyup', p.keyup, true);
  stopCapture(p);
  // Soltar la fuente libera el descodificador de la tele y corta la descarga.
  p.video.removeAttribute('src');
  p.video.load();
  document.body.removeChild(p.box);
  p.onClose();
}

function onPlayerKey(code, repeat) {
  if (code === KEY.BACK || code === KEY.STOP || code === KEY.ESC) return closePlayer();
  var p = player;
  if (!p || !p.source) return;
  if (code === KEY.BLUE) return openSite(p);
  if (code !== KEY.ENTER) clearTimeout(p.hold);
  var v = p.video;
  if (code === KEY.ENTER) {
    // Tocar OK pausa; mantenerlo (sin soltar) abre la ficha en la web.
    if (repeat) return;
    togglePlay(p);
    clearTimeout(p.hold);
    p.hold = setTimeout(function () { if (player === p) openSite(p); }, 1200);
  } else if (code === KEY.PLAYPAUSE) {
    if (!repeat) togglePlay(p);
  } else if (code === KEY.PLAY) v.play();
  else if (code === KEY.PAUSE) v.pause();
  else if (code === KEY.LEFT) seek(-10);
  else if (code === KEY.RIGHT) seek(10);
  else if (code === KEY.RW) seek(-60);
  else if (code === KEY.FF) seek(60);
  else if (code === KEY.UP) return cycleSource(p, 1);
  else if (code === KEY.DOWN) return cycleSource(p, -1);
  showStatus();
}

// Paginas reales del sitio (ficha, catalogo, episodio...). El navegador de la tele no mueve
// el foco solo: las flechas eligen un enlace o boton, OK lo abre y Atras vuelve, como en el menu.
var SITE_FOCUSABLE = 'a[href], button, input:not([type=hidden]), select, textarea, [data-tv]';
var siteStarted = false;
var RETURN_KEY = 'hla-volver';
var returnHref = '';

function siteShown(node) {
  var r = node.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  if (r.right < 0 || r.left > window.innerWidth) return false;
  var style = window.getComputedStyle(node);
  return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
}

// Enlaces de anuncios fuera: no deben poder seleccionarse (se abririan con OK).
function siteUsable(node) {
  if (!siteShown(node)) return false;
  if (node.disabled || node.getAttribute('aria-disabled') === 'true') return false;
  if (node.tagName === 'A') {
    var href = node.getAttribute('href') || '';
    if (!href || href === '#' || /^javascript:/i.test(href)) return false;
    var host = safeHost(node.href);
    if (host && AD_HOST.test(host)) return false;
  }
  return true;
}

function siteFocusables() {
  var list = document.querySelectorAll(SITE_FOCUSABLE);
  var out = [];
  for (var i = 0; i < list.length; i++) if (siteUsable(list[i])) out.push(list[i]);
  return out;
}

function siteRing() {
  var ring = document.getElementById('tv-ring');
  if (!ring && document.body) {
    ring = document.createElement('div');
    ring.id = 'tv-ring';
    document.body.appendChild(ring);
  }
  return ring;
}

function drawSiteRing() {
  var ring = siteRing();
  if (!ring) return;
  var node = document.activeElement;
  if (!node || node === document.body || node === document.documentElement) {
    ring.style.display = 'none';
    return;
  }
  var r = node.getBoundingClientRect();
  ring.style.cssText = 'display:block;left:' + (r.left - 6) + 'px;top:' + (r.top - 6) + 'px;width:' +
    (r.width + 12) + 'px;height:' + (r.height + 12) + 'px';
}

function siteFocus(node) {
  if (!node) return;
  node.focus();
  var r = node.getBoundingClientRect();
  if (r.top < 120 || r.bottom > window.innerHeight - 60) {
    window.scrollBy(0, r.top + r.height / 2 - window.innerHeight / 2);
  }
  drawSiteRing();
}

// Primero un enlace a una serie/episodio (lo util), despues cualquier cosa enfocable.
function siteFirst() {
  var main = document.querySelector('main') || document.body;
  var media = main ? main.querySelector('a[href^="/media/"]') : null;
  if (media && siteUsable(media)) return media;
  var all = siteFocusables();
  return all.length ? all[0] : null;
}

function focusSiteStart(tries) {
  var active = document.activeElement;
  // Un iframe (el reproductor del sitio, un anuncio) se queda el teclado: se recupera el foco.
  if (active && active !== document.body && active !== document.documentElement && active.tagName !== 'IFRAME') return;
  var first = siteReturn() || siteFirst();
  if (first) {
    returnHref = '';
    siteFocus(first);
  } else if (tries > 0) setTimeout(function () { focusSiteStart(tries - 1); }, 500);
}

function followSiteFocus() {
  var later = function () { setTimeout(drawSiteRing, 0); };
  document.addEventListener('focusin', later, true);
  document.addEventListener('focusout', later, true);
  window.addEventListener('scroll', drawSiteRing, true);
  window.addEventListener('resize', drawSiteRing);
  // Imagenes y contenido que cargan tarde mueven lo seleccionado sin avisar.
  setInterval(function () {
    if (document.activeElement && document.activeElement.tagName === 'IFRAME') focusSiteStart(0);
    drawSiteRing();
  }, 500);
}

function moveSiteFocus(dir) {
  var all = siteFocusables();
  var active = document.activeElement;
  if (!active || all.indexOf(active) === -1) {
    siteFocus(siteFirst());
    return;
  }
  var others = [];
  var rects = [];
  for (var i = 0; i < all.length; i++) {
    if (all[i] === active) continue;
    others.push(all[i]);
    rects.push(all[i].getBoundingClientRect());
  }
  var index = pickNext(active.getBoundingClientRect(), rects, dir);
  if (index >= 0) siteFocus(others[index]);
  else if (dir === 'up' || dir === 'down') window.scrollBy(0, dir === 'up' ? -320 : 320);
}

// Un enlace a un episodio se reproduce aqui mismo, sin el reproductor con anuncios del sitio.
function siteEpisode(node) {
  if (!node || node.tagName !== 'A' || !node.href) return null;
  var path;
  try { path = new URL(node.href).pathname; } catch (e) { return null; }
  return parseEpisodePath(path);
}

// Se recuerda el episodio para dejarlo seleccionado al volver.
function openSiteEpisode(node, episode) {
  try { window.sessionStorage.setItem(RETURN_KEY, node.getAttribute('href')); } catch (e) {}
  window.location.href = watchUrl(episode.slug, episode.number);
}

// La marca vale solo para la pagina a la que se vuelve: se borra al leerla, se use o no.
function takeReturn() {
  try {
    returnHref = window.sessionStorage.getItem(RETURN_KEY) || '';
    window.sessionStorage.removeItem(RETURN_KEY);
  } catch (e) {}
}

// El enlace del episodio del que se acaba de volver, si esta en la pagina.
function siteReturn() {
  if (!returnHref) return null;
  var links = document.querySelectorAll('a[href]');
  for (var i = 0; i < links.length; i++) {
    if (links[i].getAttribute('href') === returnHref && siteUsable(links[i])) return links[i];
  }
  return null;
}

function onSiteKey(e) {
  var code = e.keyCode;
  var active = document.activeElement;
  var typing = !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
  if (code === KEY.BACK || code === KEY.ESC) {
    e.preventDefault();
    if (typing) active.blur();
    else window.history.back();
    return;
  }
  var dir = ARROWS[code];
  if (dir) {
    // Dentro de un campo con texto, izquierda/derecha mueven el cursor.
    if (typing && active.value && (dir === 'left' || dir === 'right')) return;
    e.preventDefault();
    e.stopPropagation();
    moveSiteFocus(dir);
    return;
  }
  if (code === KEY.ENTER) {
    if (typing) return;
    if (active && active !== document.body && active.click) {
      e.preventDefault();
      e.stopPropagation();
      var episode = siteEpisode(active);
      if (episode) {
        openSiteEpisode(active, episode);
        return;
      }
      active.click();
      // Tras abrir otra pagina, deja algo seleccionado para seguir con el mando.
      setTimeout(function () { focusSiteStart(10); }, 800);
    }
  }
}

function startSite() {
  if (siteStarted) return;
  siteStarted = true;
  takeReturn();
  var style = document.createElement('style');
  style.textContent = '*:focus{outline:none !important}' +
    '#tv-ring{position:fixed;display:none;pointer-events:none;border:5px solid #ffb300;' +
    'border-radius:10px;box-sizing:border-box;box-shadow:0 0 0 2px #000,0 0 18px 4px rgba(255,179,0,.7);' +
    'z-index:2147483647}' +
    'iframe[title^="Ads"],iframe[src*="adtng.com"],a[href*="adtng.com"],ins.adsbygoogle,' +
    '.ts-im-container,.ts-im-video-wrapper{display:none !important}';
  (document.head || document.documentElement).appendChild(style);
  document.addEventListener('keydown', onSiteKey, true);
  followSiteFocus();
  setTimeout(function () { focusSiteStart(20); }, 400);
}

// En la pagina del modulo se pinta la interfaz; en el resto del sitio, el mando mueve el foco;
// en los iframes de servidores se saca el video.
if (window === window.top) {
  if (ORIGIN_HOST.test(window.location.hostname)) {
    if (window.location.pathname === '/robots.txt') {
      // TizenBrew puede inyectar antes de que exista el documento.
      (function wait() {
        if (document.body && document.readyState !== 'loading') start();
        else setTimeout(wait, 50);
      })();
    } else {
      (function waitSite() {
        if (document.body) startSite();
        else setTimeout(waitSite, 50);
      })();
    }
  }
} else if (isFrameTarget()) {
  startFrame();
}

})();

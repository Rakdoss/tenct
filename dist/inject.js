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

// /media/<slug> -> slug; cualquier otra ruta, ''.
function parseSeriesPath(path) {
  var m = /^\/media\/([a-z0-9][a-z0-9-]{0,119})\/?$/i.exec(String(path || ''));
  return m ? m[1].toLowerCase() : '';
}

// Varias pulsaciones seguidas suman sobre el destino pendiente y acaban en un solo salto.
function seekTarget(pending, current, delta, duration) {
  var from = typeof pending === 'number' ? pending : current;
  return Math.max(0, Math.min(duration - 1, from + delta));
}

var MAX_FAVORITES = 200;

// Lo guardado se revisa al leerlo: nada corrupto ni caratulas de fuera.
function parseFavorites(text) {
  var list;
  try {
    list = JSON.parse(text);
  } catch (e) {
    return [];
  }
  if (!Array.isArray(list)) return [];
  var out = [];
  for (var i = 0; i < list.length && out.length < MAX_FAVORITES; i++) {
    var item = list[i];
    if (!item || !isSlug(item.slug)) continue;
    var cover = String(item.cover || '');
    out.push({ slug: item.slug, title: cleanTitle(item.title), cover: cover.indexOf(COVER_BASE) === 0 ? cover : '' });
  }
  return out;
}

function findFavorite(list, slug) {
  for (var i = 0; i < list.length; i++) if (list[i].slug === slug) return i;
  return -1;
}

// Si esta, la quita; si no, la pone la primera.
function toggleFavorite(list, media) {
  var out = list.slice();
  var index = findFavorite(out, media.slug);
  if (index >= 0) out.splice(index, 1);
  else out.unshift({ slug: media.slug, title: cleanTitle(media.title), cover: media.cover || '' });
  return out.slice(0, MAX_FAVORITES);
}

// El reproductor propio del sitio recibe .../play/<hash> y saca el HLS de .../m3u8/<hash>.
function m3u8Url(embedUrl) {
  var m = HLS_EMBED.exec(String(embedUrl || ''));
  return m ? HLS_BASE + m[1].toLowerCase() : null;
}

// El CDN solo deja leer la lista de trozos desde su dominio: la pide un iframe oculto alli
// (/robots.txt#<hash>) y la manda a la pagina.
function listFrameUrl(m3u8) {
  var url = String(m3u8 || '');
  return url.indexOf(HLS_BASE) === 0 ? HLS_BASE.replace('/m3u8/', '/robots.txt#') + url.slice(HLS_BASE.length) : '';
}

// Solo una lista cuyos trozos sean del propio CDN.
function isPlaylist(text) {
  if (typeof text !== 'string' || text.length > 500000 || text.indexOf('#EXTM3U') !== 0) return false;
  var host = HLS_BASE.replace('m3u8/', '');
  var lines = text.split(/\r?\n/);
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    var uri = line.charAt(0) === '#' ? (/URI="([^"]*)"/.exec(line) || [])[1] : line;
    if (uri && uri.indexOf(host) !== 0) return false;
  }
  return true;
}

// Top de MyAnimeList (src/listas.js), global o de un genero.
function topList(rows, genre, limit) {
  var out = [];
  for (var i = 0; i < rows.length && out.length < limit; i++) {
    var row = rows[i];
    if (genre && (' ' + row[4] + ' ').indexOf(' ' + genre + ' ') === -1) continue;
    out.push({ slug: row[0], title: row[1], cover: coverUrl(row[2]), score: row[3] });
  }
  return out;
}

// La nota de MyAnimeList que se ensena en la ficha; solo la conocida (las filas de src/listas.js).
function scoreLabel(mal, slug) {
  var i;
  for (i = 0; i < mal.top.length; i++) if (mal.top[i][0] === slug) return '★ ' + mal.top[i][3] + ' en MyAnimeList';
  for (i = 0; i < mal.extra.length; i++) if (mal.extra[i][0] === slug) return '★ ' + mal.extra[i][1] + ' en MyAnimeList';
  return 'Sin nota en MyAnimeList';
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
        // Primero con hls.js (guarda video por delante y por detras); si la tele no puede, el suyo.
        var hls = m3u8Url(item.url);
        if (hls) found[name] = [{ name: name, kind: 'hls', url: hls, label: '1080p' },
          { name: name + ' directo', kind: 'direct', url: hls, label: '1080p' }];
      } else if (/^https:\/\//i.test(item.url)) {
        found[name] = [{ name: name, kind: 'embed', embed: item.url }];
      }
    }
  }
  var out = [];
  for (var j = 0; j < GOOD_SERVERS.length; j++) if (found[GOOD_SERVERS[j]]) out = out.concat(found[GOOD_SERVERS[j]]);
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
    topList: topList, scoreLabel: scoreLabel, cleanTitle: cleanTitle, listFrameUrl: listFrameUrl, isPlaylist: isPlaylist,
    parseSeriesPath: parseSeriesPath, seekTarget: seekTarget, parseFavorites: parseFavorites,
    findFavorite: findFavorite, toggleFavorite: toggleFavorite,
    m3u8Url: m3u8Url, pickSource: pickSource,
    isMediaUrl: isMediaUrl, resolveUrl: resolveUrl, bestVariant: bestVariant, parseServers: parseServers,
    parseLatestEpisodes: parseLatestEpisodes, parseMediaList: parseMediaList,
    parseCatalog: parseCatalog, parseSeries: parseSeries, formatTime: formatTime, pickNext: pickNext
  };
}

// Generado por scripts/listas.js (ranking de MyAnimeList): no editar.
// top: [slug, titulo, id de caratula, nota, generos]; extra: [slug, nota]
var MAL = {"date":"2026-12-14","top":[["imaizuminchi-wa-douyara-gal-no-tamariba-ni-natteru-rashii","Imaizumin-chi wa Douyara Gal no Tamariba ni Natteru Rashii",837,"8.02","ahegao harem orgias tetonas virgenes threesome gal"],["kaede-to-suzu-the-animation","Kaede to Suzu The Animation",894,"7.86","escolares harem maids romance"],["master-piece-the-animation","Master Piece The Animation",427,"7.86","romance tetonas virgenes"],["hatsukoi-time","Hatsukoi Time.",1035,"7.85","ahegao maids vanilla paizuri"],["ane-wa-yan-mama-junyuu-chuu","Ane wa Yan Mama Junyuu Chuu",627,"7.80","incesto milfs tetonas"],["kono-koi-ni-kizuite-the-animation","Kono Koi ni Kizuite The Animation",1018,"7.74","ahegao romance tetonas"],["mankitsu-happening","Mankitsu Happening",11,"7.71","ahegao anal harem juegos-sexuales ninfomania orgias romance tetonas virgenes yuri paizuri gal"],["uchi-no-otouto-maji-de-dekain-dakedo-mi-ni-konai","Uchi no Otouto Maji de Dekain Dakedo Mi ni Konai?",815,"7.70","harem incesto shota tetonas threesome paizuri gal"],["seika-jogakuin-koutoubu-kounin-sao-ojisan","Seika Jogakuin Koutoubu Kounin Sao Oji-san",919,"7.68","ahegao anal escolares harem teacher tetonas virgenes"],["succubus-yondara-haha-ga-kita","Succubus Yondara Haha ga Kita!?",950,"7.67","ahegao casadas milfs shota tetonas vanilla virgenes"],["kyonyuu-ga-futariinai-to-bokkishinai-otto-no-tame-ni-tomodachi-o-tsuretekita-tsuma","Kyonyuu ga Futariinai to Bokkishinai Otto no Tame ni Tomodachi o Tsuretekita Tsuma",1199,"7.63","casadas tetonas"],["shishunki-no-obenkyou","Shishunki no Obenkyou",872,"7.63","vanilla petit romance"],["moto-kare-to-wa-dekinakatta-sex-shite-mo-ii-desu-ka","Moto Kare to wa Dekinakatta Sex Shite mo Ii Desu ka?",1136,"7.62","ahegao tetonas romance"],["garden-takamineke-no-nirinka-the-animation","Garden: Takamine-ke no Nirinka The Animation",887,"7.62","ahegao harem incesto milfs romance tetonas virgenes"],["youkoso-sukebe-elf-no-mori-e-","Youkoso! Sukebe Elf no Mori e",229,"7.62","ahegao harem tetonas vanilla virgenes elfas petit"],["iribitari-gal-ni-manko-tsukawasete-morau-hanashi","Iribitari Gal ni Manko Tsukawasete Morau Hanashi",1089,"7.61","tetonas virgenes paizuri gal ahegao"],["mou-ichido-shitemitai","Mou Ichido, Shitemitai",1190,"7.57","tetonas romance"],["rance-hikari-o-motomete","Rance Hikari o Motomete",17,"7.56","ahegao anal harem juegos-sexuales ninfomania tetonas violacion virgenes"],["sister-breeder","Sister Breeder",1153,"7.55","ahegao juegos-sexuales ninfomania tetonas virgenes threesome paizuri romance escolares"],["eroge-h-mo-game-mo-kaihatsu-zanmai","Eroge! H mo Game mo Kaihatsu Zanmai",23,"7.55","ahegao anal escolares hardcore harem juegos-sexuales ninfomania romance tetonas virgenes yuri bondage paizuri gal"],["fuuki-iin-to-fuuzoku-katsudou","Fuuki Iin to Fuuzoku Katsudou",1123,"7.54","ahegao escolares harem tetonas paizuri"],["incha-couple-ga-you-galtachi-to-sex-training-suru-hanashi","InCha Couple ga You Gal-tachi to Sex Training Suru Hanashi",1085,"7.53","ahegao escolares orgias tetonas yuri threesome paizuri gal"],["kanojo-x-kanojo-x-kanojo","Kanojo X Kanojo X Kanojo",182,"7.52","enfermeras harem romance tetonas vanilla virgenes"],["heart-mark-oome","Heart Mark Oome",1207,"7.49","anal ninfomania shota tetonas violacion virgenes yuri threesome gal"],["reika-wa-karei-na-boku-no-joou-the-animation","Reika wa Karei na Boku no Joou The Animation",1161,"7.49","maids tetonas romance"],["immoral-routine-the-animation","Immoral Routine The Animation",1118,"7.47","tetonas virgenes escolares"],["ijirare-fukushuu-saimin","Ijirare ~Fukushuu Saimin~",759,"7.47","ahegao escolares harem orgias tetonas virgenes"],["eroge-de-subete-wa-kaiketsu-dekiru-the-animation","Eroge de Subete wa Kaiketsu Dekiru! The Animation",826,"7.45","ahegao escolares harem tetonas paizuri"],["isekai-harem-monogatari","Isekai Harem Monogatari",667,"7.45","ahegao harem ninfomania tetonas virgenes elfas threesome paizuri"],["joshi-luck","Joshi Luck!",479,"7.45","romance tetonas"],["ecchi-na-onee-chan-ni-shiboraretai","Ecchi na Onee-chan ni Shiboraretai",438,"7.45","harem incesto romance tetonas"],["sukebe-elf-tanbouki","Sukebe Elf Tanbouki",1006,"7.44","ahegao harem milfs tetonas elfas threesome oyakodon"],["koiito-kinenbi","Koiito Kinenbi",445,"7.44","romance tetonas"],["muttsuri-do-sukebe-tsuyu-gibo-shimai-no-honshitsu-minuite-sex-sanmai","Muttsuri Do Sukebe Tsuyu Gibo Shimai no Honshitsu Minuite Sex Sanmai",269,"7.43","ahegao escolares harem incesto milfs ninfomania tetonas virgenes threesome paizuri gal oyakodon"],["tsugou-no-yoi-sexfriend","Tsugou no Yoi SexFriend",45,"7.42","anal escolares harem juegos-sexuales orgias romance tetonas virgenes yuri"],["baku-ane-the-animation","Baku Ane The Animation",68,"7.41","ahegao escolares harem incesto juegos-sexuales ninfomania romance tetonas virgenes threesome paizuri"],["fela-pure-mitarashi-san-chi-no-jijou","Fela Pure: Mitarashi-san Chi no Jijou",203,"7.41","ahegao escolares incesto ninfomania romance tetonas"],["megane-no-megami","Megane No Megami",425,"7.40","ahegao anal harem incesto tetonas virgenes"],["itadaki-seieki","Itadaki! Seieki",198,"7.40","escolares romance succubus vanilla virgenes paizuri"],["stringendo-my-blow-jober","Stringendo My Blow Jober",104,"7.40","anal ecchi enfermeras escolares juegos-sexuales maids ninfomania romance tetonas virgenes"],["saimin-seishidou","Saimin Seishidou",365,"7.39","ahegao casadas escolares milfs ninfomania tetonas virgenes threesome paizuri oyakodon"],["victorian-maid-maria-no-houshi","Victorian Maid Maria no Houshi",263,"7.39","milfs maids ninfomania tetonas"],["seikatsu-shuukan-the-animation","Seikatsu Shuukan The Animation",394,"7.38","harem romance tetonas"],["maki-chan-to-nau","Maki-chan to Nau",37,"7.38","anal escolares hardcore incesto juegos-sexuales ninfomania romance tetonas virgenes yuri"],["kuroinu-kedakaki-seijo-wa-hakudaku-ni-somaru","Kuroinu Kedakaki Seijo wa Hakudaku ni Somaru",119,"7.38","ahegao anal chikan gore hardcore juegos-sexuales milfs netorare ninfomania orgias softcore violacion virgenes bondage"],["kakurenbo-the-animation","Kakurenbo The Animation",1151,"7.37","romance escolares"],["toshi-densetsu-series","Toshi Densetsu Series",88,"7.37","ahegao anal ecchi escolares gore juegos-sexuales milfs ninfomania romance shota succubus tetonas violacion virgenes bondage petit paizuri"],["kyonyuu-fantasy","Kyonyuu Fantasy",60,"7.37","anal casadas juegos-sexuales tetonas virgenes"],["resort-boin","Resort Boin",86,"7.37","anal ecchi harem orgias romance tetonas virgenes yuri"],["bubble-de-house-de-marumarumaru-the-animation","Bubble de House de Marumarumaru The Animation",1082,"7.36","ahegao harem tetonas vanilla virgenes yuri paizuri"],["boku-ni-sefure-ga-dekita-riyuu","Boku ni Sefure ga Dekita Riyuu",944,"7.35","ahegao casadas escolares shota tetonas vanilla virgenes"],["isekai-kita-node-sukebe-skill-de-zenryoku-ouka-shiyou-to-omou-the-animation","Isekai Kita node Sukebe Skill de Zenryoku Ouka Shiyou to Omou The Animation",964,"7.34","ahegao harem tetonas virgenes"],["shikkoku-no-shaga-the-animation-","Shikkoku No Shaga The Animation",138,"7.34","futanari gore hardcore harem milfs ninfomania orgias romance tetonas violacion virgenes bondage"],["enjo-kouhai","Enjo Kouhai",551,"7.33","romance tetonas vanilla elfas petit paizuri"],["chikan-shita-joshikousei-to-sonogo-musabori-au-you-na-doero-junai","Chikan Shita Joshikousei to Sonogo, Musabori Au you na Doero Junai",641,"7.33","3d chikan ninfomania romance tetonas"],["tsundero","Tsundero",1020,"7.31","ahegao anal escolares orgias tetonas virgenes threesome paizuri gal"],["genkaku-cool-na-sensei-ga-aheboteochi","Genkaku Cool na Sensei ga Aheboteochi",294,"7.31","anal escolares milfs tetonas"],["natsu-to-hako","Natsu to Hako",1180,"7.30","shota tetonas"],["wagaya-no-liliana-san-the-animation","Wagaya no Liliana-san The Animation",366,"7.30","romance tetonas vanilla virgenes"],["katainaka-ni-totsui-de-kita-russia-musume-to-h-shimakuru-ohanashi","Katainaka ni Totsui de Kita Russia Musume to H Shimakuru Ohanashi",216,"7.30","ahegao casadas tetonas paizuri"],["hhh-triple-ecchi","HHH Triple Ecchi",7,"7.30","anal escolares incesto juegos-sexuales tetonas virgenes"],["mizugi-kanojo","Mizugi Kanojo",22,"7.30","enfermeras juegos-sexuales ninfomania orgias romance tetonas virgenes yuri"],["aibeya-the-animation","Aibeya The Animation",515,"7.28","romance tetonas vanilla"],["soushisouai-note-the-animation-","Soushisouai Note The Animation",35,"7.28","escolares ninfomania romance tetonas virgenes yuri"],["swing-out-sisters","Swing Out Sisters",601,"7.28","anal harem maids romance tetonas"],["jk-fuuzoku-gakuensai","JK Fuuzoku Gakuensai",803,"7.27","ahegao escolares harem ninfomania tetonas paizuri gal"],["love-x-holic-miwaku-no-otome-to-hakudaku-kankei-the-animation","Love x Holic: Miwaku no Otome to Hakudaku Kankei The Animation",514,"7.27","escolares harem tetonas virgenes"],["oideyo-mizuryu-kei-land","Oideyo! Mizuryu Kei Land",178,"7.27","hardcore ninfomania orgias tetonas"],["jk-bitch-ni-shiboraretai","JK Bitch ni Shiboraretai",264,"7.27","ahegao tetonas paizuri gal escolares harem"],["ane-yome-quartet","Ane Yome Quartet",57,"7.27","anal ecchi harem incesto milfs maids romance tetonas"],["kimi-omou-koi","Kimi Omou Koi",351,"7.26","romance tetonas virgenes"],["real-eroge-situation-the-animation","Real Eroge Situation! The animation",232,"7.26","escolares harem tetonas virgenes paizuri gal"],["sei-brunehilde-gakuen-shoujo-kishidan-to-junpaku-no-panty-the-animation","Sei Brunehilde Gakuen Shoujo Kishidan to Junpaku no Panty The Animation",175,"7.26","ahegao anal escolares romance tetonas virgenes paizuri"],["hatsu-inu-the-animation","Hatsu Inu The Animation",616,"7.26","enfermeras escolares tetonas"],["bonyuuchan-wa-dashitai","Bonyuu-chan wa Dashitai",978,"7.25","ahegao escolares tetonas vanilla virgenes"],["tsumamigui-3","Tsumamigui 3",159,"7.25","casadas harem milfs romance tetonas yuri"],["lovely-x-cation-the-animation","Lovely x Cation The Animation",180,"7.25","escolares romance tetonas vanilla virgenes"],["koakuma-kanojo","Koakuma Kanojo",12,"7.25","anal escolares futanari incesto juegos-sexuales ninfomania succubus tetonas virgenes yuri"],["joshikousei-no-koshitsuki","Joshikousei no Koshitsuki",558,"7.25","escolares harem ninfomania orgias tetonas"],["oshikake-bakunyuu-gal-harem-seikatsu","Oshikake! Bakunyuu Gal Harem Seikatsu",1170,"7.24","ahegao ninfomania tetonas threesome paizuri gal harem"],["natsuzuma","Natsuzuma",1159,"7.24","ahegao anal casadas milfs netorare tetonas paizuri"],["tsuma-ni-damatte-sokubaikai-ni-ikun-ja-nakatta","Tsuma ni Damatte Sokubaikai ni Ikun ja Nakatta",1025,"7.24","ahegao milfs netorare ninfomania tetonas paizuri"],["mama-x-holic","Mama x Holic",859,"7.24","ahegao harem milfs tetonas"],["sono-hanabira-ni-kuchizuke-wo-anata-to-koibito-tsunagi","Sono Hanabira ni Kuchizuke wo Anata to Koibito Tsunagi",261,"7.24","escolares romance yuri"],["choro-mesu-days","Choro Mesu Days",1162,"7.23","ninfomania tetonas paizuri ahegao"],["boku-no-risou-no-isekai-seikatsu","Boku no Risou no Isekai Seikatsu",1130,"7.23","ahegao virgenes petit"],["overflow","Overflow",536,"7.23","harem tetonas vanilla"],["niizuma-koyomi-the-animation","Niizuma Koyomi The Animation",287,"7.23","harem romance tetonas"],["honoo-no-haramase-oppai-ero-appli-gakuen-the-animation","Honoo no Haramase Oppai Ero Appli Gakuen The Animation",183,"7.23","ahegao escolares harem maids tetonas virgenes"],["stringendo-and-accelerendo-ultimatum-sera","Stringendo and Accelerendo Ultimatum Sera",493,"7.23","escolares romance"],["boku-ni-harem-sefure-ga-dekita-riyuu","Boku ni Harem Sefure ga Dekita Riyuu",1075,"7.22","ahegao anal escolares harem shota tetonas virgenes paizuri gal"],["class-de-otoko-wa-boku-hitori","Class de Otoko wa Boku Hitori!?",977,"7.22","escolares harem tetonas vanilla virgenes"],["yarichin-kateikyoushi-netori-koukoku","Yarichin Kateikyoushi Netori Koukoku",624,"7.22","ahegao casadas milfs netorare tetonas virgenes paizuri oyakodon"],["shishunki-sex","Shishunki Sex",428,"7.22","escolares tetonas virgenes"],["baka-dakedo-chinchin-shaburu-no-dake-wa-jouzu-na-chii-chan","Baka Dakedo Chinchin Shaburu no Dake wa Jouzu na Chii Chan",156,"7.22","ecchi escolares tetonas virgenes"],["fella-hame-lips","Fella Hame Lips",63,"7.22","ahegao anal ecchi escolares hardcore maids tetonas violacion virgenes"],["onaho-kyoushitsu-joshu-zennin-ninshin-keikaku-the-animation","Onaho Kyoushitsu: Joshu Zennin Ninshin Keikaku The Animation",858,"7.21","escolares harem tentaculos"],["pretty-x-cation-2-the-animation","Pretty x Cation 2 The animation",93,"7.21","ecchi escolares romance tetonas virgenes"],["prettycation","Pretty x Cation The animation",91,"7.21","escolares milfs romance teacher tetonas virgenes"],["kyonyuu-elf-oyako-saimin","Kyonyuu Elf Oyako Saimin",861,"7.20","ahegao anal harem milfs ninfomania tetonas virgenes elfas threesome paizuri oyakodon"],["aikagi-the-animation","Aikagi The Animation",410,"7.20","romance tetonas"],["koikishi-purely-kiss-the-animation","Koikishi Purely Kiss The Animation",534,"7.20","harem romance tetonas virgenes"],["sweet-home-h-na-oneesan-wa-suki-desu-ka-","Sweet Home H na Oneesan wa Suki Desu ka?",25,"7.20","anal harem incesto milfs ninfomania orgias tetonas virgenes yuri threesome paizuri oyakodon"],["imouto-bitch-ni-shiboraretai","Imouto Bitch ni Shiboraretai",194,"7.19","ahegao incesto orgias romance tetonas paizuri gal"],["yarimoku-beach-ni-shuugakuryokou-de-the-animation","Yarimoku Beach ni Shuugakuryokou de!! The Animation",152,"7.19","ahegao anal milfs orgias teacher tetonas threesome paizuri"],["succubus-stayed-life-the-animation","Succubus Stayed Life The Animation",684,"7.18","ahegao escolares ninfomania succubus tetonas violacion virgenes"],["dokidoki-little-ooyasan","Dokidoki Little Ooyasan",267,"7.18","juegos-sexuales milfs"],["dorei-usagi-to-anthony","Dorei Usagi to Anthony",123,"7.18","escolares romance tetonas"],["kateikyoushi-no-onee-san-h-no-hensachi-agechaimasu","Kateikyoushi no Onee-san H no Hensachi Agechaimasu",385,"7.18","milfs tetonas"],["konomi-ja-nai-kedo-mukatsuku-ane-to-aishou-batsugun-ecchi","Konomi ja Nai kedo: Mukatsuku Ane to Aishou Batsugun Ecchi",1058,"7.17","incesto tetonas"],["anehame-ore-no-hatsukoi-ga-jisshi-na-wake-ga-nai","Anehame: Ore no Hatsukoi ga Jisshi na Wake ga Nai",874,"7.17","escolares incesto romance tetonas vanilla"],["namaiki-kissuisou-e-youkoso","Namaiki Kissuisou e Youkoso!",273,"7.17","harem tetonas virgenes"],["iinchou-wa-saimin-appli-o-shinjiteru","Iinchou wa Saimin Appli o Shinjiteru",933,"7.16","ahegao escolares tetonas virgenes"],["futabu","Futabu",164,"7.16","escolares futanari juegos-sexuales orgias tetonas virgenes yuri"],["ojou-sama-wa-h-ga-osuki-the-animation","Ojou-sama wa H ga Osuki The Animation",186,"7.16","anal maids ninfomania orgias romance tetonas virgenes"],["tsuma-shibori","Tsuma Shibori",218,"7.16","harem milfs tetonas"],["lover-in-law","Lover in Law",195,"7.16","casadas milfs romance tetonas"],["sora-no-iro-mizu-no-iro","Sora no Iro, Mizu no Iro",470,"7.16","escolares harem romance tetonas"],["lovely-ainachan","Lovely Aina-chan",501,"7.15","escolares"],["kyonyuu-hitozuma-onna-kyoushi-saimin","Kyonyuu Hitozuma Onna Kyoushi Saimin",49,"7.15","anal escolares milfs romance teacher tetonas yuri"],["sei-yariman-gakuen-enkou-nikki","Sei Yariman Gakuen Enkou Nikki",543,"7.15","escolares orgias tetonas"],["honoo-no-haramase-paidol-my-star-gakuen-z-the-animation","Honoo no Haramase Paidol My Star Gakuen Z The Animation",575,"7.14","harem tetonas"],["bot-meets-harem","Boy Meets Harem",503,"7.14","ahegao harem milfs tetonas"],["amanee","Amanee!",453,"7.14","incesto romance teacher"],["harem-time-","Harem Time",433,"7.14","harem romance tetonas"],["ane-summer","Ane Summer!",13,"7.14","anal incesto romance tetonas"],["baka-na-imouto-o-rikou-ni-suru-no-wa-ore-no-xx-dake-na-ken-ni-tsuite","Baka na Imouto o Rikou ni Suru no wa Ore no XX Dake na Ken ni Tsuite",28,"7.13","ahegao anal incesto juegos-sexuales ninfomania romance tetonas virgenes"],["tentacle-and-witches","Tentacle and Witches",358,"7.13","tentaculos tetonas violacion virgenes"],["sex-ga-suki-de-suki-de-daisuki-na-classmate-no-ano-musume","Sex ga Suki de Suki de Daisuki na Classmate no Ano Musume",1086,"7.12","escolares tetonas vanilla"],["fleur-the-animation","Fleur The Animation",1045,"7.12","tetonas vanilla paizuri"],["tiny-evil","Tiny Evil",313,"7.12","romance succubus virgenes petit"],["meikoku-gakuen-jutai-hen","Meikoku Gakuen Jutai Hen",150,"7.12","escolares harem ninfomania orgias teacher tetonas"],["tenioha-onnanoko-datte-honto-ha-ecchi-dayo","Tenioha Onnanoko Datte Honto ha Ecchi Dayo",15,"7.12","escolares harem ninfomania tetonas virgenes"],["pisu-hame","Pisu Hame!",393,"7.12","escolares romance tetonas"],["menkui","Menkui!",389,"7.12","harem maids tetonas"],["mesudachi-the-animation","Mesudachi The Animation",954,"7.11","escolares tetonas vanilla virgenes"],["girls-rush-the-animation","Girls Rush The Animation",876,"7.11","shota tetonas vanilla virgenes"],["tsun-tsun-maid-wa-ero-ero-desu","Tsun Tsun Maid wa Ero Ero Desu",32,"7.11","anal juegos-sexuales maids ninfomania romance tetonas virgenes"],["hatsu-inu-2-the-animation","Hatsu Inu 2 The Animation",617,"7.11","harem romance teacher tetonas"],["nonohara-yuka-no-himitsu-no-haishin","Nonohara Yuka no Himitsu no Haishin",1112,"7.10","ahegao escolares violacion"],["boku-to-joi-no-shinsatsu-nisshi-the-animation","Boku to Joi no Shinsatsu Nisshi The Animation",530,"7.10","enfermeras tetonas yuri"],["chichi-iro-toiki-","Chichi-iro Toiki",105,"7.10","ecchi tetonas virgenes"],["kyonyuu-daikazoku-saimin","Kyonyuu Daikazoku Saimin",215,"7.10","anal casadas harem milfs tetonas yuri threesome paizuri oyakodon"],["katekano-idol-sister","Katekano Idol Sister",124,"7.10","ahegao escolares harem romance tetonas vanilla"],["tropical-kiss","Tropical Kiss",16,"7.10","anal harem romance tetonas virgenes"],["nikuyome-takayanagi-ke-no-hitobito","Nikuyome Takayanagi Ke no Hitobito",620,"7.10","anal harem incesto milfs netorare ninfomania orgias romance tetonas"],["tsunpuri","Tsunpuri",154,"7.09","maids tetonas paizuri"],["kafun-shoujo-chuuihou","Kafun Shoujo Chuuihou!",424,"7.09","futanari maids orgias tetonas"],["boku-wa-chiisana-inma-no-shimobe","Boku wa Chiisana Inma no Shimobe",928,"7.08","harem ninfomania succubus petit"],["okusama-wa-moto-yariman","Okusama wa Moto Yariman",403,"7.08","harem milfs romance tetonas"],["imouto-paradise-2","Imouto Paradise! 2",143,"7.08","harem incesto tetonas virgenes"],["modaete-yo-adamkun","Modaete yo, Adam-kun",1036,"7.08","escolares harem teacher tetonas virgenes threesome paizuri"],["tayu-tayu","Tayu Tayu",293,"7.07","escolares romance tetonas"],["fault-","Fault",483,"7.07","escolares harem tetonas"],["jashin-shoukan-inran-kyonyuu-oyako-ikenie-gishiki","Jashin Shoukan: Inran Kyonyuu Oyako Ikenie Gishiki",844,"7.07","ahegao anal harem milfs maids ninfomania tetonas virgenes threesome paizuri oyakodon"],["boku-to-nurse-no-kenshuu-nisshi-the-animation","Boku to Nurse no Kenshuu Nisshi The Animation",341,"7.06","enfermeras romance"],["rennyuu-order-okawari-the-animation","Rennyuu Order: Okawari The Animation",1063,"7.06","ahegao romance shota tetonas vanilla paizuri"],["koinaka-koinaka-de-hatsukoi-x-nakadashi-sexual-life-the-animation","Koinaka Koinaka de Hatsukoi x Nakadashi Sexual Life The Animation",286,"7.05","anal harem romance"],["kateikyoushi-no-oneesan-2","Kateikyoushi no Onee-san 2",798,"7.05","harem tetonas"],["seiyoku-tsuyotsuyo-the-animation","Seiyoku Tsuyotsuyo The Animation",1078,"7.04","ahegao escolares virgenes gal"],["gaki-ni-modotte-yarinaoshi","Gaki ni Modotte Yarinaoshi!!!",361,"7.04","ahegao casadas escolares milfs shota tetonas virgenes petit paizuri oyakodon"],["ano-danchi-no-tsuma-tachi-wa-the-animation","Ano Danchi no Tsuma-tachi wa... The Animation",411,"7.04","juegos-sexuales milfs netorare tetonas bondage"],["gakuen-de-jikan-yo-tomare","Gakuen de Jikan yo Tomare",29,"7.03","anal escolares hardcore tetonas violacion virgenes"],["1ldk-jk-ikinari-doukyo-micchaku-hatsu-ecchi","1LDK+JK Ikinari Doukyo? Micchaku!? Hatsu Ecchi!!?",1009,"7.03","escolares romance virgenes"],["oppai-no-ouja-48","Oppai no Ouja 48",56,"7.02","anal ecchi enfermeras escolares harem incesto maids orgias romance tetonas virgenes yuri"],["kyonyuu-princess-saimin","Kyonyuu Princess Saimin",586,"7.02","ahegao harem milfs tetonas threesome paizuri oyakodon"],["soikano-gyutto-dakishimete-the-animation","Soikano Gyutto Dakishimete The Animation",312,"7.02","romance tetonas"],["shoujo-kara-shoujo-e","Shoujo kara Shoujo e…",582,"7.02","milfs romance tetonas virgenes"],["rin-x-sen-ran-sem-cross-mix","Rin x Sen + Ran -> Sem: Cross Mix",317,"7.02","orgias tetonas violacion"],["tenioha-2-nee-motto-ecchi-na-koto-ippai-shiyo-the-animation","Tenioha! 2: Nee, Motto Ecchi na Koto Ippai Shiyo? The Animation",439,"7.02","escolares harem tetonas"],["kaachan-no-tomodachi-ni-shikotteru-tokoro-mirareta-the-animation","Kaa-chan no Tomodachi ni Shikotteru Tokoro Mirareta. The Animation",724,"7.02","ahegao romance tetonas vanilla"],["mayohiga-no-onee-san-the-animation","Mayohiga no Onee-san The Animation",160,"7.02","harem juegos-sexuales maids ninfomania orgias romance shota tetonas virgenes yuri"],["real-eroge-situation-2-the-animation","Real Eroge Situation! 2 The Animation",762,"7.02","ahegao escolares harem tetonas virgenes"],["kazoku-haha-to-shimai-no-kyousei","Kazoku Haha to Shimai no Kyousei",820,"7.02","casadas harem incesto milfs tetonas paizuri oyakodon"],["sentakuya-shinchan","Sentakuya Shin-chan",554,"7.01","harem milfs tetonas bondage"],["ikkyuu-nyuukon-","Ikkyuu Nyuukon",199,"7.01","escolares harem tetonas virgenes threesome paizuri"],["gomu-o-tsukete-to-iimashita-yo-ne","Gomu o Tsukete to Iimashita yo ne...",1101,"7.01","escolares tetonas paizuri"],["dekakute-ecchi-na-ore-no-ane","Dekakute Ecchi na Ore no Ane",649,"7.01","ahegao harem incesto tetonas"],["iizuka-senpai-x-blazer-ane-kyun-yori-the-animation-","Iizuka-senpai x Blazer Ane Kyun! Yori The Animation",54,"7.01","escolares romance tetonas vanilla virgenes"],["miboujin-nikki","Miboujin Nikki",481,"7.01","milfs teacher tetonas"],["nudist-beach-ni-shuugakuryokou","Nudist Beach ni Shuugakuryokou",151,"7.01","anal escolares milfs ninfomania orgias tetonas"],["himawari-ga-yoru-ni-saku","Himawari ga Yoru ni Saku",734,"7.01","ahegao anal casadas juegos-sexuales netorare ninfomania tetonas paizuri"],["muchi-muchi-kyousei-seichouchuu-","Muchi Muchi Kyousei Seichouchuu!!!",282,"7.00","harem tetonas virgenes yuri"],["mitasarete-mezameru-asa-ni-jimi-na-choushoku-wo-the-animation","Mitasarete Mezameru Asa ni, Jimi na Choushoku wo The Animation",1046,"6.99","romance tetonas vanilla"],["torokase-orgasm-the-animation","Torokase Orgasm The Animation",854,"6.99","ahegao incesto romance shota tetonas vanilla virgenes"],["kakushi-dere","Kakushi Dere",310,"6.99","escolares incesto romance tetonas vanilla virgenes"],["nee-chanto-shiyou-yo","Nee Chanto Shiyou Yo!",614,"6.99","harem milfs romance tetonas"],["chijoku-no-seifuku","Chijoku no Seifuku",574,"6.98","ahegao casadas harem milfs ninfomania tetonas virgenes"],["chu-shite-agechau-oshikake-onee-san-no-seikou-chiryou","Chu Shite Agechau: Oshikake Onee-san no Seikou Chiryou",444,"6.98","harem incesto tetonas"],["oppai-gakuen-marching-band-bu","Oppai Gakuen Marching Band Bu!",663,"6.98","ahegao escolares harem tetonas"],["makai-kishi-ingrid","Makai Kishi Ingrid",280,"6.98","anal orgias tentaculos tetonas violacion bondage"],["fault-service-aratanaru-rival","Fault!! Service Aratanaru Rival",647,"6.97","harem romance tetonas"],["hajimete-no-hitozuma","Hajimete no Hitozuma",619,"6.97","ahegao casadas netorare tetonas paizuri gal oyakodon"],["shikijou-kyoudan","Shikijou Kyoudan",569,"6.97","escolares milfs tetonas"],["energy-kyouka","Energy Kyouka",44,"6.97","anal casadas escolares incesto milfs maids ninfomania orgias tetonas yuri"],["kiniitta-chitsu-ni-ikinari-nakadashi-ok-na-resort-shima-","Kiniitta Chitsu ni Ikinari Nakadashi OK na Resort Shima",189,"6.96","ahegao harem ninfomania orgias tetonas"],["kangoku-senkan","Kangoku Senkan",247,"6.96","anal tetonas violacion bondage"],["hinagiku-virgin-lost-club-e-youkoso","Hinagiku Virgin Lost Club e Youkoso",383,"6.95","escolares harem incesto tetonas virgenes"],["natural-vacation-the-animation","Natural Vacation The Animation",350,"6.95","romance tetonas virgenes"],["marshmallow-imouto-succubus","Marshmallow Imouto Succubus",48,"6.95","ecchi enfermeras escolares harem incesto juegos-sexuales milfs ninfomania romance tetonas virgenes yuri"],["kyonyuu-try-tanki-shuuchuu-chichi-momi-lesson","Kyonyuu Try! Tanki Shuuchuu Chichi Momi Lesson",270,"6.95","escolares harem tetonas"],["houkago-no-yuutousei","Houkago no Yuutousei",265,"6.95","escolares ninfomania tetonas virgenes"],["green-eyes-ane-kyun-yori-the-animation-","Green Eyes Ane Kyun! Yori The Animation",130,"6.95","ecchi escolares incesto tetonas virgenes"],["kimekoi-takane-no-hana-to-osananajimi-ga-kimatta-riyuu","Kimekoi! Takane no Hana to Osananajimi ga Kimatta Riyuu",196,"6.95","enfermeras escolares ninfomania romance vanilla virgenes"],["anejiru-2","Anejiru 2",692,"6.94","harem incesto tetonas"],["sakusei-byoutou-the-animation","Sakusei Byoutou The Animation",814,"6.94","ahegao enfermeras shota tetonas virgenes"],["ane-koi","Ane Koi",612,"6.94","escolares incesto romance tetonas vanilla virgenes"],["spocon","Spocon!",637,"6.94","escolares harem tetonas"],["anejiru","Anejiru",660,"6.94","harem incesto tetonas"],["stretta-the-animation","Stretta the Animation",523,"6.94","anal escolares"],["shiranai-koto-shiritai-no","Shiranai Koto Shiritai no?",1113,"6.94","ahegao tetonas paizuri"],["ochi-mono-rpg-seikishi-luvilias-","Ochi Mono RPG Seikishi Luvilias",457,"6.94","tetonas violacion virgenes"],["kutsujoku","Kutsujoku",496,"6.94","escolares harem milfs tetonas violacion"],["chizuruchan-kaihatsu-nikki","Chizuru-chan Kaihatsu Nikki",856,"6.93","ahegao escolares tetonas violacion virgenes bondage"],["mesu-kyoushi-4-kegasareta-kyoudan","Mesu Kyoushi 4: Kegasareta Kyoudan",125,"6.93","escolares teacher tetonas violacion virgenes bondage"],["nuki-doki-tenshi-to-akuma-no-sakusei-battle","Nuki Doki! Tenshi To akuma no Sakusei Battle",134,"6.93","escolares romance succubus tetonas"],["ojousama-yomeiri-kousou","Ojousama Yomeiri Kousou!",502,"6.93","escolares romance"],["oideyo-shiritsu-yarima-x-rigakuen","Oideyo! Shiritsu Yarima x Rigakuen",84,"6.93","anal ecchi escolares harem orgias tetonas violacion virgenes bondage"],["one-shota-one-the-animation","One → Shota ← One The Animation",725,"6.93","ahegao shota tetonas vanilla"],["kyonyuu-reijou-mc-gakuen","Kyonyuu Reijou Mc Gakuen",137,"6.93","escolares harem tetonas violacion virgenes"],["aneimo","Aneimo",368,"6.92","romance tetonas"],["oyasumi-sex","Oyasumi Sex",323,"6.92","incesto petit"],["aku-no-onna-kanbu-full-moon-night-r","Aku no Onna Kanbu: Full Moon Night R",707,"6.92","ahegao futanari harem tetonas"],["anata-dake-konbanwa","Anata Dake Konbanwa",291,"6.92","escolares hardcore orgias tetonas"],["oni-chichi-rebuild","Oni chichi",1,"6.91","anal incesto"],["watashi-ga-toriko-ni-natte-yaru","Watashi ga Toriko ni Natte Yaru",415,"6.91","escolares teacher tetonas"],["amakano","Amakano",67,"6.91","casadas escolares romance tetonas vanilla virgenes"],["bloods-inraku-no-ketsuzoku-2","Bloods: Inraku no Ketsuzoku 2",386,"6.91","incesto tetonas"],["enkou-jk-bitch-gal-ojisan-to-namapako-seikatsu","Enkou JK Bitch Gal: Ojisan to Namapako Seikatsu",235,"6.91","ahegao escolares ninfomania tetonas paizuri gal"],["tennen-koi-iro-alcohol","Tennen Koi Iro Alcohol",275,"6.90","incesto romance shota tetonas"],["heartful-maman-the-animation","Heartful Maman The Animation",204,"6.90","casadas milfs ninfomania tetonas"],["suketto-sanjou","Suketto Sanjou!!",603,"6.90","escolares harem tetonas"],["shoujo-x-shoujo-x-shoujo-the-animation","Shoujo x Shoujo x Shoujo The Animation",537,"6.90","harem tetonas virgenes"],["nariyuki-papakatsu-girls-the-animation","Nariyuki Papakatsu Girls!! The Animation",239,"6.90","ninfomania tetonas"],["love-selection","Love Selection",526,"6.89","tetonas vanilla"],["maid-kyouiku-botsuraku-kizoku-rurikawa-tsubaki-the-animation","Maid Kyouiku. Botsuraku Kizoku Rurikawa Tsubaki The Animation",999,"6.89","ahegao maids tetonas violacion virgenes"],["pandra-the-animation","Pandra the Animation",80,"6.89","anal escolares futanari hardcore orgias tentaculos tetonas violacion virgenes yuri bondage"],["shoujo-tachi-no-sadism-the-animation","Shoujo-tachi no Sadism The Animation",103,"6.89","escolares harem ninfomania orgias romance virgenes"],["shocking-pink","Shocking Pink",418,"6.89","harem tetonas"],["3ping-lovers","3Ping Lovers!",121,"6.89","harem juegos-sexuales milfs tetonas"],["drop-out","Drop Out",31,"6.89","anal escolares hardcore juegos-sexuales ninfomania orgias romance tetonas violacion virgenes bondage"],["tamashii-insert-","Tamashii Insert",161,"6.89","escolares incesto tetonas virgenes"],["isekai-yarisaa","Isekai Yarisaa",904,"6.89","ahegao anal orgias tetonas violacion virgenes"],["kyonyuu-onna-senshi-dogeza-saimin","Kyonyuu Onna Senshi Dogeza Saimin",910,"6.89","ahegao harem ninfomania orgias tetonas"],["residence","Residence",148,"6.88","futanari maids ninfomania tetonas violacion yuri"],["kegareboshi","Kegareboshi",1178,"6.88","ahegao anal netorare ninfomania orgias tetonas violacion virgenes threesome paizuri"],["sei-yariman-sisters-pakopako-nikki","Sei Yariman Sisters Pakopako Nikki",472,"6.88","incesto tetonas"],["ura-jutaijima","Ura Jutaijima",251,"6.88","anal harem ninfomania tetonas"],["majuu-jouka-shoujo-utea-","Majuu Jouka Shoujo Utea",162,"6.88","ahegao anal futanari milfs orgias tentaculos tetonas violacion virgenes"],["renai-fuyou-gakuha-the-animation-","Renai Fuyou Gakuha The Animation",14,"6.87","escolares tetonas virgenes yuri"],["taimanin-asagi","Taimanin Asagi",109,"6.87","anal ecchi hardcore harem incesto juegos-sexuales milfs ninfomania orgias romance tentaculos tetonas violacion virgenes bondage"],["koi-maguwai","Koi Maguwai",379,"6.87","romance tetonas"],["shabura-rental-ecchi-na-onee","Shabura Rental Ecchi na Onee",26,"6.87","anal harem incesto romance tetonas"],["oniichan-asa-made-zutto-gyutte-shite","Onii-chan Asa made Zutto Gyutte Shite!",570,"6.87","harem incesto romance vanilla petit"],["imaria","Imaria",1081,"6.86","ahegao netorare orgias tetonas virgenes paizuri"],["yokujou-bazooka","Yokujou Bazooka",34,"6.86","anal escolares juegos-sexuales ninfomania romance tetonas violacion virgenes"],["kyonyuu-kazoku-saimin","Kyonyuu Kazoku Saimin",562,"6.86","ahegao casadas harem milfs tetonas threesome paizuri oyakodon"],["succubus-appli-gakuen-sai","Succubus Appli: Gakuen Sai",835,"6.86","ahegao escolares harem succubus tetonas"],["accelerando-datenshi-tachi-no-sasayaki-","Accelerando Datenshi tachi no Sasayaki",435,"6.86","tetonas violacion virgenes"],["aneki-my-elder-sweet-sister","Aneki... My elder Sweet Sister",414,"6.86","harem incesto tetonas"],["imouto-wa-gal-kawaii","Imouto wa Gal Kawaii",970,"6.86","escolares incesto tetonas gal"],["majo-wa-kekkyoku-sono-kyaku-to-the-animation","Majo wa Kekkyoku Sono Kyaku to The Animation",976,"6.86","ahegao tetonas vanilla virgenes"],["uchuu-kaizoku-sara","Uchuu Kaizoku Sara",228,"6.85","ahegao anal futanari orgias tetonas violacion yuri"],["junk-landa","Junk Landa",462,"6.85","tetonas"],["hitozuma-kasumisan","Hitozuma Kasumi-san",568,"6.85","milfs tetonas"],["showtime-uta-no-oneesan-datte-shitai-2","Showtime! Uta no Onee-san Datte Shitai 2",955,"6.85","romance tetonas vanilla"],["eromanga-mitai-na-koi-shiyou","Eromanga Mitai na Koi Shiyou",597,"6.85","ahegao harem tetonas"],["shinkyoku-no-grimoire","Shinkyoku no Grimoire",259,"6.85","futanari tentaculos tetonas virgenes"],["kimi-ga-suki","Kimi ga Suki",735,"6.85","escolares romance vanilla"],["anoko-to-iikoto","Anoko to Iikoto",511,"6.84","escolares incesto romance tetonas"],["himesama-gentei","Hime-Sama Gentei!",673,"6.84","harem tetonas"],["suki-de-suki-de-suki-de-the-animation","Suki de Suki de Suki de The Animation",572,"6.84","incesto virgenes petit"],["imouto-to-sono-yuujin-ga-ero-sugite-ore-no-kokan-ga-yabai","Imouto to Sono Yuujin ga Ero Sugite Ore no Kokan ga Yabai",115,"6.84","ecchi escolares harem romance tetonas virgenes"],["milk-junkie","Milk Junkie",902,"6.83","harem incesto romance tetonas"],["oniisan-ohitori-desu-ka","Onii-san... Ohitori desu ka?",1100,"6.83","ahegao tetonas"],["koutetsu-no-majo-annerose","Koutetsu no Majo Annerose",211,"6.82","ahegao anal hardcore maids orgias succubus tetonas virgenes"],["yokorenbo-immoral-mother","Yokorenbo Immoral Mother",405,"6.82","milfs tetonas violacion"],["akane-wa-tsumare-somerareru","Akane wa Tsumare Somerareru",862,"6.82","ahegao anal escolares netorare ninfomania orgias teacher tetonas violacion virgenes paizuri"],["oppai-heart-kanojo-wa-kedamono-hatsujouki","Oppai Heart Kanojo wa Kedamono Hatsujouki!",602,"6.82","escolares romance tetonas"],["papa-love","Papa Love",10,"6.82","anal escolares incesto tetonas virgenes"],["tonari-no-ie-no-anettesan-the-animation","Tonari no Ie no Anette-san The Animation",552,"6.82","romance tetonas vanilla"],["shoujo-ramune","Shoujo Ramune",58,"6.81","anal incesto juegos-sexuales violacion virgenes petit"],["kichiku-oyako-choukyou-nikki","Kichiku Oyako Choukyou Nikki",97,"6.81","anal casadas escolares harem incesto juegos-sexuales milfs ninfomania orgias tetonas violacion virgenes yuri bondage"],["shoukoujo-the-animation","Shoukoujo The Animation",476,"6.81","romance petit"],["shimaizuma","Shimaizuma",658,"6.81","harem milfs maids orgias tetonas"],["himekishi-lilia","Himekishi Lilia",1026,"6.81","ahegao anal tentaculos tetonas violacion bondage elfas paizuri"],["ran-sem-hakudaku-delmo-tsuma-no-miira-tori","Ran-Sem: Hakudaku Delmo Tsuma no Miira Tori",321,"6.80","orgias tetonas violacion"],["shounen-ga-otona-ni-natta-natsu","Shounen ga Otona ni Natta Natsu",1087,"6.80","ahegao shota tetonas virgenes paizuri"],["showtime-uta-no-oneesan-datte-shitai","Showtime! Uta no Onee-san Datte Shitai",853,"6.79","romance tetonas vanilla"],["demon-busters-ecchi-na-ecchi-na-demon-taiji","Demon Busters Ecchi na Ecchi na Demon Taiji",710,"6.79","anal harem tentaculos tetonas"],["makochan-kaihatsu-nikki","Mako-chan Kaihatsu Nikki",828,"6.79","ahegao anal escolares netorare ninfomania tetonas virgenes"],["bible-black-only","Bible Black Only",818,"6.79","escolares futanari hardcore tetonas bondage"],["jutaijima","Jutaijima",52,"6.79","anal ecchi escolares hardcore harem juegos-sexuales ninfomania teacher tetonas violacion virgenes yuri"],["issho-ni-h-shiyo","Issho ni H Shiyo!",432,"6.78","romance tetonas virgenes"],["mama-katsu","Mama Katsu!",962,"6.78","harem milfs tetonas"],["furueru-kuchibiru-fuzzy-lips","Furueru Kuchibiru FUZZY LIPS",47,"6.78","anal ecchi escolares romance virgenes"],["paizuri-cheerleader-vs-sakunyuu-ouendan","Paizuri Cheerleader VS Sakunyuu Ouendan",296,"6.78","escolares harem tetonas"],["oyakodon-oppai-tokumori-bonyuu-tsuyudaku","Oyakodon Oppai Tokumori Bonyuu Tsuyudaku",449,"6.78","harem milfs romance tetonas"],["cafe-junkie","Cafe Junkie",467,"6.78","harem maids romance tetonas virgenes"],["please-rape-me","Please Rape Me",464,"6.78","tetonas violacion"],["15-bishoujo-hyouryuuki-","15 Bishoujo Hyouryuuki",300,"6.78","escolares harem tetonas"],["gogo-no-kouchou-junai-mellow-yori","Gogo no Kouchou Junai Mellow yori",480,"6.77","casadas milfs tetonas"],["mrs-junkie","Mrs. Junkie",690,"6.77","milfs tetonas"],["3-piece-the-animation","3 Piece The Animation",971,"6.77","ahegao milfs tetonas"],["mou-hasamazu-ni-wa-irarenai-hoshi-ni-onegai-shitara-konna-ni-okkiku-nacchatta","Mou Hasamazu ni wa Irarenai: Hoshi ni Onegai Shitara Konna ni Okkiku Nacchatta!",381,"6.77","escolares orgias tetonas virgenes"],["kyonyuu-jk-ga-ojisan-chinpo-to-jupojupo-iyarashii-sex-shitemasu","Kyonyuu JK ga Ojisan Chinpo to Jupojupo Iyarashii Sex Shitemasu",314,"6.77","escolares incesto orgias tetonas"],["okusama-no-kaifukujutsu-the-animation","Okusama no Kaifukujutsu The Animation",1010,"6.77","ahegao tetonas vanilla"],["kanpeki-ojou-sama-no-watakushi-ga-dogeza-de-mazo-ochisuru-choroin-na-wakenai-desu-wa","Kanpeki Ojou-sama no Watakushi ga Dogeza de Mazo Ochisuru Choroin na Wakenai Desu wa!",364,"6.77","escolares tetonas virgenes"],["boku-to-misaki-sensei","Boku to Misaki-sensei",142,"6.77","romance shota teacher virgenes"],["yuutousei-ayaka-no-uraomote","Yuutousei Ayaka no Uraomote",718,"6.77","teacher tetonas vanilla"],["youma-shoukan-e-youkoso","Youma Shoukan e Youkoso",553,"6.77","harem succubus tetonas"],["hyoudou-ibuki-kanpeki-ibuki-kaichou-ga-kousoku-do-m-na-wake","Hyoudou Ibuki: Kanpeki Ibuki Kaichou ga Kousoku Do M!? na Wake",19,"6.77","anal escolares juegos-sexuales tetonas bondage"],["bust-to-bust-chottokurai-kusatteru-no-ga-umaindesu-yo","Bust to Bust Chottokurai Kusatteru no ga Umaindesu yo?",243,"6.76","escolares romance tetonas"],["alignment-you-you-the-animation","Alignment You! You! The Animation",284,"6.76","anal futanari romance"],["ero-manga-h-mo-manga-mo-step-up","Ero Manga! H mo Manga mo Step-up",117,"6.76","ahegao anal harem juegos-sexuales tetonas"],["ryou-seibai-gakuen-bishoujo-seisai-hiroku-","Ryou Seibai! Gakuen Bishoujo Seisai Hiroku",302,"6.76","escolares tetonas virgenes"],["kanojo-face-the-animation","Kanojo Face The Animation",1109,"6.76","escolares romance tetonas"],["otome-domain-the-animation","Otome Domain: The Animation",191,"6.76","escolares romance tetonas virgenes"],["sex-friend-osananajimi-shojo-to-doutei-wa-hazukashii-tte-minna-ga-iu-kara-the-animation","Sex Friend Osananajimi Shojo to Doutei wa Hazukashii tte Minna ga Iu kara The Animation",626,"6.76","ahegao anal romance tetonas"],["hime-sama-love-life","Hime-sama Love Life!",430,"6.76","anal romance tetonas"],["mama-puri","Mama puri!?",246,"6.75","juegos-sexuales orgias romance"],["kanojo-wa-hanayome-kouhosei","Kanojo wa Hanayome Kouhosei",441,"6.75","harem tetonas"],["kiriya-hakushakuke-no-roku-shimai","Kiriya Hakushakuke no Roku Shimai",450,"6.75","harem incesto romance tetonas"],["love-2-quad","Love 2 Quad",680,"6.75","escolares harem teacher tetonas virgenes"],["shikiyoku-infinite","Shikiyoku INFINITE",683,"6.75","ahegao milfs ninfomania orgias tetonas"],["muramatasan-no-himitsu","Muramata-san no Himitsu",657,"6.75","romance tetonas virgenes"],["gibo-no-toiki","Gibo no Toiki",564,"6.75","milfs tetonas"],["imouto-paradise-3","Imouto Paradise 3!",253,"6.75","harem incesto romance tetonas"],["aku-no-onna-kanbu-full-moon-night","Aku no Onna Kanbu: Full Moon Night",632,"6.74","harem tetonas"],["kanojo-wa-dare-to-demo-sex-suru","Kanojo wa Dare to demo Sex Suru",283,"6.74","escolares ninfomania tetonas"],["pure-pure-pero-pero-princess","Pure Pure Pero Pero Princess",1145,"6.73","ahegao casadas tetonas paizuri oyakodon"],["school","School",782,"6.73","anal escolares harem teacher tetonas"],["soushi-souai-junai-mellow-yori","Soushi Souai Junai Mellow yori",670,"6.73","escolares tetonas vanilla virgenes"],["nama-lo-re-furachimono-the-animation","Nama Lo Re: Furachimono The Animation",589,"6.73","ahegao virgenes petit"],["soukan-yuugi","Soukan Yuugi",622,"6.73","harem incesto milfs tetonas"],["rensa-byoutou","Rensa Byoutou",165,"6.73","ahegao anal chikan enfermeras harem milfs netorare tetonas violacion virgenes yuri"],["kimi-no-mana-wa-rina-witch","Kimi no Mana wa Rina Witch",95,"6.72","ahegao anal ecchi escolares harem juegos-sexuales ninfomania romance tetonas virgenes"],["namanaka-hyaku-percent","Namanaka Hyaku Percent!",749,"6.72","ahegao escolares harem tetonas vanilla petit"],["junjou-shoujo-et-cetera","Junjou Shoujo Et Cetera",363,"6.72","escolares romance tetonas"],["shoujo-kyouiku-re","Shoujo Kyouiku RE",440,"6.72","escolares virgenes petit"],["bangable-girl-train-sex","Bangable Girl! Train Sex",555,"6.71","ahegao chikan escolares harem ninfomania orgias tetonas"],["gakuen-saimin-reido","Gakuen Saimin Reido",50,"6.71","anal escolares hardcore harem juegos-sexuales teacher tetonas violacion"],["honoo-no-haramase-doukyuusei","Honoo no Haramase Doukyuusei",354,"6.71","escolares harem tetonas"],["princess-lover","Princess Lover!",371,"6.71","harem romance tetonas"],["aku-no-onna-kanbu","Aku no Onna Kanbu",413,"6.71","harem orgias tetonas virgenes"],["yumemiru-otome","Yumemiru Otome",1096,"6.71","ahegao netorare violacion virgenes threesome paizuri escolares"],["anettesan-to-lilianasan-the-animation","Anette-san to Liliana-san The Animation",836,"6.71","ahegao tetonas vanilla"],["cleavage","Cleavage",367,"6.71","tetonas"],["dokidoki-oyako-lesson-oshiete-h-na-obenkyou","Dokidoki Oyako Lesson Oshiete H na Obenkyou",674,"6.71","harem milfs tetonas virgenes petit"],["gyakuten-majo-saiban-chijo-na-majo-ni-sabakarechau-the-animation","Gyakuten Majo Saiban: Chijo na Majo ni Sabakarechau The Animation",475,"6.70","ahegao juegos-sexuales tetonas vanilla"],["reikan-shoujo-gaiden-toilet-no-hanakosan-vs-kukkyou-taimashi-akuochi-manko","Reikan Shoujo Gaiden Toilet no Hanako-san vs Kukkyou Taimashi Akuochi Manko",763,"6.70","escolares hardcore tetonas violacion petit"],["brandish","Brandish",485,"6.70","succubus tetonas"],["knight-of-erin","Knight of Erin",721,"6.70","ahegao tetonas violacion petit"],["daisuki-na-haha","Daisuki na Haha",290,"6.70","incesto milfs tetonas bondage"],["ane-chijo-max-heart","Ane Chijo Max Heart",303,"6.70","escolares incesto tetonas virgenes"],["yakata-kannou-kitan-sub","Yakata Kannou Kitan",214,"6.70","harem milfs maids tetonas"],["jitaku-keibiin","Jitaku Keibiin",145,"6.70","ahegao anal casadas escolares milfs tetonas violacion virgenes threesome paizuri oyakodon"],["ane-to-boin","Ane to Boin",579,"6.70","harem tetonas"],["tensei-kendo-no-harem-colosseum","Tensei Kendo no Harem Colosseum",167,"6.70","harem romance tetonas virgenes"],["yabai-fukushuu-yami-site-","Yabai! Fukushuu Yami Site",206,"6.69","anal hardcore juegos-sexuales tetonas violacion bondage"],["harem-camp","Harem Camp!",936,"6.69","harem tetonas"],["uhou-renka","Uhou Renka",559,"6.69","harem tetonas"],["kuro-ai","Kuro Ai",172,"6.69","ahegao anal hardcore harem netorare tetonas violacion virgenes bondage"],["toromitsu-musume","Toromitsu Musume",849,"6.69","harem virgenes petit"],["uwaki-to-honki-the-animation","Uwaki to Honki The Animation",704,"6.69","netorare tetonas vanilla"],["pinkerton-","Pinkerton",135,"6.69","ahegao anal chikan escolares hardcore juegos-sexuales orgias tetonas violacion virgenes bondage"],["nee-shiyo","Nee,... Shiyo",231,"6.68","escolares incesto tetonas"],["helter-skelter-hakudaku-no-mura","Helter Skelter: Hakudaku no Mura",222,"6.68","anal orgias tetonas violacion virgenes"],["muma-no-machi-cornelica","Muma no Machi Cornelica",342,"6.68","harem succubus tetonas"],["kyonyuu-dosukebe-gakuen","Kyonyuu Dosukebe Gakuen",315,"6.68","escolares harem tetonas virgenes"],["kiss-hug","Kiss Hug",532,"6.68","romance tetonas"],["jk-to-ero-konbini-tenchou-","JK to Ero Konbini Tenchou",90,"6.67","anal tetonas violacion virgenes"],["jewelry-the-animation","Jewelry the animation",223,"6.67","romance"],["oni-chi-chi-2","Oni Chi Chi 2",576,"6.67","tetonas violacion virgenes"],["secret-mission-sennyuu-sousakan-wa-zettai-ni-makenai","Secret Mission: Sennyuu Sousakan wa Zettai ni Makenai!",1023,"6.67","romance tetonas"],["itazura-the-animation","Itazura The Animation",356,"6.67","anal tetonas violacion virgenes"],["tanetsuke-ojisan-to-ntr-hitozuma-sex-the-animation","Tanetsuke Oji-san to NTR Hitozuma Sex The Animation",1008,"6.66","casadas milfs netorare tetonas"],["kimihagu","Kimihagu",506,"6.66","escolares harem tetonas"],["princess-knight-catue","Princess Knight Catue",618,"6.66","hardcore orgias tetonas violacion"],["yume-kui-tsurumiku-shiki-game-seisaku","Yume Kui: Tsurumiku Shiki Game Seisaku",46,"6.66","anal hardcore harem juegos-sexuales milfs romance tetonas yuri"],["oppai-life","Oppai Life",508,"6.66","milfs tetonas"],["warau-kangofu","Warau Kangofu",252,"6.66","anal enfermeras incesto tetonas violacion virgenes"],["wanna-spartansex-spermax","Wanna SpartanSex Spermax",27,"6.66","anal escolares hardcore orgias teacher tetonas violacion virgenes"],["jitsu-musume-anoko-no-kowari-ni-sukina-dake","Jitsu Musume Anoko no Kawari ni Sukina dake",727,"6.66","ahegao milfs tetonas"],["tsuma-to-mama-to-boin","Tsuma to Mama to Boin",241,"6.66","anal harem tetonas"],["shoujo-sect-innocent-lovers","Shoujo Sect Innocent Lovers",412,"6.66","romance yuri"],["shigokare-ecchi-na-joshi-daisei-to-doki-x2-love-lesson-the-animation","Shigokare: Ecchi na Joshi Daisei to Doki x2 Love Lesson!! The Animation",497,"6.65","harem romance tetonas"],["midare-uchi","Midare Uchi",1057,"6.65","netorare tetonas virgenes escolares"],["kami-machi-sana-chan-the-animation","Kami Machi Sana-chan The Animation",377,"6.65","romance tetonas"],["my-imouto-koakuma-na-a-cup","My Imouto Koakuma na A Cup",488,"6.65","escolares incesto romance vanilla"],["shinsei-futanari-idol-dekatama-kei","Shinsei Futanari Idol Dekatama Kei",36,"6.65","futanari juegos-sexuales ninfomania romance tetonas virgenes yuri"],["ane-kyun-joshi-ga-ie-ni-kita","Ane Kyun! Joshi ga Ie ni Kita!",455,"6.65","harem incesto romance tetonas"],["tsf-monogatari-","TSF Monogatari",436,"6.64","futanari orgias tetonas violacion virgenes"],["wizard-girl-ambitious","Wizard Girl Ambitious",447,"6.64","harem romance tetonas"],["nuresuke-jk-amayadori-rape","Nuresuke JK Amayadori Rape",271,"6.64","tetonas violacion virgenes"],["jinkou-shoujo","Jinkou Shoujo",401,"6.64","harem tetonas"],["fukubiki-triangle","Fukubiki! Triangle",18,"6.63","anal escolares ninfomania romance tetonas violacion virgenes yuri"],["rinkan-club","Rinkan Club",285,"6.63","ahegao anal casadas chikan enfermeras hardcore milfs ninfomania orgias teacher violacion virgenes bondage threesome paizuri escolares"],["tsuma-ga-kirei-ni-natta-wake","Tsuma ga Kirei ni Natta Wake",396,"6.63","casadas milfs netorare tetonas"],["ikumonogakari-the-animation","Ikumonogakari The Animation",986,"6.63","ahegao escolares orgias teacher virgenes"],["-floating-material-","Floating Material",373,"6.63","escolares romance tetonas"],["sei-shoujo","Sei Shoujo",771,"6.63","ahegao anal escolares orgias tetonas virgenes"],["ringetsu","Ringetsu",865,"6.62","milfs ninfomania romance virgenes"],["ajisai-no-chiru-koro-ni","Ajisai no Chiru Koro ni",733,"6.62","ahegao chikan escolares netorare ninfomania tetonas virgenes"],["imouto-paradise-1","Imouto Paradise! 1",237,"6.62","incesto romance virgenes"],["madonna-kanjuku-body-collection-the-animation-","Madonna Kanjuku Body Collection The Animation",187,"6.62","harem milfs ninfomania romance tetonas"],["discipline-zero","Discipline Zero",305,"6.61","hardcore orgias tetonas violacion"],["tokubetsu-jugyou-3-slg-","Tokubetsu Jugyou 3 SLG",53,"6.61","anal escolares hardcore juegos-sexuales ninfomania violacion virgenes"],["gobaku-moe-mama-tsurezure","Gobaku: Moe Mama Tsurezure",1074,"6.61","milfs tetonas"],["saishuu-chikan-densha-next","Saishuu Chikan Densha NEXT",299,"6.61","anal chikan hardcore orgias tetonas"],["zettai-junshu-kyousei-kozukuri-kyokashou","Zettai Junshu Kyousei Kozukuri Kyokashou",595,"6.61","harem tetonas vanilla"],["harukoi-otome","Harukoi Otome",899,"6.61","escolares harem incesto romance tetonas virgenes"],["boin-lecture","Boin Lecture",655,"6.60","harem milfs tetonas"],["rinkan-biyaku-chuudoku-nigeba-nashi-1428nin-no-seito-zenin-ni-sex-sareru-reijou-sayaka","Rinkan Biyaku Chuudoku Nigeba Nashi! 1428-nin no Seito Zenin ni Sex Sareru Reijou Sayaka",518,"6.60","ahegao escolares hardcore ninfomania orgias violacion"],["sefure-no-senpai-the-animation","Sefure no Senpai The Animation",1076,"6.60","vanilla virgenes"],["toumei-ningen","Toumei Ningen",946,"6.60","harem tentaculos violacion"],["shin-sei-yariman-gakuen-enkou-nikki","Shin Sei Yariman Gakuen Enkou Nikki",548,"6.60","ahegao tetonas"],["hebi-to-kumo","Hebi to Kumo",1194,"6.60","netorare tetonas"],["love-wa-gal-kara-hajimaru-unmei","Love wa Gal kara Hajimaru Unmei",1201,"6.60","milfs tetonas gal escolares"],["taimanin-yukikaze","Taimanin Yukikaze",242,"6.59","hardcore tetonas violacion"],["jk-to-inkou-kyoushi-4","JK to Inkou Kyoushi 4",827,"6.59","escolares tentaculos violacion"],["yoasobi-gurashi","Yoasobi Gurashi!",1068,"6.59","ahegao tetonas vanilla"],["bokura-no-sex","Bokura no Sex",94,"6.59","escolares juegos-sexuales maids romance teacher tetonas virgenes bondage"],["renketsu-houshiki","Renketsu Houshiki",746,"6.58","harem incesto romance tetonas virgenes"],["gakuen-shimai","Gakuen Shimai",869,"6.58","ahegao anal harem teacher tetonas violacion virgenes"],["haramaseya-the-animation","Haramaseya The Animation",1059,"6.58","casadas tetonas"],["ero-zemi-ecchi-ni-yaru-ki-ni-abc","Ero Zemi Ecchi ni Yaru-ki ni ABC",141,"6.58","anal escolares harem tetonas"],["juvenile-pornography-the-animation","Juvenile Pornography The Animation",217,"6.58","ahegao ninfomania shota virgenes"],["kowaremono-risa-the-animation","Kowaremono Risa The Animation",38,"6.58","escolares incesto romance tetonas violacion virgenes"],["kemonokko-tsuushin-the-animation","Kemonokko Tsuushin The Animation",878,"6.58","shota tetonas vanilla virgenes romance"],["vampire","Vampire",654,"6.57","harem maids tetonas"],["nocturnal","NocturnaL",1060,"6.57","ahegao escolares ninfomania"],["tsuma-no-haha-sayuri","Tsuma no Haha Sayuri",407,"6.57","casadas harem milfs netorare tetonas"],["shoujo-kyouiku","Shoujo Kyouiku",766,"6.56","escolares petit"],["futei-with-the-animation","Futei with... The Animation",988,"6.56","ahegao anal casadas netorare orgias tetonas"],["joshi-ochi-2-kai-kara-ero-musume-ga-futte-kite-ore-no-areni","Joshi Ochi!!: 2-kai kara Ero Musume ga Futte kite, Ore no Areni!?",277,"6.56","romance tetonas"],["iyashite-agerun-saiyuuki-karma-saiyuki","Iyashite Agerun Saiyuuki - Karma Saiyuki",355,"6.56","tetonas virgenes"],["sansha-mendan-rensa-suru-chijoku-choukyou-no-gakuen","Sansha Mendan Rensa Suru Chijoku Choukyou no Gakuen",397,"6.56","teacher tetonas violacion virgenes"],["soredemo-tsuma-wo-aishiteru","Soredemo Tsuma wo Aishiteru",295,"6.56","casadas netorare tetonas violacion"],["jk-genkai-koubi-goui-sounyuu-de-bachibachi-niku-anaka","JK Genkai Koubi: Goui Sounyuu de Bachibachi Niku Anaka",917,"6.56","escolares tetonas vanilla virgenes paizuri gal"],["ojisan-de-umeru-ana-the-animation","Ojisan de Umeru Ana The Animation",1052,"6.56","escolares virgenes"],["kanojo-ga-nekomimi-ni-kigaetara","Kanojo ga Nekomimi ni Kigaetara",423,"6.55","romance tetonas"],["toriko-no-kusari","Toriko no Kusari",163,"6.55","escolares maids orgias tetonas violacion virgenes"],["monster-girl-quest","Monster Girl Quest",129,"6.55","harem juegos-sexuales ninfomania orgias succubus tentaculos tetonas violacion virgenes"],["h-na-gishi-series-the-animation","H na Gishi Series The Animation",1160,"6.55","incesto tetonas paizuri escolares"],["taimanin-asagi-3-saikyou-no-taimanin","Taimanin Asagi 3- Saikyou no Taimanin",111,"6.55","ahegao anal chikan futanari hardcore incesto juegos-sexuales milfs ninfomania romance tetonas violacion bondage"],["reunion","Reunion",535,"6.55","harem teacher tetonas"],["yobai-suru-shichinin-no-harame","Yobai Suru Shichinin no Harame",489,"6.55","harem teacher tetonas"],["bitch-na-inanesama","Bitch na Inane-sama",811,"6.55","ahegao anal harem incesto tetonas threesome"],["enbi","Enbi",276,"6.55","incesto ninfomania orgias tetonas"],["-hitozuma-life-one-time-gal","Hitozuma Life: One Time Gal",185,"6.55","ahegao casadas juegos-sexuales milfs tetonas paizuri oyakodon"],["unsweet-netorare-ochita-onnatachi","Unsweet Netorare Ochita Onna-tachi",547,"6.55","netorare tetonas violacion"],["soukou-kijo-iris","Soukou Kijo Iris",500,"6.54","tetonas violacion"],["chinetsu-karte","Chinetsu Karte",866,"6.54","enfermeras harem tetonas violacion bondage"],["rin-x-sen-hakudaku-onna-kyoushi-to-yaroudomo-","Rin X Sen Hakudaku Onna Kyoushi To Yaroudomo",318,"6.54","hardcore orgias violacion"],["elf-no-oshiego-to-sensei","Elf no Oshiego to Sensei",289,"6.54","escolares harem romance tetonas virgenes elfas"],["starless","Starless",51,"6.54","anal harem juegos-sexuales milfs maids ninfomania orgias tetonas yuri"],["shiiba-san-no-ura-no-kao-","Shiiba-san no Ura no Kao",431,"6.54","escolares tetonas"],["yamitsuki-mura-melty-limit-the-animation","Yamitsuki Mura: Melty Limit The Animation",897,"6.54","ahegao tetonas"],["jokei-kazoku-inbou","Jokei Kazoku: Inbou",248,"6.53","harem maids"],["oshiete-re-maid","Oshiete Re: Maid",507,"6.53","ahegao harem maids virgenes yuri threesome paizuri"],["love-colon","Love Colon",791,"6.53","ahegao escolares romance tetonas vanilla"],["tsuma-netori-ryoujoku-rinne-episode","Tsuma Netori: Ryoujoku Rinne",245,"6.53","ahegao anal casadas escolares milfs netorare tetonas violacion yuri bondage"],["machi-gurumi-no-wana-hakudaku-ni-mamireta-shitai","Machi Gurumi no Wana: Hakudaku ni Mamireta Shitai",297,"6.53","anal tetonas violacion virgenes"],["yamitsuki-pheromone-the-animation","Yamitsuki Pheromone The Animation",863,"6.53","ahegao escolares harem tetonas"],["jitaku-keibiin-2","Jitaku Keibiin 2",581,"6.53","harem milfs tetonas violacion paizuri oyakodon"],["delivery-chinko-o-tanomitai-oneesan","Delivery Chinko o Tanomitai Onee-san",945,"6.52","ahegao"],["ore-ga-kanojo-o-okasu-wake","Ore ga Kanojo o Okasu Wake",254,"6.52","ahegao casadas incesto milfs netorare tetonas violacion threesome paizuri oyakodon"],["tsun-m-gyutto-shibatte-shidoushite-the-animation","Tsun M! Gyutto Shibatte Shidoushite The Animation",255,"6.52","romance tetonas bondage"],["harem-cult","Harem Cult",909,"6.52","ahegao escolares harem tetonas"],["ima-made-de-ichiban-yokatta-sex-the-animation","Ima Made de Ichiban Yokatta Sex The Animation",918,"6.52","harem romance tetonas vanilla virgenes"],["kotowari-kimi-no-kokoro-no-koboreta-kakera","Kotowari Kimi No Kokoro No Koboreta Kakera",319,"6.52","escolares harem romance teacher tetonas"],["-kuro-no-kyoushitsu","Kuro no Kyoushitsu",120,"6.52","ahegao anal chikan escolares tetonas violacion virgenes"],["netorareta-bakunyuu-tsuma-tachi","Netorareta Bakunyuu Tsuma-tachi",1152,"6.52","ahegao casadas netorare tetonas paizuri"],["fechikano","Fechikano!",421,"6.52","romance tetonas"],["fuufu-koukan-modorenai-yoru","Fuufu Koukan: Modorenai Yoru",1004,"6.52","romance tentaculos"],["rennyuu-tales-the-animation","Rennyuu Tales The Animation",477,"6.52","maids romance tetonas"],["mesu-saga-persona","Mesu Saga: Persona",628,"6.52","netorare ninfomania orgias tetonas"],["honoo-no-haramase-motto-hatsuiku-karada-sokutei-2","Honoo no Haramase Motto! Hatsuiku! Karada Sokutei 2",621,"6.52","escolares harem tetonas"],["hataraku-otona-no-renai-jijou","Hataraku Otona no Renai Jijou",788,"6.51","maids tetonas virgenes"],["kotowarenai-haha","Kotowarenai Haha",1054,"6.51","casadas milfs paizuri"],["furifure-2-","Furifure 2",240,"6.51","escolares romance tetonas virgenes"],["chiisana-tsubomi-no-sono-oku-ni","Chiisana Tsubomi no Sono Oku Ni……",607,"6.51","ahegao escolares harem teacher tetonas"],["bikyaku-seido-kaichou-ai","Bikyaku Seido Kaichou Ai",577,"6.51","escolares tetonas"],["mihitsu-no-koi","Mihitsu no Koi",1031,"6.51","escolares harem tetonas"],["hentai-pakomane-watashi-kyou-kara-meimon-yakyuu-bu-no-seishori-gakari-ni-narimasu-the-animation","Pakomane Watashi, Kyou Kara Meimon Yakyuu-bu no Seishori Gakari ni Narimasu… The Animation",226,"6.51","anal escolares orgias tetonas"],["nama-lo-re-nama-kemono-the-animation","Nama Lo Re: Nama Kemono The Animation",898,"6.50","escolares shota vanilla virgenes"],["gakuen-shinshoku-xx-of-the-dead","Gakuen Shinshoku: XX of the Dead",144,"6.50","escolares gore teacher tentaculos tetonas violacion virgenes"],["nikuen","Nikuen",1114,"6.50","ahegao tetonas virgenes threesome oyakodon"],["bijukubo","Bijukubo",923,"6.50","harem incesto tetonas"],["kininaru-roommate","Kininaru Roommate",1039,"6.50","harem milfs tetonas virgenes paizuri"],["shihai-no-kyoudan","Shihai no Kyoudan",629,"6.49","escolares harem teacher tetonas violacion"],["do-s-na-seitokaichou-sama-ga-m-note-ni-shihai-saremashita","Do S na Seitokaichou-sama ga M Note ni Shihai Saremashita",234,"6.49","escolares harem tetonas virgenes bondage"],["hump-bang-","Hump Bang!",21,"6.49","anal escolares harem juegos-sexuales tetonas virgenes"],["jk-to-ero-giin-sensei","JK to Ero Giin Sensei",817,"6.49","tetonas virgenes paizuri escolares"],["kindan-no-byoutou","Kindan no Byoutou",812,"6.49","ahegao enfermeras tetonas"],["cherry-and-gals","Cherry & GAL’s↑↑",236,"6.49","escolares incesto tetonas virgenes threesome paizuri gal"],["wana-hakudaku-mamire-no-houkago","Wana: Hakudaku Mamire no Houkago",417,"6.49","escolares orgias tetonas violacion virgenes"],["kyonyuu-onna-shikan-sennou-saimin","Kyonyuu Onna Shikan Sennou Saimin",1071,"6.48","ahegao harem ninfomania tetonas bondage paizuri"],["rakuen-shinshoku-island-of-the-dead","Rakuen Shinshoku: Island of the Dead",997,"6.48","ahegao anal harem tetonas violacion virgenes"],["enkou-shoujo-rikujoubu-yukky-no-baai-the-animation","Enkou Shoujo: Rikujoubu Yukky no Baai The Animation",839,"6.48","ahegao escolares tetonas virgenes"],["eromame","Eromame",113,"6.48","anal escolares romance tetonas virgenes"],["saimin-ryoujoku-gakuen","Saimin Ryoujoku Gakuen",974,"6.48","escolares harem teacher tetonas violacion"],["tsundere-inran-shoujo-sukumi","Tsundere Inran Shoujo Sukumi",278,"6.48","escolares romance"],["creamy-pie","Creamy Pie",592,"6.48","tetonas vanilla romance escolares"],["shion","Shion",306,"6.47","anal tentaculos tetonas"],["megachu-megami-sama","Megachu! Megami-sama",98,"6.47","anal escolares gore harem tetonas violacion virgenes"],["ikuiku-succubus-saikyouiku","Ikuiku Succubus Saikyouiku",1110,"6.47","ahegao harem succubus tetonas virgenes"],["chiichan-kaihatsu-nikki","Chii-chan Kaihatsu Nikki",549,"6.47","incesto tetonas violacion"],["maid-in-heaven-supers","Maid in Heaven SuperS",408,"6.47","incesto juegos-sexuales maids tetonas"],["makai-tenshi-djibril-2","Makai Tenshi Djibril 2",128,"6.46","anal escolares maids romance tentaculos tetonas violacion virgenes bondage"],["haitoku-no-kyoudai","Haitoku no Kyoudai",758,"6.46","escolares teacher tetonas violacion"],["junai-maniac","Junai Maniac",1176,"6.46","tetonas virgenes romance escolares"],["demonion-gaiden","Demonion Gaiden",778,"6.46","anal harem maids tentaculos tetonas"],["haramasete-seiryuu-kun","Haramasete Seiryuu-kun!",304,"6.46","harem tetonas"],["ikusa-otome-suvia","Ikusa Otome Suvia",1066,"6.46","anal futanari tentaculos tetonas violacion bondage paizuri"],["dorei-maid-princess","Dorei Maid Princess",801,"6.46","ahegao hardcore ninfomania tentaculos tetonas violacion"],["tsuma-o-dousoukai-ni-ikasetara","Tsuma o Dousoukai ni Ikasetara",1072,"6.46","ahegao casadas netorare tetonas"],["otome-hime","Otome Hime",422,"6.46","romance tetonas"],["aisai-nikki","Aisai Nikki",671,"6.46","anal netorare ninfomania tetonas"],["kojin-jugyou-the-animation","Kojin Jugyou The Animation",851,"6.46","escolares netorare tetonas violacion"],["lo-re-pako-sukusuku-mizukichan-the-animation","Lo Re: Pako Sukusuku Mizuki-chan The Animation",565,"6.46","romance vanilla virgenes petit"],["garden-the-animation","Garden The Animation",375,"6.45","violacion petit"],["taishou-itsuwari-bridal-migawari-hanayome-to-gunpuku-no-mou-ai","Taishou Itsuwari Bridal: Migawari Hanayome to Gunpuku no Mou Ai",1093,"6.45","romance tetonas vanilla"],["ryuudouji-shimon-no-inbou","Ryuudouji Shimon no Inbou",200,"6.44","ahegao anal enfermeras escolares hardcore juegos-sexuales milfs ninfomania teacher tetonas violacion virgenes bondage"],["nuki-doki-tenshi-to-akuma-no-sakusei-battle-revolution","Nuki Doki! Tenshi To Akuma No Sakusei Battle Revolution",136,"6.44","ahegao anal escolares ninfomania romance succubus tetonas virgenes"],["ryoujoku-famiresu-choukyou-menu","Ryoujoku Famiresu Choukyou Menu",382,"6.44","maids tetonas violacion"],["gakuen-3-karei-naru-etsujoku","Gakuen 3: Karei Naru Etsujoku",244,"6.44","anal escolares hardcore tetonas violacion bondage"],["kore-tte-naani","Kore tte Naani?",1155,"6.44","tetonas oyakodon casadas"],["mashou-no-nie-3-hakudaku-no-umi-ni-shizumu-injoku-no-reiki","Mashou no Nie 3 Hakudaku no Umi ni Shizumu Injoku no Reiki",107,"6.44","anal ecchi hardcore juegos-sexuales orgias violacion virgenes bondage"],["hachishaku-hachiwa-keraku-meguri-igyou-kaikitan-the-animation","Hachishaku Hachiwa Keraku Meguri: Igyou Kaikitan The Animation",89,"6.44","gore milfs ninfomania tetonas violacion virgenes"],["ajin-ga-osuki-nan-desu-ne","Ajin ga Osuki nan Desu ne",1119,"6.44","ahegao shota tetonas virgenes romance"],["tsuma-netori-rei","Tsuma Netori Rei",1092,"6.44","ahegao escolares netorare ninfomania teacher tetonas threesome"],["rikujoubu-joshi-wa-ore-no-nama-onaho","Rikujoubu Joshi wa Ore no Nama Onaho!!!",760,"6.43","ahegao escolares harem tetonas"],["ryoujoku-hitozuma-onsen","Ryoujoku Hitozuma Onsen",640,"6.43","casadas milfs netorare ninfomania orgias tetonas violacion yuri"],["summer-inaka-no-seikatsu","Summer: Inaka no Seikatsu",925,"6.43","ahegao incesto romance tetonas vanilla virgenes"],["akina-to-onsen-de-h-shiyo","Akina to onsen de H shiyo!",672,"6.43","ahegao tetonas vanilla"],["eroriman-junjou-meikko-o-loveho-ni-tsurekonde-yaritai-houdai","Eroriman: Junjou Meikko o Loveho ni Tsurekonde Yaritai Houdai",889,"6.43","tetonas violacion virgenes harem"],["kansen-5-the-daybreak","Kansen 5 The Daybreak",83,"6.43","escolares tetonas violacion virgenes yuri"],["inko-kyoushi-no-saimin-seikatsu-shidoroku","Inko Kyoushi no Saimin Seikatsu Shidoroku",896,"6.43","ahegao netorare teacher tetonas virgenes"],["shin-ringetsu","Shin Ringetsu",274,"6.42","escolares harem tetonas"],["boku-dake-no-hentai-kanojo","Boku dake no Hentai Kanojo",177,"6.42","escolares romance vanilla"],["natsumushi-the-animation","Natsumushi The Animation",941,"6.42","anal chikan escolares violacion virgenes"],["koumijima-shuu-7-de-umeru-mesutachi","Koumi-jima: Shuu 7 de Umeru Mesu-Tachi",982,"6.42","ahegao harem ninfomania orgias tetonas paizuri oyakodon"],["oppai-infinity-the-animation","Oppai Infinity The Animation",174,"6.42","ahegao anal chikan escolares orgias tetonas violacion virgenes"],["saimin-jutsu-2nd","Saimin jutsu 2nd",590,"6.42","anal futanari milfs tetonas"],["mahou-shoujo-elena","Mahou Shoujo Elena",643,"6.42","ahegao anal hardcore ninfomania orgias tentaculos tetonas violacion"],["crimson-girls-chikan-shihai","Crimson Girls Chikan Shihai",892,"6.42","ahegao anal chikan ninfomania orgias tetonas violacion virgenes"],["bitch-gakuen-ga-seijun-na-hazu-ga-nai-the-animation","Bitch Gakuen ga Seijun na Hazu ga Nai The Animation",395,"6.42","escolares harem tetonas virgenes"],["himitsu-no-kichi-episode","Himitsu no Kichi",882,"6.42","ahegao escolares harem romance tetonas vanilla"],["hatsujou-switch-otosareta-shoujo-tachi-the-animation","Hatsujou Switch Otosareta Shoujo-tachi The Animation",324,"6.41","escolares orgias tetonas"],["newmanoid-cam","Newmanoid Cam",458,"6.41","tetonas violacion"],["doukyuusei-remake-the-animation","Doukyuusei Remake The Animation",927,"6.41","escolares romance tetonas vanilla virgenes"],["elf-hime-nina-","Elf Hime Nina",233,"6.41","anal ninfomania tetonas violacion virgenes elfas"],["ichinen-buri-no-the-animation","Ichinen Buri no The Animation",139,"6.41","romance violacion virgenes petit"],["shishunki-shoujo-kari-kari","Shishunki Shoujo Kari Kari",348,"6.40","anal escolares orgias tetonas violacion virgenes"],["last-order","Last Order",486,"6.40","milfs netorare orgias tetonas violacion"],["genmukan","Genmukan",66,"6.40","anal milfs maids tetonas yuri"],["tsuma-tsuma","Tsuma Tsuma",517,"6.40","incesto milfs tetonas"],["star-jewel","Star Jewel",903,"6.39","futanari yuri"],["honey-blonde-2","Honey Blonde 2",1166,"6.39","tetonas paizuri romance ahegao"],["kozukuri-ninkatsubu","Kozukuri Ninkatsubu!",1032,"6.39","escolares teacher gal"],["shikoyaka-naru-toki-mo-hameru","Shikoyaka naru Toki mo Hameru",723,"6.39","ahegao harem romance tetonas"],["succuba-mist-story-the-animation","Succuba Mist Story The Animation",192,"6.39","ahegao anal escolares futanari ninfomania romance succubus teacher tetonas"],["peroperoteacher","PeroPero☆Teacher",825,"6.39","juegos-sexuales vanilla virgenes petit"],["nagachichi-nagai-san-the-animation","Nagachichi Nagai-san The Animation",1171,"6.38","ahegao tetonas threesome paizuri"],["taimanin-asagi-2","Taimanin Asagi 2",110,"6.38","anal hardcore juegos-sexuales milfs tetonas"],["elf-ni-inmon-o-tsukeru-hon-the-animation","Elf ni Inmon o Tsukeru Hon The Animation",1097,"6.38","ahegao tentaculos tetonas violacion elfas"],["ane-jiyoku-tsukushi-neesan-no-shitagi","Ane Jiyoku Tsukushi: Nee-san no Shitagi",1037,"6.38","incesto netorare shota tetonas"],["binkan-athlete","Binkan Athlete",451,"6.38","romance tetonas virgenes"],["houkago-initiation","Houkago Initiation",662,"6.38","anal ninfomania orgias tetonas"],["tsurupeta-shugo-kishi-elfina-ochiru","Tsurupeta Shugo Kishi Elfina Ochiru",994,"6.38","ahegao harem virgenes elfas petit"],["saimin-class","Saimin Class",112,"6.38","ecchi escolares juegos-sexuales milfs teacher tetonas violacion virgenes"],["ma-ga-ochiru-yoru","Ma ga Ochiru Yoru",741,"6.38","orgias tentaculos violacion yuri bondage"],["jimihen-jimiko-o-kaechauu-jun-isei-kouyuu","JimiHen—!! ~Jimiko o Kaechauu Jun Isei Kouyuu~",743,"6.38","romance tetonas vanilla"],["hishoka-drop-animation","Hishoka Drop Animation",708,"6.37","harem orgias tetonas"],["dspray","D-spray",797,"6.37","chikan tetonas virgenes"],["love-es-m","Love es M",810,"6.37","anal escolares hardcore incesto bondage"],["iinari-saimin-kanojo","Iinari! Saimin Kanojo",490,"6.37","tetonas violacion"],["tokubetsu-byoutou","Tokubetsu Byoutou",311,"6.37","enfermeras escolares futanari tetonas virgenes"],["seishidouin-no-oshigoto","Seishidouin no Oshigoto",1206,"6.37","tetonas violacion virgenes petit escolares"],["no-waifu-no-life","No Waifu No Life!",1047,"6.37","ahegao milfs netorare tetonas paizuri"],["toumei-ningen-return","Toumei Ningen Return",1003,"6.36","escolares violacion virgenes yuri"],["samayou-midara-na-lunatics","Samayou Midara na Lunatics",372,"6.36","harem romance tetonas virgenes"],["valkyrie-choukyou-semen-tank-no-ikusa-otome-10-nin-shimai","Valkyrie Choukyou Semen Tank no Ikusa Otome 10 nin Shimai",834,"6.36","anal futanari tetonas violacion virgenes"],["soukan-yuugi-2","Soukan Yuugi 2",691,"6.35","harem incesto milfs tetonas"],["onaji-semi-no-someya-san-ga-sexy-joyuu-datta-hanashi","Onaji Semi no Someya-san ga Sexy Joyuu datta Hanashi",1210,"6.35","tetonas"],["bichiku-beach","Bichiku Beach",783,"6.35","chikan tetonas violacion virgenes"],["kagachisama-onagusame-tatematsurimasu-netorare-mura-inya-hanashi","Kagachi-sama Onagusame Tatematsurimasu Netorare Mura Inya Hanashi",676,"6.35","ahegao anal netorare orgias tetonas violacion"],["tinderbox","Tinderbox",309,"6.35","anal escolares orgias tetonas"],["allargando-the-animation","Allargando The Animation",520,"6.35","maids ninfomania"],["a-beautiful-greed-nulu-nulu","A Beautiful Greed Nulu Nulu",146,"6.34","tentaculos tetonas violacion virgenes"],["papa-katsu","Papa Katsu!",877,"6.34","tetonas violacion virgenes"],["hyakkiya-tantei-jimusho-hyakkiya-hikari-no-youkai-jikenbo","Hyakkiya Tantei Jimusho: Hyakkiya Hikari no Youkai Jikenbo",819,"6.34","tetonas violacion virgenes"],["kohakuiro-no-hunter-the-animation","Kohakuiro no Hunter The Animation",668,"6.34","futanari romance shota tetonas"],["momoiro-milk","Momoiro Milk",1177,"6.34","tetonas virgenes paizuri romance escolares"],["oshioki-gakuen-reijou-kousei-keikaku","Oshioki: Gakuen Reijou Kousei Keikaku",209,"6.34","escolares tetonas violacion virgenes yuri"],["netorare-fighter-yaricchingu","Netorare Fighter Yaricchingu!",208,"6.34","ahegao anal hardcore milfs netorare orgias tetonas violacion"],["nerawareta-megami-tenshi-angeltia-mamotta-ningentachi-ni-uragirarete-","Nerawareta Megami Tenshi Angeltia Mamotta Ningentachi ni Uragirarete",212,"6.33","ahegao anal escolares netorare tetonas violacion virgenes bondage"],["cele-kano","Cele Kano",731,"6.33","ahegao escolares harem ninfomania romance tetonas vanilla"],["inshoku-ou-demar","Inshoku Ou Demar",1129,"6.33","ahegao tentaculos tetonas violacion"],["shakuen-no-eris","Shakuen no Eris",443,"6.33","tetonas violacion"],["kanojo-ga-mimai-ni-konai-wake","Kanojo ga Mimai ni Konai Wake",288,"6.33","anal tetonas violacion"],["jk-to-inkou-kyoushi-4-feat-ero-giin-sensei-namaiki-hamedoru-friends","JK to Inkou Kyoushi 4 feat. Ero Giin-sensei Namaiki Hamedoru Friends",256,"6.32","escolares tetonas"],["eroriman-2","Eroriman 2",951,"6.32","ahegao escolares harem tetonas violacion virgenes"],["korashime-2","Korashime 2",942,"6.32","ahegao anal chikan harem tetonas violacion virgenes paizuri"],["hitou-meguri-kakure-yu-mao-hen","Hitou Meguri Kakure Yu Mao Hen",466,"6.32","netorare violacion virgenes"],["inyutsu-no-yakata-the-animation","Inyutsu no Yakata The Animation",847,"6.32","ahegao anal futanari incesto maids tentaculos tetonas violacion yuri"],["otome-chibaku-yuugi","Otome Chibaku Yuugi",279,"6.32","escolares harem tetonas violacion"],["kutsujoku-2","Kutsujoku 2",644,"6.31","escolares harem violacion virgenes"],["kedamono-tachi-no-sumu-le-de","Kedamono tachi no Sumu le de",227,"6.31","hardcore incesto netorare violacion bondage"],["sagurare-otome-the-animation","Sagurare Otome The Animation",122,"6.31","casadas milfs romance tetonas violacion"],["musuko-no-tomodachi-ni-okasarete","Musuko no Tomodachi ni Okasarete",327,"6.31","anal casadas incesto milfs violacion"],["netorare-zuma","Netorare Zuma",238,"6.31","casadas netorare tetonas"],["mofuku-tsuma","Mofuku Tsuma",611,"6.31","harem milfs tetonas yuri"],["waisetsu-missile-the-animation-","Waisetsu Missile The Animation",392,"6.31","romance tetonas violacion virgenes"],["saimin-jutsu-zero-","Saimin Jutsu Zero",179,"6.31","escolares harem ninfomania tetonas violacion virgenes"],["yubisaki-kara-honki-no-netsujou-2-koibito-wa-shouboushi","Yubisaki kara Honki no Netsujou 2: Koibito wa Shouboushi",829,"6.31","romance tetonas vanilla"],["kimi-wa-yasashiku-netorareru-the-animation","Kimi wa Yasashiku Netorareru The Animation",888,"6.30","ahegao tetonas escolares"],["kansen-inyoku-no-rensa-","Kansen Inyoku no Rensa",268,"6.30","enfermeras escolares tetonas violacion virgenes"],["ore-wa-kanojo-o-shinjiteru","Ore wa kanojo o shinjiteru",118,"6.30","anal netorare tetonas violacion virgenes"],["kansen-3-shuto-houkai","Kansen 3 Shuto Houkai",599,"6.30","ahegao anal hardcore ninfomania orgias tetonas violacion"],["ero-ishi-seijun-bishoujo-o-kotoba-takumi-ni-hametai-houdai","Ero Ishi: Seijun Bishoujo o Kotoba Takumi ni Hametai Houdai",881,"6.30","escolares tetonas virgenes"],["jk-to-orc-heidan-aku-buta-oni-ni-ryougyaku-sareta-seijo-gakuen","JK to Orc Heidan Aku Buta Oni ni Ryougyaku Sareta Seijo Gakuen",816,"6.30","escolares orgias tetonas violacion virgenes"],["soshite-watashi-wa-ojisan-ni","Soshite Watashi wa Ojisan ni...",463,"6.30","incesto tetonas violacion virgenes"],["mesu-kyoushi-injoku-no-kyoushitsu","Mesu Kyoushi Injoku no Kyoushitsu",349,"6.29","anal escolares harem juegos-sexuales"],["otaku-ni-yasashii-gal-toka-kyonyuu-no-osananajimi-toka","Otaku ni Yasashii Gal toka, Kyonyuu no Osananajimi toka",900,"6.29","ahegao escolares romance tetonas virgenes gal"],["chitchana-onaka-naisho-desu-yo-","Chitchana Onaka Naisho Desu yo",30,"6.29","anal escolares juegos-sexuales ninfomania romance virgenes"],["ecchi-na-shintai-sokutei","Ecchi na Shintai Sokutei",102,"6.29","ecchi escolares virgenes petit"],["pet-life","Pet Life",729,"6.29","ahegao escolares tetonas virgenes"],["kimi-no-na-wo-yobeba","Kimi no Na wo Yobeba",524,"6.29","escolares ninfomania orgias"],["maken-no-hime-wa-ero-ero-desu","Maken no Hime wa Ero Ero desu",325,"6.28","harem tetonas virgenes"],["shoujo-senki-soul-eater","Shoujo Senki Soul Eater",745,"6.28","tentaculos tetonas violacion"],["yakin-byoutou-yagami-yuu","Yakin Byoutou - Yagami Yuu",336,"6.28","ahegao anal enfermeras violacion"],["hitozuma-mitsu-to-niku","Hitozuma, Mitsu to Niku",516,"6.28","ahegao anal casadas milfs tetonas"],["cool-de-m","Cool de M",1181,"6.28","teacher tetonas paizuri"],["inda-no-himekishi-janne","Inda no Himekishi Janne",747,"6.28","futanari hardcore orgias tetonas violacion virgenes"],["hajimete-no-orusuban","Hajimete no Orusuban",726,"6.27","romance petit"],["kansen-2-inzai-toshi","Kansen 2: Inzai Toshi",272,"6.27","tetonas violacion yuri"],["natsu-ga-owaru-made","Natsu ga Owaru made",666,"6.27","ahegao anal netorare ninfomania teacher tetonas violacion"],["marriage-blue","Marriage Blue",419,"6.27","casadas netorare tetonas"],["enyoku","En`yoku",645,"6.27","anal harem milfs violacion"],["love-bitch-yasashii-onna","Love Bitch Yasashii Onna",646,"6.27","ninfomania orgias tetonas violacion"],["mujin-eki-the-animation","Mujin Eki The Animation",1149,"6.27","ahegao chikan violacion virgenes"],["ima-kara-atashi","Ima Kara Atashi",101,"6.27","ahegao anal ecchi escolares incesto netorare ninfomania orgias romance teacher tetonas violacion virgenes"],["maso-mesu-soap-de-aimashou","Maso Mesu Soap de Aimashou!",1098,"6.26","ahegao ninfomania tetonas threesome paizuri"],["ana-no-oku-no-ii-tokoro","Ana no Oku no Ii Tokoro",169,"6.26","ahegao anal escolares milfs netorare tetonas violacion virgenes bondage"],["lamour-fou-de-lautomate","L'amour fou de l'automate",1189,"6.26","casadas netorare tetonas suspenso"],["otome-juurin-yuugi-maiden-infringement-play","Otome Juurin Yuugi ~Maiden Infringement Play~",384,"6.26","anal tetonas violacion bondage"],["shiofuki-mermaid","Shiofuki Mermaid",468,"6.25","milfs tetonas"],["hasande-ageru","Hasande Ageru",298,"6.25","escolares romance tetonas"],["kitsune-musume-no-ecchi-na-oyado","Kitsune Musume no Ecchi na Oyado",932,"6.25","ahegao"],["soredemo-tsuma-wo-aishiteru-2","Soredemo Tsuma wo Aishiteru 2",344,"6.24","casadas netorare tetonas"],["ichigo-chocola-flavor","Ichigo Chocola Flavor",176,"6.24","anal escolares ninfomania orgias violacion virgenes petit"],["kateikyoushi-x-saimin-2-the-animation","Kateikyoushi x Saimin 2 The Animation",1064,"6.24","ahegao teacher tetonas violacion paizuri"],["chikan-no-licence-","Chikan no Licence",8,"6.24","ahegao anal escolares incesto juegos-sexuales tetonas violacion virgenes yuri"],["bakunyuu-maid-kari","Bakunyuu Maid Kari",701,"6.24","ahegao anal maids ninfomania orgias tetonas bondage"],["seikatsu-shidou","Seikatsu Shidou!!",40,"6.24","escolares violacion virgenes bondage"],["secret-journey","Secret Journey",262,"6.24","tetonas"],["taimanin-asagi-toraware-no-niku-ningyou","Taimanin Asagi: Toraware no Niku Ningyou",720,"6.23","ahegao anal hardcore ninjas tentaculos tetonas violacion"],["do-s-na-pet","Do S na Pet",1175,"6.23","teacher tetonas escolares"],["yari-agari","Yari Agari",972,"6.23","escolares incesto violacion virgenes"],["hitoriga-the-animation","Hitoriga The Animation",108,"6.23","anal escolares romance violacion virgenes"],["kyouiku-shidou-the-animation","Kyouiku Shidou The Animation",687,"6.23","harem tetonas violacion"],["boku-to-sensei-to-tomodachi-no-mama","Boku to Sensei to Tomodachi no Mama",478,"6.23","milfs shota teacher tetonas"],["paihame-kazoku","Paihame Kazoku",1208,"6.23","hardcore milfs orgias tetonas violacion petit oyakodon escolares"],["futago-no-haha-seihonnou","Futago no Haha Seihonnou",292,"6.22","incesto tetonas"],["inyouchuu-shoku-ryoushokutou-taimaroku","Inyouchuu Shoku Ryoushokutou Taimaroku",1192,"6.22","futanari hardcore orgias tentaculos tetonas violacion yuri"],["manin-densha","Manin Densha",1116,"6.22","chikan tetonas violacion"],["makai-tenshi-djibril-3","Makai Tenshi Djibril 3",845,"6.22","escolares tentaculos tetonas violacion"],["betsu-ni-anta-no-tame-ni-ookikunattanjanaindakara-ne","Betsu ni Anta no Tame ni Ookikunattanjanaindakara ne!!",675,"6.22","romance tetonas vanilla virgenes"],["toriko-no-chigiri","Toriko no Chigiri",993,"6.22","ahegao anal chikan escolares orgias tetonas violacion virgenes"],["shin-hitou-meguri","Shin Hitou Meguri",469,"6.22","tetonas violacion virgenes"],["samurai-hormone-the-animation","Samurai Hormone The Animation",588,"6.22","tetonas violacion virgenes"],["menhera-ayuri-no-yamanai-onedari-headphone-wa-hazusenai","Menhera Ayuri no Yamanai Onedari: Headphone wa Hazusenai",157,"6.22","ahegao anal romance tetonas vanilla"],["runes-pharmacy","Rune's Pharmacy",343,"6.22","orgias tetonas violacion virgenes petit"],["kuro-gal-ni-nattakara-shinyuu-to-shite-mita","Kuro Gal ni Nattakara Shin`yuu to Shite Mita",804,"6.22","romance tetonas vanilla"],["saint-dorei-gakuen-2","Saint Dorei Gakuen 2",883,"6.22","ahegao escolares hardcore ninfomania orgias teacher tetonas violacion virgenes petit"],["seikon-no-aria","Seikon no Aria",1165,"6.22","tetonas paizuri ahegao"],["yama-hime-no-mi","Yama Hime no Mi",409,"6.21","milfs tetonas violacion"],["himekishi-angelica","Himekishi Angelica",334,"6.21","tentaculos tetonas violacion"],["watashi-wa-kairaku-izonshou","Watashi wa Kairaku Izonshou",33,"6.21","anal casadas milfs ninfomania orgias romance tetonas"],["saimin--gakuen","Saimin ☆ Gakuen",250,"6.21","escolares harem tetonas"],["kanojo-ga-yatsu-ni-idakareta-hi","Kanojo ga Yatsu ni Idakareta Hi",685,"6.21","netorare tetonas violacion"],["abandon-100-nuki-shinai-to-derarenai-fushigi-na-kyoushitsu","Abandon: 100 Nuki Shinai to Derarenai Fushigi na Kyoushitsu",890,"6.21","ahegao escolares ninfomania orgias tetonas virgenes"],["hametsu-no-yuuwaku","Hametsu no Yuuwaku",1121,"6.21","escolares tetonas"],["chikan-monogatari","Chikan Monogatari",596,"6.20","chikan incesto milfs shota tetonas"],["mahou-shoujo-isuka","Mahou Shoujo Isuka",639,"6.20","ahegao hardcore ninfomania tentaculos tetonas violacion"],["boku-no-yayoi-san","Boku no Yayoi-san",42,"6.20","ahegao anal casadas enfermeras hardcore juegos-sexuales milfs netorare ninfomania orgias romance tetonas violacion"],["yubisaki-kara-no-honki-no-netsujou-osananajimi-wa-shouboushi","Yubisaki kara no Honki no Netsujou: Osananajimi wa Shouboushi",442,"6.20","romance tetonas"],["soshite-watashi-wa-sensei-ni","Soshite Watashi wa Sensei ni...",855,"6.20","escolares harem teacher tetonas violacion virgenes"],["toriko-hime","Toriko Hime",929,"6.19","escolares orgias tetonas violacion virgenes"],["kagirohi-shaku-kei-another","Kagirohi: Shaku Kei - Another",207,"6.19","ahegao anal escolares tetonas violacion virgenes"],["konbini-shoujo-z","Konbini Shoujo Z",875,"6.19","escolares tetonas violacion virgenes"],["bakunyuu-shimai","Bakunyuu Shimai",786,"6.18","ninfomania tetonas vanilla virgenes"],["boku-to-sensei-no-magical-lesson","Boku To Sensei No Magical Lesson",914,"6.18","anal futanari harem tentaculos violacion"],["oku-sama-wa-michael","Oku sama wa Michael",907,"6.18","anal enfermeras tetonas violacion"],["furifure","FuriFure",702,"6.18","escolares vanilla"],["xl-joushi","XL Joushi",487,"6.18","romance tetonas"],["subarashiki-kokka-no-kizuki-kata","Subarashiki Kokka no Kizuki-kata",482,"6.18","tetonas"],["tanetsuke-ojisan-to-pappako-jd-saimin-seikatsu-the-animation","Tanetsuke Oji-san to Pappako JD Saimin Seikatsu The Animation",1024,"6.18","ninfomania tetonas violacion"],["hitozuma-ryoujoku-sankanbi","Hitozuma Ryoujoku Sankanbi",750,"6.17","anal milfs teacher tetonas violacion virgenes yuri"],["maid-ane","Maid Ane",390,"6.17","maids romance tetonas"],["furyou-ni-hamerarete-jusei-suru-kyonyuu-okaasan","Furyou ni Hamerarete Jusei Suru Kyonyuu Okaasan",173,"6.17","ahegao anal incesto milfs netorare ninfomania orgias shota tetonas violacion"],["anata-wa-watashi-no-mono","Anata wa Watashi no Mono",155,"6.17","ecchi escolares netorare romance tetonas"],["sazanami-souji-ni-junketsu-o-sasagu","Sazanami Souji ni Junketsu o Sasagu",985,"6.17","ahegao romance tetonas vanilla"],["ichigo-aika-zatsu-de-namaiki-na-imouto-to-warikirenai-ani","Ichigo Aika: Zatsu de Namaiki na Imouto to Warikirenai Ani",1174,"6.17","romance"],["seito-kaichou-hikaru","Seito Kaichou Hikaru",713,"6.16","ahegao escolares hardcore orgias tentaculos tetonas violacion"],["rei-zero","Rei Zero",808,"6.16","anal orgias tetonas violacion bondage"],["zecchou-rocket","Zecchou Rocket",996,"6.16","anal chikan escolares tentaculos tetonas violacion virgenes"],["niku-mesu-r30-nikuyoku-ni-ochita-mesutachi","Niku Mesu R30 Nikuyoku ni Ochita Mesu–tachi",615,"6.16","milfs maids tetonas bondage"],["solow","So_low",1012,"6.16","harem tetonas violacion virgenes"],["sweet-and-hot","Sweet and Hot",1034,"6.16","ahegao escolares harem ninfomania virgenes gal"],["69-itsuwari-no-bishou","69: Itsuwari no Bishou",1048,"6.16","escolares tetonas virgenes"],["ookii-onnanoko-wa-suki-desu-ka","Ookii Onnanoko wa Suki desu ka?",1196,"6.16","tetonas escolares harem"],["yakin-byoutou-san","Yakin Byoutou San",362,"6.15","anal enfermeras tetonas"],["inbo","Inbo",331,"6.15","harem incesto milfs tetonas virgenes"],["tokumu-sousakan-rei-fuko","Tokumu Sousakan Rei & Fuko",948,"6.15","anal futanari orgias tentaculos tetonas violacion virgenes yuri bondage"],["saimin-gakuen-hypnolove","Saimin Gakuen (HypnoLove)",1007,"6.15","escolares harem teacher tetonas violacion virgenes bondage"],["diabolus-kikoku","Diabolus: Kikoku",404,"6.15","harem tetonas"],["mori-no-kumasan-touminchuu","Mori no Kuma-san, Toumin-chuu.",913,"6.15","yaoi"],["bakunyuu-bomb","Bakunyuu Bomb",307,"6.14","anal enfermeras tetonas"],["seikou-osananajimi-wa-terekusasou-ni-uso-wo-tsuku","Seikou!: Osananajimi wa Terekusasou ni Uso wo Tsuku",505,"6.14","escolares orgias"],["aniki-no-yomesan-nara-ore-ni-hamerarete-hiihii-itteru-tokoro-da-yo","Aniki no Yome-san nara, Ore ni Hamerarete Hiihii Itteru Tokoro Da yo",578,"6.14","casadas harem netorare tetonas"],["teaka-mamire-no-tenshi-the-animation","Teaka Mamire no Tenshi The Animation",661,"6.14","ahegao anal orgias tetonas violacion"],["yarakashi","Yarakashi",1073,"6.14","tetonas paizuri"],["choisuji","Choisuji",426,"6.13","escolares virgenes petit"],["yakin-byoutou-kranke","Yakin Byoutou Kranke",346,"6.13","anal enfermeras hardcore virgenes bondage"],["dream-note","Dream Note",805,"6.13","ahegao escolares harem orgias teacher tetonas virgenes"],["dainiji-ura-nyuugaku-shiken-the-animation","Dainiji Ura Nyuugaku Shiken The Animation",153,"6.13","anal escolares ninfomania orgias tetonas violacion virgenes"],["shuumatsu-hospital","Shuumatsu Hospital",1070,"6.13","enfermeras tetonas"],["bishokuke-no-rule","Bishoku-ke no Rule",1099,"6.13","incesto tetonas violacion paizuri escolares"],["shachiku-cinderella","Shachiku Cinderella",1148,"6.13","chikan tetonas"],["ateuma-chara-no-kuse-shite-supadari-ouji-ni-choai-sareteimasu","Ateuma Chara No Kuse Shite, Supadari Ouji Ni Choai Sareteimasu",1051,"6.12","romance yaoi"],["todo-no-tsumari","Todo no Tsumari",1202,"6.12","milfs tetonas"],["hitozuma-koukan-nikki","Hitozuma Koukan Nikki",61,"6.11","anal casadas juegos-sexuales orgias tetonas yuri"],["mesu-nochi-torare","Mesu Nochi Torare",652,"6.11","ahegao netorare tetonas violacion virgenes"],["oyako-rankan","Oyako Rankan",528,"6.11","ahegao anal netorare ninfomania orgias tetonas violacion"],["daraku-reijou-the-animation","Daraku Reijou The Animation",140,"6.11","ahegao escolares netorare tetonas violacion virgenes"],["kansen-sodom","Kansen Sodom",322,"6.11","escolares teacher tetonas violacion"],["kyou-wa-yubiwa-wo-hazusu-kara","Kyou wa Yubiwa wo Hazusu kara",1143,"6.11","milfs tetonas"],["inyouchuu-etsu-kairaku-henka-taimaroku-","Inyouchuu Etsu Kairaku Henka Taimaroku",193,"6.10","ahegao anal tentaculos tetonas violacion"],["koukai-benjo-the-animation","Koukai Benjo The Animation",374,"6.10","anal hardcore tetonas violacion"],["ore-no-yubi-de-midarero-heitengo-futarikiri-no-salon-de","Ore no Yubi de Midarero. Heitengo Futarikiri no Salon de...",585,"6.10","romance tetonas"],["toshoshitsu-no-kanojo-the-animation","Toshoshitsu no Kanojo The Animation",719,"6.10","ahegao escolares netorare tetonas violacion virgenes"],["tsugunai","Tsugunai",920,"6.10","anal escolares harem orgias tetonas violacion virgenes"],["hissatsu-chikan-nin","Hissatsu Chikan Nin",59,"6.09","anal hardcore incesto tetonas violacion virgenes bondage"],["inmu-gakuen-inmu-ni-torawareta-bijin-shimai","Inmu Gakuen: Inmu ni Torawareta Bijin Shimai",768,"6.09","escolares harem tetonas virgenes"],["jokei-kazoku-iii-himitsu-the-anime","Jokei Kazoku III: Himitsu-The Anime",221,"6.09","harem tetonas virgenes bondage"],["-ikenai-koto-the-animation","Ikenai Koto The Animation",171,"6.09","anal escolares tetonas violacion virgenes"],["lilitales","Lilitales",266,"6.09","ninfomania orgias virgenes bondage"],["mebuki-the-animation","Mebuki The Animation",1062,"6.09","ahegao violacion virgenes"],["koushoku-no-chuugi-kunoichi-botan","Koushoku no Chuugi Kunoichi Botan",1147,"6.09","netorare ninjas petit ahegao"],["yakata-jukujo","Yakata Jukujo",454,"6.08","harem milfs maids tetonas yuri"],["watashi-no-shiranai-mesu-no-kao","Watashi no Shiranai Mesu no Kao",320,"6.08","casadas netorare tetonas violacion"],["inshitsu-otaku-ni-ikareru-kanojo","Inshitsu Otaku ni Ikareru Kanojo",715,"6.08","ahegao anal chikan ninfomania orgias tetonas violacion virgenes"],["imako-system","Imako System",606,"6.08","escolares ninfomania orgias"],["etsuraku-no-tane","Etsuraku no Tane",429,"6.08","anal tentaculos violacion"],["amai-ijiwaru","Amai Ijiwaru",1124,"6.08","tetonas escolares"],["haitoku-tsuma","Haitoku Tsuma",774,"6.07","anal casadas netorare tetonas"],["shin-kyouhaku-2","Shin Kyouhaku 2",924,"6.07","ahegao anal escolares netorare orgias teacher tetonas violacion virgenes bondage"],["yakin-byoutou-kazama-mana","Yakin Byoutou - Kazama Mana",340,"6.07","enfermeras hardcore orgias"],["arbeit-shiyou","Arbeit Shiyou!!",456,"6.07","maids romance tetonas"],["toriko-no-shizuku-natsu-no-gouka-kyakusen-de-kegasareru-otome-tachi","Toriko no Shizuku: Natsu no Gouka Kyakusen de Kegasareru Otome-tachi",387,"6.07","orgias tetonas violacion virgenes"],["meltys-quest","Melty’s Quest",560,"6.07","milfs ninfomania orgias tentaculos tetonas virgenes"],["hitou-meguri-the-animation","Hitou Meguri: The Animation",465,"6.06","milfs tetonas"],["houkago-2-saiyuri","Houkago 2: Saiyuri",539,"6.06","escolares netorare tetonas"],["cosplay-roshutsu-kenkyuukai","Cosplay Roshutsu Kenkyuukai",830,"6.06","ahegao anal ninfomania orgias tetonas"],["yue-ni-hitozuma-wa-netorareta","Yue ni Hitozuma wa Netorareta",376,"6.06","casadas milfs netorare tetonas"],["arisa","Arisa",509,"6.05","maids yuri bondage"],["otoko-no-ko-ojou-sama","Otoko no Ko Ojou-sama!",461,"6.05","maids tetonas"],["cosplay-rakuen","Cosplay Rakuen",399,"6.05","escolares tetonas"],["tsuma-ga-onsen-de-circle-nakama-no-nikubenki-ni-natta-no-desu-ga","Tsuma ga Onsen de Circle Nakama no Nikubenki ni Natta no Desu ga...",664,"6.05","ahegao anal casadas netorare orgias tetonas"],["usamimi-boukentan-sekuhara-shinagara-sekai-o-sukue","Usamimi Bouken-tan: Sekuhara Shinagara Sekai o Sukue",842,"6.05","ahegao harem tetonas"],["anal-mania-otaku-to-ananii-daisuki-na-ojou-sama","Anal Mania Otaku to Ananii Daisuki na Ojou-sama",1193,"6.05","ahegao anal juegos-sexuales tetonas escolares"],["maro-no-kanja-wa-gatenkei","Maro No Kanja Wa Gatenkei",55,"6.04","anal casadas ecchi enfermeras milfs netorare ninfomania orgias romance tetonas violacion"],["issunboushi","Issunboushi",755,"6.03","harem tetonas virgenes"],["hitou-meguri-kakure-yu","Hitou Meguri Kakure yu",116,"6.03","escolares netorare violacion virgenes"],["yariman-fudousan","Yariman Fudousan",224,"6.03","milfs tetonas"],["makai-kishi-ingrid-re","Makai Kishi Ingrid: Re",339,"6.03","anal orgias tentaculos tetonas violacion"],["kanochi-x-netorare-kazoku","Kanochi x Netorare Kazoku",1120,"6.03","ahegao netorare tetonas paizuri gal"],["yakin-byoutou-ren-nanase","Yakin Byoutou - Ren Nanase",335,"6.02","anal enfermeras hardcore orgias tetonas virgenes"],["ryoujoku-guerrilla-kari-3","Ryoujoku Guerrilla Kari 3",1167,"6.02","ahegao tetonas violacion"],["venus-blood-brave","Venus Blood: Brave",352,"6.02","tentaculos violacion virgenes"],["nozoki-kanojo","Nozoki Kanojo",533,"6.02","escolares tetonas virgenes"],["doukyo-suru-neneki","Doukyo Suru Neneki",1033,"6.02","ahegao tetonas"],["akogare-no-onna-joushi-ga","Akogare no Onna Joushi ga",1122,"6.02","chikan netorare tetonas"],["septem-charm-magical-kanan","Septem Charm Magical Kanan",1211,"6.01","paizuri suspenso escolares"],["lovely-day-boku-to-kanojo-no-nana-nichikan","Lovely Day: Boku to Kanojo no Nana Nichikan",780,"6.01","romance tetonas vanilla"],["kuraibito","Kuraibito",773,"6.01","anal tentaculos tetonas violacion"],["anata-no-shiranai-kangofu-seiteki-byoutou-24ji","Anata no Shiranai Kangofu - Seiteki byoutou 24ji",870,"6.00","enfermeras tetonas violacion virgenes yuri bondage"],["reijoku-no-yakata","Reijoku no Yakata",219,"6.00","harem milfs tetonas"],["houkago-nyan-nyan","Houkago Nyan Nyan",779,"6.00","escolares romance tetonas vanilla"],["choukou-sennin-haruka","Choukou Sennin Haruka",717,"5.99","anal enfermeras futanari ninjas tentaculos tetonas violacion virgenes yuri"],["elf-no-futagohime-willan-to-arsura","Elf no Futagohime: Willan to Arsura",682,"5.99","harem ninfomania tetonas violacion elfas"],["rape-gouhou-ka","Rape Gouhou Ka!!!",308,"5.99","escolares orgias tetonas violacion virgenes"],["taimanin-shiranui-inyoku-no-dorei-shoufu","Taimanin Shiranui: Inyoku no Dorei Shoufu",868,"5.99","ahegao anal hardcore ninjas orgias tetonas violacion"],["renseijutsushi-colette-no-h-na-sakusei-monogatari","Renseijutsushi Colette no H na Sakusei Monogatari",943,"5.99","ahegao futanari violacion virgenes"],["shakkin-shimai","Shakkin Shimai",833,"5.98","escolares harem ninfomania teacher tetonas bondage"],["oyomesama-honey-days","Oyomesama Honey Days♥",961,"5.98","ahegao anal romance tetonas vanilla"],["seiso-de-majime-na-kanojo-ga-saikyou-yaricir-ni-kanyuu-saretara","Seiso de Majime na Kanojo ga Saikyou Yaricir ni Kanyuu Saretara",149,"5.98","ahegao anal netorare ninfomania orgias tetonas violacion virgenes"],["implicity","Implicity",205,"5.98","anal futanari violacion virgenes bondage"],["aoharu-snatch","Aoharu Snatch",975,"5.98","orgias tetonas violacion virgenes bondage threesome paizuri"],["seme-chichi","Seme Chichi",638,"5.97","harem maids netorare orgias tetonas violacion"],["sailor-fuku-shinryou-tsumaka","Sailor Fuku Shinryou Tsumaka",1050,"5.97","escolares harem incesto milfs threesome"],["rasen-sokou-no-dystopia","Rasen Sokou no Dystopia",695,"5.97","escolares futanari tentaculos tetonas violacion virgenes yuri bondage"],["inmou","Inmou",583,"5.97","escolares romance shota tetonas"],["kokuhaku","Kokuhaku……",995,"5.97","escolares harem tetonas virgenes paizuri gal"],["chibo","Chibo",495,"5.96","casadas milfs romance tetonas"],["triangle-blue","Triangle Blue",402,"5.96","anal juegos-sexuales romance tetonas violacion"],["kunoichi-ryoujokuden-ajisai","Kunoichi Ryoujokuden Ajisai",1011,"5.96","ahegao ninjas orgias tetonas violacion bondage"],["hime-dorei","Hime Dorei",1184,"5.95","futanari hardcore tentaculos tetonas violacion"],["naisho-no-wakanasan","Naisho no Wakana-san",550,"5.95","casadas tetonas"],["netokano","Netokano",821,"5.95","ahegao escolares netorare ninfomania tetonas violacion virgenes"],["shunka-shuutou","Shunka Shuutou",1041,"5.95","escolares harem tetonas violacion virgenes paizuri"],["phantom-alchemia-silvia-no-dokidoki-sakusei-toshi-keikaku","Phantom Alchemia: Silvia no Dokidoki Sakusei Toshi Keikaku",1195,"5.95","tetonas violacion"],["like-motherlike-daughter","Donburi Kazoku",498,"5.94","casadas tetonas"],["junjou-decamelon","Junjou Decamelon",1019,"5.93","ahegao escolares ninfomania tetonas virgenes paizuri"],["sex-exchange","Sex Exchange",337,"5.92","incesto orgias romance"],["grope-yami-no-naka-no-kotoritachi","Grope Yami no Naka no Kotoritachi",696,"5.91","netorare tetonas violacion"],["haji-shinchishin","Haji+ Shinchishin",930,"5.91","escolares harem teacher tetonas violacion virgenes bondage"],["succubus-connect","Succubus Connect!",1061,"5.91","ahegao succubus tetonas"],["kyokugen-chikan-tokuiten-3-the-animation","Kyokugen Chikan Tokuiten 3 The Animation",1094,"5.91","ahegao tetonas virgenes"],["rape-rape-rape","Rape! Rape! Rape!",1205,"5.89","anal tetonas violacion escolares"],["hakoiri-shoujo-virgin-territory","Hakoiri Shoujo Virgin Territory",281,"5.89","escolares tetonas violacion virgenes"],["innocent-shoujo-memoria","Innocent: Shoujo Memoria",484,"5.89","teacher violacion"],["kowaku-no-toki","Kowaku no Toki",541,"5.89","ahegao hardcore netorare orgias tetonas violacion bondage"],["tougijou-no-senki-another-story","Tougijou no Senki Another Story",831,"5.89","ahegao anal tetonas violacion virgenes"],["seikoujo-haitoku-no-biden-dorei","Seikoujo Haitoku no Biden Dorei",633,"5.88","tetonas violacion"],["sakuramiya-shimai-no-netorare-kiroku","Sakuramiya Shimai no Netorare Kiroku",434,"5.88","escolares orgias tetonas violacion yuri"],["ookamisan-wa-taberaretai","Ookami-san wa Taberaretai",689,"5.88","escolares vanilla virgenes"],["kenki-virgo","Kenki Virgo",1188,"5.88","ahegao succubus tetonas paizuri"],["kyuuketsuki","Kyuuketsuki",437,"5.87","anal hardcore orgias tetonas virgenes"],["nosewasure","Nosewasure",197,"5.87","escolares futanari romance teacher tetonas yuri"],["ouji-no-honmei-wa-akuyaku-reijou","Ouji no Honmei wa Akuyaku Reijou",873,"5.87","romance tetonas vanilla"],["dark-blue","Dark Blue",823,"5.86","anal maids netorare tetonas violacion virgenes"],["natsuyasumi","Natsuyasumi",82,"5.86","romance yaoi"],["hontou-ni-atta-hitozuma-furin-kokuhaku","Hontou ni Atta Hitozuma Furin Kokuhaku",807,"5.86","ahegao milfs ninfomania romance tetonas virgenes"],["kansen-ball-buster-the-animation","Kansen Ball Buster: The Animation",201,"5.86","anal escolares ninfomania orgias tetonas violacion"],["eternity-shinya-no-nurekoi-channel","Eternity Shinya no Nurekoi Channel",711,"5.86","romance tetonas vanilla"],["shidoukan-day-after-the-animation","Shidoukan Day After The Animation",813,"5.86","escolares ninfomania teacher virgenes"],["fushigi-no-kuni-no-succubus","Fushigi no Kuni no Succubus",998,"5.86","ahegao shota succubus tetonas virgenes"],["issho-ni-ecchi","Issho Ni Ecchi",895,"5.85","enfermeras escolares tetonas"],["night-tail","Night Tail",1027,"5.85","ahegao succubus tetonas virgenes"],["kunoichi-sakuya","Kunoichi Sakuya",540,"5.84","ahegao ninfomania ninjas tetonas violacion"],["otokonoko-delivery","Otokonoko Delivery",132,"5.84","yaoi"],["oujo-onna-kishi-w-dogehin-roshutsu","Oujo & Onna Kishi W Dogehin Roshutsu",686,"5.84","ahegao anal milfs tetonas violacion bondage"],["seihou-shouka-saint-lime","Seihou Shouka Saint Lime",1179,"5.84","ahegao tetonas violacion"],["konna-ni-yasashiku-sareta-no","Konna ni Yasashiku Sareta no",796,"5.83","anal chikan enfermeras escolares incesto milfs tetonas violacion"],["buta-no-gotoki","Buta no Gotoki",659,"5.83","ahegao hardcore orgias tetonas"],["soukou-seiki-ysphere-ingyaku-no-sennou-kaizou","Soukou Seiki Ysphere: Ingyaku no Sennou Kaizou",656,"5.83","orgias tentaculos tetonas violacion"],["yuushachan-no-bouken-wa-owatte-shimatta","Yuusha-chan no Bouken wa Owatte Shimatta!",1115,"5.83","tentaculos violacion ahegao"],["dekichau-made-kon","Dekichau made Kon",1131,"5.83","romance tetonas"],["yubisaki-annainin-shirudaku-settai-okawari-sanhaime","Yubisaki Annainin Shirudaku Settai Okawari Sanhaime",202,"5.81","milfs netorare tetonas violacion virgenes bondage"],["gakuen-no-ikenie-nagusami-mono-to-kashita-kyonyuu-furyou-shoujo","Gakuen no Ikenie: Nagusami Mono to Kashita Kyonyuu Furyou Shoujo",556,"5.81","hardcore orgias tetonas"],["swamp-stamp","Swamp Stamp",166,"5.81","escolares ninfomania virgenes"],["otogibanashi-no-onigokko","Otogibanashi no Onigokko",969,"5.81","ahegao tetonas violacion virgenes"],["1-funkan-dake-furete-mo-ii-yo-share-house-no-himitsu-rule","1 Funkan dake Furete mo Ii yo…” Share House no Himitsu Rule",1102,"5.81","ahegao tetonas threesome paizuri"],["haha-sange","Haha Sange",446,"5.80","tetonas violacion"],["euphoria-","Euphoria",20,"5.80","anal gore hardcore juegos-sexuales ninfomania orgias tetonas violacion virgenes yuri"],["otona-no-koi-no-shikata-ga-wakaranai","Otona No Koi no Shikata ga Wakaranai!",709,"5.80","romance tetonas"],["momoiro-bouenkyou-anime-edition-1-","Momoiro Bouenkyou",131,"5.79","ahegao escolares romance vanilla"],["oni-chichi-harem","Oni Chichi Harem",1106,"5.79","ahegao harem tetonas threesome paizuri"],["ijou-chitai-jikken-dorei","Ijou Chitai Jikken Dorei",168,"5.78","ahegao anal chikan hardcore tetonas violacion bondage"],["kuroinu-2-the-animation","Kuroinu 2 The Animation",843,"5.78","ahegao anal orgias tetonas violacion"],["roshutsukei-mahou-joshidaisei-crystear","Roshutsu-kei Mahou Joshidaisei Crystear",963,"5.78","ahegao tetonas"],["aisei-tenshi-love-mary-akusei-jutai-the-animation","Aisei Tenshi Love Mary ～Akusei Jutai～ the Animation",567,"5.77","tentaculos tetonas"],["daishikkin-helena","Daishikkin Helena",635,"5.76","netorare tetonas violacion virgenes"],["onmyouji-ayakashi-no-megami-inran-jubaku","Onmyouji Ayakashi no Megami Inran Jubaku",563,"5.76","futanari tentaculos tetonas violacion"],["miyazaki-maya-daizukan","Miyazaki Maya Daizukan",328,"5.76","tetonas virgenes"],["shoujo-senki-brain-jacker","Shoujo Senki Brain Jacker",857,"5.76","ahegao anal tentaculos tetonas violacion virgenes bondage"],["yama-hime-no-hana","Yama Hime no Hana",126,"5.76","milfs netorare tetonas"],["babuka-gokudou-no-tsuma","BaBuKa - Gokudou no Tsuma",1104,"5.76","anal orgias tetonas violacion bondage"],["idol-kouhosei","Idol Kouhosei",678,"5.76","tetonas vanilla virgenes"],["dearest-blue","Dearest Blue",1065,"5.76","netorare tetonas violacion paizuri"],["ai-kyan-joukan","Ai Kyan Joukan",43,"5.75","anal netorare ninfomania tetonas violacion virgenes"],["reginettasan-no-bouken","Reginetta-san no Bouken",1083,"5.74","teacher tentaculos violacion yuri paizuri"],["futsuma-shoujo-charlotte","Futsuma Shoujo Charlotte",1088,"5.74","ahegao anal tentaculos violacion virgenes"],["osananajimi-to-doukyuusei","Osananajimi to Doukyuusei",754,"5.73","chikan escolares netorare ninfomania violacion bondage"],["white-blue","White Blue",728,"5.73","enfermeras netorare ninfomania tetonas violacion"],["maid-san-to-boin-damashii-the-animation-","Maid-san to Boin Damashii The Animation",329,"5.72","harem maids romance tetonas virgenes"],["kunoichi-botan","Kunoichi Botan",301,"5.72","gore orgias violacion"],["yuusha-hime-milia","Yuusha Hime Milia",1040,"5.72","ahegao tetonas virgenes petit paizuri"],["cambrian","Cambrian",787,"5.71","tentaculos tetonas violacion"],["innocent-blue","Innocent Blue",623,"5.71","escolares netorare tetonas violacion"],["a-size-classmate","A Size Classmate",24,"5.71","anal escolares ninfomania violacion virgenes petit"],["zutto-suki-datta-","Zutto Suki Datta",170,"5.71","escolares netorare violacion virgenes"],["3-byou-go-yajuu-goukon-de-sumi-ni-ita-kare-wa-midara-na-nikushoku-deshita","3 Byou Go, Yajuu. Goukon de Sumi ni Ita Kare wa Midara na Nikushoku Deshita",893,"5.71","tetonas vanilla"],["fighting-of-ecstasy","Fighting of Ecstasy",800,"5.70","ahegao anal ninfomania orgias tetonas violacion"],["fuurinkanzan","Fuurinkanzan",772,"5.70","anal incesto tetonas violacion virgenes"],["tooi-kimi-ni-boku-wa-todokanai","Tooi Kimi ni, Boku wa Todokanai",802,"5.70","escolares netorare orgias tetonas violacion"],["sleepless-nocturne-the-animation","Sleepless Nocturne The Animation",1017,"5.70","maids tetonas"],["notto-sexaroid-eurie","Notto Sexaroid Eurie!",1125,"5.70","tetonas violacion ahegao"],["cartagra-tsuki-gurui-no-yamai","Cartagra Tsuki Gurui no Yamai",370,"5.69","romance tetonas"],["haritsuke","Haritsuke",600,"5.69","milfs tetonas"],["mesu-o-karu-mura","Mesu o Karu Mura",1172,"5.69","anal hardcore ninfomania orgias violacion virgenes"],["natsuyasumi-ake-no-kanojo-wa","Natsuyasumi Ake no Kanojo wa",921,"5.68","escolares netorare tetonas"],["mahou-shoujo-noble-rose-the-animation","Mahou Shoujo Noble Rose The Animation",1021,"5.68","ahegao futanari orgias tentaculos violacion virgenes"],["after-the-animation","After... The Animation",39,"5.67","ahegao anal chikan escolares milfs netorare romance succubus teacher tetonas"],["juuni-nin-no-onna-kyoushi","Juuni-nin no Onna Kyoushi",326,"5.67","anal escolares milfs teacher tetonas violacion"],["inko-","Inko",333,"5.67","anal orgias tetonas yuri"],["mitama-nin","Mitama Nin",1022,"5.67","ninjas orgias tentaculos tetonas yuri"],["goblin-no-suana","Goblin no Suana",987,"5.67","orgias tetonas violacion"],["muchuu-no-tou","Muchuu no Tou",1209,"5.67","tetonas violacion"],["jokutsuma","Jokutsuma",642,"5.66","chikan milfs orgias violacion yuri bondage"],["onna-maou-melissa-no-h-na-boukenki","Onna Maou Melissa no H na Boukenki",420,"5.66","harem tentaculos tetonas"],["fukai-ni-nemuru-oujo-no-abaddon","Fukai ni Nemuru Oujo no Abaddon",545,"5.66","gore hardcore orgias tentaculos tetonas violacion"],["ushichichi-tabehoudai-the-animation","Ushichichi Tabehoudai! The Animation",613,"5.66","tetonas"],["ito-o-yoru","Ito o Yoru",1077,"5.65","vanilla virgenes"],["omiai-aite-wa-oshiego-tsuyokina-mondaiji","Omiai Aite wa Oshiego, Tsuyokina, Mondaiji",188,"5.64","romance teacher tetonas virgenes"],["netosis","Netosis",822,"5.64","ahegao netorare ninfomania shota tetonas virgenes"],["jokuana","Jokuana",792,"5.63","chikan milfs netorare tetonas violacion yuri"],["kara-no-shoujo","Kara no Shoujo",580,"5.63","gore tetonas violacion"],["nightmare-x-deathscythe","Nightmare x Deathscythe",1001,"5.63","ahegao orgias tetonas violacion"],["netoraserare","Netoraserare",938,"5.62","ahegao casadas netorare tetonas"],["kono-kaisha-nanika-okashii","Kono Kaisha... Nanika Okashii!",850,"5.62","ninfomania orgias tetonas violacion"],["kisaku-reiwa-ban","Kisaku: Reiwa Ban",934,"5.62","ahegao escolares violacion virgenes"],["chimimouryou","Chimimouryou",1200,"5.62","ahegao hardcore tetonas paizuri escolares harem"],["amai-choubatsu-watashi-wa-kanshu-senyou-pet","Amai Choubatsu Watashi wa Kanshu Sen`you Pet",249,"5.60","tetonas"],["buta-himesama","Buta Hime-sama",665,"5.59","ahegao anal hardcore ninfomania tetonas yuri"],["otome-dori","Otome Dori",41,"5.59","ahegao anal casadas hardcore juegos-sexuales netorare ninfomania orgias romance tetonas violacion virgenes bondage"],["25-sai-no-joshikousei","25-sai no Joshikousei",225,"5.59","escolares romance"],["cosplay-change-purekei-joshidaisei-no-kiken-na-seiheki","Cosplay Change: Pure-Kei Joshidaisei no Kiken na Seiheki",860,"5.59","ahegao tetonas virgenes"],["mecha-gishi-rista-no-daibouken","Mecha Gishi Rista no Daibouken",1095,"5.59","ahegao tentaculos violacion yuri"],["shuudengo-capsule-hotel-de-joushi-ni-binetsu-utawaru-yoru","Shuudengo, Capsule Hotel de, Joushi ni Binetsu Utawaru Yoru",316,"5.58","romance"],["shiawase-nara-niku-wo-morou","Shiawase nara Niku wo Morou!",838,"5.57","escolares tetonas vanilla"],["misuzu-ikenai-koto","Misuzu: Ikenai Koto",1107,"5.56","ahegao chikan tetonas violacion"],["shikatte-ingo","Shikatte Ingo",785,"5.55","ahegao tetonas"],["raikou-shinki-igis-magia-pandra-saga-3rd-ignition-the-animation","Raikou Shinki Igis Magia: Pandra Saga 3rd Ignition The Animation",949,"5.55","ahegao tentaculos tetonas violacion virgenes"],["netorare-tanabe-yuuka-no-dokuhaku","Netorare Tanabe Yuuka no Dokuhaku",681,"5.54","netorare tetonas"],["sleepless-a-midsummer-nights-dream-the-animation","Sleepless: A Midsummer Night's Dream The Animation",926,"5.54","ahegao harem tetonas"],["kyojinzoku-no-hanayome","Kyojinzoku no Hanayome",648,"5.53","yaoi"],["kangoku-injoku-no-jikkentou","Kangoku - Injoku no jikkentou",369,"5.52","anal hardcore tetonas violacion"],["salvatore-ke-ni-tosuida-mary-jou-no-nichijou","Salvatore ~Ke ni Tosuida Mary~ Jou no Nichijou",794,"5.52","ahegao tetonas violacion"],["mahou-touki-lyristia","Mahou Touki Lyristia",1030,"5.50","ahegao violacion virgenes petit"],["aneki-no-kounai-kaikinbi","Aneki no Kounai Kaikinbi",452,"5.49","hardcore maids orgias tetonas"],["busou-shoujotai-blade-briders-the-animation","Busou Shoujotai Blade Briders The Animation",739,"5.48","ahegao romance tetonas"],["kiken-na-mori-onigokko","Kiken na Mori Onigokko",1154,"5.48",""],["shiiku-x-kanojo","Shiiku x Kanojo: Tenshi no Kousoku-Hen",92,"5.47","ahegao anal escolares gore hardcore ninfomania softcore tetonas violacion virgenes bondage"],["mark-your-kiss","Mark Your Kiss",1203,"5.46","tetonas vanilla romance"],["onanie","Onanie",474,"5.45","orgias tetonas violacion"],["sefure-gakuen","Sefure Gakuen",609,"5.45","ahegao escolares ninfomania orgias tetonas"],["seikou-senki-pony-celes","Seikou Senki Pony Celes",1185,"5.45","tetonas violacion"],["shimai-ningyou","Shimai Ningyou",784,"5.44","incesto tentaculos tetonas"],["shujii-no-inbou","Shujii no Inbou",935,"5.44","enfermeras escolares harem netorare tetonas violacion yuri bondage"],["skirt-no-naka-kedamono-deshita","Skirt no Naka Kedamono Deshita",158,"5.44","escolares tetonas virgenes"],["ikusei","Ikusei",1103,"5.42","incesto milfs tetonas paizuri escolares"],["shinsei-kourin-dacryon-luna","Shinsei Kourin Dacryon Luna",1105,"5.41","ahegao anal orgias tentaculos violacion virgenes petit"],["naedoko-demons-ground-naraku-no-harami-hime","Naedoko Demon's Ground: Naraku no Harami Hime",459,"5.40","tentaculos violacion"],["rinkan-gakuen-yamete-okaasan-minaide","Rinkan Gakuen: Yamete! Okaa-san, Minaide!",492,"5.34","casadas escolares milfs netorare orgias tetonas violacion bondage"],["kurutta-kyoutou-danzai-no-gakuen","Kurutta Kyoutou: Danzai no Gakuen",679,"5.30","escolares orgias tetonas violacion"],["ruins-seeker","Ruins Seeker",1053,"5.30","tentaculos tetonas violacion"],["mugoku-no-kuni-no-alice","Mugoku no Kuni no Alice",1069,"5.29","ahegao tentaculos violacion"],["dyogrammaton","Dyogrammaton",737,"5.27","harem milfs tetonas vanilla"],["sotsugyou-chikan-densha","Sotsugyou Chikan Densha",604,"5.24","chikan escolares ninfomania teacher tetonas violacion virgenes"],["niplheim-no-karyuudo-branded-azel","Niplheim no Karyuudo: Branded Azel",546,"5.23","hardcore tetonas violacion"],["requiem","Requiem",510,"5.22","incesto tentaculos violacion yuri"],["valkyrie-hazard","Valkyrie Hazard",531,"5.19","futanari orgias tentaculos tetonas violacion"],["pandemic","Pandemic",915,"5.07","escolares harem teacher tetonas virgenes"],["mahou-shoujo-wa-kiss-shite-kawaru","Mahou Shoujo wa Kiss Shite Kawaru",693,"5.02","escolares romance tetonas violacion"],["inyouchuu-shoku-harami-ochiru-","Inyouchuu Shoku Harami Ochiru",181,"4.85","futanari gore hardcore incesto"],["sinisistar","SiNiSistar",1044,"4.76","ahegao tentaculos violacion"],["-souryo-to-majiwaru-shikiyoku-no-yoru-ni","Souryo to Majiwaru Shikiyoku no Yoru ni...",147,"4.71","escolares romance tetonas virgenes"],["boku-no-pico","Boku no Pico",70,"4.20","romance yaoi"]],"extra":[["ingoku-danchi","4.78"],["marika-chan-no-koukando-wa-bukkowareteiru","5.09"],["android-wa-keiken-ninzuu-ni-hairimasu-ka","6.21"],["seifuku-wa-kita-mama-de","6.69"],["guilty-hole","6.69"],["yuugao","6.99"],["otome-wa-boku-ni-koi-shiteru-trinkle-stars-the-animation","5.51"],["araiya-san-ore-to-aitsu-ga-onnayu-de","6.63"],["papa-datte-shitai","5.98"],["yarichin-bitch","6.06"],["300-yen-no-otsukiai","6.29"],["ikoku-na-retro","6.44"],["mokkai-shiyo","6.40"],["oshaburi-announcer","6.90"],["himekishi-olivia","6.51"],["kagaku-na-yatsura","5.71"],["gbest-gtaste","5.18"],["akisora-yume-no-naka","5.98"],["last-waltz-hakudaku-mamire-no-natsu-gasshuku","6.23"],["shinshou-genmukan","6.40"],["aki-sora","5.87"],["maiden-rose","6.45"],["close-the-last-door","6.50"],["ane-haramix","6.83"],["futari-no-aniyome","6.23"],["haru-wo-daiteita","6.67"],["front-innocent-mou-hitotsu-no-lady-innocent","6.90"]]};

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

// Favoritos: se guardan en la tele, en el almacenamiento del propio sitio.
var FAVORITES_KEY = 'tenct-favoritos';

function loadFavorites() {
  try {
    return parseFavorites(window.localStorage.getItem(FAVORITES_KEY) || '[]');
  } catch (e) {
    return [];
  }
}

// Devuelve si la serie ha quedado guardada; null si la tele no deja guardar.
function switchFavorite(media) {
  var list = toggleFavorite(loadFavorites(), media);
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
  } catch (e) {
    return null;
  }
  return findFavorite(list, media.slug) >= 0;
}

function isFavorite(slug) {
  return findFavorite(loadFavorites(), slug) >= 0;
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
  { name: 'Destacados', kind: 'featured', title: 'Destacados' },
  { name: 'Top', kind: 'top', title: 'Top global de MyAnimeList · pulsa un género para ver su top' },
  { name: '★ Favoritos', kind: 'favorites', title: 'Favoritos' }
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
  '#tv-score{margin-top:.5vw;color:#ffb300;font-weight:bold}',
  '#tv-grid{display:flex;flex-wrap:wrap;padding:0 1.5vw 4vw}',
  '.tv-card{width:25%;padding:.5vw;cursor:pointer}',
  '.tv-card>div{border:.3vw solid transparent;border-radius:.8vw;padding:.3vw;background:#18181d}',
  '.tv-thumb{position:relative;width:100%;padding-top:56.25%;background:#222;border-radius:.5vw;overflow:hidden}',
  '.tv-thumb img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover}',
  '.tv-len{position:absolute;right:.4vw;bottom:.4vw;padding:.1vw .5vw;font-size:1.1vw;background:rgba(0,0,0,.8);border-radius:.3vw}',
  '.tv-name{height:2.8vw;margin-top:.4vw;font-size:1.15vw;line-height:1.4vw;overflow:hidden}',
  '.tv-ep{margin:.5vw;padding:1.2vw 1.8vw;font-size:1.6vw;background:#24242b;border:.2vw solid transparent;border-radius:.8vw;cursor:pointer}',
  '.tv-fav{margin:.5vw;font-size:1.4vw}',
  '.tv-favrow{display:flex;width:100%}',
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
    var node = chip(tab.name, function () {
      activate(node);
      showTab(tab.kind, tab.title);
    });
    if (tab.kind === 'top') ui.top = node;
    ui.tabs.push(node);
    tabs.appendChild(node);
  });
  GENRES.forEach(function (genre) {
    var node = chip(genre[0], function () {
      // Con el Top abierto, el genero ensena su top; si no, su catalogo.
      var top = state.view.kind === 'top';
      activate(node);
      if (!top) return showCatalog({ genre: genre[1] }, genre[0] + ' · catálogo');
      ui.top.classList.add('on');
      showTab('top', 'Top ' + genre[0] + ' de MyAnimeList', genre[1]);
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

function showTab(kind, title, genre) {
  state.screen = 'grid';
  state.view = { kind: kind, search: '', genre: genre || '' };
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
    var empty = state.view.kind === 'favorites' ? ' · aún no hay nada: abre una serie y pulsa «Guardar»' : ' · sin resultados';
    ui.title.textContent = state.title + (items.length || append || page > 1 ? '' : empty);
    for (var i = 0; i < items.length; i++) {
      var badge = state.view.kind === 'top' ? '#' + (i + 1) + ' · ★ ' + items[i].score : '';
      ui.grid.appendChild(state.view.kind === 'episodes' ? episodeCard(items[i]) : mediaCard(items[i], badge));
    }
    if (first && ui.grid.firstChild) focusNode(ui.grid.firstChild);
  }

  if (state.view.kind === 'favorites') return finish(null, loadFavorites());
  // 100 de una vez: la tele no necesita mas tarjetas en memoria.
  if (state.view.kind === 'top') return finish(null, topList(MAL.top, state.view.genre, 100));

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

function mediaCard(media, badge) {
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
  if (badge) thumb.appendChild(el('span', '', 'tv-len', badge));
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

function favoriteChip(series) {
  var row = el('div', '', 'tv-favrow');
  var node = chip('', function () {
    var saved = switchFavorite(series);
    paint(saved);
  });
  function paint(saved) {
    node.textContent = saved === null ? 'La tele no deja guardar' : saved ? '★ En favoritos · OK para quitar' : '☆ Guardar en favoritos';
  }
  node.className = 'tv-chip tv-fav';
  paint(isFavorite(series.slug));
  row.appendChild(node);
  return row;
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
  ui.episodes.appendChild(favoriteChip({ slug: series.slug, title: title, cover: series.cover }));
  for (var i = 0; i < series.episodes.length; i++) ui.episodes.appendChild(episodeChip(series, series.episodes[i]));
  ui.title.textContent = title + (series.episodes.length
    ? ' · ' + series.episodes.length + ' episodio' + (series.episodes.length === 1 ? '' : 's')
    : ' · sin episodios todavía');
  ui.title.appendChild(el('div', 'tv-score', '', scoreLabel(MAL, series.slug)));
  ui.grid.style.display = 'none';
  ui.episodes.style.display = 'flex';
  // El primer episodio queda elegido; el boton de guardar esta justo encima.
  focusNode(ui.episodes.querySelector('.tv-ep') || ui.episodes.querySelector('.tv-fav'));
}

function backFromSeries() {
  // Puede haberse quitado de la lista: se vuelve a pintar.
  if (state.view.kind === 'favorites') return showTab('favorites', state.title);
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

// En el dominio del video: se lee la lista de trozos (ahi si se puede) y se manda a la pagina.
function sendList(hash) {
  var xhr = new XMLHttpRequest();
  xhr.open('GET', '/m3u8/' + hash);
  xhr.timeout = 6000;
  xhr.onload = function () {
    if (xhr.status !== 200) return;
    // El sitio puede estar abierto con o sin «www»: solo llega al origen que coincida.
    ['https://hentaila.com', 'https://www.hentaila.com'].forEach(function (origin) {
      window.parent.postMessage({ __hla: 'list', text: xhr.responseText }, origin);
    });
  };
  xhr.send();
}

function startFrame() {
  if (frameStarted) return;
  frameStarted = true;
  var list = /^#([0-9a-f]{32})$/.exec(window.location.hash);
  if (list && window.location.hostname === 'cdn.dotanborito.net' && window.location.pathname === '/robots.txt') {
    return sendList(list[1]);
  }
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
// hls.js (como en jk-tv): version fija y con huella, para que no se ejecute otra cosa.
var HLS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.20/hls.light.min.js';
var HLS_SRI = 'sha384-GMRZjjumhWPywgLYrubnh5qVhHY0BpD+pxIL57uwAenrOEYDLZ/z+8s/rFIjS+yO';
// El video pesa poco (hasta ~4 Mbit/s): 90 s por delante y 60 por detras caben en la tele.
var HLS_CONFIG = { maxBufferLength: 90, maxMaxBufferLength: 90, backBufferLength: 60, maxBufferSize: 60 * 1000 * 1000 };
var SEEK_WAIT = 500;

var hlsWaiting = null;

// Una sola descarga aunque se cambie de servidor mientras llega.
function loadHls(done) {
  if (window.Hls) return done();
  if (hlsWaiting) return hlsWaiting.push(done);
  hlsWaiting = [done];
  function flush() {
    var list = hlsWaiting;
    hlsWaiting = null;
    list.forEach(function (next) { next(); });
  }
  var script = document.createElement('script');
  script.src = HLS_URL;
  script.integrity = HLS_SRI;
  script.crossOrigin = 'anonymous';
  script.onload = flush;
  script.onerror = function () {
    script.parentNode.removeChild(script);
    flush();
  };
  document.head.appendChild(script);
}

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
    frame: null, frameTimer: null, onMessage: null, hold: null, hls: null, recoveries: 0, list: '', pending: null, seekTimer: null
  };

  video.addEventListener('error', function () {
    if (p.closed) return;
    // Con hls.js un tropiezo del descodificador se intenta salvar antes de cambiar de servidor.
    var decode = video.error && video.error.code === 3;
    if (decode && p.hls && canRecover(p)) return p.hls.recoverMediaError();
    tryNext(p);
  }, false);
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
  if (p.pending !== null) p.resume = p.pending;
  dropSeek(p);
  stopCapture(p);
  stopHls(p);
  clearTimeout(p.startTimer);
  p.index = index;
  p.source = p.sources[index];
  p.playing = false;
  p.video.removeAttribute('src');
  p.video.load();
  showHud('Probando ' + p.source.name + ' (' + (index + 1) + '/' + p.sources.length + ')…', true);
  if (p.source.kind === 'direct') beginPlayback(p, p.source.url);
  else if (p.source.kind === 'hls') beginHls(p, p.source);
  else captureFrom(p, p.source.embed, 15000, function (url) {
    if (p.closed) return;
    if (!url) return tryNext(p);
    beginPlayback(p, url);
  });
}

function beginHls(p, source) {
  // Si hls.js o la lista no llegan, no se espera para siempre.
  p.startTimer = setTimeout(function () { if (player === p && !p.playing) tryNext(p); }, 20000);
  captureFrom(p, listFrameUrl(source.url), 8000, function (list) {
    if (p.closed || p.source !== source) return;
    if (!list) return tryNext(p);
    loadHls(function () {
      if (p.closed || p.source !== source) return;
      attachHls(p, list);
    });
  });
}

function attachHls(p, list) {
  var Hls = window.Hls;
  if (!Hls || !Hls.isSupported()) return tryNext(p);
  p.list = window.URL.createObjectURL(new window.Blob([list], { type: 'application/x-mpegURL' }));
  var config = { startPosition: p.resume || -1 };
  Object.keys(HLS_CONFIG).forEach(function (key) { config[key] = HLS_CONFIG[key]; });
  var hls = p.hls = new Hls(config);
  p.recoveries = 0;
  hls.on(Hls.Events.ERROR, function (event, data) {
    if (p.hls !== hls || !data.fatal) return;
    // Ya se estaba viendo: un corte de red o un tropiezo del descodificador se intentan salvar.
    if (canRecover(p)) {
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR) return hls.startLoad();
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) return hls.recoverMediaError();
    }
    tryNext(p);
  });
  hls.loadSource(p.list);
  hls.attachMedia(p.video);
  startPlay(p);
}

// Solo si ya se estaba viendo, y como mucho tres veces por fuente.
function canRecover(p) {
  return p.playing && ++p.recoveries <= 3;
}

function stopHls(p) {
  if (p.list) window.URL.revokeObjectURL(p.list);
  p.list = '';
  if (!p.hls) return;
  var hls = p.hls;
  p.hls = null;
  hls.destroy();
}

function beginPlayback(p, url) {
  p.video.src = url;
  startPlay(p);
}

function startPlay(p) {
  var promise = p.video.play();
  if (promise && promise.catch) promise.catch(function (error) {
    // Cambiar de fuente interrumpe la anterior: no es un fallo.
    if (error && error.name === 'AbortError') return;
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

// Iframe oculto: dentro corre este mismo modulo, saca el video directo (o la lista de trozos)
// y lo manda por postMessage.
function captureFrom(p, embed, wait, done) {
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
    if (!data) return;
    if (data.__hla === 'media' && isMediaUrl(data.url)) finish(data.url);
    else if (data.__hla === 'list' && isPlaylist(data.text)) finish(data.text);
  };
  window.addEventListener('message', p.onMessage, false);
  p.frameTimer = setTimeout(function () { finish(''); }, wait);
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
  var seeking = p.pending !== null;
  showHud((seeking ? '»  ' : v.paused ? '❚❚  ' : '▶  ') + formatTime(seeking ? p.pending : v.currentTime) + ' / ' +
    formatTime(v.duration) + '   ·   ' + (p.source ? p.source.name + ' · ' : '') + quality(p) +
    (v.paused ? '   ·   Mantén OK: ficha' : ''), v.paused && !seeking);
}

function dropSeek(p) {
  clearTimeout(p.seekTimer);
  p.pending = null;
}

// La tele se atasca si recibe un salto por pulsacion: se suman y se salta una vez.
function seek(delta) {
  var p = player;
  var v = p.video;
  if (!isFinite(v.duration)) return;
  p.pending = seekTarget(p.pending, v.currentTime, delta, v.duration);
  clearTimeout(p.seekTimer);
  p.seekTimer = setTimeout(function () {
    if (player !== p || p.pending === null) return;
    v.currentTime = p.pending;
    p.pending = null;
  }, SEEK_WAIT);
}

function closePlayer() {
  var p = player;
  if (!p) return;
  p.closed = true;
  player = null;
  clearTimeout(p.hudTimer);
  clearTimeout(p.startTimer);
  clearTimeout(p.hold);
  dropSeek(p);
  if (p.keyup) document.removeEventListener('keyup', p.keyup, true);
  stopCapture(p);
  stopHls(p);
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

// En la pagina de una serie, un boton (y la tecla azul) la guarda en favoritos.
function paintSiteFav(button, slug) {
  button.textContent = isFavorite(slug) ? '★ En favoritos' : '☆ Guardar en favoritos';
}

var siteSaving = false;

function switchSiteFav() {
  var slug = parseSeriesPath(window.location.pathname);
  // La tele tarda en responder: una segunda pulsacion desharia la primera.
  if (!slug || siteSaving) return;
  siteSaving = true;
  var waiting = document.getElementById('tv-fav');
  if (waiting) waiting.textContent = 'Guardando…';
  fetchSeries(slug, function (error, series) {
    siteSaving = false;
    var saved = error ? null : switchFavorite(series);
    var button = document.getElementById('tv-fav');
    if (!button || button.getAttribute('data-slug') !== slug) return;
    if (saved === null) button.textContent = 'No se ha podido guardar';
    else paintSiteFav(button, slug);
  });
}

// El sitio cambia de pagina sin recargar: la nota y el boton siguen a la direccion.
function syncSiteScore(slug) {
  var note = document.getElementById('tv-score');
  if (note && note.getAttribute('data-slug') !== slug) {
    note.parentNode.removeChild(note);
    note = null;
  }
  if (!slug || note || !document.body) return;
  note = document.createElement('div');
  note.id = 'tv-score';
  note.setAttribute('data-slug', slug);
  note.textContent = scoreLabel(MAL, slug);
  document.body.appendChild(note);
}

function syncSiteFav() {
  var slug = parseSeriesPath(window.location.pathname);
  syncSiteScore(slug);
  var button = document.getElementById('tv-fav');
  if (button && button.getAttribute('data-slug') !== slug) {
    button.parentNode.removeChild(button);
    button = null;
  }
  if (!slug || button || !document.body) return;
  button = document.createElement('button');
  button.id = 'tv-fav';
  button.setAttribute('data-slug', slug);
  button.onclick = switchSiteFav;
  paintSiteFav(button, slug);
  document.body.appendChild(button);
}

function followSiteFocus() {
  var later = function () { setTimeout(drawSiteRing, 0); };
  document.addEventListener('focusin', later, true);
  document.addEventListener('focusout', later, true);
  window.addEventListener('scroll', drawSiteRing, true);
  window.addEventListener('resize', drawSiteRing);
  // Imagenes y contenido que cargan tarde mueven lo seleccionado sin avisar.
  setInterval(function () {
    syncSiteFav();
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
  if (code === KEY.BLUE) {
    e.preventDefault();
    switchSiteFav();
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
    '.ts-im-container,.ts-im-video-wrapper{display:none !important}' +
    '#tv-fav{position:fixed;right:30px;bottom:30px;padding:14px 26px;font:24px sans-serif;color:#fff;background:#b0124a;' +
    'border:0;border-radius:30px;z-index:2147483646}' +
    '#tv-score{position:fixed;right:30px;bottom:100px;padding:12px 22px;font:bold 26px sans-serif;color:#ffb300;' +
    'background:rgba(0,0,0,.85);border-radius:30px;pointer-events:none;z-index:2147483646}';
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

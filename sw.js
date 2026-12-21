/* ===== Service Worker：离线可用（红线：零第三方依赖） ===== */
var CACHE = "dino-pinyin-v191";
var ASSETS = [
  "./index.html",
  "./css/style.css",
  "./css/dungeon.css",
  "./css/battlefx.css",
  "./css/island.css",
  "./css/cute.css",
  /* v191：全部应用 JS 打包为单文件 bundle（国内高延迟下 1 个请求代替 ~40 个）；
     sprite-data-a/b/c(约7MB) 仍懒加载+运行时缓存，不进预缓存 */
  "./js/three.min.js",
  "./js/vendor/GLTFLoader.js",
  "./js/vendor/SkeletonUtils.js",
  "./js/bundle.js",
  "./js/sprite-keys.js",
  /* v191：离线语音包清单（m4a 音频由 fetch 运行时缓存，不预缓存全量） */
  "./js/voice-manifest.js",
  "./sw.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.svg",
  "./icons/icon-512.svg"
];

/* ===== v191：黏土伙伴精灵 assets/clay/*.webp（懒加载 + 安装时动态预缓存） =====
 * 部署脚本会把实际放进 assets/clay/ 的 webp 列到 assets/clay/manifest.json（后续新增物种只需放文件，不改 sw.js）。
 * SW 安装时读取该清单逐个预缓存；清单/单个文件缺失、损坏都不影响 install。
 * 本地没有 manifest 时退回已知物种名单（缺失文件自动跳过）；只缓存文件名合规、WebP 头正确且 ≤128KB 的图片，
 * 避免把 HTML/JS 或意外大文件塞进缓存。CACHE 版本名仍由 release 流程统一升级。 */
var CLAY_MANIFEST_URL = "./assets/clay/manifest.json";
var CLAY_DIR = "./assets/clay/";
var CLAY_MAX_FILES = 64;
var CLAY_MAX_BYTES = 128 * 1024;
var CLAY_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.webp$/;
/* 兜底名单与 assets/clay/ 实际文件保持一致（v191：成年/幼年 24 张 + 12 种高频机甲/究极 24 张 = 48 张）。
 * 清单缺失时逐个校验缓存，尚未落盘的文件会被跳过不阻塞安装；后续新增物种由 manifest.json 正常路径发现。 */
var CLAY_FALLBACK = [
  "tricera_adult.webp", "tricera_juvenile.webp",
  "stego_adult.webp", "stego_juvenile.webp",
  "raptor_adult.webp", "raptor_juvenile.webp",
  "ankylo_adult.webp", "ankylo_juvenile.webp",
  "pterodactyl_adult.webp", "pterodactyl_juvenile.webp",
  "tyranno_juvenile.webp", "pteranodon_juvenile.webp",
  /* v191 B 批：重爪龙/双脊龙/沱江龙/肿头龙/原角龙 */
  "baryonyx_adult.webp", "baryonyx_juvenile.webp",
  "dilopho_adult.webp", "dilopho_juvenile.webp",
  "tuojiang_adult.webp", "tuojiang_juvenile.webp",
  "pachy_adult.webp", "pachy_juvenile.webp",
  "proto_adult.webp", "proto_juvenile.webp",
  /* v191 补：成年霸王龙 / 成年无齿翼龙（圆眼黏土精灵） */
  "tyranno_adult.webp", "pteranodon_adult.webp",
  /* v191 高频 6 种机甲/究极 12 张（assets/clay 共 36 张） */
  "tyranno_mecha.webp", "tyranno_ultimate.webp",
  "tricera_mecha.webp", "tricera_ultimate.webp",
  "stego_mecha.webp", "stego_ultimate.webp",
  "raptor_mecha.webp", "raptor_ultimate.webp",
  "ankylo_mecha.webp", "ankylo_ultimate.webp",
  "pteranodon_mecha.webp", "pteranodon_ultimate.webp",
  /* v191 余下 6 种高频机甲/究极 12 张（12 种高频 5 阶段全齐，assets/clay 共 48 张） */
  "pterodactyl_mecha.webp", "pterodactyl_ultimate.webp",
  "baryonyx_mecha.webp", "baryonyx_ultimate.webp",
  "dilopho_mecha.webp", "dilopho_ultimate.webp",
  "tuojiang_mecha.webp", "tuojiang_ultimate.webp",
  "pachy_mecha.webp", "pachy_ultimate.webp",
  "proto_mecha.webp", "proto_ultimate.webp"
];
function clayFallbackUrls() {
  var out = [];
  for (var i = 0; i < CLAY_FALLBACK.length && out.length < CLAY_MAX_FILES; i++) {
    if (CLAY_NAME_RE.test(CLAY_FALLBACK[i])) out.push(CLAY_DIR + CLAY_FALLBACK[i]);
  }
  return out;
}
function clayUrlsFromManifest(data) {
  var arr = Array.isArray(data) ? data : (data && Array.isArray(data.files) ? data.files : []);
  var out = [];
  for (var i = 0; i < arr.length && out.length < CLAY_MAX_FILES; i++) {
    var name = String(arr[i] || "").replace(/^\.?\//, "");
    if (name.indexOf("assets/clay/") === 0) name = name.slice("assets/clay/".length);
    if (!CLAY_NAME_RE.test(name)) continue;
    var url = CLAY_DIR + name;
    if (out.indexOf(url) === -1) out.push(url);
  }
  return out;
}
function loadClayList() {
  var fallback = function () { return clayFallbackUrls(); };
  try {
    return fetch(new Request(clayAbsUrl(CLAY_MANIFEST_URL), { cache: "no-store" })).then(function (res) {
      if (!res || !res.ok) return fallback();
      return res.json().then(function (data) {
        return clayUrlsFromManifest(data);
      }).catch(fallback);
    }).catch(fallback);
  } catch (e) {
    return Promise.resolve(fallback());
  }
}
function clayAbsUrl(url) {
  try { return new URL(url, self.location.href).href; } catch (e) { return url; }
}
/* 逐个校验并缓存：只接受 200、≤128KB、RIFF....WEBP 头的真实 webp；失败仅跳过该文件 */
function cacheClayFile(cache, url) {
  var abs = clayAbsUrl(url);
  return fetch(new Request(abs, { cache: "no-store" })).then(function (res) {
    if (!res || !res.ok || res.status !== 200) return null;
    var len = parseInt(res.headers.get("Content-Length") || "0", 10);
    if (len && len > CLAY_MAX_BYTES) return null;
    return res.arrayBuffer().then(function (buf) {
      if (!buf || buf.byteLength < 12 || buf.byteLength > CLAY_MAX_BYTES) return null;
      var b = new Uint8Array(buf, 0, 12);
      var head = String.fromCharCode(b[0], b[1], b[2], b[3], b[8], b[9], b[10], b[11]);
      if (head !== "RIFFWEBP") return null;
      var headers = new Headers();
      headers.set("Content-Type", "image/webp");
      return cache.put(abs, new Response(buf, { status: 200, statusText: "OK", headers: headers })).then(function () {
        return abs;
      });
    });
  }).catch(function () { return null; });
}

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* 逐文件缓存：个别文件不存在不导致安装失败 */
      return Promise.all(ASSETS.map(function (a) {
        return c.add(a).catch(function () { return null; });
      })).then(function () {
        /* v191：动态清单预缓存黏土精灵；清单或任一图片失败都不阻塞安装 */
        return loadClayList().then(function (clayList) {
          return Promise.all(clayList.slice(0, CLAY_MAX_FILES).map(function (u) {
            return cacheClayFile(c, u);
          }));
        }).catch(function () { return null; });
      });
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    /* v191：新缓存没拿到应用壳前不删旧缓存——否则新版安装时网络被墙/中断，
       旧的好缓存也被清掉，孩子就彻底打不开。保留旧缓存作离线兜底。 */
    caches.open(CACHE).then(function (c) { return c.match("./index.html"); }).then(function (hasShell) {
      return caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE && hasShell; }).map(function (k) {
          return caches.delete(k);
        }));
      });
    }).then(function () { return self.clients.claim(); })
  );
});

/* v191：跨所有缓存找资源（含旧版），网络失败时兜底 */
function matchAnyCache(req) {
  return caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) {
      return caches.open(k).then(function (c) { return c.match(req); });
    })).then(function (hs) { return hs.find(Boolean) || null; });
  });
}

self.addEventListener("fetch", function (ev) {
  var req = ev.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return; // 跨域请求不缓存
  ev.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      /* v191：语音 m4a 常带 Range 请求，网络返回 206 半截文件不能写进缓存；
         改为请求完整文件（去掉 Range）拿到 200 再按完整性校验缓存。 */
      var fetchReq = req;
      try {
        if (/\/assets\/voice\/[^/]+\.m4a$/i.test(url.pathname) && req.headers && req.headers.get("range")) {
          fetchReq = new Request(req.url, { method: "GET", credentials: "same-origin" });
        }
      } catch (eRange) {}
      return fetch(fetchReq).then(function (res) {
        if (res && res.ok && res.status === 200) {
          var copy = res.clone();
          var len = parseInt(res.headers.get("Content-Length") || "0", 10);
          /* v191：完整性校验后才入缓存——下载被中断的半截响应若入缓存，
             会永远serve残缺 JPEG（装扮页身体碎块事故）。字节数不符就不缓存。 */
          copy.arrayBuffer().then(function (buf) {
            if (!buf.byteLength) return;
            if (len && buf.byteLength !== len) return;
            /* v191：黏土精灵超过上限不入运行时缓存（预缓存也走同样 128KB 上限） */
            if (/\/assets\/clay\/[^/]+\.webp$/i.test(url.pathname) && buf.byteLength > CLAY_MAX_BYTES) return;
            var h = new Headers(res.headers);
            h.delete("Content-Encoding");
            h.delete("Content-Length");
            caches.open(CACHE).then(function (c) {
              c.put(req, new Response(buf, { status: res.status, statusText: res.statusText, headers: h }));
            });
          }).catch(function () {});
        }
        return res;
      }).catch(function () {
        /* v191：网络失败先跨缓存找同资源（含旧版），导航再兜底应用壳 */
        return matchAnyCache(req).then(function (old) {
          if (old) return old;
          if (req.mode === "navigate") {
            return matchAnyCache("./index.html").then(function (h) {
              return h || new Response("<!doctype html><meta charset=utf-8><title>离线</title><body style='font-family:sans-serif;padding:40px;text-align:center'>网络不通且无本地缓存。<br>请连网后重试一次，之后即可离线玩。", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
            });
          }
          return new Response("", { status: 503, statusText: "offline" });
        });
      });
    })
  );
});

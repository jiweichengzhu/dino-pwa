/* ===== Service Worker：离线可用（红线：零第三方依赖） ===== */
var CACHE = "dino-pinyin-v156";
var ASSETS = [
  "./index.html",
  "./css/style.css",
  "./css/dungeon.css",
  "./css/battlefx.css",
  "./css/island.css",
  "./css/cute.css",
  /* v156：全部应用 JS 打包为单文件 bundle（国内高延迟下 1 个请求代替 ~40 个）；
     sprite-data-a/b/c(约7MB) 仍懒加载+运行时缓存，不进预缓存 */
  "./js/three.min.js",
  "./js/vendor/GLTFLoader.js",
  "./js/vendor/SkeletonUtils.js",
  "./js/bundle.js",
  "./js/sprite-keys.js",
  /* v156：离线语音包清单（m4a 音频由 fetch 运行时缓存，不预缓存全量） */
  "./js/voice-manifest.js",
  "./sw.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.svg",
  "./icons/icon-512.svg"
];

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* 逐文件缓存：个别文件不存在不导致安装失败 */
      return Promise.all(ASSETS.map(function (a) {
        return c.add(a).catch(function () { return null; });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    /* v156：新缓存没拿到应用壳前不删旧缓存——否则新版安装时网络被墙/中断，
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

/* v156：跨所有缓存找资源（含旧版），网络失败时兜底 */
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
      /* v156：语音 m4a 常带 Range 请求，网络返回 206 半截文件不能写进缓存；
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
          /* v156：完整性校验后才入缓存——下载被中断的半截响应若入缓存，
             会永远serve残缺 JPEG（装扮页身体碎块事故）。字节数不符就不缓存。 */
          copy.arrayBuffer().then(function (buf) {
            if (!buf.byteLength) return;
            if (len && buf.byteLength !== len) return;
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
        /* v156：网络失败先跨缓存找同资源（含旧版），导航再兜底应用壳 */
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

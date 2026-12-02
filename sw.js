/* Hán cổ tự học — service worker: cho app mở và chạy được khi không có mạng */
var VERSION = "hanco-v20261202132835";
var SHELL = ["./", "./index.html", "./app.js", "./games.js", "./app-data.json", "./app-strokes.json", "./sach.json", "./manifest.webmanifest",
  "./icon.png", "./icon-32.png", "./icon-512.png", "./icon-maskable-192.png", "./icon-maskable-512.png"];
var CDN = [
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js"
];

// Thư viện Firebase (bản cố định 10.14.1) + phông Google: đệm RIÊNG LIB (không "hanco-" → giữ qua các lần phát hành, mở app
// không có mạng vẫn chạy — 02/12/2026, app cài trên điện thoại dùng ngoại tuyến).
var LIB = "thuvien-v1";
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(SHELL).then(function () {
      return caches.open(LIB).then(function (l) {
        return Promise.all(CDN.map(function (u) {
          return l.match(u).then(function (hit) { return hit || fetch(u, { mode: "cors" }).then(function (r) { if (r.ok) return l.put(u, r); }); }).catch(function () { });
        }));
      });
    });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("hanco-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return Promise.all([hanCheck(), goiCheck()]); }).then(function () { return self.clients.claim(); }).then(demNext));
});

// Ảnh chữ han/ (~3.700 ảnh, ~20 MB) lưu ở đệm RIÊNG HAN (tên không bắt đầu "hanco-" nên không bị xóa khi phát hành bản mới).
// release.py sinh han-dau.json = {mã hex: dấu nội dung}; mỗi bản mới so với danh sách dấu đã lưu → chỉ xóa (để tải lại) ảnh đã vẽ lại.
var HAN = "hanchu-v1", HAN_DAU = "./han-dau.json";
// Ảnh đại diện mặc định anh-mac-dinh/ (~150 ảnh nhỏ) ở đệm riêng ANHMD (không "hanco-" → giữ qua các lần phát hành; số hình cố định, không vẽ lại)
var ANHMD = "anhmd-v1";
// Hoạt hình nét net/*.json + giải thích giai/*.json (02/12/2026): đệm RIÊNG GOI, giữ qua các lần phát hành (trước đây ở đệm VERSION nên
// mất mỗi lần phát hành → không mạng là không xem được). goi-dau.json (release.py sinh) = {n: {mã hex: dấu net}, g: {mã hex: dấu giai}, b: …}
// → mỗi bản mới chỉ xóa (để tải lại) tệp đã đổi, y như ảnh chữ. app.js ("Dùng không cần mạng" ở Cài đặt) tải trọn gói vào các đệm này.
var GOI = "goi-v1", GOI_DAU = "./goi-dau.json";
var GOI_RE = /\/(net|giai)\/([0-9a-f]+)\.json$/;
// so danh sách dấu mới với bản đã lưu trong đệm → xóa mục đã đổi / không còn; chưa có danh sách cũ (không rõ bản nào) → xóa hết mục cho chắc
function dauCheck(cacheName, listUrl, keyOf) {
  var job = fetch(listUrl, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (nw) {
    if (!nw) return;
    return caches.open(cacheName).then(function (c) {
      return c.match(listUrl).then(function (o) { return o ? o.json() : null; }).then(function (old) {
        return c.keys().then(function (reqs) {
          var del = reqs.filter(function (q) { var k = keyOf(new URL(q.url).pathname, nw, old); return k === 1; });
          return Promise.all(del.map(function (q) { return c.delete(q); }));
        }).then(function () { return c.put(listUrl, new Response(JSON.stringify(nw), { headers: { "Content-Type": "application/json" } })); });
      });
    });
  }).catch(function () { });
  // mạng chậm: không giữ app chờ quá 8 giây (lần phát hành sau so lại)
  return Promise.race([job, new Promise(function (r) { setTimeout(r, 8000); })]);
}
// trả 1 = phải xóa mục này
function hanCheck() {
  return dauCheck(HAN, HAN_DAU, function (path, nw, old) { var m = /\/han\/([0-9a-f]+)\.webp$/.exec(path); return m && (!old || !nw[m[1]] || old[m[1]] !== nw[m[1]]) ? 1 : 0; });
}
function goiCheck() {
  return dauCheck(GOI, GOI_DAU, function (path, nw, old) {
    var m = GOI_RE.exec(path); if (!m) return 0;
    var f = m[1] === "net" ? "n" : "g", a = nw[f] || {}, b = old && old[f] || {};
    return !old || !a[m[2]] || b[m[2]] !== a[m[2]] ? 1 : 0;
  });
}

// ĐẾM DUNG LƯỢNG TẢI TỪ HOSTING (Bước 5 kế hoạch nhiều người dùng, ước tính hạn mức "tải ra 360 MB/ngày"): cộng transferSize (byte
// thật qua mạng; lấy từ đệm trình duyệt = 0, hỏi lại "chưa đổi" = vài trăm byte) của các tệp CÙNG TRANG mà service worker tải, vào 1
// tổng cộng dồn {b, t} trong đệm DEM (tên không bắt đầu "hanco-" nên không bị xóa khi phát hành). app.js đọc phần tăng thêm (demPull).
// Chỉ đếm, không đổi cách trả tệp; lỗi thì bỏ qua.
var DEM = "dem-v1", DEM_KEY = "./__dem", demQ = Promise.resolve();
try { if (self.performance && performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(3000); } catch (e) { }
function demFlush() {
  var n = 0;
  try {
    if (!self.performance || !performance.getEntriesByType) return Promise.resolve();
    performance.getEntriesByType("resource").forEach(function (x) { if (x.name.indexOf(self.location.origin) === 0 && x.transferSize > 0) n += x.transferSize; });
    if (performance.clearResourceTimings) performance.clearResourceTimings();
  } catch (e) { return Promise.resolve(); }
  if (!n) return Promise.resolve();
  return caches.open(DEM).then(function (c) {
    return c.match(DEM_KEY).then(function (r) { return r ? r.json() : null; }).catch(function () { return null; }).then(function (j) {
      return c.put(DEM_KEY, new Response(JSON.stringify({ b: ((j && +j.b) || 0) + n, t: Date.now() }), { headers: { "Content-Type": "application/json" } }));
    });
  }).catch(function () { });
}
function demNext() { demQ = demQ.then(demFlush, demFlush); return demQ; }
function demLater(e) { // tải xong (chờ 2 giây cho Resource Timing kịp ghi; tệp chưa xong thì lần sau đếm)
  try { e.waitUntil(new Promise(function (r) { setTimeout(r, 2000); }).then(demNext)); } catch (x) { }
}

function isData(url) {
  // dữ liệu tiến độ và đăng nhập: luôn đi thẳng ra mạng, không lưu đệm
  return /firestore\.googleapis\.com|identitytoolkit|securetoken|googleapis\.com\/(identity|v1\/projects)|\/__\/auth\//.test(url);
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || isData(req.url)) return;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && /\/han\/[0-9a-f]+\.webp$/.test(url.pathname)) {
    // ảnh chữ MS Song: dùng bản trong đệm riêng HAN (ảnh vẽ lại đã bị hanCheck xóa khỏi đệm), không có thì tải mới rồi lưu
    var key = url.origin + url.pathname;
    demLater(e);
    e.respondWith(caches.open(HAN).then(function (c) {
      return c.match(key).then(function (hit) {
        return hit || fetch(key, { cache: "no-cache" }).then(function (res) { if (res && res.ok) c.put(key, res.clone()); return res; });
      });
    }).catch(function () { return fetch(req); }));
    return;
  }
  if (sameOrigin && GOI_RE.test(url.pathname)) {
    // hoạt hình nét / giải thích: bản trong đệm GOI (tệp đã đổi bị goiCheck xóa), không có thì tải mới rồi lưu
    var k3 = url.origin + url.pathname;
    demLater(e);
    e.respondWith(caches.open(GOI).then(function (c) {
      return c.match(k3).then(function (hit) {
        return hit || fetch(k3, { cache: "no-cache" }).then(function (res) { if (res && res.ok) c.put(k3, res.clone()); return res; });
      });
    }).catch(function () { return fetch(req); }));
    return;
  }
  if (sameOrigin && /\/anh-mac-dinh\/[0-9]{3}\.(webp|jpg)$/.test(url.pathname)) {
    // ảnh đại diện mặc định (27/11/2026): đệm RIÊNG ANHMD (không bị xóa khi phát hành), có rồi thì không tải lại — kể cả mất mạng
    var k2 = url.origin + url.pathname;
    demLater(e);
    e.respondWith(caches.open(ANHMD).then(function (c) {
      return c.match(k2).then(function (hit) {
        return hit || fetch(k2).then(function (res) { if (res && res.ok) c.put(k2, res.clone()); return res; });
      });
    }).catch(function () { return fetch(req); }));
    return;
  }
  if (sameOrigin || req.mode === "navigate") {
    // mã app: ưu tiên bản mới trên mạng (để nhận cập nhật), mất mạng thì dùng bản đã lưu
    if (sameOrigin) demLater(e);
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match("./index.html"); });
      })
    );
    return;
  }
  if (/gstatic\.com|fonts\.googleapis\.com/.test(url.host)) {
    // thư viện Firebase và phông chữ: dùng bản đã lưu, không có thì tải rồi lưu lại
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { if (res && (res.ok || res.type === "opaque")) { var copy = res.clone(); caches.open(LIB).then(function (c) { c.put(req, copy); }); } return res; });
    }));
  }
});

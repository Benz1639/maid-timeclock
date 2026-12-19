// เก็บหน้าเว็บ + ระบบจำหน้าไว้ในเครื่อง เพื่อให้เปิดได้แม้ไม่มีเน็ต
const CACHE = 'timeclock-v8';
const CORE = ['./', './index.html', './manifest.json', './icon-180.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                 // การส่งข้อมูลเข้า Google Sheet ไม่ยุ่ง
  const url = new URL(req.url);

  // ระบบจำหน้า (face-api + โมเดล) จาก jsdelivr: ใช้ของในเครื่องก่อน ไม่มีค่อยโหลด
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  // หน้าเว็บของเราเอง: ลองโหลดใหม่ก่อน (ได้เวอร์ชันล่าสุด) ถ้าเน็ตไม่มี/ช้าเกิน 4 วิ ใช้ของในเครื่อง
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(req),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
        ]);
        if (res.ok) cache.put(req.mode === 'navigate' ? './index.html' : req, res.clone());
        return res;
      } catch (err) {
        const hit = req.mode === 'navigate'
          ? await cache.match('./index.html')
          : await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        throw err;
      }
    })());
  }
});

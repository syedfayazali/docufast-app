// Minimal service worker: lets the app install and shows a friendly page when the phone is offline.
// It never caches the app or any data, so customers always get the newest version.
const OFFLINE = "/offline.html";
const CACHE = "docufast-offline-v3"; // bump when offline.html changes so phones fetch the new page

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== SHARE_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// "Share -> DocuFast": Android hands the shared photos/PDFs to this address (manifest share_target).
// Keep them on the phone (not uploaded) and open the "Print N files" screen.
const SHARE_CACHE = "docufast-shared";
const SHARE_TYPES = /^(image\/|application\/pdf$|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document$)/;
async function takeShare(request) {
  try {
    const form = await request.formData();
    const files = form.getAll("files").filter((f) => f && typeof f === "object" && f.size > 0 && SHARE_TYPES.test(f.type || "")).slice(0, 10);
    await caches.delete(SHARE_CACHE);
    const c = await caches.open(SHARE_CACHE);
    await Promise.all(files.map((f, i) => c.put(`/shared/${i}`, new Response(f, { headers: { "content-type": f.type, "x-name": encodeURIComponent(f.name || `file-${i + 1}`) } }))));
    return Response.redirect(files.length ? "/print/share" : "/print/share?none=1", 303);
  } catch {
    return Response.redirect("/print/share?none=1", 303);
  }
}

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === "POST" && u.origin === self.location.origin && u.pathname === "/share-target") {
    e.respondWith(takeShare(e.request));
    return;
  }
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});

// ---- Phone notifications (web push) ----
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "DocuFast India", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(
    self.registration.showNotification(d.title || "DocuFast India", {
      body: d.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/favicon-48.png",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      data: { url: d.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
      }
      return self.clients.openWindow(url);
    })
  );
});

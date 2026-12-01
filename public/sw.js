const C="outfit-v10",F=["./","index.html","negozi.html","manifest.json","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// La pagina si prende sempre prima da internet (così gli aggiornamenti arrivano subito); la copia salvata serve solo senza rete.
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin||u.pathname.includes("/api/"))return;
 const save=res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp))}return res};
 if(e.request.mode==="navigate"||u.pathname.endsWith(".html")||u.pathname.endsWith("/")){
  e.respondWith(fetch(e.request,{cache:"no-store"}).then(save).catch(()=>caches.match(e.request).then(r=>r||caches.match("index.html"))));return}
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(save).catch(()=>caches.match("index.html"))))});

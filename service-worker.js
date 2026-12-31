const CACHE_NAME='pedidos-demo-auth-v1';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(
 caches.keys().then(keys=>Promise.all(keys.map(key=>caches.delete(key)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 // Las páginas y recursos se solicitan siempre al servidor, que exige una cookie HttpOnly.
 // No se guardan copias privadas en caché ni se ofrece una página protegida sin conexión.
 event.respondWith(fetch(request,{cache:'no-store'}));
});

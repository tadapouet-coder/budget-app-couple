const CACHE_NAME = 'budget-app-couple-v26.0';
const APP_SHELL = [
  './', './index.html', './style.css?v=26.0', './app.js?v=26.0',
  './manifest.json', './icon-192.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then(cache => cache.addAll(APP_SHELL.map(path => new Request(path, {cache:'reload'}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('budget-app-couple-') && key !== CACHE_NAME).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization')) return;
  const url = new URL(request.url);
  // Ne jamais intercepter ni mettre en cache une réponse Google/OAuth.
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  const relative = url.href.slice(self.registration.scope.length).split('?')[0];
  const shellFile = ['', 'index.html', 'app.js', 'style.css', 'manifest.json', 'icon-192.png', 'icon-512.png'].includes(relative);
  if (!shellFile) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request, {cache:'no-cache'});
      if (response.ok) await cache.put(request,response.clone());
      return response;
    } catch (error) {
      const cached=await cache.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const page=await cache.match('./index.html');
        if(page) return page;
      }
      throw error;
    }
  })());
});

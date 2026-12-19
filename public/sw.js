// Service worker: guarda a aplicação e a arte para jogar a solo sem internet.
const VERSAO = 'sol-v2';
const NUCLEO = ['/', '/index.html', '/css/sol.css', '/css/telemovel.css', '/js/jogo.js', '/js/comum.js', '/js/solo.js',
  '/shared/dados.js', '/shared/motor.js', '/shared/bots.js', '/fonts/Fraunces_700Bold.ttf', '/fonts/Nunito_700Bold.ttf', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    await c.addAll(NUCLEO);
    // a arte guarda-se em segundo plano, sem atrasar a instalação
    fetch('/precache.json').then((r) => r.json()).then(async (lista) => {
      for (let i = 0; i < lista.length; i += 20) await Promise.all(lista.slice(i, i + 20).map((u) => c.match(u).then((h) => h || c.add(u).catch(() => {}))));
    }).catch(() => {});
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSAO) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname === '/ws' || url.pathname === '/qr' || url.pathname === '/saude') return;
  const arte = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/');
  if (arte) {
    e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then((r) => { const copia = r.clone(); if (r.ok) caches.open(VERSAO).then((c) => c.put(e.request, copia)); return r; })));
    return;
  }
  // código e páginas: rede primeiro, cache quando não há internet
  e.respondWith(fetch(e.request).then((r) => { const copia = r.clone(); if (r.ok) caches.open(VERSAO).then((c) => c.put(url.pathname === '/' ? '/' : e.request, copia)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((h) => h || caches.match('/'))));
});

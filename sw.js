/* Service Worker — CONTROLE Frota
 * Mantém o app (HTML, JS, CSS e ícones) disponível mesmo sem internet.
 * Navegação: tenta a rede (conteúdo sempre atualizado) e usa o cache quando offline.
 * Arquivos estáticos: cache primeiro (os arquivos têm hash e não mudam).
 */

const CACHE = 'frota-shell-v13';
// Caminho base (funciona na raiz do domínio ou numa subpasta, ex.: GitHub Pages)
const BASE = new URL(self.registration ? self.registration.scope : self.location.href).pathname;
const SHELL = [BASE, BASE + 'index.html', BASE + 'manifest.json', BASE + 'icon-512.png'];

self.addEventListener('install', (event) => {
 event.waitUntil(
 caches.open(CACHE)
 .then((cache) => cache.addAll(SHELL))
 .catch(() => {})
 .then(() => self.skipWaiting())
 );
});

self.addEventListener('activate', (event) => {
 event.waitUntil(
 caches.keys()
 .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
 .then(() => self.clients.claim())
 );
});

// Toque no aviso: abre/foca o app
self.addEventListener('notificationclick', (event) => {
 event.notification.close();
 event.waitUntil((async () => {
 const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
 if (clientes.length) return clientes[0].focus();
 return self.clients.openWindow(BASE);
 }) ());
});

self.addEventListener('fetch', (event) => {
 const req = event.request;
 if (req.method !== 'GET') return;

 const url = new URL(req.url);
 if (url.origin !== self.location.origin) return;
 // API sempre pela rede (os dados offline ficam no IndexedDB do app)
 if (url.pathname.startsWith('/api/') || url.pathname.endsWith('login.html')) return;

 // Navegação (rotas do app): rede primeiro, cache como reserva
 if (req.mode === 'navigate' && !url.pathname.endsWith('login.html')) {
 event.respondWith((async () => {
 try {
 const fresh = await fetch(req);
 if (fresh && fresh.ok) {
 const cache = await caches.open(CACHE);
 cache.put(BASE + 'index.html', fresh.clone());
 }
 return fresh;
 } catch {
 const cache = await caches.open(CACHE);
 return (await cache.match(BASE + 'index.html')) || (await cache.match(BASE)) ||
 new Response('<h1>Sem conexão</h1>', { headers: { 'Content-Type': 'text/html' } });
 }
 })());
 return;
 }

 // Arquivos estáticos: cache primeiro
 event.respondWith((async () => {
 const cache = await caches.open(CACHE);
 const cached = await cache.match(req);
 if (cached) return cached;
 try {
 const res = await fetch(req);
 if (res && res.ok) cache.put(req, res.clone());
 return res;
 } catch {
 return new Response('', { status: 503 });
 }
 })());
});

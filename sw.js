'use strict';
const CACHE='nutristudio-mobile-test-01-'+self.registration.scope;
const ASSETS=['./','./index.html','./style.css','./app.js','./crypto.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'].map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET'||!ASSETS.includes(r.url))return;event.respondWith(caches.open(CACHE).then(async c=>{const x=await c.match(r);return x||fetch(r)}))});

#!/usr/bin/env python3
"""Builds the iPhone version of League Office.
Input:  build/source.html (the game, exactly as published in the Claude artifact)
Output: index.html, manifest.webmanifest and sw.js in the repository root, which GitHub Pages serves.
Run from anywhere:  python3 build/build.py"""
import hashlib, json, pathlib, re
here = pathlib.Path(__file__).parent
root = here.parent
src = (here / 'source.html').read_text()
ver = hashlib.sha1(src.encode()).hexdigest()[:10]

head = '''<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="League Office">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#0f3b2b">
<style>
@media (display-mode: standalone){
 body::before{content:'';position:fixed;top:0;left:0;right:0;height:env(safe-area-inset-top);background:#0f3b2b;z-index:50}
 header{padding-top:env(safe-area-inset-top)}
 nav{top:env(safe-area-inset-top)!important}
 main{padding-bottom:calc(60px + env(safe-area-inset-bottom))!important}
}
</style>'''
out, n = re.subn(r'<meta name="viewport"[^>]*>', head, src, count=1)
assert n == 1, 'viewport meta not found'
reg = '''<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))</script>
</body>'''
out = out.replace('</body>', reg, 1)
(root / 'index.html').write_text(out)

(root / 'manifest.webmanifest').write_text(json.dumps({
  "name": "League Office", "short_name": "League Office", "start_url": "./", "scope": "./",
  "display": "standalone", "background_color": "#0f3b2b", "theme_color": "#0f3b2b",
  "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]}, indent=1))

files = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png']
(root / 'sw.js').write_text(f'''/* League Office offline cache, build {ver} */
const C='lo-{ver}',F={json.dumps(files)};
self.addEventListener('install',e=>{{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()}});
self.addEventListener('activate',e=>{{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))}});
/* the page itself: newest copy when online, saved copy when offline; everything else from the cache first */
self.addEventListener('fetch',e=>{{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 if(r.mode==='navigate'){{e.respondWith(fetch(r).then(res=>{{const cp=res.clone();caches.open(C).then(c=>c.put('index.html',cp));return res}}).catch(()=>caches.match('index.html')));return}}
 e.respondWith(caches.match(r).then(m=>m||fetch(r)))}});
''')
print('built version', ver)

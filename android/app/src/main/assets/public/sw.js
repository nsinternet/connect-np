/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "5276762230bf4fac516c6104089fb9a4"
  }, {
    "url": "pwa-512x512.png",
    "revision": "fa1f453c86f1d470f1f127b04271d033"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8770968f3fd0f77c7041e2b9c1395bc2"
  }, {
    "url": "index.html",
    "revision": "1373acb7f6b514040d1107ba8c3ac950"
  }, {
    "url": "icon-maskable-512.svg",
    "revision": "4faa6c7ed5c3ce764426c77d2a6c892b"
  }, {
    "url": "icon-512.svg",
    "revision": "8ca17067e2f591f375d030df89f6c6e5"
  }, {
    "url": "icon-192.svg",
    "revision": "68b96315fc0fd7be32780162739d00fe"
  }, {
    "url": "firebase-messaging-sw.js",
    "revision": "f5f195013f9a52e163fe054aaa262513"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "4a1f38dd5ca51d3f3c343dbb48ba02f2"
  }, {
    "url": "assets/index-DE6xEKLK.js",
    "revision": null
  }, {
    "url": "assets/index-CEseHaGS.css",
    "revision": null
  }, {
    "url": "assets/aistudio/image_c6169268.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_9a3e1fff.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_7a37512c.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_770da471.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_70a665f7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_6aa83ec0.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_4551ab9f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_18b8ed8e.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "4a1f38dd5ca51d3f3c343dbb48ba02f2"
  }, {
    "url": "icon-192.svg",
    "revision": "68b96315fc0fd7be32780162739d00fe"
  }, {
    "url": "icon-512.svg",
    "revision": "8ca17067e2f591f375d030df89f6c6e5"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8770968f3fd0f77c7041e2b9c1395bc2"
  }, {
    "url": "pwa-512x512.png",
    "revision": "fa1f453c86f1d470f1f127b04271d033"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "5276762230bf4fac516c6104089fb9a4"
  }, {
    "url": "manifest.webmanifest",
    "revision": "907ce73f4d92cbfb491e26d8e719f9f2"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/ads\.txt$/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));

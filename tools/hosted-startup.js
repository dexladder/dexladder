/* Retain classic script order and globals while yielding to the usable terminal. */
(function () {
  'use strict';

  var nodes = Array.from(document.querySelectorAll('script[type="application/x-dl-boot"]'));
  var optional = Array.from(document.querySelectorAll('script[type="application/x-dl-deferred"]'));
  var preloadWindow = 6;
  var loadEvent = null;
  var index = 0;
  var queued = 0;
  var optionalQueued = 0;

  function hint(node) {
    var link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'script';
    link.href = node.dataset.dlSrc;
    link.integrity = node.dataset.dlIntegrity;
    link.fetchPriority = 'low';
    document.head.appendChild(link);
  }

  function preloadOptional(loaded) {
    while (optionalQueued < Math.min(optional.length, loaded + preloadWindow)) {
      hint(optional[optionalQueued++]);
    }
  }

  window.DLBOOT = {
    ready: false,
    loaded: 0,
    total: nodes.length,
    preloadOptional: preloadOptional,
    onLoad: function (callback, options) {
      if (loadEvent) setTimeout(function () { callback.call(window, loadEvent); }, 0);
      else window.addEventListener('load', callback, options);
    }
  };

  window.addEventListener('load', function (event) { loadEvent = event; }, { once: true });

  function afterPaint(callback) {
    if (document.hidden) {
      setTimeout(callback, 0);
      return;
    }

    var pending = true;
    function proceed() {
      if (!pending) return;
      pending = false;
      clearTimeout(fallback);
      callback();
    }

    var fallback = setTimeout(proceed, 160);
    requestAnimationFrame(function () { requestAnimationFrame(proceed); });
  }

  function queueExtension() {
    if (window.scheduler && typeof window.scheduler.postTask === 'function') {
      window.scheduler.postTask(next, { priority: 'background' });
    } else {
      setTimeout(next, 0);
    }
  }

  function next() {
    if (index === nodes.length) {
      window.DLBOOT.ready = true;
      window.dispatchEvent(new CustomEvent('dl:boot-ready'));
      return;
    }

    while (queued < Math.min(nodes.length, index + preloadWindow)) {
      hint(nodes[queued++]);
    }

    var node = nodes[index];
    var script = document.createElement('script');
    script.src = node.dataset.dlSrc;
    script.integrity = node.dataset.dlIntegrity;
    script.async = false;
    script.fetchPriority = 'low';
    script.onload = function () {
      node.remove();
      window.DLBOOT.loaded = ++index;
      queueExtension();
    };
    script.onerror = function () {
      window.DLBOOT.error = script.src;
      console.error('[DexLadder] Startup module failed integrity or network checks', script.src);
    };
    document.body.appendChild(script);
  }

  function enableCore() {
    if (typeof window.CBX?.preview !== 'function' || typeof window.SV82?.exportBundle !== 'function') {
      window.DLHOSTED.error = 'Core modules did not initialize';
      return;
    }

    document.querySelectorAll('.page[inert]').forEach(function (page) {
      page.inert = false;
      page.removeAttribute('aria-busy');
    });
    window.DLHOSTED.coreReady = true;
    performance.mark('dl-basic-ready');
    afterPaint(queueExtension);
  }

  // All deferred core scripts have executed at DOMContentLoaded. The real
  // window load event is still forwarded to legacy extensions that require it.
  document.addEventListener('DOMContentLoaded', enableCore, { once: true });
})();

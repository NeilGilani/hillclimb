/*! hillclimb snippet. MIT license. Served by your hillclimb server at /hc.js

  <script src="https://YOUR-HILLCLIMB-HOST/hc.js" data-site="SITE_KEY"></script>

  Put it in <head>, without async or defer, so text can be swapped before it paints.

  Optional attributes:
    data-timeout="800"     longest time (ms) optimized elements stay hidden while waiting
                           for the server. 0 turns hiding off.
    data-hide="h1,.cta"    extra selectors to hide on a visitor's first page view, before
                           the browser knows which elements are being optimized.

  What it stores: a random visitor id and which variants this browser has seen, in
  localStorage. No cookies, no personal data, no fingerprinting.
*/
(function () {
  'use strict';
  var script = document.currentScript;
  if (!script || (window.hillclimb && window.hillclimb.loaded)) return;
  var KEY = script.getAttribute('data-site');
  if (!KEY) return;
  var API = script.getAttribute('data-api') || new URL(script.src, location.href).origin;
  var TIMEOUT = Number(script.getAttribute('data-timeout') || 800);

  // ---------- storage ----------
  function read(store, k) { try { return store.getItem(k); } catch (e) { return null; } }
  function write(store, k, v) { try { store.setItem(k, v); } catch (e) { /* storage blocked */ } }
  function readJson(k) { try { return JSON.parse(read(localStorage, k)) || {}; } catch (e) { return {}; } }

  var vid = read(localStorage, 'hc_vid');
  var session = read(sessionStorage, 'hc_s');
  if (!session) {
    session = vid ? 'r' : 'n'; // returning or new, fixed for the whole session
    write(sessionStorage, 'hc_s', session);
  }
  if (!vid) {
    vid = '';
    var bytes = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    for (var i = 0; i < bytes.length; i++) vid += (bytes[i] % 36).toString(36);
    write(localStorage, 'hc_vid', vid);
  }
  var segment = (window.matchMedia && matchMedia('(max-width: 767px)').matches ? 'm' : 'd') + ':' + session;

  var exposed = readJson('hc_x_' + KEY);    // element id -> variant id this browser has seen
  var converted = readJson('hc_cv_' + KEY); // element id -> variant id it converted on
  var cache = readJson('hc_c_' + KEY);      // path -> last decision, to apply instantly next time
  var state = { elements: [], goals: [] };
  var hash = location.hash || '';
  var preview = (/hc-preview=([a-z0-9]+)/i.exec(hash) || [])[1] || null;
  var pickToken = (/hc-pick=([a-z0-9]+)/i.exec(hash) || [])[1] || null;

  // ---------- anti-flicker ----------
  var hider = null;
  function hide(selectors) {
    if (hider || TIMEOUT <= 0 || !selectors.length) return;
    hider = document.createElement('style');
    hider.textContent = selectors.join(',') + '{visibility:hidden!important}';
    (document.head || document.documentElement).appendChild(hider);
    setTimeout(reveal, TIMEOUT);
  }
  function reveal() {
    if (hider && hider.parentNode) hider.parentNode.removeChild(hider);
    hider = null;
  }

  // ---------- network ----------
  function post(path, body, beacon) {
    var data = JSON.stringify(body); // a plain string body is sent as text/plain: no CORS preflight
    if (beacon && navigator.sendBeacon) {
      try { if (navigator.sendBeacon(API + path, data)) return null; } catch (e) { /* fall through */ }
    }
    return fetch(API + path, { method: 'POST', body: data, keepalive: Boolean(beacon) });
  }

  var queue = { expose: [], convert: [] };
  var flushTimer = null;
  function report(type, elementId) {
    queue[type].push(elementId);
    if (!flushTimer) flushTimer = setTimeout(flush, 60);
  }
  function flush() {
    flushTimer = null;
    ['expose', 'convert'].forEach(function (type) {
      if (!queue[type].length) return;
      var p = post('/v1/event', { site: KEY, vid: vid, type: type, elements: queue[type] }, true);
      if (p) p.catch(function () {});
      queue[type] = [];
    });
  }

  // ---------- applying variants ----------
  var watched = typeof WeakMap === 'function' ? new WeakMap() : null;
  var originals = typeof WeakMap === 'function' ? new WeakMap() : null; // node -> the page's own text
  var viewport = 'IntersectionObserver' in window
    ? new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          viewport.unobserve(entry.target);
          var e = watched && watched.get(entry.target);
          if (e) markExposed(e);
        });
      }, { threshold: 0.5 })
    : null;

  function markExposed(e) {
    if (exposed[e.id] === e.variant_id) return;
    exposed[e.id] = e.variant_id;
    write(localStorage, 'hc_x_' + KEY, JSON.stringify(exposed));
    report('expose', e.id);
  }

  function apply() {
    for (var i = 0; i < state.elements.length; i++) {
      var e = state.elements[i];
      var nodes;
      try { nodes = document.querySelectorAll(e.selector); } catch (err) { continue; }
      for (var j = 0; j < nodes.length; j++) {
        var node = nodes[j];
        // textContent only: a variant can never inject markup or script.
        if (e.content != null && node.textContent !== e.content) {
          if (originals && !originals.has(node)) originals.set(node, node.textContent);
          node.textContent = e.content;
        }
        if (state.preview || exposed[e.id] === e.variant_id) continue;
        // An exposure counts once the element is actually on screen.
        if (viewport && watched) {
          if (watched.get(node) !== e) { watched.set(node, e); viewport.observe(node); }
        } else {
          markExposed(e);
        }
      }
    }
  }

  function originalText(node) {
    return originals && originals.has(node) ? originals.get(node) : node.textContent;
  }

  /** Put the page's own text back where a remembered variant is no longer the decision. */
  function restore(before, after) {
    before.forEach(function (old) {
      if (old.content == null) return;
      var current = null;
      for (var i = 0; i < after.length; i++) if (after[i].id === old.id) current = after[i];
      if (current && current.content != null) return;
      var nodes;
      try { nodes = document.querySelectorAll(old.selector); } catch (err) { return; }
      for (var j = 0; j < nodes.length; j++) {
        if (originals && originals.has(nodes[j])) nodes[j].textContent = originals.get(nodes[j]);
      }
    });
  }

  // Re-apply when the page changes underneath us (late rendering, SPA re-renders).
  var observer = 'MutationObserver' in window ? new MutationObserver(function () { if (state.elements.length) apply(); }) : null;
  if (observer) observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // ---------- goals ----------
  function pathMatches(pattern, path) {
    var source = pattern.split('*').map(function (part) {
      return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    }).join('.*');
    return new RegExp('^' + source + '$').test(path);
  }

  function fire(type, test) {
    for (var i = 0; i < state.goals.length; i++) {
      var goal = state.goals[i];
      if (goal.type !== type || !test(goal.value)) continue;
      var seen = exposed[goal.element];
      if (!seen || converted[goal.element] === seen) continue;
      converted[goal.element] = seen;
      report('convert', goal.element);
    }
    write(localStorage, 'hc_cv_' + KEY, JSON.stringify(converted));
  }

  function domGoal(type) {
    return function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      fire(type, function (selector) {
        try { return Boolean(target.closest(selector)); } catch (e) { return false; }
      });
      flush(); // the click may navigate away: send now
    };
  }
  document.addEventListener('click', domGoal('click'), true);
  document.addEventListener('submit', domGoal('submit'), true);
  function urlGoals() {
    fire('url', function (pattern) { return pathMatches(pattern, location.pathname); });
  }

  // ---------- discovery ----------
  function nearby(node) {
    var parent = node.parentElement;
    for (var hops = 0; parent && hops < 3 && (parent.textContent || '').length < 120; hops++) parent = parent.parentElement;
    return parent ? (parent.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 400) : '';
  }
  function pageInfo() {
    var description = document.querySelector('meta[name="description"]');
    var h1 = document.querySelector('h1');
    return {
      path: location.pathname,
      title: document.title,
      description: description ? description.getAttribute('content') : '',
      h1: h1 ? h1.textContent : ''
    };
  }
  function discover(decision) {
    var items = [];
    (decision.capture || []).forEach(function (c) {
      var node;
      try { node = document.querySelector(c.selector); } catch (e) { return; }
      if (node && originalText(node).trim()) {
        items.push({ id: c.id, text: originalText(node), tag: node.tagName, nearby: nearby(node) });
      }
    });
    if (decision.discover) {
      var known = decision.known || [];
      var slots = document.querySelectorAll('[data-hc]');
      for (var i = 0; i < slots.length && items.length < 20; i++) {
        var name = slots[i].getAttribute('data-hc');
        if (!name || known.indexOf(name) >= 0 || !originalText(slots[i]).trim()) continue;
        known.push(name);
        items.push({
          name: name,
          text: originalText(slots[i]),
          tag: slots[i].tagName,
          goal: slots[i].getAttribute('data-hc-goal') || '',
          nearby: nearby(slots[i])
        });
      }
    }
    if (items.length) post('/v1/event', { site: KEY, type: 'discover', items: items, page: pageInfo() }).catch(function () {});
  }

  function whenReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  // ---------- the decision ----------
  function decide() {
    var path = location.pathname;
    var remembered = cache[path];
    if (remembered && !preview) {
      // Apply what this visitor saw last time straight away, then confirm with the server.
      state = { elements: remembered, goals: state.goals };
      hide(remembered.filter(function (e) { return e.content != null; }).map(function (e) { return e.selector; }));
      apply();
    } else {
      var guess = ['[data-hc]'];
      if (script.getAttribute('data-hide')) guess.push(script.getAttribute('data-hide'));
      hide(guess);
    }

    post('/v1/decide', { site: KEY, vid: vid, url: path, seg: segment, preview: preview })
      .then(function (response) { return response.json(); })
      .then(function (decision) {
        if (path !== location.pathname) return;
        restore(state.elements, decision.elements || []);
        state = decision;
        if (!decision.preview) {
          var paths = Object.keys(cache);
          if (paths.length > 20) delete cache[paths[0]];
          cache[path] = decision.elements;
          write(localStorage, 'hc_c_' + KEY, JSON.stringify(cache));
        }
        apply();
        reveal();
        whenReady(function () {
          apply();
          urlGoals();
          if (!decision.preview) discover(decision);
        });
      })
      .catch(reveal);
  }

  // Single-page apps: decide again when the route changes.
  var lastPath = location.pathname;
  function routeChanged() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    decide();
  }
  ['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    history[name] = function () {
      var result = original.apply(this, arguments);
      routeChanged();
      return result;
    };
  });
  window.addEventListener('popstate', routeChanged);
  window.addEventListener('pagehide', flush);

  window.hillclimb = {
    loaded: true,
    /** Report a custom conversion: hillclimb.track('signup') matches the goal event:signup */
    track: function (name) {
      fire('event', function (value) { return value === name; });
    },
    /** What this visitor is currently being shown. Handy for sending to your own analytics. */
    variants: function () {
      return state.elements.map(function (e) { return { element: e.id, variant: e.variant_id, changed: e.content != null }; });
    }
  };

  if (pickToken) {
    // Opened from the dashboard's "Pick on site" link: load the visual picker instead of optimizing.
    var loader = document.createElement('script');
    loader.src = API + '/hc-picker.js';
    loader.setAttribute('data-site', KEY);
    loader.setAttribute('data-token', pickToken);
    loader.setAttribute('data-api', API);
    whenReady(function () { document.head.appendChild(loader); });
    return;
  }

  decide();
})();

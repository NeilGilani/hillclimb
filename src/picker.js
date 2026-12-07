/*! hillclimb visual picker. Loaded by the snippet only when the page is opened
    from the dashboard's "Pick on site" link (#hc-pick=TOKEN). */
(function () {
  'use strict';
  var script = document.currentScript;
  var KEY = script.getAttribute('data-site');
  var TOKEN = script.getAttribute('data-token');
  var API = script.getAttribute('data-api');
  if (!KEY || !TOKEN || document.getElementById('hc-picker')) return;

  var step = 'element'; // element -> goal -> save
  var chosen = null;
  var goal = '';

  // ---------- selectors ----------
  function esc(value) {
    return window.CSS && CSS.escape ? CSS.escape(value) : value.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }
  function unique(selector) {
    try { return document.querySelectorAll(selector).length === 1; } catch (e) { return false; }
  }
  function selectorFor(el) {
    var slot = el.getAttribute('data-hc');
    if (slot) return '[data-hc="' + slot + '"]';
    if (el.id && unique('#' + esc(el.id))) return '#' + esc(el.id);
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && node !== document.body && node !== document.documentElement) {
      if (node.id && unique('#' + esc(node.id))) { parts.unshift('#' + esc(node.id)); break; }
      var tag = node.tagName.toLowerCase();
      var same = [];
      var siblings = node.parentNode ? node.parentNode.children : [];
      for (var i = 0; i < siblings.length; i++) if (siblings[i].tagName === node.tagName) same.push(siblings[i]);
      parts.unshift(same.length > 1 ? tag + ':nth-of-type(' + (same.indexOf(node) + 1) + ')' : tag);
      node = node.parentNode;
    }
    if (parts[0].charAt(0) !== '#') parts.unshift('body');
    return parts.join(' > ');
  }

  // ---------- UI ----------
  var style = document.createElement('style');
  style.textContent =
    '#hc-picker{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;width:min(560px,calc(100vw - 24px));' +
    'background:#14161a;color:#f3f4f6;font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;border-radius:12px;padding:14px 16px;' +
    'box-shadow:0 12px 40px rgba(0,0,0,.35);box-sizing:border-box}' +
    '#hc-picker *{box-sizing:border-box;font:inherit}' +
    '#hc-picker b{font-weight:600}#hc-picker .hc-q{color:#a8adb7;margin-top:4px;overflow-wrap:anywhere}' +
    '#hc-picker .hc-row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}' +
    '#hc-picker button{border:0;border-radius:8px;padding:7px 12px;background:#2b2f37;color:#f3f4f6;cursor:pointer}' +
    '#hc-picker button.hc-go{background:#4f7cff;color:#fff}' +
    '#hc-picker input{flex:1;min-width:140px;border:1px solid #3a3f49;border-radius:8px;padding:7px 10px;background:#0d0f12;color:#f3f4f6}' +
    '#hc-outline{position:fixed;z-index:2147483646;pointer-events:none;border:2px solid #4f7cff;background:rgba(79,124,255,.12);border-radius:4px;display:none}';
  document.head.appendChild(style);

  var outline = document.createElement('div');
  outline.id = 'hc-outline';
  var panel = document.createElement('div');
  panel.id = 'hc-picker';
  document.body.appendChild(outline);
  document.body.appendChild(panel);

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(label, onClick, primary) {
    var b = el('button', label, primary ? 'hc-go' : '');
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function render(message) {
    panel.textContent = '';
    if (step === 'element') {
      panel.appendChild(el('b', 'Click the text you want hillclimb to optimize'));
      panel.appendChild(el('div', 'A headline, a button label, a line of copy. Hover to highlight, click to choose.', 'hc-q'));
    } else if (step === 'goal') {
      panel.appendChild(el('b', 'Now click what counts as a conversion'));
      panel.appendChild(el('div', 'Optimizing: “' + chosen.text.slice(0, 90) + '”', 'hc-q'));
      panel.appendChild(el('div', 'Click the button or link you want more visitors to press, or use one of these:', 'hc-q'));
      var row = el('div', '', 'hc-row');
      var input = el('input');
      input.placeholder = 'Reaching a page, e.g. /thanks';
      row.appendChild(input);
      row.appendChild(button('Use page', function () {
        if (input.value.trim()) { goal = 'url:' + input.value.trim(); step = 'save'; render(); }
      }));
      row.appendChild(button('Use site default', function () { goal = ''; step = 'save'; render(); }));
      panel.appendChild(row);
    } else if (step === 'save') {
      panel.appendChild(el('b', 'Save this element?'));
      panel.appendChild(el('div', 'Text: “' + chosen.text.slice(0, 90) + '”', 'hc-q'));
      panel.appendChild(el('div', 'Conversion: ' + (goal || 'site default'), 'hc-q'));
      var saveRow = el('div', '', 'hc-row');
      var name = el('input');
      name.value = chosen.text.slice(0, 40);
      name.setAttribute('aria-label', 'Name for this element');
      saveRow.appendChild(name);
      saveRow.appendChild(button('Save', function () { save(name.value); }, true));
      saveRow.appendChild(button('Start over', restart));
      panel.appendChild(saveRow);
    } else if (step === 'done') {
      panel.appendChild(el('b', 'Saved. Variants are being written now.'));
      panel.appendChild(el('div', 'Review and approve them in the hillclimb dashboard.', 'hc-q'));
      var doneRow = el('div', '', 'hc-row');
      doneRow.appendChild(button('Pick another', restart, true));
      doneRow.appendChild(button('Close', close));
      panel.appendChild(doneRow);
    }
    if (message) panel.appendChild(el('div', message, 'hc-q'));
  }

  function restart() { step = 'element'; chosen = null; goal = ''; render(); }
  function close() {
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    panel.remove(); outline.remove(); style.remove();
    history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- picking ----------
  function candidate(target) {
    if (!target || target.nodeType !== 1 || panel.contains(target)) return null;
    return target;
  }
  function onMove(event) {
    var target = candidate(event.target);
    if (!target || step === 'save' || step === 'done') { outline.style.display = 'none'; return; }
    var rect = target.getBoundingClientRect();
    outline.style.display = 'block';
    outline.style.left = rect.left + 'px';
    outline.style.top = rect.top + 'px';
    outline.style.width = rect.width + 'px';
    outline.style.height = rect.height + 'px';
  }
  function onClick(event) {
    var target = candidate(event.target);
    if (!target || step === 'save' || step === 'done') return;
    event.preventDefault();
    event.stopPropagation();
    if (step === 'element') {
      var text = (target.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) return render('That element has no text. Pick one that does.');
      if (target.children.length) {
        return render('That element contains other elements. Pick the innermost piece of text instead.');
      }
      var parent = target.parentElement;
      chosen = {
        selector: selectorFor(target),
        text: text,
        tag: target.tagName,
        nearby: parent ? (parent.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 400) : ''
      };
      step = 'goal';
    } else if (step === 'goal') {
      var clickable = target.closest('a,button,input[type=submit],[role=button]') || target;
      goal = 'click:' + selectorFor(clickable);
      step = 'save';
    }
    outline.style.display = 'none';
    render();
  }
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);

  function save(name) {
    var description = document.querySelector('meta[name="description"]');
    var h1 = document.querySelector('h1');
    fetch(API + '/v1/pick', {
      method: 'POST',
      body: JSON.stringify({
        site: KEY, token: TOKEN, name: name, selector: chosen.selector, text: chosen.text, tag: chosen.tag,
        nearby: chosen.nearby, goal: goal, url_pattern: location.pathname,
        page: {
          path: location.pathname, title: document.title,
          description: description ? description.getAttribute('content') : '',
          h1: h1 ? h1.textContent : ''
        }
      })
    })
      .then(function (response) { return response.json().then(function (data) { return { ok: response.ok, data: data }; }); })
      .then(function (result) {
        if (!result.ok) return render(result.data.error || 'Could not save.');
        step = 'done';
        render();
      })
      .catch(function () { render('Could not reach the hillclimb server.'); });
  }

  render();
})();

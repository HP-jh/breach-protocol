/* ==========================================================================
 * BREACH PROTOCOL — i18n runtime (zh source of truth; en / fr / de / ja)
 *
 * Design: the game source keeps Chinese as the source of truth. This module
 * translates at every boundary where text becomes visible:
 *   - text nodes / textContent / createTextNode
 *   - innerHTML / outerHTML / insertAdjacentHTML (text nodes + safe attributes)
 *   - canvas fillText / strokeText / measureText
 *   - title / aria-label / placeholder / alt attributes
 *   - document.title, alert / confirm / prompt
 *   - MutationObserver safety net for anything that slips through
 *
 * In zh mode every hook short-circuits, so the default game has no overhead.
 * Switch with the corner chip, the ?lang=zh|en|fr|de|ja URL parameter, or
 * localStorage. Without a saved choice the UI follows navigator.languages
 * (zh stays the fallback for anything we do not ship).
 *
 * NOTE for ja: Japanese shares kanji with Chinese, so a translated string can
 * still look "Chinese" to the fragment matcher. `produced` keeps tr() idempotent
 * so a translated string is never translated a second time.
 * ========================================================================== */
(function () {
  'use strict';

  var STORE = 'bp.lang';
  var LANGS = ['zh', 'en', 'fr', 'de', 'ja'];
  var HTML_LANG = { zh: 'zh-CN', en: 'en', fr: 'fr', de: 'de', ja: 'ja' };
  var LABEL = { zh: '中文', en: 'EN', fr: 'FR', de: 'DE', ja: '日本語' };

  function normLang(raw) {
    if (!raw) return '';
    var s = String(raw).toLowerCase();
    if (s.indexOf('zh') === 0) return 'zh';
    if (s.indexOf('en') === 0) return 'en';
    if (s.indexOf('fr') === 0) return 'fr';
    if (s.indexOf('de') === 0) return 'de';
    if (s.indexOf('ja') === 0) return 'ja';
    return '';
  }

  var lang = '';
  var fromUrl = '';
  var fromSaved = '';

  try {
    var q = /[?&]lang=([A-Za-z-]+)(?:&|$)/.exec(location.search || '');
    if (q) fromUrl = normLang(q[1]);
  } catch (e3) { /* ignore */ }

  try {
    fromSaved = normLang(localStorage.getItem(STORE));
  } catch (e) { /* storage blocked */ }

  if (fromUrl) {
    lang = fromUrl;
    try { localStorage.setItem(STORE, lang); } catch (e2) { /* ignore */ }
  } else if (fromSaved) {
    lang = fromSaved;
  } else {
    /* First visit: follow the browser's preferred languages, fall back to zh. */
    try {
      var prefs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ''];
      for (var pi = 0; pi < prefs.length && !lang; pi++) lang = normLang(prefs[pi]);
    } catch (e4) { /* ignore */ }
    if (!lang) lang = 'zh';
  }

  var ALL = /*__DICTS__*/ || {};
  var DICT = ALL[lang] || {};
  var CJK = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;
  var byFirst = null;
  var cache = Object.create(null);
  var htmlCache = Object.create(null);
  var produced = Object.create(null);

  try {
    if (document.documentElement) document.documentElement.lang = HTML_LANG[lang] || lang;
  } catch (e5) { /* ignore */ }

  /* Captured before any patching so our own helpers never re-enter the hooks. */
  var rawInnerHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  var rawSetAttribute = Element.prototype.setAttribute;
  function setRawHTML(el, html) {
    if (rawInnerHTML && rawInnerHTML.set) rawInnerHTML.set.call(el, html);
    else el.innerHTML = html;
  }
  function setRawAttr(el, name, value) {
    if (rawSetAttribute) rawSetAttribute.call(el, name, value);
    else el.setAttribute(name, value);
  }

  function buildIndex() {
    if (byFirst) return;
    byFirst = Object.create(null);
    var keys = Object.keys(DICT);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!k) continue;
      var c = k.charAt(0);
      (byFirst[c] || (byFirst[c] = [])).push(k);
    }
    for (var c2 in byFirst) {
      byFirst[c2].sort(function (a, b) { return b.length - a.length; });
    }
  }

  /* The Chinese source often puts a space before a counter suffix ("10 人小队",
     "3 阶段"). After fragment translation that becomes "10 -man" / "3 Phase", so
     tidy those two patterns in the finished string. */
  function tidy(s) {
    return s
      .replace(/(\d)\s+-man\b/g, '$1-man')
      .replace(/(\d)\s+-(hommes|Mann)\b/g, '$1-$2')
      .replace(/(\d)\s+Phase\b/g, '$1 phases')
      .replace(/(\S)[ \t]+'s\b/g, "$1's")
      .replace(/…+/g, '...')
      .replace(/\.\.\.(?=[A-Za-z])/g, '... ')
      .replace(/[ \t]{2,}/g, ' ');
  }

  /* Longest-match fragment replacement. Composed strings (concatenation,
     template interpolation) are handled because each Chinese fragment is a key. */
  function tr(s) {
    if (lang === 'zh') return s;
    if (typeof s !== 'string' || !s || !CJK.test(s)) return s;
    if (produced[s] === 1) return s; /* already translated (ja kanji overlap) */
    var hit = cache[s];
    if (hit !== undefined) return hit;
    buildIndex();
    var out = '', i = 0, n = s.length, changed = false;
    while (i < n) {
      var ch = s.charAt(i);
      if (CJK.test(ch)) {
        var list = byFirst[ch], matched = null;
        if (list) {
          for (var j = 0; j < list.length; j++) {
            var k = list[j];
            if (s.substr(i, k.length) === k) { matched = k; break; }
          }
        }
        if (matched) {
          out += DICT[matched];
          i += matched.length;
          changed = true;
          continue;
        }
      }
      out += ch;
      i++;
    }
    var res = changed ? tidy(out) : s;
    if (changed && res !== s && Object.keys(produced).length < 40000) produced[res] = 1;
    if (Object.keys(cache).length < 20000) cache[s] = res;
    return res;
  }

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1 };
  var SAFE_ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];

  function translateAttrs(el) {
    for (var a = 0; a < SAFE_ATTRS.length; a++) {
      var name = SAFE_ATTRS[a];
      if (!el.hasAttribute || !el.hasAttribute(name)) continue;
      var v = el.getAttribute(name);
      if (!v) continue;
      var tv = tr(v);
      if (tv !== v) setRawAttr(el, name, tv);
    }
  }

  function translateEl(root) {
    if (!root || lang === 'zh') return;
    if (root.nodeType === 3) {
      /* Never touch text inside script/style/code: that is source, not UI. */
      var pn = root.parentNode;
      if (pn && SKIP_TAGS[pn.tagName]) return;
      var v0 = root.nodeValue, t0 = tr(v0);
      if (t0 !== v0) root.nodeValue = t0;
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1 && SKIP_TAGS[root.tagName]) return;
    if (root.nodeType === 1) translateAttrs(root);

    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [], nd;
    while ((nd = walker.nextNode())) {
      var p = nd.parentNode;
      if (p && SKIP_TAGS[p.tagName]) continue;
      nodes.push(nd);
    }
    for (var i = 0; i < nodes.length; i++) {
      var v = nodes[i].nodeValue, tv = tr(v);
      if (tv !== v) nodes[i].nodeValue = tv;
    }

    if (root.querySelectorAll) {
      var els = root.querySelectorAll('[title],[aria-label],[placeholder],[alt]');
      for (var e = 0; e < els.length; e++) translateAttrs(els[e]);
    }
  }

  function translateHTML(html) {
    if (lang === 'zh') return html;
    if (typeof html !== 'string' || !html || !CJK.test(html)) return html;
    var hit = htmlCache[html];
    if (hit !== undefined) return hit;
    var tpl = document.createElement('template');
    setRawHTML(tpl, html);
    translateEl(tpl.content);
    var res = tpl.innerHTML;
    if (Object.keys(htmlCache).length < 4000) htmlCache[html] = res;
    return res;
  }

  /* ------------------------------ hooks ------------------------------ */
  var hooked = false;

  function hook() {
    if (hooked) return;
    hooked = true;

    var _ctn = Document.prototype.createTextNode;
    Document.prototype.createTextNode = function (d) { return _ctn.call(this, tr(d)); };

    var tc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
    if (tc && tc.set) {
      Object.defineProperty(Node.prototype, 'textContent', {
        configurable: true,
        get: tc.get,
        set: function (v) { tc.set.call(this, tr(v)); }
      });
    }

    ['innerHTML', 'outerHTML'].forEach(function (prop) {
      var d = Object.getOwnPropertyDescriptor(Element.prototype, prop);
      if (d && d.set) {
        Object.defineProperty(Element.prototype, prop, {
          configurable: true,
          get: d.get,
          set: function (v) { d.set.call(this, translateHTML(v)); }
        });
      }
    });

    var _iah = Element.prototype.insertAdjacentHTML;
    if (_iah) {
      Element.prototype.insertAdjacentHTML = function (pos, html) {
        return _iah.call(this, pos, translateHTML(html));
      };
    }

    var _sa = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      var n = String(name).toLowerCase();
      if (SAFE_ATTRS.indexOf(n) >= 0) value = tr(value);
      return _sa.call(this, name, value);
    };

    ['fillText', 'strokeText'].forEach(function (m) {
      var orig = CanvasRenderingContext2D.prototype[m];
      if (!orig) return;
      CanvasRenderingContext2D.prototype[m] = function (t) {
        var args = Array.prototype.slice.call(arguments);
        args[0] = tr(t);
        return orig.apply(this, args);
      };
    });
    var _mt = CanvasRenderingContext2D.prototype.measureText;
    if (_mt) {
      CanvasRenderingContext2D.prototype.measureText = function (t) {
        var args = Array.prototype.slice.call(arguments);
        args[0] = tr(t);
        return _mt.apply(this, args);
      };
    }

    var td = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
    if (td && td.set) {
      Object.defineProperty(Document.prototype, 'title', {
        configurable: true,
        get: td.get,
        set: function (v) { td.set.call(this, tr(v)); }
      });
    }

    ['alert', 'confirm', 'prompt'].forEach(function (m) {
      var orig = window[m];
      if (typeof orig !== 'function') return;
      window[m] = function () {
        var args = Array.prototype.slice.call(arguments);
        if (args.length) args[0] = tr(args[0]);
        return orig.apply(window, args);
      };
    });
  }

  /* --------------------------- observer net --------------------------- */
  var mo = null;

  function observe() {
    if (mo || lang === 'zh' || !window.MutationObserver) return;
    mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') {
          var par = m.target.parentNode;
          if (par && SKIP_TAGS[par.tagName]) continue;
          var v = m.target.nodeValue, tv = tr(v);
          if (tv !== v) m.target.nodeValue = tv;
        } else if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) translateEl(m.addedNodes[j]);
        } else if (m.type === 'attributes') {
          translateAttrs(m.target);
        }
      }
    });
    mo.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: SAFE_ATTRS
    });
  }

  /* ------------------------------ chip ------------------------------ */
  function mountChip() {
    if (!document.body) return;
    if (document.getElementById('bpLangChip')) return;
    var st = document.createElement('style');
    st.textContent =
      '#bpLangChip{position:fixed;left:5px;bottom:5px;z-index:99999;display:flex;flex-wrap:wrap;max-width:240px;gap:0;' +
      'font:600 10px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;' +
      'border:1px solid rgba(150,182,192,.32);background:rgba(7,13,16,.78);backdrop-filter:blur(3px);}' +
      '#bpLangChip button{all:unset;cursor:pointer;padding:4px 7px;color:rgba(223,234,236,.55);}' +
      '#bpLangChip button.on{color:#f0ad2f;background:rgba(240,173,47,.12);}' +
      '#bpLangChip button:hover{color:#edf5f6;}';
    document.head.appendChild(st);

    var box = document.createElement('div');
    box.id = 'bpLangChip';
    LANGS.forEach(function (code) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = LABEL[code] || code.toUpperCase();
      b.setAttribute('lang', HTML_LANG[code] || code);
      b.dataset.lang = code;
      if (code === lang) b.className = 'on';
      b.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (code === lang) return;
        try { localStorage.setItem(STORE, code); } catch (e) { /* ignore */ }
        var u = new URL(location.href);
        u.searchParams.set('lang', code);
        location.href = u.toString();
      });
      box.appendChild(b);
    });
    document.body.appendChild(box);
  }

  /* ------------------------------ boot ------------------------------ */
  hook();
  if (lang !== 'zh') {
    buildIndex();
    translateEl(document.documentElement);
    observe();
  }
  mountChip();

  window.BP_I18N = {
    get lang() { return lang; },
    langs: LANGS.slice(),
    tr: tr,
    translateHTML: translateHTML,
    translateEl: translateEl,
    dictSize: function () { return Object.keys(DICT).length; },
    missing: function (sample) {
      /* dev helper: report Chinese still visible in en mode */
      var out = [];
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
      var nd;
      while ((nd = w.nextNode())) {
        if (CJK.test(nd.nodeValue || '')) out.push(nd.nodeValue.trim().slice(0, 60));
        if (sample && out.length >= sample) break;
      }
      return out;
    }
  };
})();

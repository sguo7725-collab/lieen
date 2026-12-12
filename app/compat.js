/* 碎碎清单 compatibility layer — loaded before every other script.
   Older phone web engines (Android System WebView that the phone no longer updates) lack a few functions the App uses;
   without them it stopped at startup and looked frozen. Each one is only added where it is missing, so current engines
   run exactly as before. Keep this file plain ES2017 (no ?. ?? or newer syntax): it must parse everywhere.
   Baseline: Chrome 80 (optional chaining). scripts/verify-compat.cjs checks both. */
(function () {
  'use strict';
  function def(obj, name, fn) {
    if (obj && !(name in obj)) {
      try { Object.defineProperty(obj, name, { value: fn, writable: true, configurable: true }); } catch (e) { /* ignore */ }
    }
  }
  var G = typeof window !== 'undefined' ? window : self;

  // structuredClone (Chrome 98): App state is plain JSON data, so a JSON round trip is an exact copy
  if (typeof G.structuredClone !== 'function') {
    G.structuredClone = function (v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); };
  }
  // Array (findLast/findLastIndex Chrome 97, at Chrome 92)
  def(Array.prototype, 'findLastIndex', function (fn, self) {
    for (var i = this.length - 1; i >= 0; i--) if (fn.call(self, this[i], i, this)) return i;
    return -1;
  });
  def(Array.prototype, 'findLast', function (fn, self) {
    var i = this.findLastIndex(fn, self);
    return i < 0 ? undefined : this[i];
  });
  function at(n) {
    n = Math.trunc(n) || 0;
    if (n < 0) n += this.length;
    return n < 0 || n >= this.length ? undefined : this[n];
  }
  def(Array.prototype, 'at', at);
  def(String.prototype, 'at', at);
  // String.replaceAll (Chrome 85)
  def(String.prototype, 'replaceAll', function (search, rep) {
    if (search instanceof RegExp) return this.replace(search, rep);
    return this.split(String(search)).join(typeof rep === 'function' ? rep(search) : rep);
  });
  // Object.hasOwn (Chrome 93)
  def(Object, 'hasOwn', function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); });
  // Element.replaceChildren (Chrome 86)
  if (typeof Element !== 'undefined') {
    def(Element.prototype, 'replaceChildren', function () {
      while (this.firstChild) this.removeChild(this.firstChild);
      this.append.apply(this, arguments);
    });
    // Element.getAnimations (Chrome 84): nothing to cancel then
    def(Element.prototype, 'getAnimations', function () { return []; });
  }
  if (typeof DocumentFragment !== 'undefined') {
    def(DocumentFragment.prototype, 'replaceChildren', function () {
      while (this.firstChild) this.removeChild(this.firstChild);
      this.append.apply(this, arguments);
    });
  }
  // crypto.randomUUID (Chrome 92)
  if (G.crypto && typeof G.crypto.getRandomValues === 'function' && typeof G.crypto.randomUUID !== 'function') {
    try {
      G.crypto.randomUUID = function () {
        var b = G.crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
        var h = []; for (var i = 0; i < 16; i++) h.push((b[i] + 256).toString(16).slice(1));
        return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-' + h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-' + h.slice(10).join('');
      };
    } catch (e) { /* read-only crypto: callers already fall back */ }
  }
})();

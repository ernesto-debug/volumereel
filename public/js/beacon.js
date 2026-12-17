/* Beacon analytics tracker. <script defer data-site="..." src="https://YOUR_HOST/js/script.js"></script> */
(function () {
  "use strict";
  function allowed() {
    return navigator.globalPrivacyControl !== true && document.cookie.split("; ").includes("vr_analytics=allow");
  }
  if (!allowed()) return;
  var w = window, d = document, ls;
  try { ls = w.localStorage; } catch (e) { ls = null; }
  var me = d.currentScript || d.querySelector("script[data-site]");
  if (!me) return;
  var site = me.getAttribute("data-site");
  if (!site) return console.warn("[beacon] missing data-site attribute");
  var api = me.getAttribute("data-api") || new URL(me.src).origin + "/api/event";
  var cookieless = me.hasAttribute("data-cookieless");
  var hashMode = me.hasAttribute("data-hash");
  if (/^file:/.test(location.protocol)) return;
  if (ls && ls.getItem("beacon_ignore") === "true") { w.beacon = function () {}; return; }

  function rid() {
    var a = new Uint8Array(12);
    (w.crypto || w.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function readCookie(n) {
    var m = d.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function visitorId() {
    if (cookieless) return null;
    var v = readCookie("beacon_vid") || (ls && ls.getItem("beacon_vid"));
    if (!v) v = rid();
    try { ls && ls.setItem("beacon_vid", v); } catch (e) {}
    // First-party cookie so your server can read it at checkout (revenue attribution).
    d.cookie = "beacon_vid=" + v + "; path=/; max-age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    return v;
  }
  function sessionId() {
    var now = Date.now(), sid = null, last = 0;
    try { sid = ls && ls.getItem("beacon_sid"); last = +(ls && ls.getItem("beacon_sid_ts")) || 0; } catch (e) {}
    if (!sid || now - last > 30 * 60 * 1000) sid = rid();
    try { ls && ls.setItem("beacon_sid", sid); ls && ls.setItem("beacon_sid_ts", String(now)); } catch (e) {}
    if (cookieless && !sid) sid = rid();
    return sid;
  }

  var vid = visitorId();
  function send(type, name, props, beacon) {
    if (!allowed()) return;
    var body = JSON.stringify({
      s: site, t: type, n: name || null, u: location.origin + location.pathname, r: d.referrer ? new URL(d.referrer).origin : null,
      w: w.innerWidth, v: vid, sid: sessionId(), p: props || null,
    });
    try {
      if (beacon && navigator.sendBeacon) return navigator.sendBeacon(api, new Blob([body], { type: "text/plain" }));
      fetch(api, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(function () {});
    } catch (e) {}
  }

  var lastPath = null;
  function pageview() {
    var p = location.pathname + (hashMode ? location.hash : "");
    if (p === lastPath) return;
    lastPath = p;
    send("pageview");
  }

  function track(name, props) {
    if (typeof name !== "string" || !name) return;
    name = name.trim().toLowerCase().replace(/[^a-z0-9_\-: ]/g, "").replace(/\s+/g, "_").slice(0, 64);
    var clean = null;
    if (props && typeof props === "object") {
      clean = {};
      var n = 0;
      for (var k in props) {
        if (!Object.prototype.hasOwnProperty.call(props, k) || n >= 10) continue;
        var v = props[k];
        if (v === null || v === undefined) continue;
        clean[String(k).slice(0, 64)] = String(v).slice(0, 255);
        n++;
      }
    }
    send("custom", name, clean);
  }

  // Public API: beacon("signup", { plan: "pro" }), beacon.getVisitorId()
  var queued = (w.beacon && w.beacon.q) || [];
  w.beacon = function (name, props) { track(name, props); };
  w.beacon.track = track;
  w.beacon.getVisitorId = function () { return vid; };
  w.beacon.getSessionId = sessionId;

  // Declarative goals: <button data-beacon-goal="signup" data-beacon-goal-plan="pro">
  d.addEventListener("click", function (e) {
    var el = e.target && e.target.closest && e.target.closest("[data-beacon-goal]");
    if (!el) return;
    var props = {};
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      var m = a.name.match(/^data-beacon-goal-(.+)$/);
      if (m) props[m[1].replace(/-/g, "_")] = a.value;
    }
    track(el.getAttribute("data-beacon-goal"), props);
  }, true);

  // Single-page apps.
  var hp = w.history;
  if (hp && hp.pushState) {
    ["pushState", "replaceState"].forEach(function (fn) {
      var orig = hp[fn];
      hp[fn] = function () { var r = orig.apply(this, arguments); setTimeout(pageview, 0); return r; };
    });
    w.addEventListener("popstate", pageview);
  }
  if (hashMode) w.addEventListener("hashchange", pageview);

  // Engagement: keeps "online now" and session time honest.
  var beats = 0;
  setInterval(function () {
    if (d.visibilityState === "visible" && beats++ < 60) send("ping");
  }, 30000);
  d.addEventListener("visibilitychange", function () { if (d.visibilityState === "hidden") send("ping", null, null, true); });

  pageview();
  for (var i = 0; i < queued.length; i++) track(queued[i][0], queued[i][1]);
})();

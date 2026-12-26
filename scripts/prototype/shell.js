// The shell of the prototype (the part after the data line that build.mjs writes). It opens the page named by the outer hash
// ("#lists"; "#home" or no hash is the home) in the language of the visitor: the stored choice, or for "auto" the first
// language of the browser, as the Cloudflare Worker decides it (src/worker/routing.ts). The page reports its key to the shell,
// and the shell keeps the hash on the page the visitor is on.
(function () {
  "use strict";
  var FILES = window.__agioFiles;
  var STORE = "agio-web.lang";
  var LANGS = ["en", "es", "de", "fr", "it", "pt", "ru", "ko", "zh-cn", "zh-tw"];
  var frame = document.getElementById("site");
  var current = null;

  // The stored choice of the language ("auto" when there is none), kept by the site's store as JSON.
  function choice() {
    try {
      var v = JSON.parse(localStorage.getItem(STORE));
      return v === "auto" || LANGS.indexOf(v) >= 0 ? v : "auto";
    } catch (error) {
      console.warn("prototype: no stored language", error.name);
      return "auto";
    }
  }

  // The language of the browser, as the Worker reads the first entry of Accept-Language.
  function browserLang() {
    var tag = String((navigator.languages && navigator.languages[0]) || navigator.language || "en").toLowerCase();
    var parts = tag.split("-");
    if (parts[0] === "zh") {
      var traditional = parts.slice(1).some(function (x) {
        return ["hant", "tw", "hk", "mo"].indexOf(x) >= 0;
      });
      return traditional ? "zh-tw" : "zh-cn";
    }
    return ["es", "de", "fr", "it", "pt", "ru", "ko"].indexOf(parts[0]) >= 0 ? parts[0] : "en";
  }

  function fileOf(key) {
    var lang = choice();
    if (lang === "auto") lang = browserLang();
    return FILES[key][lang] || FILES[key].en;
  }

  function keyOfHash() {
    var k = location.hash.slice(1);
    return Object.prototype.hasOwnProperty.call(FILES, k) ? k : "home";
  }

  function show(key) {
    if (key === current) return;
    current = key;
    frame.src = fileOf(key);
  }

  // The page reports where the visitor is: the outer hash follows it, without a new entry in the history.
  window.addEventListener("message", function (e) {
    if (e.source !== frame.contentWindow || !e.data || e.data.agio !== "page") return;
    if (!Object.prototype.hasOwnProperty.call(FILES, e.data.key)) return;
    current = e.data.key;
    if (location.hash !== "#" + current) history.replaceState(null, "", "#" + current);
  });
  window.addEventListener("hashchange", function () {
    show(keyOfHash());
  });
  show(keyOfHash());
})();

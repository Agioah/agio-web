// The shim of the prototype: it runs first in every page. The site's code reads and writes site addresses ("/de/lists") and
// fetches "/data/..."; the prototype is a folder of flat files, so this shim maps those addresses to the files (window.__agioPages
// is written by build.mjs above this file), gives the page its site address (window.__agioLoc, which build.mjs puts in
// place of location in the site's scripts), reports the page to the shell, simulates the account sign in and out and the
// report, and holds every other request: nothing leaves the folder.
(function () {
  "use strict";
  var data = window.__agioPages;
  var me = document.currentScript;
  var ROOT = me.src.slice(0, me.src.lastIndexOf("/") + 1);
  var VAULT = "https://vault.agioah.com";

  // Whether an address is of the vault: its exact origin, never only how the text begins.
  function isVault(u) {
    try {
      return new URL(String(u), location.href).origin === VAULT;
    } catch (error) {
      console.warn("prototype: not an address", error.name);
      return false;
    }
  }
  var SIM_KEY = "agio-proto.mock";
  var simMemory = "guest";
  var sites = data.sites;
  var files = data.files;
  var keys = data.keys;
  var accounts = data.accounts;
  var fileLang = data.fileLang;

  window.__agioHeld = [];

  function splitRest(u) {
    var i = u.search(/[?#]/);
    return i < 0 ? [u, ""] : [u.slice(0, i), u.slice(i)];
  }

  // A site address ("/de/lists?x#y", "/assets/app.js") as the URL of the file in this folder.
  function realUrl(u) {
    if (typeof u !== "string" || u.charAt(0) !== "/" || u.charAt(1) === "/") return u;
    var parts = splitRest(u);
    var file = Object.prototype.hasOwnProperty.call(sites, parts[0]) ? sites[parts[0]] : parts[0].slice(1);
    return ROOT + file + parts[1];
  }

  // The site address of a page ("/de/lists"), without the query and the hash.
  function siteOf(href) {
    var path = splitRest(href)[0];
    if (path.indexOf(ROOT) !== 0) return "/";
    var name = path.slice(ROOT.length);
    return Object.prototype.hasOwnProperty.call(files, name) ? files[name] : "/" + name;
  }

  function currentFile() {
    var path = location.href.split(/[?#]/)[0];
    return path.indexOf(ROOT) === 0 ? path.slice(ROOT.length) : "";
  }

  // The provider of a vault address: the vault is never reached, so a link to it opens the account page of the visitor
  // language, signed in (the simulated account of the prototype).
  function simulateSignIn(url) {
    window.__agioHeld.push(url);
    var provider = /provider=google/.test(url) ? "google" : "discord";
    simWrite("signed_in_" + provider);
    var here = currentFile();
    var lang = Object.prototype.hasOwnProperty.call(fileLang, here) ? fileLang[here] : "en";
    // The same file only changes its hash, which does not load the page again: the page is reloaded, as the vault would.
    if (accounts[lang] === here) {
      location.hash = "signin=ok";
      location.reload();
      return;
    }
    location.assign(ROOT + accounts[lang] + "#signin=ok");
  }

  window.__agioLoc = {
    get pathname() {
      return siteOf(location.href);
    },
    get search() {
      return location.search;
    },
    get hash() {
      return location.hash;
    },
    get origin() {
      return location.origin;
    },
    assign: function (u) {
      if (isVault(u)) return simulateSignIn(String(u));
      location.assign(realUrl(String(u)));
    },
    replace: function (u) {
      if (isVault(u)) return simulateSignIn(String(u));
      location.replace(realUrl(String(u)));
    },
  };

  function notify() {
    if (window.parent === window) return;
    var site = siteOf(location.href);
    var key = Object.prototype.hasOwnProperty.call(keys, site) ? keys[site] : null;
    window.parent.postMessage({ agio: "page", key: key }, "*");
  }

  var nativeReplace = history.replaceState;
  var nativePush = history.pushState;
  history.replaceState = function (state, title, url) {
    nativeReplace.call(history, state, title, url === undefined || url === null ? url : realUrl(String(url)));
    notify();
  };
  history.pushState = function (state, title, url) {
    nativePush.call(history, state, title, url === undefined || url === null ? url : realUrl(String(url)));
    notify();
  };
  window.addEventListener("popstate", notify);

  // The simulated account: "guest" (signed out), "signed_in_discord" or "signed_in_google", kept in localStorage.
  function simRead() {
    try {
      return localStorage.getItem(SIM_KEY) || "guest";
    } catch (error) {
      console.warn("prototype: storage unavailable", error.name);
      return simMemory;
    }
  }
  function simWrite(value) {
    simMemory = value;
    try {
      localStorage.setItem(SIM_KEY, value);
    } catch (error) {
      console.warn("prototype: storage unavailable", error.name);
    }
  }
  window.__agioSim = simRead;

  // The answers that stand for the vault: the report is accepted, every other call is unavailable. Nothing is sent.
  function answerVault(url, init) {
    window.__agioHeld.push(url);
    var method = String((init && init.method) || "GET").toUpperCase();
    if (method === "POST" && url === VAULT + "/v1/reports") {
      return new Promise(function (done) {
        setTimeout(function () {
          done(new Response(null, { status: 202 }));
        }, 600);
      });
    }
    return Promise.resolve(
      new Response('{"error":"simulated"}', {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }),
    );
  }

  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : input instanceof URL ? input.href : null;
    if (url === null) return nativeFetch(input, init);
    if (isVault(url)) return answerVault(url, init);
    if (url.indexOf(ROOT) === 0) return nativeFetch(url, init);
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
      window.__agioHeld.push(url);
      return Promise.resolve(new Response("", { status: 503 }));
    }
    return nativeFetch(realUrl(url), init);
  };

  // The links: a site address opens its file; a link to the vault is a simulated sign in (the page reloads signed in).
  document.addEventListener(
    "click",
    function (e) {
      var t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest("#ac-signout, [data-sign-out]")) {
        simWrite("guest");
        return;
      }
      var a = t.closest("a[href]");
      if (!a) return;
      var href = a.getAttribute("href") || "";
      if (isVault(href)) {
        e.preventDefault();
        simulateSignIn(href);
        return;
      }
      var plain = e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
      if (href.charAt(0) === "/" && href.charAt(1) !== "/" && plain && (!a.target || a.target === "_self")) {
        e.preventDefault();
        location.assign(realUrl(href));
      }
    },
    true,
  );

  // A form that would post to the vault is answered the same way; a window opened on the vault is not opened.
  document.addEventListener(
    "submit",
    function (e) {
      var f = e.target;
      if (f instanceof HTMLFormElement && isVault(f.action)) {
        e.preventDefault();
        simulateSignIn(String(f.action));
      }
    },
    true,
  );
  window.open = function (u) {
    var url = String(u || "");
    if (isVault(url)) simulateSignIn(url);
    else window.__agioHeld.push(url);
    return null;
  };

  notify();
})();

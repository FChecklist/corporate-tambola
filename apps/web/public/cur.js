// 1.17.7 (owner, 6 Dec 2026): the visitor's currency on the pricing and pay pages. India -> INR, the rest of the world -> US$, by IP: the Pages
// middleware writes <meta name="tb-cur" content="INR|USD"> (apps/edge/src/visitor-currency.ts); no meta (unknown) -> INR. The visitor can switch;
// the choice is remembered in this browser (localStorage "tb-cur") and wins over the IP guess. Prices always come from TB.PACKS (common.js).
// Shown as "₹" / "US$", never the letters "USD"; no GST line next to a US$ price.
(function () {
  var KEY = "tb-cur";
  var ok = function (c) { return c === "INR" || c === "USD"; };
  var T = {
    key: KEY,
    byIp: function () { var m = document.querySelector('meta[name="tb-cur"]'); var c = m && m.getAttribute("content"); return ok(c) ? c : "INR"; },
    get: function () { try { var c = window.localStorage.getItem(KEY); if (ok(c)) return c; } catch (e) { /* private mode: the IP guess */ } return T.byIp(); },
    set: function (c) { if (!ok(c)) return; try { window.localStorage.setItem(KEY, c); } catch (e) { /* not kept, still applied */ } T.mem = c; T.apply(); },
    now: function () { return T.mem || T.get(); },
    label: function (c) { return c === "INR" ? "₹ INR" : "US$"; },
    /** the price of a size in the chosen currency, from TB.PACKS only */
    price: function (pack, c) { var p = (window.TB && window.TB.PACKS || []).find(function (x) { return x[0] === pack; }); return p ? (c === "INR" ? p[1] : p[2]) : null; },
    money: function (n, c) { return c === "INR" ? "₹" + Number(n).toLocaleString("en-IN") : "US$" + Number(n).toLocaleString("en-US"); },
    switchHtml: function () {
      var c = T.now();
      return '<span class="tbcur" role="group" aria-label="Currency">' + ["INR", "USD"].map(function (k) {
        return '<button type="button" class="tbcur-b" data-cur="' + k + '" id="tbcur-' + k.toLowerCase() + '" aria-pressed="' + (k === c ? "true" : "false") + '">' + T.label(k) + "</button>";
      }).join("") + "</span>";
    },
    apply: function () {
      var c = T.now(), h = document.documentElement;
      h.classList.remove("cur-INR", "cur-USD"); h.classList.add("cur-" + c);
      var bs = document.querySelectorAll(".tbcur-b");
      for (var i = 0; i < bs.length; i++) bs[i].setAttribute("aria-pressed", bs[i].getAttribute("data-cur") === c ? "true" : "false");
      try { document.dispatchEvent(new CustomEvent("tb-cur", { detail: c })); } catch (e) { /* old browser */ }
    },
  };
  window.TBCUR = T;
  // one click handler for every switch on the page (works for switches drawn later by pay.js too)
  document.addEventListener("click", function (e) { var b = e.target && e.target.closest ? e.target.closest(".tbcur-b") : null; if (b) { e.preventDefault(); T.set(b.getAttribute("data-cur")); } });
  // the pricing tables keep both columns in the page (no script = both shown); the chosen currency hides the other column
  var st = document.createElement("style");
  st.textContent = ".cur-USD table.price tr>:nth-last-child(2){display:none}.cur-INR table.price tr>:last-child{display:none}.tbcur{display:inline-flex;gap:6px;margin:4px 0 10px}.tbcur-b{font:600 14px/1 Inter,system-ui,sans-serif;padding:8px 14px;border-radius:999px;border:2px solid #0B3D91;background:#fff;color:#0B3D91;cursor:pointer;min-height:36px}.tbcur-b[aria-pressed=true]{background:#0B3D91;color:#fff}";
  (document.head || document.documentElement).appendChild(st);
  var place = function () { var s = document.getElementById("cur-switch"); if (s && !s.firstChild) s.innerHTML = '<span class="tbcur-l">Show prices in: </span>' + T.switchHtml(); T.apply(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", place); else place();
})();

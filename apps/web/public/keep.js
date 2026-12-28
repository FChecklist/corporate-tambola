/* Corporate Housie (Tambola): staying signed in. Signing in proves the e-mail once; after that this phone or laptop stays signed in (no timeout) until the person taps "Sign out".
   Only the keys named below are kept on the device (they are listed in the storage notice); everything else stays per-visit. If the browser blocks long-term storage,
   the visit-only store is used, and the person simply signs in again with their e-mail. */
(function () {
  if (window.CTK) return;
  var KEEP = { "ctz-org": 1, "ctz-alt": 1, "ctz-email": 1 };
  function lget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function sget(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  /* A tab opened by the master console (signin.js sets ctz-tab) holds a short-lived key for itself: this tab reads that key and never the one kept on the device, and never keeps it. A new sign-in in the tab ends this. */
  var TAB = { "ctz-org": 1, "ctz-alt": 1, "ctz-email": 1, "ctz-phone": 1 }; // 1.17.8: the contact e-mail and phone typed on this device are never read or kept in a console tab (an old test address must never prefill or label a console session)
  function tabOnly(k) { return !!TAB[k] && inTab(); }
  function endTab() { try { sessionStorage.removeItem("ctz-tab"); sessionStorage.removeItem("ctz-alt"); } catch (e) {} } // the console's key goes with the mark: it is never copied to the device later
  function inTab() { return sget("ctz-tab") === "1"; }
  window.CTK = {
    get: function (k) {
      if (!KEEP[k] || tabOnly(k)) return sget(k);
      var v = lget(k); if (v !== null && v !== "") return v;
      var s = sget(k); if (s !== null && s !== "") { try { localStorage.setItem(k, s); } catch (e) {} return s; } // a visit-only value from before: keep it from now on
      return v !== null ? v : s;
    },
    set: function (k, v) {
      if (tabOnly(k)) { // only a NEW sign-in typed or chosen in this tab ends the tab mode; clearing, the key already held and the "other role" key stay in this tab
        if (!v || k !== "ctz-org" || v === sget(k)) { try { sessionStorage.setItem(k, v); } catch (e) {} return; }
        endTab();
      }
      if (KEEP[k]) { try { localStorage.setItem(k, v); } catch (e) {} } try { sessionStorage.setItem(k, v); } catch (e) {} },
    remove: function (k) { if (tabOnly(k)) { try { sessionStorage.removeItem(k); } catch (e) {} return; } try { localStorage.removeItem(k); } catch (e) {} try { sessionStorage.removeItem(k); } catch (e) {} },
    signOut: function () {
      if (inTab()) { try { sessionStorage.setItem("ctz-org", ""); sessionStorage.removeItem("ctz-alt"); } catch (e) {} return; } // Sign out of a console tab: this tab is signed out, the device's own sign-in stays
      // Sign out also cancels this sign-in on the server (POST /api/signout), so a copy of the key stops working too. keepalive: the request still goes when the page moves on.
      try { var keys = [window.CTK.get("ctz-org")]; try { keys.push((JSON.parse(window.CTK.get("ctz-alt") || "null") || {}).token); } catch (e) {}
        keys.forEach(function (k) { if (k) fetch("/api/signout", { method: "POST", headers: { "x-organizer": k }, keepalive: true }).catch(function () {}); }); } catch (e) {}
      ["ctz-org", "ctz-alt"].forEach(function (k) { window.CTK.remove(k); }); try { localStorage.removeItem("tb_org_token"); localStorage.removeItem("ctz-last"); } catch (e) {} }
  };
})();

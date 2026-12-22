/* Corporate Housie (Tambola): the page where an organizer pays to publish a draft engagement. Opens after they confirm their email and mobile number.
   The organizer key comes from this browser tab (set when the console was opened). The SERVER decides the pack and verifies the payment.
   The payer is asked for nothing but the country (it decides the currency); Razorpay asks for the mobile and the e-mail. After the payment the page shows what Razorpay gave us and a short
   optional form for the invoice (name, company, GST / Tax ID) with a Skip button. The look and the behaviour are the shared payment kit (paykit.js), the same in all six games;
   the chosen country, the payment already made and the typed text are kept for this tab (the draft). */
(function () {
  const TB = window.TB, PK = window.PK, esc = TB.esc, $app = document.getElementById("app");
  const eid = TB.qs("e") || "";
  const qPack = Number(TB.qs("pack")) || 0; // a DEMO GAME (free, up to 10 people) is made a real game here: the payer CHOOSES the pack (`pack` in the address, from the console's step 8, or the chips below); the server clears the demo mark and raises the size on a confirmed payment
  let secret = ""; try { secret = CTK.get("ctz-org") || ""; } catch {}
  const nf = (n) => Number(n).toLocaleString("en-IN");
  const KEYS = ["pick", "paid", "name", "org", "tax", "packPick"]; // packPick: the size chosen for a demo game being made real (kept as text so a reload in this tab keeps it)
  const draft = PK.draft("pay");
  const S = { credited: 0, info: null, mode: "", err: "", busy: false, done: null, wait: "", pid: "", pick: "", auto: "", paid: "", packPick: TB.PACKS.some((x) => x[0] === qPack) ? String(qPack) : "", whereDone: false, ctyOpen: false, ...PK.payerState() };
  const save = PK.persist($app, S, draft, KEYS);
  const cur = () => PK.cur(S) || "INR"; // the currency of the chosen country; rupees only as the stand-in while no country is chosen (the price is hidden then)

  const call = async (method, path, body) => {
    const r = await fetch(path, { method, headers: { "content-type": "application/json", "x-organizer": secret }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const err = Object.assign(new Error(j.error || "Something went wrong. Please try again."), { status: r.status }); if (window.CTG) { CTG.wrap(err, { what: method + " " + path.split("?")[0].replace(/\/[0-9a-f]{16,}/gi, "/...") }); if (method !== "GET") { err.guided = true; CTG.watch(err, { retry: () => call(method, path, body) }); } } throw err; }
    return j;
  };
  const back = () => `<p style="margin:0 0 6px"><a class="pk-link" id="pkback" href="/zc.html?e=${encodeURIComponent(eid)}">← Back to my game</a></p>`;
  const head = (title, lead) => `<h1 class="pk-h1" id="pk-h1" tabindex="-1">${esc(title)}</h1>${lead ? `<p class="pk-lead">${lead}</p>` : ""}`;
  // 1.17.7 (owner, 6 Dec 2026): the price list in the visitor's currency (IP: India -> INR, elsewhere US$; switch kept in this browser, cur.js), every size from TB.PACKS,
  // no GST line; the console button carries the chosen currency (?currency=INR|USD, the console's own parameter) so the host lands on the same currency.
  const payCur = () => (window.TBCUR ? window.TBCUR.now() : "INR");
  const consoleLink = () => { const u = new URL((S.consoleOrigin || "https://console.corporatetambola.com").replace(/\/+$/, "") + "/"); u.searchParams.set("currency", payCur()); return u.toString(); };
  const consolePrices = () => { const c = payCur(); return `<p class="pk-sub" id="curline">${window.TBCUR ? window.TBCUR.switchHtml() : ""}</p><table class="pk-prices" id="curprices"><tbody>${TB.PACKS.map((p) => `<tr data-pack="${p[0]}"><td>Up to ${nf(p[0])} people</td><td class="pk-amt">${c === "INR" ? "₹" + Number(p[1]).toLocaleString("en-IN") : "US$" + Number(p[2]).toLocaleString("en-US")}</td></tr>`).join("")}</tbody></table>`; };
  document.addEventListener("tb-cur", () => { if (document.getElementById("viaconsole")) draw(); });
  const packFor = (cap) => { const p = TB.PACKS.find((x) => x[0] >= cap); return p ? p[0] : null; };
  const isDemo = () => !!(S.info && S.info.demo);
  /** the pack being paid for: the smallest that fits the game, or, for a demo game being made real, the one the payer chose */
  const packNow = () => { const k = Number(S.packPick); return isDemo() && TB.PACKS.some((x) => x[0] === k) ? k : packFor(S.info.cap); };
  const when = (ms) => ms ? `${PK.istDate(ms)}, ${PK.istTime(ms)}` : "";

  /** calm card while a payment may be on its way: no pay form, no second payment */
  const waitCard = () => `${back()}${head("Your payment is being checked")}<section class="pk-card" id="paywait" role="status"><p class="pk-sub">${S.busy ? "Please keep this page open. This can take a few minutes." : "A payment for this game is still being confirmed. If money left your account, the game starts as soon as the bank confirms. Please do not pay again."}</p>${PK.errBox()}<button class="pk-btn${S.busy ? " is-busy" : ""}" id="chkpay" type="button"${S.busy ? " disabled" : ""}>${S.busy ? "Checking…" : "Check my payment"}</button>${S.wait === "hold" && !S.busy ? '<p class="pk-note"><button type="button" class="pk-link" id="payagain">No money was taken. Let me pay again.</button></p>' : ""}</section>${PK.live()}`;
  const open = (label) => `<a class="pk-btn" href="/zc.html?e=${encodeURIComponent(label)}">Open my game</a>`;

  /** audit E6: the payment switch, read safely: a non-OK answer, an answer without a viaConsole true/false, or no answer within 8 seconds counts as unknown (null), and the page then fails closed like zc.js */
  const readStatus = () => Promise.race([fetch("/api/payments/status").then(async (r) => { if (!r.ok) throw new Error("status " + r.status); const st = await r.json(); if (!st || typeof st.viaConsole !== "boolean") throw new Error("status: no switch"); return st; }), new Promise((_, no) => setTimeout(() => no(new Error("status: no answer in time")), Number(window.ZC_STATUS_MS) || 8000))]);
  const PAY_TRY = "The system is still checking how this game is paid. Please try again in a moment.";
  function view() {
    if (!secret) return `${head("Please sign in first")}<section class="pk-card"><p class="pk-sub">Open your console from the home page, or sign in with your e-mail: a 6-digit code is sent to you.</p>${S.viaConsole === true ? `<p class="pk-sub" id="signconsole">Paying for someone else, for example from a finance team? The Organizer pays for this game in the console, so there is no payment link to pass on.</p>` : S.viaConsole === false ? `<p class="pk-sub" id="signlink">Paying for someone else, for example from a finance team? Ask the organizer for the payment link. It needs no sign-in.</p>` : ""}<a class="pk-btn" href="/#login" id="goLogin">Sign in with email</a></section>`;
    if (S.done) {
      const d = S.done, gid = d.eid || eid, pack = d.pack || (S.info && packNow()) || 0;
      return PK.layout({
        title: "Payment received", step: 3, finished: true,
        aside: PK.summary({ game: { id: gid, name: (S.info && S.info.name) || gid, startMs: S.info && S.info.startMs, participants: pack || null }, price: d.total ? { total: d.total, base: d.total, gst: 0, currency: d.currency || cur() } : null, paid: true, totalLabel: "Paid" }) + PK.trust(),
        col: PK.receipt(d, {
          title: d.converted ? "Payment received. Your demo game is now a real game." : "Payment received. Your game will begin on time.", form: PK.invoiceForm(S, d), forHtml: `Game ID <span class="pk-mono">${esc(gid)}</span>`,
          lead: `${d.paidFromCredit ? "Paid from your credit. " : ""}Thank you. Your game for up to <b>${nf(pack)}</b> participants is confirmed.${d.converted ? " It carries on exactly as it is: the same link, the same people, the same numbers. The DEMO GAME mark goes away on the next refresh and more people can join." : ""}${d.restartedAtMs ? ` It begins at <b>${esc(new Date(d.restartedAtMs).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).replace(/\b([AP])M\b/g, (m) => m.toLowerCase()))}</b>, for everyone already waiting.` : " Share the link with your participants from your console if you have not already."}`,
          after: `${d.invoiceUrl ? '<p class="pk-note">It was also e-mailed to the organizer.</p>' : ""}<div class="pk-btns">${open(gid)}</div>`,
        }),
      });
    }
    if (!S.info) return `${back()}${S.err ? head("This game could not be opened", esc(S.err)) : PK.layout({ title: "Publish your game", lead: "Loading the game details…", wait: 1, step: 1, aside: PK.summarySkeleton(), col: '<section class="pk-card" aria-busy="true"><div class="pk-skel l1"></div><div class="pk-skel l2"></div><div class="pk-skel l3"></div></section>' })}`;
    if (S.wait) return waitCard();
    if (S.viaConsole === null) return `${back()}${head("Payment", PAY_TRY)}<section class="pk-card pk-single" id="paycheck"><a class="pk-btn" href="">Try again</a></section>`; // unknown switch: no pay screen at all (audit E6)
    if (S.viaConsole && (S.info.draft || S.info.unpaid || isDemo())) return `${back()}${head("Payment for this game is made in your console", "Choose the number of people and pay in your console. The game is saved and nothing is lost. When the payment is confirmed, the game is ready here.")}<section class="pk-card pk-single" id="viaconsole">${consolePrices()}<a class="pk-btn" id="payBtn" href="${esc(consoleLink())}" rel="noopener">Open my console</a></section>`;
    const pack = packNow();
    if (!S.info.draft && !S.info.unpaid && !isDemo()) return `${back()}${head("This game is already paid and published")}<section class="pk-card pk-single"><a class="pk-btn" href="/zc.html?e=${encodeURIComponent(eid)}">Open my game</a></section>`;
    if (!pack) return `${back()}${head("A custom arrangement is needed", "A game for more than 10,000 participants is arranged directly. Please get in touch from the contact page.")}`;
    const c = cur(), known = !!PK.cur(S), x = TB.price(pack, c);
    const applied = c === "INR" ? Math.max(Number(S.credited) || 0, Number(S.info.creditApplied) || 0) : 0; // credit already put on this game (by you, or by a Host); it comes off what you pay
    const toPay = Math.max(0, Math.round((x.total - applied) * 100) / 100);
    const avail = c === "INR" && !applied && Number(S.info.credit) > 0 ? Number(S.info.credit) : 0;
    const until = S.info.creditExpiresMs ? new Date(S.info.creditExpiresMs - 1).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "";
    const off = S.mode === "off", due = applied ? toPay : x.total;
    const starts = S.info.startMs ? when(S.info.startMs) : "";
    const pending = S.info.startMs && !isDemo() ? `<p class="pk-note"><b>Payment pending.</b> The game does not begin until it is paid for. Starts ${esc(starts)}. You can pay at any time until the guest data is auto-deleted${S.info.erasureMs ? ` (${esc(when(S.info.erasureMs))})` : ""}.${S.info.locked ? " It is waiting for your payment now: pay and it starts 2 minutes after your payment is confirmed." : " If you pay after the start time, it starts 2 minutes after your payment is confirmed."}</p>` : "";
    return `${back()}${PK.layout({
      title: isDemo() ? "Make this a real game" : "Publish your game", step: S.busy ? 2 : 1,
      lead: `Payment is for Game ID <b class="pk-mono">${esc(eid)}</b>; Amount <b>${known ? esc(TB.money(due, c)) : "to be shown"}</b>;`,
      aside: PK.summary({ game: { id: eid, name: S.info.name || eid, startMs: S.info.startMs, participants: pack }, noPrice: !known, price: { total: due, base: x.base, gst: x.tax, currency: c }, listTotal: applied ? x.total : null, creditUsed: applied || 0, totalLabel: applied ? "To pay now" : "Total to pay" }) + PK.trust(),
      col: `${off ? '<div class="pk-msg info" role="status">' + PK.icons.info + '<span><b>Online payment opens soon.</b> Your game is saved and nothing is lost. Come back to this page when payment is switched on. Until then it stays held at its start time.</span></div>' : ""}
        ${isDemo() ? `<section class="pk-card" id="makereal"><h2><span class="pk-tag">DEMO GAME</span> Make this a real game</h2><p class="pk-sub">This is a demo game for up to ${nf(S.info.cap)} people (Free up to 10 people). Choose how many people the real game is for and pay. The game carries on exactly as it is: the same link, the same people, the same numbers. The DEMO GAME mark goes away on the next refresh and more people can join.</p><div class="pk-btns" role="group" aria-label="How many people?">${TB.PACKS.map((k) => `<button type="button" class="pk-btn sm${k[0] === pack ? "" : " alt"}" data-pack="${k[0]}" aria-pressed="${k[0] === pack}">Up to ${nf(k[0])}${known ? " · " + esc(TB.money(TB.price(k[0], c).total, c)) : ""}</button>`).join("")}</div></section>` : ""}
        <section class="pk-card"><h2>About this payment</h2><p class="pk-sub">Every participant gets their own ticket on their phone. Participants never pay: you give the rewards. A paid game cancelled before it starts stays with you as credit for your next game, valid for 365 days. Unused credit lapses at the end of day 365. The credit belongs to your organizer account.</p>${pending}</section>
        ${avail ? `<section class="pk-card done"><h2>Use your credit</h2><p class="pk-sub">You have credit of <b>${esc(TB.money(avail, "INR"))}</b>${until ? ` (valid until ${esc(until)})` : ""}. Use it for this game.</p>${S.err && S.creditErr ? `<div class="pk-msg bad" role="alert">${PK.icons.alert}<span>${esc(S.err)}</span></div>` : ""}<button class="pk-btn" id="usecredit" type="button" ${S.busy ? "disabled" : ""}>Use my credit</button></section>` : ""}
        ${PK.countryLine(S)}
        ${TB.proformaBox()}
        <section class="pk-card"><h2>${isDemo() ? "Pay for the real game" : "Pay"}</h2><p class="pk-sub">Razorpay's secure page asks for your mobile number and e-mail, and your tax invoice is sent there.</p>
          ${PK.errBox()}${PK.busyBox("Confirming your payment with Razorpay. Please keep this page open. Your game starts only after Razorpay confirms.")}
          <button class="pk-btn" id="paygo" type="button" ${off || S.busy || !known ? 'disabled aria-disabled="true"' : 'aria-disabled="false"'}>${off ? "Payment opens soon" : known ? "Pay " + esc(TB.money(due, c)) + " securely with Razorpay" : "Choose your country first"}</button>
          ${CBConsent.html("K3")}
          <p class="pk-note">Secure payment by Razorpay. Payment to <a href="https://itservices-rajat-agarwal.pages.dev/" rel="noopener" target="_blank">${esc(PK.BRAND.payee)}</a>. An invoice is emailed to you. See the <a href="/legal.html#privacy">privacy policy</a>.</p></section>${PK.live()}`,
    })}`;
  }
  // The server answers 202 {confirming:true} while Razorpay still says the payment is only created or authorized. We ask every 4 seconds, for up to 5 minutes, until the game itself says Paid.
  async function waitForConfirm(pid) {
    const t0 = Date.now();
    while (Date.now() - t0 < 300000) {
      await new Promise((ok) => setTimeout(ok, 4000));
      if (pid) { try { const j = await call("GET", `/api/payments/${pid}/receipt`); if (j && !j.confirming) return j; } catch { /* keep asking */ } continue; }
      let st = null;
      try { st = (await call("GET", `/api/z/${eid}/summary`)).payment; } catch { try { st = (await call("GET", `/api/z/${eid}/cohost`)).payment; } catch { /* keep asking */ } }
      if (st && st.status === "paid") return { ok: true, eid, pack: (S.info && packNow()) || 0, total: 0, currency: cur(), ...(S.info && S.info.demo ? { converted: true } : {}) };
    }
    throw new Error("Razorpay has not confirmed your payment yet. Nothing is lost: your game starts as soon as it is confirmed. You can close this page and open your game to see the status.");
  }
  function draw(focus) { PK.page($app, view(), focus); bind(); if (S.done && TB.invoiceWire) TB.invoiceWire(S.done); else if (TB.proformaWire && S.info && !S.wait) TB.proformaWire(() => call("POST", "/api/proforma", { eid, currency: cur(), country: PK.cty(S), ...(isDemo() ? { pack: packNow() } : {}) })); }
  const paidNow = (r) => { S.done = r; S.paid = (r && r.orderId) || S.pid || ""; S.busy = false; save(); try { const m = r && r.payer && r.payer.email; if (m) CTK.set("ctz-email", m); } catch {} draw(true); };

  function bind() {
    const $ = (id) => document.getElementById(id);
    PK.countryWire($app, S, save, () => draw());
    $app.querySelectorAll("[data-pack]").forEach((b) => (b.onclick = () => { S.packPick = String(b.dataset.pack); save(); draw(); })); // a demo game being made real: the payer picks the size
    if (S.done && S.done.invoicePending) PK.invoiceWire($app, S, { paymentId: S.paid, country: S.done.country || PK.cty(S) || "IN", onDone: (r) => { S.done = r; save(); draw(true); } });
    if ($("goLogin")) $("goLogin").onclick = () => { try { sessionStorage.setItem("ctz-next", "/pay.html?e=" + encodeURIComponent(eid)); } catch {} };
    if ($("chkpay")) $("chkpay").onclick = async () => { S.err = ""; S.busy = true; draw(); try { return paidNow(await waitForConfirm(S.pid)); } catch (e) { S.err = e.message; } S.busy = false; draw(false); if (S.err) PK.setError($app, S.err); };
    if ($("payagain")) $("payagain").onclick = () => { S.wait = ""; S.err = ""; draw(true); };
    if ($("usecredit")) $("usecredit").onclick = async () => {
      S.err = ""; S.creditErr = false; S.busy = true; draw();
      try {
        const r = await call("POST", `/api/z/${encodeURIComponent(eid)}/pay-with-credit`, {});
        S.credited = r.usedInr || 0;
        if (r.paid) S.done = { ok: true, eid, pack: packFor(S.info.cap) || 0, paidFromCredit: true, restartedAtMs: r.restartedAtMs || null };
        else S.info.creditApplied = r.usedInr; // the rest is paid below, in the usual way, for the same game
      } catch (e) { S.err = e.message; S.creditErr = true; }
      S.busy = false; draw(!!S.done);
    };
    if ($("paygo")) $("paygo").onclick = async () => {
      PK.setError($app, "");
      if (!PK.cty(S)) return PK.setError($app, "Please choose your country first.");
      const due = $("paygo").textContent;
      S.busy = true; PK.busy($app, true, "paygo", { on: "Confirming your payment…", off: due });
      try {
        let ref = ""; try { const v = JSON.parse(localStorage.getItem("ctz-ref") || "null"); if (v && Date.now() - v.at < 30 * 86400000) ref = v.code; } catch {}
        let r = await call("POST", "/api/checkout", { consent: CBConsent.payload($app, "K3"), eid, ...PK.orderBody(S), ref, ...(isDemo() ? { pack: packNow() } : {}) });
        S.pid = r.paymentId || "";
        if (r.mode === "razorpay") r = await TB.pay(r.razorpay, r.paymentId, r.hop); // opens Razorpay Checkout; the server verifies the payment
        else if (r.result) r = r.result; // local test mode answers with the finished order
        if (r && r.confirming) r = await waitForConfirm(S.pid); // Razorpay has not confirmed yet: keep asking, never mark it paid early
        paidNow(r);
      } catch (e) {
        if (e && e.maybePaid && S.pid) { try { return paidNow(await waitForConfirm(S.pid)); } catch (e2) { e = e2; } } // money may have left: ask until paid
        S.busy = false; PK.busy($app, false, "paygo", { on: "", off: due });
        PK.setError($app, PK.friendly(e));
      }
    };
    PK.refill($app, S, KEYS); // what was typed always shows in the boxes, whatever the browser does with the markup
    PK.markFilled($app);
  }

  window.ctzFocus = () => { location.href = "/zc.html?e=" + encodeURIComponent(eid); }; // the guide's "Take me there" buttons open the game console

  (async () => {
    if (!secret) { // 1.17.4 round 4 (audit D5): the sign-in card names the right payer: the payment link (flag off) or the Organizer in the console (flag on); nothing until the server has answered
      draw();
      try { const st = await readStatus(); S.viaConsole = st.viaConsole === true; S.consoleOrigin = String(st.consoleOrigin || ""); } catch { S.viaConsole = null; /* unknown: the card shows neither line */ }
      return draw();
    }
    draw();
    if (!eid) { S.err = "No game was chosen."; return draw(); }
    try {
      await PK.where(S);
      try { const st = await readStatus(); S.mode = st.mode; S.viaConsole = st.viaConsole === true; S.consoleOrigin = String(st.consoleOrigin || ""); } catch { S.viaConsole = null; } // unknown: fail closed (view shows the try-again card)
      const h = await call("GET", `/api/z/${eid}/cohost`); S.wait = (h.payment && (h.payment.status || h.payment)) === "confirming" ? "load" : ""; // only the Organizer, a Host or a Co-host of THIS game's account passes; anyone else gets a 403 and a calm message
      try { S.info = await call("GET", `/api/z/${eid}/info`); }
      catch (e0) { // a Co-host may pay but cannot read the game: use the small game header they are allowed
        if (e0.status !== 403) throw e0;
        S.info = { cap: h.cap, startMs: h.startMs, draft: !h.inviteLink, unpaid: !h.payment || h.payment.status !== "paid", credit: h.credit, creditExpiresMs: h.creditExpiresMs, creditApplied: h.creditApplied, erasureMs: h.erasureMs };
      }
      if (S.paid) { const r = await PK.loadReceipt(S); if (r) S.done = r; else { S.paid = ""; save(); } } // a reload after paying: the receipt and the optional invoice details come back
    } catch (e) { S.err = e.status === 403 || e.status === 404 ? "This game could not be opened with your sign-in. Open it from your console." : e.message; }
    draw();
  })();
})();

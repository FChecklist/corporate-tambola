// The small mark "१३९" at the very top centre of every page this worker builds (owner order, 25 Nov 2026). Exact look; the guard test is apps/edge/test/mark139.test.ts.
export const MARK139_CSS = `.mark139{position:absolute;top:0;left:0;right:0;margin:0;padding:1px 0 0;text-align:center;line-height:1;pointer-events:none;user-select:none;z-index:2147483647;font-family:"Noto Sans Devanagari","Mukta","Nirmala UI","Mangal","Kohinoor Devanagari","Devanagari Sangam MN",sans-serif;font-size:6px;font-weight:700;color:#0B2A6B}
.mark139 span{display:inline-block;border-bottom:.5px solid #7A1010;padding-bottom:.5px;padding-left:3px;padding-right:3px;background:#FFFAF2;border-radius:2px}`;
export const MARK139_HTML = `<div class="mark139 notranslate" lang="hi" translate="no" aria-hidden="true"><span>१३९</span></div>`;
/** The same mark for an e-mail: small, centred, at the very top, with inline styles only (mail programs drop style sheets). A static symbol: translate="no" and class="notranslate" keep any translator or language switch away from it. */
export const MARK139_MAIL = `<div class="notranslate" translate="no" lang="hi" aria-hidden="true" style="margin:0;padding:1px 0 0;text-align:center;line-height:1;font-size:6px;font-weight:700;color:#0B2A6B;font-family:'Noto Sans Devanagari','Nirmala UI',Mangal,sans-serif;"><span style="border-bottom:.5px solid #7A1010;padding-bottom:.5px;">१३९</span></div>`;
/** The mark as the first line of a plain-text mail body (and of the stored outbox copy). */
export const MARK139_TEXT = "१३९";
/** Safety net used by every send: the mark is the FIRST thing after the opening body tag. A mail without it gets it; a mail with it somewhere else (or digits in the text) has it moved to the top. */
export const withMailMark = (html: string): string => {
  const m = /<body[^>]*>/i.exec(html);
  if (!m) return html.startsWith(MARK139_MAIL) ? html : MARK139_MAIL + html.split(MARK139_MAIL).join("");
  const at = m.index + m[0].length;
  if (html.startsWith(MARK139_MAIL, at)) return html;
  return html.slice(0, at) + MARK139_MAIL + html.slice(at).split(MARK139_MAIL).join("");
};
/** The same for the text part: the Devanagari mark on its own first line. */
export const withTextMark = (text: string): string => (text.startsWith(MARK139_TEXT + "\n") ? text : MARK139_TEXT + "\n\n" + text.replace(/^\s+/, ""));

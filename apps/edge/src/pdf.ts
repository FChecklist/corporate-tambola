// A small, dependency-free PDF writer: A4 pages of text, simple tables and coloured bands, in the PDF standard fonts (no embedding, so a 10,000-row
// report stays a few hundred KB and builds in a few milliseconds). Text is Latin-1: letters outside it (for example Devanagari names) print as "?",
// which the report says in its notes. Pure functions only, so it runs in a Worker, in Bun and in a browser.
export type Rgb = [number, number, number];
export const NAVY: Rgb = [0.043, 0.239, 0.569], GOLD: Rgb = [0.788, 0.635, 0.29], INK: Rgb = [0.11, 0.14, 0.2], GREY: Rgb = [0.4, 0.43, 0.48], LIGHT: Rgb = [0.955, 0.945, 0.92], WHITE: Rgb = [1, 1, 1], RED: Rgb = [0.62, 0.12, 0.12];
type Font = "F1" | "F2" | "F3" | "F4"; // Helvetica, Helvetica-Bold, Courier, Courier-Bold
const BASE: Record<Font, string> = { F1: "Helvetica", F2: "Helvetica-Bold", F3: "Courier", F4: "Courier-Bold" };
const CHAR_W: Record<Font, number> = { F1: 0.49, F2: 0.55, F3: 0.6, F4: 0.6 }; // average glyph width in em, used for wrapping and alignment

const MAP: Record<string, string> = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", "₹": "\u0001", "\u0001": "\u0001", " ": " ", "→": "->", "•": "*", "\t": " " };
/** Text as the PDF will show it: Latin-1 only (other letters become "?"), no control characters. */
export const latin1 = (s: string) => Array.from(String(s)).map((c) => (MAP[c] ?? (c.charCodeAt(0) < 32 ? " " : c.charCodeAt(0) <= 255 ? c : "?"))).join("");
const esc = (s: string) => latin1(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
// The standard PDF fonts have no rupee sign, so it is drawn by a tiny font of our own (/F5, one shape, as wide as a Courier letter so tables stay lined up).
const RUPEE_SHAPE = "600 0 0 0 600 720 d1 60 650 480 70 re f 60 510 480 70 re f 200 720 m 370 720 450 640 450 535 c 450 430 360 360 210 360 c 90 360 l 90 430 l 210 430 l 300 430 360 475 360 535 c 360 605 300 650 200 650 c f 90 360 m 195 360 l 465 0 l 355 0 l f";
const RUPEE_CMAP = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Rupee def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfchar <01> <20B9> endbfchar endcmap CMapName currentdict /CMap defineresource pop end end";
/** The inside of a "( ... ) Tj" for text in font /f: each rupee sign switches to /F5 for one glyph and back. */
const shown = (s: string, f: string, size: number) => esc(s).split("\u0001").join(`) Tj /F5 ${num(size)} Tf <01> Tj /${f} ${num(size)} Tf (`);
const num = (n: number) => (Math.round(n * 100) / 100).toString();
const col = (c: Rgb) => `${num(c[0])} ${num(c[1])} ${num(c[2])}`;

/** The small mark "१३९" (mark139.ts) as vector outlines, because the standard PDF fonts have no Devanagari and nothing is embedded.
 *  Outlines of the three digits from GNU FreeSerif (its font exception allows this in documents); 1000 units to the em, 1536 wide. */
const MARK139_PATH = "289 -151 m 289 -152 279 -163 260 -182 c 240 -202 230 -212 229 -212 c 222 -212 207 -201 185 -180 c 163 -158 152 -143 152 -135 c 152 -134 154 -132 159 -126 c 164 -122 171 -114 180 -106 c 190 -96 198 -88 205 -81 c 25 115 l 8 132 0 144 0 151 c 1 152 1 153 1 153 c 60 201 106 246 141 287 c 114 300 84 324 50 360 c 17 394 0 429 0 464 c 0 502 10 536 31 565 c 52 594 79 609 113 609 c 140 609 168 595 198 568 c 227 541 249 514 263 488 c 280 454 289 412 289 361 c 289 286 221 193 85 80 c 265 -115 l 281 -131 289 -143 289 -151 c h 210 435 m 210 472 206 504 197 529 c 194 530 190 530 187 530 c 155 530 129 516 109 488 c 89 459 79 427 79 390 c 79 380 81 370 84 360 c 99 354 115 351 131 351 c 156 351 178 359 197 374 c 206 397 210 417 210 435 c h 798 -151 m 798 -152 797 -153 796 -153 c 789 -153 776 -145 759 -128 c 742 -111 730 -98 724 -88 c 687 -31 655 14 627 48 c 612 47 589 46 559 46 c 544 46 522 59 496 85 c 468 111 455 133 455 150 c 455 159 458 167 464 173 c 470 179 478 182 487 182 c 506 182 536 165 577 130 c 672 142 719 177 719 236 c 719 257 715 276 707 292 c 698 297 688 300 677 302 c 525 302 l 518 302 503 313 481 334 c 459 356 448 371 448 378 c 448 380 449 381 451 381 c 603 381 l 630 381 654 391 673 410 c 692 430 702 454 702 481 c 702 486 l 670 496 615 501 538 501 c 496 501 l 489 501 474 512 452 534 c 430 555 419 570 419 578 c 419 579 420 580 422 580 c 464 580 l 537 580 591 576 626 567 c 661 558 695 537 728 504 c 763 469 781 436 781 407 c 781 386 775 366 764 350 c 753 332 738 320 720 311 c 772 260 798 211 798 162 c 798 101 750 64 653 51 c 675 25 705 -13 742 -64 c 779 -115 798 -144 798 -151 c h 1414 -110 m 1414 -122 1408 -132 1395 -141 c 1382 -150 1367 -154 1350 -154 c 1340 -154 1332 -152 1325 -147 c 1316 -140 1303 -129 1286 -112 c 1270 -95 1262 -84 1262 -77 c 1262 -75 1263 -74 1265 -74 c 1266 -74 1267 -74 1269 -74 c 1271 -75 1273 -75 1276 -75 c 1289 -75 1302 -72 1314 -66 c 1327 -59 1334 -50 1335 -39 c 1064 236 928 413 928 492 c 928 526 942 554 970 576 c 997 598 1030 609 1067 609 c 1101 609 1133 597 1163 574 c 1200 543 1225 513 1238 486 c 1246 471 1250 453 1250 432 c 1250 395 1238 359 1214 324 c 1189 289 1160 272 1125 272 c 1107 272 1088 278 1069 289 c 1090 260 1115 229 1144 194 c 1174 159 1200 131 1220 108 c 1242 86 1266 61 1293 32 c 1320 4 1336 -12 1341 -17 c 1342 -18 1347 -23 1356 -32 c 1365 -40 1372 -46 1376 -52 c 1382 -56 1387 -63 1394 -71 c 1401 -79 1406 -86 1409 -92 c 1412 -99 1414 -105 1414 -110 c h 1171 506 m 1171 511 1170 518 1169 527 c 1161 529 1152 530 1141 530 c 1106 530 1074 520 1048 498 c 1020 478 1007 451 1007 418 c 1007 402 1014 381 1028 355 c 1037 352 1045 351 1051 351 c 1082 351 1110 368 1134 400 c 1159 434 1171 469 1171 506 c h";
/** A white tile at the very top centre of the first page, so the navy mark reads on any band colour. */
function mark139(pageW: number, pageH: number): string {
  const k = 8 / 1000, w = 1536 * k, x = (pageW - w) / 2;
  return `q 1 1 1 rg ${num(x - 4)} ${num(pageH - 11)} ${num(w + 8)} 11 re f 0.043 0.165 0.42 rg ${k.toFixed(5)} 0 0 ${k.toFixed(5)} ${num(x)} ${num(pageH - 8)} cm ${MARK139_PATH} f Q 0.478 0.063 0.063 RG 0.5 w ${num(x)} ${num(pageH - 9.5)} m ${num(x + w)} ${num(pageH - 9.5)} l S`;
}

export interface TextOpts { font?: Font; size?: number; color?: Rgb; x?: number; lead?: number; gap?: number }
export interface Column { head: string; width: number; align?: "l" | "r" }

export class PdfDoc {
  readonly W = 595.28; readonly H = 841.89; readonly M = 44;
  private pages: string[][] = [];
  private cur: string[] = [];
  y = 0;
  footer = "";
  constructor() { this.newPage(); }

  newPage() { if (this.cur.length) this.pages.push(this.cur); this.cur = []; this.y = this.H - this.M; }
  private need(h: number) { if (this.y - h < this.M + 22) this.newPage(); }
  get width() { return this.W - 2 * this.M; }

  /** A filled rectangle whose top-left corner is (x, top). */
  rect(x: number, top: number, w: number, h: number, c: Rgb) { this.cur.push(`${col(c)} rg ${num(x)} ${num(top - h)} ${num(w)} ${num(h)} re f`); }
  line(x1: number, y1: number, x2: number, y2: number, c: Rgb = GREY, w = 0.5) { this.cur.push(`${col(c)} RG ${num(w)} w ${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S`); }
  private put(str: string, x: number, y: number, o: TextOpts) {
    const f = o.font ?? "F1", sz = o.size ?? 10;
    this.cur.push(`BT /${f} ${num(sz)} Tf ${col(o.color ?? INK)} rg ${num(x)} ${num(y)} Td (${shown(str, f, sz)}) Tj ET`);
  }
  /** Characters of the given font and size that fit in `w` points. */
  fit(w: number, font: Font = "F1", size = 10) { return Math.max(8, Math.floor(w / (CHAR_W[font] * size))); }
  wrap(text: string, maxChars: number): string[] {
    const out: string[] = [];
    for (const para of latin1(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        if (word.length > maxChars) { if (line) { out.push(line); line = ""; } for (let i = 0; i < word.length; i += maxChars) out.push(word.slice(i, i + maxChars)); continue; }
        if (!line) line = word; else if (line.length + 1 + word.length <= maxChars) line += " " + word; else { out.push(line); line = word; }
      }
      out.push(line);
    }
    return out;
  }
  /** One paragraph, wrapped to the page (or to `o.x` .. right margin). */
  para(text: string, o: TextOpts & { width?: number } = {}) {
    const font = o.font ?? "F1", size = o.size ?? 10, lead = o.lead ?? size * 1.35, x = o.x ?? this.M, w = o.width ?? this.W - this.M - x;
    for (const l of this.wrap(text, this.fit(w, font, size))) { this.need(lead); this.y -= lead; this.put(l, x, this.y + lead * 0.28, { ...o, font, size }); }
    this.y -= o.gap ?? 0;
  }
  /** One line of fixed-width text exactly as given (leading spaces kept, cut at the page edge): for the invite tree. */
  pre(text: string, o: { size?: number; lead?: number } = {}) {
    const size = o.size ?? 7.6, lead = o.lead ?? 10.2, max = this.fit(this.width, "F3", size);
    this.need(lead); this.y -= lead; this.put(latin1(text).slice(0, max), this.M, this.y + lead * 0.28, { font: "F3", size });
  }
  gap(h: number) { this.y -= h; }
  private imgs: { w: number; h: number; hex: string }[] = [];
  /** The organizer's logo (raw RGB pixels as hex), fitted inside a w x h white tile whose top-left corner is (x, top). Several pictures per file (our own logo and the organizer's). */
  logo(px: { w: number; h: number; hex: string }, x: number, top: number, w: number, h: number) {
    if (!px || !px.w || !px.h || px.hex.length !== px.w * px.h * 6) return;
    this.imgs.push(px); const im = this.imgs.length; const k = Math.min((w - 6) / px.w, (h - 6) / px.h), dw = px.w * k, dh = px.h * k;
    this.cur.push(`1 1 1 rg ${num(x)} ${num(top - h)} ${num(w)} ${num(h)} re f`);
    this.cur.push(`q ${num(dw)} 0 0 ${num(dh)} ${num(x + (w - dw) / 2)} ${num(top - h + (h - dh) / 2)} cm /Im${im} Do Q`);
  }
  h1(text: string) { this.need(40); this.gap(8); this.y -= 18; this.put(text, this.M, this.y, { font: "F2", size: 15, color: NAVY }); this.line(this.M, this.y - 5, this.W - this.M, this.y - 5, GOLD, 1.2); this.y -= 12; }
  h2(text: string) { this.need(28); this.gap(4); this.y -= 14; this.put(text, this.M, this.y, { font: "F2", size: 11, color: INK }); this.y -= 4; }
  /** A tinted box with a bold title and wrapped lines. */
  box(title: string, lines: string[], tint: Rgb = LIGHT, edge: Rgb = GOLD) {
    const size = 9, lead = 12, chars = this.fit(this.width - 20, "F1", size);
    const wrapped = lines.flatMap((l) => this.wrap(l, chars));
    const h = 14 + 16 + wrapped.length * lead + 6;
    this.need(Math.min(h, this.H - 2 * this.M - 30));
    const top = this.y; this.rect(this.M, top, this.width, h, tint); this.rect(this.M, top, 3, h, edge);
    this.put(title, this.M + 12, top - 18, { font: "F2", size: 10, color: NAVY });
    let yy = top - 18 - 6;
    for (const l of wrapped) { yy -= lead; if (yy < this.M + 22) { this.newPage(); yy = this.y - lead; } this.put(l, this.M + 12, yy, { size, color: INK }); }
    this.y = Math.min(top - h, yy) - 8;
  }
  /** A fixed-width table in Courier. Column widths are in characters; long cells are cut with ".." so every row stays one line. */
  table(cols: Column[], rows: string[][], o: { size?: number; zebra?: boolean } = {}) {
    const size = o.size ?? 7.6, lead = size * 1.55, cw = size * CHAR_W.F3;
    const cell = (s: string, c: Column) => { const t = latin1(s ?? ""); const v = t.length > c.width ? t.slice(0, Math.max(1, c.width - 2)) + ".." : t; return c.align === "r" ? v.padStart(c.width) : v.padEnd(c.width); };
    const total = cols.reduce((n, c) => n + c.width + 1, 0) * cw;
    const draw = (cells: string[], head: boolean, shade: boolean) => {
      this.need(lead + 2); this.y -= lead;
      if (head) this.rect(this.M, this.y + lead - 1.5, Math.min(total, this.width), lead, NAVY); else if (shade) this.rect(this.M, this.y + lead - 1.5, Math.min(total, this.width), lead, LIGHT);
      this.put(cols.map((c, i) => cell(cells[i] ?? "", c)).join(" "), this.M + 2, this.y + lead * 0.22, { font: head ? "F4" : "F3", size, color: head ? WHITE : INK });
    };
    const head = () => draw(cols.map((c) => c.head), true, false);
    this.need(lead * Math.min(rows.length + 1, 5) + 4); // keep a table's heading together with its first rows
    head();
    rows.forEach((r, i) => { if (this.y - lead - 2 < this.M + 22) { this.newPage(); head(); } draw(r, false, !!o.zebra && i % 2 === 1); });
    this.y -= 6;
  }

  /** The finished file. Page footers ("page n of N") are added here, when the page count is known. */
  build(): Uint8Array {
    const pages = [...this.pages, ...(this.cur.length ? [this.cur] : [])];
    const objs: string[] = [];
    const add = (s: string) => { objs.push(s); return objs.length; };
    const fonts = (["F1", "F2", "F3", "F4"] as Font[]).map((f) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${BASE[f]} /Encoding /WinAnsiEncoding >>`));
    // The rupee font is added only when a page really shows a rupee sign, so every other report is byte-for-byte as before.
    let rupee = 0;
    if (latin1(this.footer).includes("\u0001") || pages.some((p) => p.some((l) => l.includes(" Tj /F5 ")))) {
      const proc = add(`<< /Length ${RUPEE_SHAPE.length} >>\nstream\n${RUPEE_SHAPE}\nendstream`);
      const toUni = add(`<< /Length ${RUPEE_CMAP.length} >>\nstream\n${RUPEE_CMAP}\nendstream`);
      rupee = add(`<< /Type /Font /Subtype /Type3 /FontBBox [0 0 600 720] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /rupee ${proc} 0 R >> /Encoding << /Type /Encoding /Differences [1 /rupee] >> /FirstChar 1 /LastChar 1 /Widths [600] /Resources << >> /ToUnicode ${toUni} 0 R >>`);
    }
    const imgIds = this.imgs.map((im) => add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${im.hex.length + 1} >>
stream
${im.hex}>
endstream`));
    const pagesId = objs.length + 1 + pages.length * 2; // catalog and page tree come after the pages
    const pageIds: number[] = [];
    pages.forEach((content, i) => {
      const foot = `BT /F1 7.5 Tf ${col(GREY)} rg ${num(this.M)} 26 Td (${shown(this.footer, "F1", 7.5)}) Tj ET BT /F1 7.5 Tf ${col(GREY)} rg ${num(this.W - this.M - 60)} 26 Td (${esc(`page ${i + 1} of ${pages.length}`)}) Tj ET`;
      const stream = content.join("\n") + "\n" + foot + (i === 0 ? "\n" + mark139(this.W, this.H) : "");
      const cid = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${num(this.W)} ${num(this.H)}] /Resources << /Font << ${fonts.map((id, k) => `/F${k + 1} ${id} 0 R`).join(" ")}${rupee ? ` /F5 ${rupee} 0 R` : ""} >>${imgIds.length ? ` /XObject << ${imgIds.map((id, k) => `/Im${k + 1} ${id} 0 R`).join(" ")} >>` : ""} >> /Contents ${cid} 0 R >>`));
    });
    const tree = add(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pages.length} >>`);
    const cat = add(`<< /Type /Catalog /Pages ${tree} 0 R >>`);
    const info = add(`<< /Title (${esc("Corporate Housie (Tambola) game report")}) /Producer (Corporate Housie (Tambola)) >>`);
    if (tree !== pagesId) throw new Error("pdf object numbering");
    let out = "%PDF-1.4\n"; const offs: number[] = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(out, (c) => c.charCodeAt(0) & 255); // everything written is ASCII (esc() has made the text Latin-1 safe)
  }
}

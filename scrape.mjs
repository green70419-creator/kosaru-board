// 個サル週末ボード：5施設の予約ページを読んで、土日の予定を docs/data.json に保存する
// 使い方: node scrape.mjs   （Node.js 20 以上。追加のインストールは不要）
import { readFile, writeFile, mkdir } from "node:fs/promises";

const UA = "Mozilla/5.0 (compatible; kosaru-board/1.0; personal use)";
const OUT = new URL("./docs/data.json", import.meta.url);

const FACILITIES = [
  { id: "espark", name: "e-Spark", area: "江坂", kind: "labola", url: "https://yoyaku.labola.jp/r/shop/3345/event/individual/" },
  { id: "yokota", name: "フットサルヨコタ", area: "上新庄", kind: "calcio", url: "https://www.calcio-a.com/games/kansai?court_id=121" },
  { id: "sportivo", name: "Sportivo吹田", area: "岸辺", kind: "aikawa", url: "https://xn--u9jxh6fu93jnpo0q9a.com/place/kosaru_sportivo_suita/" },
  { id: "nyfc", name: "NYFC豊中", area: "原田南", kind: "aikawa", url: "https://xn--u9jxh6fu93jnpo0q9a.com/place/kosaru_nyfc-toyonaka/" },
  { id: "noah", name: "ノア茨木", area: "三島丘", kind: "labola", url: "https://yoyaku.labola.jp/r/shop/3183/event/individual/" },
];

/* ---------- 日付（日本時間） ---------- */
const jstNow = () => new Date(Date.now() + 9 * 3600e3);
const key = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400e3);
const pad = (n) => String(n).padStart(2, "0");
const hm = (s) => { const [h, m] = s.split(":"); return pad(+h) + ":" + m; };

function weekends() {
  const t = jstNow(); t.setUTCHours(0, 0, 0, 0);
  const dow = t.getUTCDay();
  const sat = dow === 0 ? addDays(t, -1) : addDays(t, 6 - dow);
  return [[key(sat), key(addDays(sat, 1))], [key(addDays(sat, 7)), key(addDays(sat, 8))]];
}
function inferYear(m) {
  const t = jstNow(); let y = t.getUTCFullYear(); const cm = t.getUTCMonth() + 1;
  if (m < cm - 6) y++; if (m > cm + 6) y--; return y;
}

/* ---------- 取得と文字の整理 ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  await sleep(800); // サイトに負担をかけないよう、少し間をあける
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "ja" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}
function text(html) {
  return (html || "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/[ \t\r]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
const oneLine = (s) => text(s).replace(/\s+/g, " ").trim();
function withRemain(s) { if (s.cap) s.remain = Math.max(0, s.cap - s.booked); return s; }

/* ---------- LaBOLA（e-Spark・ノア茨木） ---------- */
async function fetchLabola(f, endKey) {
  const out = [];
  for (let page = 1; page <= 8; page++) {
    const html = await get(f.url + (page > 1 ? `?page=${page}` : ""));
    const items = [...html.matchAll(/<a href="(\/r\/shop\/\d+\/event\/show\/\d+\/)">([\s\S]*?)<\/a>\s*<\/li>/g)];
    let last = null;
    for (const [, path, body] of items) {
      const d = body.match(/class="date">(\d{4})\/(\d{2})\/(\d{2})（.）(\d{1,2}:\d{2})〜(\d{1,2}:\d{2})[\s\S]*?<\/span>([^<]*)<\/div>/);
      if (!d) continue;
      const date = `${d[1]}-${d[2]}-${d[3]}`; last = date;
      if (!d[6].includes("フットサル")) continue;
      if (/チームサル/.test(body)) continue; // チーム単位の申込は除く
      const st = oneLine((body.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1]);
      const cap = body.match(/募集数\s*(\d+)\s*／\s*(\d+)/);
      const s = {
        date, start: hm(d[4]), end: hm(d[5]),
        title: oneLine((body.match(/<h2>([\s\S]*?)<\/h2>/) || [])[1]),
        price: oneLine((body.match(/class="price">([\s\S]*?)<\/div>/) || [])[1]).replace(/^Event\s*/, ""),
        status: st,
        url: "https://yoyaku.labola.jp" + path,
      };
      if (cap && +cap[2] > 0) { s.booked = +cap[1]; s.cap = +cap[2]; }
      if (/キャンセル待ち|満席|空いたら通知/.test(st)) s.full = true;
      if (/停止|終了/.test(st)) s.closed = true;
      out.push(withRemain(s));
    }
    if (!items.length || !last || last > endKey) break;
  }
  return out;
}

/* ---------- Calcio（フットサルヨコタ） ---------- */
async function fetchCalcio(f, range) {
  const pages = [f.url, ...range.map((d) => `${f.url}&exec_dt=${d}`)];
  const seen = new Map();
  for (const url of pages) {
    let html; try { html = await get(url); } catch (e) { if (url === f.url) throw e; continue; }
    for (const m of html.matchAll(/<p class="date">(\d{1,2})\/(\d{1,2})\(.\)\s*(\d{1,2}:\d{2})～(\d{1,2}:\d{2})<\/p>([\s\S]*?)<div class="linkArea">\s*<a href="([^"]+)"/g)) {
      const [, mo, da, st, en, body, href] = m;
      if (!/ヨコタ/.test(body)) continue;
      const genre = oneLine((body.match(/class="eventGenre[^"]*">([\s\S]*?)<\/span>/) || [])[1]);
      const cate = oneLine((body.match(/class="eventCate[^"]*">([\s\S]*?)<\/span>/) || [])[1]);
      const sit = oneLine((body.match(/class="situation">([\s\S]*?)<\/div>/) || [])[1]);
      const rem = sit.match(/残り(\d+)枠/);
      const price = body.match(/男性：([\d,]+)円/);
      const s = {
        date: `${inferYear(+mo)}-${pad(+mo)}-${pad(+da)}`, start: hm(st), end: hm(en),
        title: [genre, cate].filter(Boolean).join(" "), price: price ? `男性 ${price[1]}円` : "",
        status: sit, url: new URL(href, "https://www.calcio-a.com").href,
      };
      if (rem) s.remain = +rem[1];
      if (/×|満|締切|終了/.test(sit) && !rem) s.full = true;
      seen.set(s.url, s);
    }
  }
  return [...seen.values()];
}

/* ---------- 相川の個サル（Sportivo吹田・NYFC豊中） ---------- */
async function fetchAikawa(f, range) {
  const html = await get(f.url);
  const priceM = text(html).match(/個人参加\s*[:：]?\s*([\d,]+)円/);
  const out = [];
  const re = /eventList__item__date[^>]*>\s*(\d{1,2})月(\d{1,2})日\(.\)<br\s*\/?>\s*(\d{1,2}:\d{2})〜(\d{1,2}:\d{2})?[\s\S]*?eventList__item__name[^>]*>\s*<a href="([^"]+)">([^<]*)<\/a>/g;
  for (const [, mo, da, st, en, href, title] of html.matchAll(re)) {
    const s = {
      date: `${inferYear(+mo)}-${pad(+mo)}-${pad(+da)}`, start: hm(st), end: en ? hm(en) : "",
      title: title.trim(), price: priceM ? `${priceM[1]}円` : "", url: href,
    };
    if (range.includes(s.date) && href.startsWith("https://")) {
      try {
        const ev = await get(href);
        const c = ev.match(/current-num">\s*(\d+)\s*<\/span>\s*人\s*\/\s*<span class="max-num">\s*(\d+)/);
        if (c && +c[2] > 0) { s.booked = +c[1]; s.cap = +c[2]; }
      } catch { /* 人数が読めなくても予定は出す */ }
    }
    out.push(withRemain(s));
  }
  return out;
}

/* ---------- まとめて実行 ---------- */
async function main() {
  const wk = weekends();
  const range = [...wk[0], ...wk[1]];
  let prev = null;
  try { prev = JSON.parse(await readFile(OUT, "utf8")); } catch { /* 初回 */ }

  const sessions = [], sources = {};
  for (const f of FACILITIES) {
    try {
      let list = f.kind === "labola" ? await fetchLabola(f, wk[1][1])
        : f.kind === "calcio" ? await fetchCalcio(f, range)
        : await fetchAikawa(f, range);
      list = list.filter((s) => range.includes(s.date)).map((s) => ({ fac: f.id, facName: f.name, area: f.area, ...s }));
      sessions.push(...list);
      sources[f.id] = { ok: true, count: list.length, url: f.url, name: f.name };
      console.log(`OK  ${f.name}: ${list.length}件`);
    } catch (e) {
      // 失敗したら、前回の情報を残しておく
      const old = (prev?.sessions || []).filter((s) => s.fac === f.id && range.includes(s.date));
      sessions.push(...old.map((s) => ({ ...s, stale: true })));
      sources[f.id] = { ok: false, count: old.length, url: f.url, name: f.name, msg: String(e.message || e).slice(0, 120), lastOk: prev?.sources?.[f.id]?.lastOk || null };
      console.log(`NG  ${f.name}: ${e.message}`);
    }
    if (sources[f.id].ok) sources[f.id].lastOk = Date.now();
  }
  sessions.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start) || a.fac.localeCompare(b.fac));
  const data = { updatedAt: Date.now(), weekends: wk, sessions, sources };
  await mkdir(new URL("./docs/", import.meta.url), { recursive: true });
  await writeFile(OUT, JSON.stringify(data, null, 1) + "\n");
  console.log(`保存しました：${sessions.length}件`);
  if (Object.values(sources).every((s) => !s.ok)) process.exitCode = 1;
}
main();

// ===== DEEP DIVE — a Krillion-style rare-answer trivia game =====
// Prompts and answers are NOT in this file: they load from prompts.json + answers.json.
// Run it from the console with:  import('https://naxune002.github.io/d.js')
(() => {
  // ---------- CONFIG ----------
  const HOME_URL = 'https://naxune002.github.io/';                       // the page that hosts the game
  const DATA_URL = (window.DEEP_DIVE_DATA || HOME_URL + 'data/').replace(/\/?$/, '/');
  const EMBED = !!window.DEEP_DIVE_EMBED;                                // true on the game's own page

  // Run from the console on some other site? Open the real game page instead,
  // so every run shares ONE save (browsers keep saved data separate per site).
  if (!EMBED && location.origin + '/' !== HOME_URL && !window.DEEP_DIVE_HERE) {
    let w = null; try { w = window.open(HOME_URL, '_blank'); } catch {}
    if (w) { console.log('%c🦐 DEEP DIVE opened in a new tab.', 'color:#5cc8f0;font-weight:bold;font-size:14px'); return; }
    console.log('Deep Dive: pop-up blocked, so the game will run on this page instead (its save stays with this site).');
  }

  let PROMPTS = [];                                                      // filled by loadData()
  const TIERS = [
    { name: 'Not quite',            pts: 0,   emoji: '❌', color: '#64748b' },
    { name: 'Surface splash',       pts: 15,  emoji: '🐚', color: '#7dd3fc' },
    { name: 'Shallow reef',         pts: 35,  emoji: '🐠', color: '#34d399' },
    { name: 'Twilight find',        pts: 60,  emoji: '🦑', color: '#a78bfa' },
    { name: 'Deep cut',             pts: 80,  emoji: '🐙', color: '#f472b6' },
    { name: 'One in a billion!',    pts: 100, emoji: '🦐', color: '#fbbf24' },
  ];
  const ROUND = 7, SECONDS = 25, MAX_DEPTH = 10935;
  const ZONES = [
    [200, 'Sunlight Zone'], [1000, 'Twilight Zone'], [4000, 'Midnight Zone'],
    [6000, 'Abyssal Zone'], [10934, 'Hadal Zone'], [Infinity, 'Challenger Deep'],
  ];

  // ---------- ANSWER MATCHING ----------
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9#+ ]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(the|a|an) /, '');
  const variants = (s) => {
    const v = new Set([s, s.replace(/ /g, '')]);
    if (s.endsWith('ies')) v.add(s.slice(0, -3) + 'y');
    if (s.endsWith('es')) v.add(s.slice(0, -2));
    if (s.endsWith('s') && !s.endsWith('ss')) v.add(s.slice(0, -1));
    return [...v];
  };
  const lev = (a, b) => {
    if (Math.abs(a.length - b.length) > 2) return 9;
    // Damerau distance (swapped letters count as one typo)
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    return d[a.length][b.length];
  };
  // Returns { tier, answer } or null
  const check = (input, prompt) => {
    const iv = variants(norm(input)).filter(Boolean);
    if (!iv.length) return null;
    let best = null;
    prompt.t.forEach((list, ti) => list.forEach((entry) => {
      const display = entry.split('/')[0];
      entry.split('/').forEach((alias) => {
        const a = norm(alias), av = variants(a);
        let d = 9;
        for (const x of iv) for (const y of av) {
          if (x === y) d = 0;
          else if (y.length >= 5) d = Math.min(d, lev(x, y) <= (y.length >= 9 ? 2 : 1) ? lev(x, y) : 9);
        }
        if (d < 9 && (!best || d < best.d || (d === best.d && ti + 1 > best.tier)))
          best = { d, tier: ti + 1, answer: display };
      });
    }));
    return best;
  };


  // ---------- HELPERS ----------
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const today = new Date(); const dateKey = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  const diveNo = Math.floor((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(2026, 0, 1)) / 864e5) + 1;
  const depthOf = (pts) => Math.round((pts / (ROUND * 100)) * MAX_DEPTH);
  const zoneOf = (m) => ZONES.find(([lim]) => m <= lim)[1];
  const mem = {};                                   // fallback when the page blocks localStorage
  const store = {
    get(k, d) { try { const v = localStorage.getItem('deepdive:' + k); if (v != null) return JSON.parse(v); } catch {} return k in mem ? mem[k] : d; },
    set(k, v) { mem[k] = v; try { localStorage.setItem('deepdive:' + k, JSON.stringify(v)); } catch {} },
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- DATA: prompts + answers come from outside this script ----------
  // prompts.json → { "prompts": [ { "id": "fruit", "q": "Name a fruit" }, ... ] }
  // answers.json → { "fruit": { "1": [most common...], "2": [...], "3": [...], "4": [...], "5": [rarest...] } }
  const buildBank = (pj, aj) => {
    const list = [];
    for (const p of (pj && pj.prompts) || []) {
      const a = aj && p && aj[p.id];
      if (!a || typeof p.q !== 'string') { console.warn('Deep Dive: skipped prompt (no answers):', p && p.id); continue; }
      const t = [1, 2, 3, 4, 5].map((n) => (Array.isArray(a[n]) ? a[n].filter((x) => typeof x === 'string' && x.trim()) : []));
      const seen = new Set();                                            // an answer only counts in its most common tier
      t.forEach((l, i) => { t[i] = l.filter((x) => { const k = norm(x.split('/')[0]); if (!k || seen.has(k)) return false; seen.add(k); return true; }); });
      if (t.some((l) => l.length)) list.push({ id: String(p.id), q: p.q, t });
    }
    if (list.length < ROUND) throw new Error(`only ${list.length} usable prompts (need at least ${ROUND})`);
    return list;
  };
  async function loadData() {
    const get = async (f) => {
      const r = await fetch(DATA_URL + f + '?v=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
      return r.json();
    };
    try {
      const [pj, aj] = await Promise.all([get('prompts.json'), get('answers.json')]);
      const bank = buildBank(pj, aj);
      store.set('cache', { pj, aj, at: Date.now() });                    // offline copy for next time
      return { bank, from: 'online' };
    } catch (err) {
      const c = store.get('cache', null);
      if (c) { try { return { bank: buildBank(c.pj, c.aj), from: 'cache', err }; } catch {} }
      throw err;
    }
  }

  // ---------- PLAYERS: who's playing + what they've already seen ----------
  const newPlayer = (name) => ({ name, created: Date.now(), best: 0, games: 0, points: 0, legends: 0, found: 0, daily: {}, seen: [], cycles: 0 });
  let players = store.get('players', {});
  let me = players[store.get('current', '')] || null;
  const save = () => { if (me) players[me.name] = me; store.set('players', players); store.set('current', me ? me.name : ''); };
  const cleanName = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 20);
  const exportCode = () => 'DD1-' + btoa(unescape(encodeURIComponent(JSON.stringify(me))));
  const importCode = (code) => {
    const raw = String(code).trim().replace(/^DD1-/, '');
    const p = JSON.parse(decodeURIComponent(escape(atob(raw))));
    const name = cleanName(p.name); if (!name) throw new Error('no name in save code');
    const cur = players[name] || newPlayer(name), num = (v) => (Number.isFinite(+v) ? +v : 0);
    players[name] = {                                                    // merge, keeping the best of both
      ...cur, name,
      best: Math.max(num(cur.best), num(p.best)), games: Math.max(num(cur.games), num(p.games)),
      points: Math.max(num(cur.points), num(p.points)), legends: Math.max(num(cur.legends), num(p.legends)),
      found: Math.max(num(cur.found), num(p.found)), cycles: Math.max(num(cur.cycles), num(p.cycles)),
      daily: { ...(p.daily || {}), ...cur.daily },
      seen: [...new Set([...(cur.seen || []), ...(Array.isArray(p.seen) ? p.seen.map(String) : [])])],
    };
    me = players[name]; save(); return name;
  };

  // ---------- WHERE TO DRAW: full-screen on this page ----------
  const win = window, doc = document, inNewTab = false;
  document.getElementById('deep-dive-host')?.__dd_close?.();
  document.getElementById('deep-dive-host')?.remove();
  const host = doc.createElement('div');
  host.id = 'deep-dive-host';
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;';
  doc.body.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });

  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box;margin:0;padding:0}
  .app{position:absolute;inset:0;overflow:hidden;background:#050a14;color:#e6f4ff;
    font-family:ui-rounded,"SF Pro Rounded",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
  canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
  .vignette{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 45%,rgba(0,0,0,.55) 100%)}
  .ui{position:absolute;inset:0;overflow-y:auto;display:flex;justify-content:center;align-items:flex-start}
  .wrap{position:relative;width:min(540px,100%);min-height:100%;padding:70px 22px 40px 64px;display:flex;flex-direction:column;justify-content:center;gap:16px}
  @media (max-width:520px){.wrap{padding-left:46px;padding-right:14px}}
  .screen-in>*{animation:rise-in .6s cubic-bezier(.2,.8,.2,1) both}
  .screen-in>*:nth-child(2){animation-delay:.07s}.screen-in>*:nth-child(3){animation-delay:.14s}
  .screen-in>*:nth-child(4){animation-delay:.21s}.screen-in>*:nth-child(5){animation-delay:.28s}.screen-in>*:nth-child(6){animation-delay:.35s}
  @keyframes rise-in{from{opacity:0;transform:translateY(26px);filter:blur(6px)}}
  .screen-out{animation:sink-out .35s ease-in forwards}
  @keyframes sink-out{to{opacity:0;transform:translateY(40px);filter:blur(6px)}}

  /* HUD */
  .hud{position:absolute;top:0;left:0;right:0;height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;z-index:4;pointer-events:none}
  .hud>*{pointer-events:auto}
  .brand{font-weight:900;letter-spacing:.32em;font-size:13px;opacity:.75}
  .hudr{display:flex;align-items:center;gap:10px}
  .depthread{font-variant-numeric:tabular-nums;font-weight:800;font-size:15px;padding:6px 12px;border-radius:99px;background:rgba(5,10,20,.5);border:1px solid rgba(160,220,255,.18);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
  .depthread small{opacity:.6;font-weight:600;margin-left:6px;letter-spacing:.05em}
  .icon{width:34px;height:34px;border-radius:50%;border:1px solid rgba(160,220,255,.2);background:rgba(5,10,20,.5);color:#e6f4ff;font-size:16px;cursor:pointer;display:grid;place-items:center}

  /* depth ruler */
  .ruler{position:absolute;left:14px;top:80px;bottom:40px;width:28px;z-index:3;pointer-events:none}
  .ruler .line{position:absolute;left:13px;top:0;bottom:0;width:2px;border-radius:2px;background:linear-gradient(#7dd3fc,#0ea5e9 10%,#1e3a8a 40%,#1e1b4b 70%,#000)}
  .ruler .tick{position:absolute;left:8px;width:12px;height:2px;background:rgba(200,230,255,.35)}
  .ruler .lbl{position:absolute;left:26px;transform:translateY(-50%);font-size:10px;letter-spacing:.08em;white-space:nowrap;opacity:.45;text-transform:uppercase}
  @media (max-width:760px){.ruler .lbl{display:none}}
  .ruler .me{position:absolute;left:0;transform:translateY(-50%);font-size:22px;transition:top 2s cubic-bezier(.3,.7,.2,1);filter:drop-shadow(0 0 8px rgba(255,170,120,.8))}

  /* type */
  .wordmark{font-weight:900;font-size:clamp(46px,12vw,78px);letter-spacing:.06em;text-align:center;line-height:1;display:flex;justify-content:center}
  .wordmark span{display:inline-block;animation:bob 3.2s ease-in-out infinite;background:linear-gradient(180deg,#fff,#9be7ff 55%,#3ba7e0);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:0 8px 40px rgba(90,200,255,.25)}
  @keyframes bob{50%{transform:translateY(-7px) rotate(-1.5deg)}}
  .tag{text-align:center;font-size:19px;font-style:italic;color:#06324d;font-weight:600;text-shadow:0 1px 12px rgba(255,255,255,.6)}
  .descending{text-align:center;font-size:13px;letter-spacing:.4em;text-transform:uppercase;color:#0b4a70;font-weight:700;opacity:.8}
  .descending i{font-style:normal;animation:blink 1.4s infinite}.descending i:nth-child(2){animation-delay:.2s}.descending i:nth-child(3){animation-delay:.4s}
  @keyframes blink{0%,100%{opacity:.15}50%{opacity:1}}

  .card{background:linear-gradient(180deg,rgba(20,40,70,.55),rgba(5,10,20,.55));backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
    border:1px solid rgba(160,220,255,.16);border-radius:22px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.08)}
  .btn{position:relative;overflow:hidden;display:block;width:100%;padding:17px;border:0;border-radius:16px;font:inherit;font-size:18px;font-weight:800;letter-spacing:.02em;cursor:pointer;
    color:#04202f;background:linear-gradient(180deg,#bff0ff,#5cc8f0);box-shadow:0 8px 30px rgba(60,180,240,.35),inset 0 -3px 0 rgba(0,0,0,.15);transition:transform .12s,box-shadow .2s}
  .btn:hover{box-shadow:0 10px 40px rgba(60,180,240,.55),inset 0 -3px 0 rgba(0,0,0,.15)} .btn:active{transform:scale(.96)}
  .btn::after{content:"";position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-20deg);animation:sheen 3.5s infinite}
  @keyframes sheen{0%,70%{left:-60%}100%{left:130%}}
  .btn.alt{background:rgba(160,220,255,.08);color:#e6f4ff;border:1px solid rgba(160,220,255,.25);box-shadow:none}
  .btn.alt::after{display:none}
  .row{display:flex;gap:10px} .row>*{flex:1}
  ol.how{padding-left:20px;line-height:1.7;font-size:15px;opacity:.9}
  .tiers{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
  .pill{font-size:12px;padding:5px 10px;border-radius:99px;background:rgba(255,255,255,.06);border:1px solid currentColor}
  .foot{text-align:center;font-size:12px;opacity:.5}
  .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;padding:14px}
  .stats b{display:block;font-size:22px;font-weight:900;font-variant-numeric:tabular-nums}
  .stats span{font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.6}
  .players{display:flex;flex-direction:column;gap:8px}
  .players .btn{text-align:left;font-size:17px;display:flex;justify-content:space-between;align-items:center}
  .players small{font-size:12px;opacity:.6;font-weight:600}
  .lab{font-size:12px;letter-spacing:.2em;text-transform:uppercase;opacity:.6;margin-bottom:8px;font-weight:700}
  .btn.small{font-size:15px;padding:12px}
  textarea{width:100%;padding:12px;border-radius:12px;border:2px solid rgba(160,220,255,.25);background:rgba(3,8,18,.6);color:#fff;font:12px ui-monospace,Menlo,monospace;resize:none;outline:none;word-break:break-all}
  textarea:focus{border-color:#7fe0ff}
  .row input{flex:1}

  /* play */
  .top{display:flex;justify-content:space-between;align-items:center;padding:6px 6px 6px 16px;border-radius:99px;background:rgba(5,10,20,.55);border:1px solid rgba(160,220,255,.14);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
  .ring{transform:scale(.85)}
  .dots{display:flex;gap:7px}
  .dots i{width:30px;height:8px;border-radius:99px;background:rgba(160,220,255,.15);display:block;transition:all .4s}
  .dots i.cur{background:rgba(220,245,255,.85);box-shadow:0 0 12px rgba(160,230,255,.8);animation:pulse 1.4s infinite}
  @keyframes pulse{50%{opacity:.5}}
  .ring{position:relative;width:64px;height:64px}
  .ring svg{transform:rotate(-90deg)}
  .ring circle{fill:none;stroke-width:5}
  .ring .bg{stroke:rgba(160,220,255,.15)}
  .ring .fg{stroke:#7fe0ff;stroke-linecap:round;filter:drop-shadow(0 0 6px #7fe0ff);transition:stroke .3s}
  .ring .num{position:absolute;inset:0;display:grid;place-items:center;font-weight:900;font-size:22px;font-variant-numeric:tabular-nums}
  .ring.low .fg{stroke:#ff6b81;filter:drop-shadow(0 0 8px #ff6b81)} .ring.low .num{color:#ff9aa9;animation:thump 1s infinite}
  @keyframes thump{10%{transform:scale(1.25)}30%{transform:scale(1)}}
  .qno{font-size:12px;letter-spacing:.3em;text-transform:uppercase;text-align:center;font-weight:700;color:#fff;opacity:.8;text-shadow:0 1px 8px rgba(0,0,0,.6)}
  .prompt{font-size:clamp(26px,6vw,34px);font-weight:900;line-height:1.15;text-align:center;padding:6px 0 2px}
  .prompt span{display:inline-block;animation:word .5s cubic-bezier(.2,.8,.2,1) both}
  @keyframes word{from{opacity:0;transform:translateY(14px) scale(.9)}}
  .field{position:relative}
  input{width:100%;padding:18px 20px;border-radius:16px;border:2px solid rgba(160,220,255,.25);background:rgba(3,8,18,.6);color:#fff;font:inherit;font-size:21px;font-weight:700;outline:none;transition:border-color .2s,box-shadow .2s}
  input::placeholder{color:rgba(200,230,255,.35);font-weight:500}
  input:focus{border-color:#7fe0ff;box-shadow:0 0 0 4px rgba(127,224,255,.15),0 0 30px rgba(127,224,255,.2)}
  .shake{animation:shake .4s} @keyframes shake{15%,55%{transform:translateX(-10px)}35%,75%{transform:translateX(10px)}}
  .bad input{border-color:#ff6b81;box-shadow:0 0 0 4px rgba(255,107,129,.15)}
  .msg{min-height:22px;text-align:center;font-size:15px;color:#ffb3bf}
  .msg.in{animation:rise-in .3s both}

  /* reveal */
  .reveal{text-align:center;padding:30px 16px;overflow:hidden}
  .reveal .em{font-size:84px;display:inline-block;animation:drop .7s cubic-bezier(.3,1.6,.5,1) both}
  @keyframes drop{from{transform:translateY(-60px) scale(.3) rotate(-25deg);opacity:0}}
  .reveal .nm{font-size:30px;font-weight:900;margin-top:8px;letter-spacing:.02em;animation:stamp .5s .25s cubic-bezier(.3,1.8,.5,1) both}
  @keyframes stamp{from{transform:scale(2.4);opacity:0}}
  .reveal .ans{font-size:18px;opacity:.9;margin-top:8px;animation:rise-in .4s .45s both}
  .reveal .pts{font-size:44px;font-weight:900;margin-top:6px;font-variant-numeric:tabular-nums;animation:rise-in .4s .55s both}
  .reveal .sink{font-size:13px;letter-spacing:.3em;text-transform:uppercase;opacity:.6;margin-top:10px;animation:rise-in .4s .7s both}
  .reveal.legend{border-color:rgba(255,210,90,.6);box-shadow:0 0 60px rgba(255,200,80,.35),inset 0 0 40px rgba(255,200,80,.12)}
  .reveal.legend .nm{background:linear-gradient(90deg,#fff3b0,#ffc83d,#fff3b0,#ffb020);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:stamp .5s .25s cubic-bezier(.3,1.8,.5,1) both,shimmer 1.2s linear infinite}
  @keyframes shimmer{to{background-position:-200% 0}}
  .ripple{position:absolute;left:50%;top:38%;width:20px;height:20px;margin:-10px;border-radius:50%;border:2px solid currentColor;animation:ripple 1.4s ease-out forwards;pointer-events:none}
  @keyframes ripple{to{transform:scale(28);opacity:0}}
  .reveal.miss .em{animation:drop .7s both,sway 2s ease-in-out .7s infinite}
  @keyframes sway{50%{transform:rotate(12deg)}}

  /* results */
  .big{font-size:clamp(54px,15vw,84px);font-weight:900;text-align:center;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1;
    background:linear-gradient(180deg,#fff,#8fdcff);-webkit-background-clip:text;background-clip:text;color:transparent}
  .unit{text-align:center;font-size:13px;letter-spacing:.35em;text-transform:uppercase;opacity:.6;margin-top:6px}
  .zone{text-align:center;font-size:22px;font-weight:900;margin-top:12px}
  .score{text-align:center;opacity:.8;margin-top:4px}
  .tiles{display:flex;justify-content:center;gap:8px;margin-top:16px}
  .tiles b{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:22px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);animation:flip .5s cubic-bezier(.3,1.5,.5,1) both}
  @keyframes flip{from{transform:rotateX(90deg) scale(.6);opacity:0}}
  table{width:100%;border-collapse:collapse;font-size:14px;color:inherit}
  td{color:inherit;font-size:14px}
  td{padding:10px 4px;border-bottom:1px solid rgba(160,220,255,.1);vertical-align:top}
  tr:last-child td{border-bottom:0}
  td.r{text-align:right;white-space:nowrap;font-weight:800}
  .hint{font-size:12px;opacity:.55;margin-top:3px;font-weight:500}
  `;
  try { const sheet = new win.CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet]; }
  catch { const st = doc.createElement('style'); st.textContent = CSS; root.appendChild(st); }

  const app = doc.createElement('div'); app.className = 'app'; root.appendChild(app);
  const zonesLbl = [[0, 'Surface'], [200, 'Twilight'], [1000, 'Midnight'], [4000, 'Abyss'], [6000, 'Hadal'], [MAX_DEPTH, 'Challenger Deep']];
  app.innerHTML = `
    <canvas></canvas><div class="vignette"></div>
    <div class="ruler"><div class="line"></div>
      ${zonesLbl.map(([m, n]) => `<div class="tick" style="top:${(m / MAX_DEPTH) * 100}%"></div><div class="lbl" style="top:${(m / MAX_DEPTH) * 100}%;${m === 200 ? 'margin-top:9px' : m === 0 ? 'margin-top:-5px' : ''}">${n}</div>`).join('')}
      <div class="me" style="top:0%">🦐</div></div>
    <div class="hud"><div class="brand">DEEP DIVE</div>
      <div class="hudr"><div class="depthread"><span id="dm">0</span> m<small id="dz">SURFACE</small></div>
      <button class="icon" data-act="mute" id="mute" title="Sound">🔊</button>${EMBED ? '' : '<button class="icon" data-act="close" title="Close (Esc)">✕</button>'}</div></div>
    <div class="ui"><div class="wrap" id="wrap"></div></div>`;
  const $ = (id) => root.getElementById(id);
  const canvas = app.querySelector('canvas'), ctx = canvas.getContext('2d');
  const wrap = $('wrap'), meEl = app.querySelector('.ruler .me');

  // ---------- SOUND (tiny synth, no files) ----------
  let muted = store.get('muted', false), AC = null;
  $('mute').textContent = muted ? '🔇' : '🔊';
  const tone = (freq, dur = 0.25, type = 'sine', vol = 0.15, slide = 0, delay = 0) => {
    if (muted) return;
    try {
      AC = AC || new (win.AudioContext || win.webkitAudioContext)();
      const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.05);
    } catch {}
  };
  const sfx = {
    sonar: () => { tone(880, 1.2, 'sine', 0.12); tone(880, 1.4, 'sine', 0.04, 0, 0.35); },
    tier: (n) => [523, 659, 784, 988, 1175].slice(0, n).forEach((f, i) => tone(f, 0.35, 'triangle', 0.12, 0, i * 0.09)),
    wrong: () => tone(180, 0.25, 'sawtooth', 0.08, 0.6),
    tick: () => tone(1400, 0.05, 'square', 0.04),
    bubble: () => tone(300 + Math.random() * 300, 0.12, 'sine', 0.08, 2.2),
    splash: () => { for (let i = 0; i < 6; i++) tone(200 + Math.random() * 500, 0.2, 'sine', 0.06, 2, i * 0.04); },
  };

  // ---------- OCEAN RENDERER ----------
  const DPR = Math.min(2, win.devicePixelRatio || 1);
  let W = 0, H = 0;
  const resize = () => { W = app.clientWidth; H = app.clientHeight; canvas.width = W * DPR; canvas.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); };
  resize(); win.addEventListener('resize', resize);
  const PX_PER_M = () => H / 220;                          // ~220 m visible on screen
  let cam = -40, camTarget = -40, lastCam = cam;           // camera depth in metres (negative = sky)
  const STOPS = [[-60, [120, 200, 240]], [0, [40, 150, 210]], [80, [16, 100, 170]], [200, [10, 60, 120]], [600, [8, 34, 72]],
    [1000, [6, 20, 44]], [3000, [5, 10, 20]], [6000, [3, 6, 13]], [MAX_DEPTH, [1, 2, 5]]];
  const colAt = (m) => {
    if (m <= STOPS[0][0]) return STOPS[0][1];
    for (let i = 1; i < STOPS.length; i++) if (m <= STOPS[i][0]) {
      const [m0, c0] = STOPS[i - 1], [m1, c1] = STOPS[i], f = (m - m0) / (m1 - m0);
      return c0.map((v, k) => Math.round(v + (c1[k] - v) * f));
    }
    return STOPS[STOPS.length - 1][1];
  };
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const R = rng(12345);
  // creatures placed through the water column
  const FAUNA = [
    [0, 200, ['🐠', '🐟', '🐡', '🐬', '🐢', '🦈', '🐠', '🐟']],
    [200, 1000, ['🪼', '🦑', '🐋', '🐟', '🪼']],
    [1000, 4000, ['🦑', '🪼', '🐙', '🐟']],
    [4000, 6000, ['🐙', '🦐', '🦀', '🪼']],
    [6000, MAX_DEPTH, ['🦐', '🐟', '🪼', '🦐']],
  ];
  const creatures = [];
  for (let m = 15; m < MAX_DEPTH - 40; m += 22 + R() * 40) {
    const z = FAUNA.find(([a, b]) => m >= a && m < b);
    const e = z[2][Math.floor(R() * z[2].length)];
    creatures.push({ m, e, x: R(), dir: R() < 0.5 ? -1 : 1, sp: 0.00004 + R() * 0.00012, size: 18 + R() * (e === '🐋' || e === '🦑' && m > 1000 ? 46 : 22),
      glow: m > 700, phase: R() * 6.28, angler: m > 1000 && e === '🐟' });
  }
  const rocks = Array.from({ length: 140 }, (_, i) => 0.6 + R() * 0.6);
  const snow = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.9, r: 0.5 + Math.random() * 1.6 }));
  const glints = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 6.28, s: 0.5 + Math.random() * 2, c: Math.random() < 0.5 ? '120,255,230' : '140,180,255' }));
  let fx = [];                                             // screen-space particles (bubbles, krill shower)
  const burst = (n, kind = 'bubble', color) => {
    for (let i = 0; i < n; i++) fx.push(kind === 'bubble'
      ? { k: 'b', x: W / 2 + (Math.random() - 0.5) * 220, y: H * 0.55 + Math.random() * 80, vx: (Math.random() - 0.5) * 0.6, vy: -(1.2 + Math.random() * 2.6), r: 2 + Math.random() * 7, life: 1 }
      : { k: 'k', x: Math.random() * W, y: -30 - Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 0.8, vy: 1.5 + Math.random() * 2.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.1, life: 1, e: kind, c: color });
  };

  let t0 = performance.now(), running = true;
  function frame(now) {
    if (!running) return;
    const t = (now - t0) / 1000;
    cam += (camTarget - cam) * 0.028;
    if (Math.abs(camTarget - cam) < 0.6) cam = camTarget;
    const k = PX_PER_M(), dyPx = (cam - lastCam) * k; lastCam = cam;
    const yOf = (m) => H / 2 + (m - cam) * k;
    // water gradient
    const top = cam - H / 2 / k, bot = cam + H / 2 / k;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, rgb(colAt(top + (bot - top) * i / 6)));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // sky + waves at the surface
    const ys = yOf(0);
    if (ys > -40) {
      const sky = ctx.createLinearGradient(0, ys - H, 0, ys);
      sky.addColorStop(0, '#9fd8ff'); sky.addColorStop(1, '#e8f7ff');
      ctx.fillStyle = sky; ctx.beginPath(); ctx.moveTo(0, -10);
      for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, ys + Math.sin(x * 0.02 + t * 1.6) * 6 + Math.sin(x * 0.007 - t) * 5);
      ctx.lineTo(W, -10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, ys + Math.sin(x * 0.02 + t * 1.6) * 6 + Math.sin(x * 0.007 - t) * 5);
      ctx.stroke();
    }
    // god rays
    const rayA = Math.max(0, 1 - Math.max(0, cam) / 260);
    if (rayA > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const x = (i / 7) * W + Math.sin(t * 0.3 + i) * 40, w = 40 + (i % 3) * 30;
        const rg = ctx.createLinearGradient(0, Math.max(0, ys), 0, H);
        rg.addColorStop(0, `rgba(200,240,255,${0.12 * rayA})`); rg.addColorStop(1, 'rgba(200,240,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(x, Math.max(0, ys)); ctx.lineTo(x + w, Math.max(0, ys)); ctx.lineTo(x + w * 3 + 120, H); ctx.lineTo(x + 120, H); ctx.fill();
      }
      ctx.restore();
    }
    // trench walls below 6000 m
    if (bot > 5600) {
      ctx.fillStyle = 'rgba(0,0,0,.85)';
      for (const side of [0, 1]) {
        ctx.beginPath(); ctx.moveTo(side ? W : 0, Math.max(0, yOf(5600)));
        for (let m = Math.max(5600, Math.floor(top / 50) * 50); m <= bot + 50; m += 50) {
          const depthF = Math.min(1, (m - 5600) / 2500), w = W * 0.22 * depthF * rocks[Math.floor(m / 50) % rocks.length];
          ctx.lineTo(side ? W - w : w, yOf(m));
        }
        ctx.lineTo(side ? W : 0, H); ctx.closePath(); ctx.fill();
      }
    }
    // sea floor at Challenger Deep
    const yf = yOf(MAX_DEPTH);
    if (yf < H + 20) {
      ctx.fillStyle = '#0a0d12'; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 30) ctx.lineTo(x, yf + Math.sin(x * 0.05) * 8 + Math.sin(x * 0.013) * 14);
      ctx.lineTo(W, H); ctx.fill();
      ctx.fillStyle = 'rgba(180,220,255,.5)'; ctx.font = '700 12px -apple-system,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('CHALLENGER DEEP · 10,935 m', W / 2, yf + 40);
    }
    // bioluminescent glints in the dark
    const dark = Math.min(1, Math.max(0, (cam - 600) / 1500));
    if (dark > 0) for (const s of glints) {
      const a = dark * (0.5 + 0.5 * Math.sin(t * s.s + s.p)) ** 6;
      if (a < 0.02) continue;
      ctx.fillStyle = `rgba(${s.c},${a})`; ctx.shadowColor = `rgba(${s.c},1)`; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, 1.8, 0, 6.28); ctx.fill();
    }
    ctx.shadowBlur = 0;
    // creatures
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const c of creatures) {
      const y = yOf(c.m) + Math.sin(t * 0.8 + c.phase) * 10;
      if (y < -80 || y > H + 80) continue;
      c.x += c.dir * c.sp * 16; if (c.x > 1.15) c.x = -0.15; if (c.x < -0.15) c.x = 1.15;
      const x = c.x * W;
      ctx.save(); ctx.translate(x, y); if (c.dir > 0) ctx.scale(-1, 1);
      ctx.globalAlpha = c.glow ? 0.75 : 0.9;
      if (c.glow) { ctx.shadowColor = c.m > 4000 ? 'rgba(255,120,200,.9)' : 'rgba(120,230,255,.9)'; ctx.shadowBlur = 18; }
      ctx.font = `${c.size}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`;
      ctx.fillText(c.e, 0, 0);
      if (c.angler) { ctx.fillStyle = '#fffbb0'; ctx.shadowColor = '#fff59a'; ctx.shadowBlur = 25; ctx.beginPath(); ctx.arc(-c.size * 0.7, -c.size * 0.55, 3.5 + Math.sin(t * 3 + c.phase), 0, 6.28); ctx.fill(); }
      ctx.restore();
    }
    // marine snow (streaks while descending)
    const speed = Math.min(40, Math.abs(dyPx));
    for (const p of snow) {
      p.y += (0.0004 * p.z) - dyPx / H * p.z; p.x += Math.sin(t + p.z * 10) * 0.0002;
      if (p.y > 1.05) p.y -= 1.1; if (p.y < -0.05) p.y += 1.1;
      ctx.strokeStyle = ctx.fillStyle = `rgba(220,240,255,${0.15 + 0.35 * p.z})`;
      if (speed > 2) { ctx.lineWidth = p.r; ctx.beginPath(); ctx.moveTo(p.x * W, p.y * H); ctx.lineTo(p.x * W, p.y * H + speed * p.z * 1.5); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r, 0, 6.28); ctx.fill(); }
    }
    // fx particles
    fx = fx.filter((p) => p.life > 0 && p.y > -60 && p.y < H + 60);
    for (const p of fx) {
      p.x += p.vx; p.y += p.vy;
      if (p.k === 'b') { p.vx += Math.sin(p.y * 0.05) * 0.03; p.life -= 0.006; ctx.strokeStyle = `rgba(220,245,255,${p.life * 0.8})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.stroke(); ctx.fillStyle = `rgba(255,255,255,${p.life * 0.6})`; ctx.beginPath(); ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.25, 0, 6.28); ctx.fill(); }
      else { p.rot += p.vr; p.life -= 0.004; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.shadowColor = p.c || '#ffcc55'; ctx.shadowBlur = 14; ctx.font = '22px "Apple Color Emoji",sans-serif'; ctx.fillText(p.e, 0, 0); ctx.restore(); }
    }
    // HUD depth readout
    const shown = Math.max(0, Math.round(cam));
    $('dm').textContent = shown.toLocaleString();
    $('dz').textContent = (cam < 1 ? 'SURFACE' : zoneOf(shown).replace(' Zone', '')).toUpperCase();
    win.requestAnimationFrame(frame);
  }
  win.requestAnimationFrame(frame);
  const diveTo = (m) => { camTarget = Math.max(0, Math.min(MAX_DEPTH, m)); meEl.style.top = (camTarget / MAX_DEPTH) * 100 + '%'; };

  // ---------- SCREENS ----------
  let S = null, tick = null;
  const totalPts = () => S.results.reduce((a, r) => a + TIERS[r.tier].pts, 0);
  const render = (html, after) => {
    const swap = () => { wrap.className = 'wrap screen-in'; wrap.innerHTML = html; wrap.parentElement.scrollTop = 0; after && after(); };
    if (wrap.innerHTML) { wrap.className = 'wrap screen-out'; setTimeout(swap, 300); } else swap();
  };
  const letters = (s) => [...s].map((ch, i) => `<span style="animation-delay:${-i * 0.18}s">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');

  const statsCard = () => {
    const total = PROMPTS.length, seenN = me.seen.filter((id) => PROMPTS.some((p) => p.id === id)).length;
    return `<div class="card stats">
      <div><b>${me.games}</b><span>dives</span></div><div><b>${me.best}</b><span>best</span></div>
      <div><b>${me.legends}</b><span>🦐 finds</span></div><div><b>${seenN}/${total}</b><span>prompts seen</span></div></div>`;
  };

  async function boot() {
    render(`<div class="wordmark">${letters('DEEP DIVE')}</div><div class="descending">fetching prompts<i>.</i><i>.</i><i>.</i></div>`);
    try {
      const { bank, from, err } = await loadData();
      PROMPTS = bank;
      if (from === 'cache') console.warn('Deep Dive: using saved copy of prompts —', err && err.message);
      me ? home() : who();
    } catch (err) {
      console.error('Deep Dive: could not load prompts', err);
      render(`<div class="wordmark">${letters('DEEP DIVE')}</div>
        <div class="card"><p class="tag" style="color:#ffb3bf">Couldn't load the prompts.</p>
        <p class="foot" style="margin-top:8px">${esc(err.message)}<br>Tried: ${esc(DATA_URL)}prompts.json and answers.json</p></div>
        <button class="btn" data-act="retry">Try again</button>`);
    }
  }

  function who(msg = '') {
    clearInterval(tick); S = null; camTarget = -40; meEl.style.top = '0%';
    const names = Object.keys(players);
    render(`
      <div class="wordmark">${letters('DEEP DIVE')}</div>
      <p class="tag">who's diving?</p>
      ${names.length ? `<div class="card players">${names.map((n) => `<button class="btn alt" data-act="pick" data-name="${esc(n)}">🤿 ${esc(n)} <small>${players[n].best} best · ${players[n].games} dives</small></button>`).join('')}</div>` : ''}
      <div class="card"><div class="lab">${names.length ? 'New diver' : 'Pick a diver name'}</div>
        <div class="row"><input id="name" maxlength="20" placeholder="Your name" autocomplete="off" spellcheck="false"><button class="btn" data-act="create" style="flex:0 0 auto;width:auto;padding:0 22px">Go</button></div>
        <div class="msg">${esc(msg)}</div></div>
      <button class="btn alt" data-act="savecode">Have a save code? Load it</button>`, () => setTimeout(() => $('name')?.focus(), 80));
  }

  function home() {
    clearInterval(tick); S = null; camTarget = -40; meEl.style.top = '0%';
    const daily = me.daily[dateKey];
    render(`
      <div class="wordmark">${letters('DEEP DIVE')}</div>
      <p class="tag">welcome back, ${esc(me.name)}.</p>
      <div class="descending">descending<i>.</i><i>.</i><i>.</i></div>
      ${statsCard()}
      <div class="card"><ol class="how">
        <li>${ROUND} prompts, ${SECONDS} seconds each.</li>
        <li>Any <b>correct</b> answer counts — but the rarer it is, the deeper you sink.</li>
        <li>Wrong guess? Keep trying until the clock runs out.</li>
        <li>Unlimited never repeats a prompt until you've seen them all.</li>
      </ol>
      <div class="tiers">${TIERS.slice(1).map((t) => `<span class="pill" style="color:${t.color}">${t.emoji} ${t.name} · ${t.pts}</span>`).join('')}</div></div>
      <button class="btn" data-act="daily">${daily != null ? `✅ Daily Dive #${diveNo} · ${daily} pts — replay` : `Start Daily Dive #${diveNo}`}</button>
      <button class="btn alt" data-act="unlimited">Unlimited</button>
      <div class="row"><button class="btn alt small" data-act="switch">Switch diver</button><button class="btn alt small" data-act="savecode">Save code</button></div>
      <p class="foot">${PROMPTS.length} prompts · ${PROMPTS.reduce((a, p) => a + p.t.flat().length, 0).toLocaleString()} answers${EMBED ? '' : ' · Esc to close'}</p>`);
  }

  function saveScreen() {
    clearInterval(tick); S = null;
    render(`
      <p class="tag">save codes</p>
      ${me ? `<div class="card"><div class="lab">Your save code (${esc(me.name)})</div>
        <textarea id="out" readonly rows="4">${esc(exportCode())}</textarea>
        <button class="btn" data-act="copycode" style="margin-top:10px">Copy code</button>
        <p class="foot" style="margin-top:8px">Paste it into Deep Dive on another site or device to bring your progress along.</p></div>` : ''}
      <div class="card"><div class="lab">Load a save code</div>
        <textarea id="code" rows="4" placeholder="DD1-..."></textarea>
        <button class="btn alt" data-act="loadcode" style="margin-top:10px">Load</button>
        <div class="msg" id="codemsg"></div></div>
      <button class="btn alt" data-act="${me ? 'home' : 'switch'}">Back</button>`);
  }

  function start(mode) {
    let picks;
    if (mode === 'daily') {                                              // same 7 for everyone today
      picks = shuffle(PROMPTS, rng([...dateKey].reduce((a, c) => a * 31 + c.charCodeAt(0), 7))).slice(0, ROUND);
    } else {                                                             // Unlimited: only prompts this diver hasn't seen
      const seen = new Set(me.seen);
      let fresh = shuffle(PROMPTS.filter((p) => !seen.has(p.id)), Math.random);
      if (fresh.length < ROUND) {                                        // seen everything → start a new cycle
        me.seen = []; me.cycles++;
        fresh = [...fresh, ...shuffle(PROMPTS.filter((p) => seen.has(p.id)), Math.random)];
        console.log('Deep Dive: you have seen every prompt — starting a fresh cycle.');
      }
      picks = fresh.slice(0, ROUND);
    }
    for (const p of picks) if (!me.seen.includes(p.id)) me.seen.push(p.id);
    save();
    S = { mode, prompts: picks, i: 0, results: [] };
    sfx.splash(); burst(40); diveTo(0); setTimeout(ask, 500);
  }

  function ask() {
    const p = S.prompts[S.i], C = 2 * Math.PI * 28;
    render(`
      <div class="top"><div class="dots">${S.prompts.map((_, k) => `<i class="${k === S.i ? 'cur' : ''}" style="${k < S.i ? `background:${TIERS[S.results[k].tier].color};box-shadow:0 0 10px ${TIERS[S.results[k].tier].color}` : ''}"></i>`).join('')}</div>
        <div class="ring" id="ring"><svg width="64" height="64"><circle class="bg" cx="32" cy="32" r="28"/><circle class="fg" id="arc" cx="32" cy="32" r="28" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg><div class="num" id="t">${SECONDS}</div></div></div>
      <div class="qno">Prompt ${S.i + 1} of ${ROUND}</div>
      <div class="card"><div class="prompt">${p.q.split(' ').map((w, i) => `<span style="animation-delay:${0.25 + i * 0.07}s">${esc(w)}</span>`).join(' ')}</div></div>
      <div class="field" id="field"><input id="in" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Something nobody else will say…" maxlength="60"></div>
      <button class="btn" data-act="submit">Dive ↓</button>
      <div class="msg" id="msg"></div>`, () => {
      sfx.sonar();
      S.wrong = new Set(); S.end = Date.now() + SECONDS * 1000; S.locked = false; S.lastSec = SECONDS;
      setTimeout(() => $('in')?.focus(), 80);
      clearInterval(tick);
      tick = setInterval(() => {
        const left = Math.max(0, S.end - Date.now()), sec = Math.ceil(left / 1000);
        const tEl = $('t'), arc = $('arc'), ring = $('ring');
        if (tEl) tEl.textContent = sec;
        if (arc) arc.style.strokeDashoffset = C * (1 - left / (SECONDS * 1000));
        if (ring) ring.classList.toggle('low', left < 6000);
        if (sec !== S.lastSec) { S.lastSec = sec; if (sec <= 5 && sec > 0) sfx.tick(); }
        if (left <= 0) { clearInterval(tick); finish(null); }
      }, 50);
    });
  }

  function submit() {
    if (!S || S.locked) return;
    const inp = $('in'), msg = $('msg'), field = $('field');
    if (!inp) return;
    const val = inp.value.trim(); if (!val) return;
    const n = norm(val), res = check(val, S.prompts[S.i]);
    if (res) { clearInterval(tick); finish({ input: val, ...res }); return; }
    sfx.wrong();
    field.classList.remove('shake', 'bad'); void field.offsetWidth; field.classList.add('shake', 'bad');
    setTimeout(() => field.classList.remove('bad'), 600);
    msg.classList.remove('in'); void msg.offsetWidth; msg.classList.add('in');
    msg.textContent = S.wrong.has(n) ? 'You already tried that one.' : `“${val}” isn't on the list — try another!`;
    S.wrong.add(n); inp.value = '';
  }

  function finish(res) {
    S.locked = true;
    const tier = res ? res.tier : 0, T = TIERS[tier];
    S.results.push({ q: S.prompts[S.i].q, input: res ? res.answer : null, tier, prompt: S.prompts[S.i] });
    const pts = totalPts(), depth = depthOf(pts);
    const legend = tier === 5;
    render(`<div class="card reveal ${legend ? 'legend' : ''} ${res ? '' : 'miss'}" style="color:${T.color}">
      ${res ? `<div class="ripple"></div><div class="ripple" style="animation-delay:.25s"></div>` : ''}
      <div class="em">${res ? T.emoji : '⏱️'}</div>
      <div class="nm">${res ? T.name : "Time's up!"}</div>
      <div class="ans" style="color:#e6f4ff">${res ? `“${esc(res.answer)}”` : 'The current carries you nowhere.'}</div>
      <div class="pts" id="cnt">+0</div>
      <div class="sink" style="color:#e6f4ff">${res ? 'sinking to' : 'holding at'} ${depth.toLocaleString()} m</div></div>`, () => {
      if (res) { sfx.tier(tier); burst(18 + tier * 10); if (legend) { burst(36, '🦐', '#ffcc55'); sfx.sonar(); } }
      else sfx.wrong();
      let c = 0; const step = () => { c = Math.min(T.pts, c + Math.max(1, Math.ceil(T.pts / 20))); const el = $('cnt'); if (el) el.textContent = '+' + c; if (c < T.pts) setTimeout(step, 30); };
      setTimeout(step, 550);
      setTimeout(() => diveTo(depth), 700);
    });
    setTimeout(() => { S.i++; S.i < ROUND ? ask() : results(); }, 2900);
  }

  function results() {
    const pts = totalPts(), m = depthOf(pts), zone = zoneOf(m);
    me.games++; me.points += pts; me.best = Math.max(me.best, pts);
    me.legends += S.results.filter((r) => r.tier === 5).length; me.found += S.results.filter((r) => r.tier > 0).length;
    if (S.mode === 'daily') me.daily[dateKey] = pts;
    save();
    const rare = (p) => p.t[4].slice(0, 3).map((x) => x.split('/')[0]).join(', ');
    render(`
      <div class="card" style="text-align:center">
        <div class="big" id="bigm">0</div><div class="unit">metres deep</div>
        <div class="zone">${zone}</div>
        <div class="score">${pts} / ${ROUND * 100} points</div>
        <div class="tiles">${S.results.map((r, i) => `<b style="animation-delay:${0.5 + i * 0.12}s;border-color:${TIERS[r.tier].color}">${TIERS[r.tier].emoji}</b>`).join('')}</div>
      </div>
      <div class="card"><table>${S.results.map((r) => `<tr><td><b>${esc(r.q)}</b><div class="hint">Deep cuts: ${esc(rare(r.prompt))}</div></td>
        <td class="r" style="color:${TIERS[r.tier].color}">${r.input ? esc(r.input) : '—'}<div class="hint">${TIERS[r.tier].pts} pts</div></td></tr>`).join('')}</table></div>
      <div class="row"><button class="btn" data-act="share">Copy result</button><button class="btn alt" data-act="unlimited">Dive again</button></div>
      <p class="foot">${PROMPTS.length - me.seen.length > 0 ? `${PROMPTS.length - me.seen.length} prompts you haven't seen yet` : `You've seen every prompt — next Unlimited starts a fresh cycle`}</p>
      <button class="btn alt" data-act="home">Surface</button>`, () => {
      diveTo(m);
      const t1 = performance.now(), dur = 1800;
      const up = (now) => { const f = Math.min(1, (now - t1) / dur), e = 1 - Math.pow(1 - f, 3), el = $('bigm');
        if (el) el.textContent = Math.round(m * e).toLocaleString(); if (f < 1) win.requestAnimationFrame(up); };
      win.requestAnimationFrame(up);
      S.results.forEach((r, i) => setTimeout(() => tone(400 + r.tier * 120, 0.15, 'triangle', 0.08), 500 + i * 120));
      if (m >= MAX_DEPTH) burst(60, '🦐', '#ffcc55');
    });
    S.share = `🦐 DEEP DIVE${S.mode === 'daily' ? ' #' + diveNo : ''}\n${S.results.map((r) => TIERS[r.tier].emoji).join('')}\n${pts}/${ROUND * 100} · ${m.toLocaleString()} m (${zone})`;
  }

  function share(btn) {
    const done = () => { btn.textContent = 'Copied!'; setTimeout(() => (btn.textContent = 'Copy result'), 1500); };
    const fallback = () => { const ta = doc.createElement('textarea'); ta.value = S.share; root.appendChild(ta); ta.select();
      try { doc.execCommand('copy'); done(); } catch { win.prompt('Copy your result:', S.share); } ta.remove(); };
    try { win.navigator.clipboard.writeText(S.share).then(done, fallback); } catch { fallback(); }
  }

  function close() {
    running = false; clearInterval(tick); win.removeEventListener('resize', resize);
    doc.removeEventListener('keydown', onKey, true);
    try { AC && AC.close(); } catch {}
    inNewTab ? win.close() : host.remove();
  }
  host.__dd_close = close;

  // ---------- EVENTS ----------
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'daily' || a === 'unlimited') start(a);
    else if (a === 'submit') submit();
    else if (a === 'home') home();
    else if (a === 'share') share(b);
    else if (a === 'close') close();
    else if (a === 'retry') boot();
    else if (a === 'pick') { me = players[b.dataset.name]; save(); home(); }
    else if (a === 'create') createPlayer();
    else if (a === 'switch') who();
    else if (a === 'savecode') saveScreen();
    else if (a === 'copycode') { const t = $('out'); t.select(); try { win.navigator.clipboard.writeText(t.value).then(() => (b.textContent = 'Copied!'), () => doc.execCommand('copy')); } catch { doc.execCommand('copy'); } }
    else if (a === 'loadcode') { try { const n = importCode($('code').value); $('codemsg').textContent = `Loaded ${n}!`; setTimeout(home, 700); } catch { $('codemsg').textContent = "That code didn't work — check you copied all of it."; } }
    else if (a === 'mute') { muted = !muted; store.set('muted', muted); b.textContent = muted ? '🔇' : '🔊'; }
  });
  function createPlayer() {
    const n = cleanName($('name')?.value);
    if (!n) return who('Type a name first.');
    if (!players[n]) players[n] = newPlayer(n);
    me = players[n]; save(); home();
  }
  const onKey = (e) => {
    if (e.key === 'Escape' && !EMBED) { e.preventDefault(); close(); return; }
    if (e.key === 'Enter' && $('name')) { e.preventDefault(); createPlayer(); }
    if (e.key === 'Enter' && $('in')) { e.preventDefault(); submit(); }
    else if ($('in') && e.key.length === 1 && Math.random() < 0.25) sfx.bubble();
    e.stopPropagation(); // keep the host site's shortcuts from firing while you type
  };
  doc.addEventListener('keydown', onKey, true);

  boot();
  console.log('%c🦐 DEEP DIVE loaded' + (EMBED ? '.' : ' — press Esc to close.'), 'color:#5cc8f0;font-weight:bold;font-size:14px');
})();

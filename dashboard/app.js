// Pre-Token Radar dashboard. Reads window.RADAR from ../data.js (written by
// main.ts from the sealed snapshot), renders the ranked board, and gives
// every protocol a detail view with its value breakdown and farm plan.
// No network, no framework, no tracking. Hash presets make views linkable:
//   #detail=<slug>            open that protocol
//   #chain=Solana&watch=1     a filtered board (category=, tier=, q=, early=1)
'use strict';

const { meta, rows } = window.RADAR;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function money(n) {
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M';
  if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
  return '$' + n;
}
function changeHtml(v) {
  if (v === null) return '<span class="flat">7d n/a</span>';
  const cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
  const sign = v > 0 ? '+' : '';
  return `<span class="${cls}">${sign}${v.toFixed(1)}% 7d</span>`;
}
const chainLine = (r) => r.chains.slice(0, 3).join(' · ') +
  (r.chains.length > 3 ? ` +${r.chains.length - 3}` : '');

// ---- header, hero, stats -------------------------------------------------
$('top-meta').textContent =
  `snapshot ${meta.as_of} · ${meta.scanned} protocols scanned · deterministic, offline`;
$('lede').innerHTML =
  `The radar scanned <b>${meta.scanned} protocols</b>, set aside <b>${meta.live_count}</b> that ` +
  `already record a token (or a version of one), and ranked the <b>${meta.ranked} pre-token</b> ` +
  `protocols that remain — all <b>${meta.watchlist_covered}/${meta.watchlist_total}</b> on the ` +
  `official watchlist plus <b>${meta.early_count} early</b> ones below the ${money(meta.floor_usd)} ` +
  `floor — by what a launch would plausibly be worth, each with the steps to farm it.`;
$('formula').innerHTML = [
  ['TVL', ''], ['× category multiple', 'median mcap/TVL of live peers'],
  ['× launch prior', ''], ['× momentum', '7-day'], ['× maturity', 'time tokenless'],
  ['× breadth', 'chains'], ['× size', 'big TVL, thinner ratio'],
].map(([t, note]) =>
  `<span class="term"><b>${t}</b>${note ? ' ' + note : ''}</span>`
).join('') + '<span class="op">=</span><span class="term"><b>implied value</b></span>';
$('stats').innerHTML = [
  [meta.ranked, 'pre-token protocols ranked', ''],
  [`${meta.watchlist_covered}/${meta.watchlist_total}`, 'watchlist covered', 'cyan'],
  [money(meta.total_implied_usd), 'total implied launch value', 'amber'],
  [money(rows[0].implied_value_usd), `#1 ${esc(rows[0].name)}`, ''],
].map(([n, l, c]) => `<div class="stat"><div class="n ${c}">${n}</div><div class="l">${l}</div></div>`).join('');

// ---- filter controls -----------------------------------------------------
const categories = [...new Set(rows.map((r) => r.category))].sort();
$('f-category').innerHTML = '<option value="">All categories</option>' +
  categories.map((c) => `<option>${esc(c)}</option>`).join('');
$('f-chain').innerHTML = '<option value="">All chains</option>' +
  meta.chains.slice(0, 24).map(({ chain, count }) =>
    `<option value="${esc(chain)}">${esc(chain)} (${count})</option>`).join('');

const state = { q: '', category: '', chain: '', tier: '', watch: false, early: false, sort: 'rank', showAll: false };
const PAGE = 40;

function filtered() {
  const q = state.q.trim().toLowerCase();
  const list = rows.filter((r) =>
    (!q || `${r.name} ${r.category} ${r.chains.join(' ')}`.toLowerCase().includes(q)) &&
    (!state.category || r.category === state.category) &&
    (!state.chain || r.chains.includes(state.chain)) &&
    (!state.tier || r.tier === state.tier) &&
    (!state.watch || r.watchlist) &&
    (!state.early || r.early));
  const key = {
    rank: (a, b) => a.rank - b.rank,
    score: (a, b) => b.score - a.score || a.rank - b.rank,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    change: (a, b) => (b.change_7d ?? -999) - (a.change_7d ?? -999),
    age: (a, b) => b.age_years - a.age_years || a.rank - b.rank,
  }[state.sort];
  return list.sort(key);
}

function rowHtml(r) {
  const tags = r.signals.map((t) =>
    `<span class="tag${t === 'watchlist' ? ' watch' : ''}">${esc(t)}</span>`).join('');
  return `<li><button type="button" class="row${r.rank <= 3 ? ' top3' : ''}" data-slug="${esc(r.slug)}">
    <span class="rank">${r.rank}</span>
    <span><span class="name">${esc(r.name)}</span>
      <span class="sub">${esc(r.category)} · ${esc(chainLine(r))}</span>
      <span class="tags">${tags}</span></span>
    <span class="value">${money(r.implied_value_usd)}<small>${r.multiple}× peers · prior ${r.prior}</small></span>
    <span class="tvl">${money(r.tvl_usd)} TVL<br>${changeHtml(r.change_7d)}</span>
    <span class="score">${r.score}<span class="bar"><i style="width:${r.score}%"></i></span></span>
    <span class="tier ${r.tier}">${r.tier}</span>
  </button></li>`;
}

function describeView(list) {
  const bits = [];
  if (state.chain) bits.push(`on <b>${esc(state.chain)}</b>`);
  if (state.category) bits.push(`in <b>${esc(state.category)}</b>`);
  if (state.tier) bits.push(`tier <b>${state.tier}</b>`);
  if (state.watch) bits.push('<b>watchlist only</b>');
  if (state.early) bits.push('<b>early only</b> (below the floor)');
  if (state.q) bits.push(`matching “<b>${esc(state.q)}</b>”`);
  const total = list.reduce((s, r) => s + r.implied_value_usd, 0);
  return `Showing <b>${list.length}</b> of ${rows.length} ranked protocols` +
    (bits.length ? ' ' + bits.join(', ') : '') +
    ` · combined implied value <b>${money(total)}</b> · click any row for its breakdown and farm plan`;
}

function render() {
  const list = filtered();
  const shown = state.showAll ? list : list.slice(0, PAGE);
  $('rows').innerHTML = list.length ? shown.map(rowHtml).join('')
    : '<li class="empty">No protocol matches that filter. Loosen it and the radar fills again.</li>';
  $('more').hidden = state.showAll || list.length <= PAGE;
  $('more').textContent = `Show all ${list.length} protocols`;
  $('viewline').innerHTML = describeView(list);
  for (const el of document.querySelectorAll('.row')) {
    el.addEventListener('click', () => openDetail(el.dataset.slug));
  }
}

function bind(id, apply) {
  $(id).addEventListener('input', (e) => { apply(e.target); state.showAll = false; render(); });
}
bind('q', (el) => { state.q = el.value; });
bind('f-category', (el) => { state.category = el.value; });
bind('f-chain', (el) => { state.chain = el.value; });
bind('f-tier', (el) => { state.tier = el.value; });
bind('f-watch', (el) => { state.watch = el.checked; });
bind('f-early', (el) => { state.early = el.checked; });
bind('sort', (el) => { state.sort = el.value; });
$('more').addEventListener('click', () => { state.showAll = true; render(); });
$('reset').addEventListener('click', () => {
  Object.assign(state, { q: '', category: '', chain: '', tier: '', watch: false, early: false, sort: 'rank', showAll: false });
  $('q').value = ''; $('f-category').value = ''; $('f-chain').value = '';
  $('f-tier').value = ''; $('f-watch').checked = false; $('f-early').checked = false; $('sort').value = 'rank';
  render();
});

// ---- side rail: category chart, scatter, live set-aside ------------------
const topCats = meta.categories.slice(0, 9);
const maxCat = Math.max(...topCats.map((c) => c.implied));
$('cat-chart').innerHTML = topCats.map((c) =>
  `<div class="cat-row"><span>${esc(c.category)}<br><span class="mult">${c.count} ranked · ${c.multiple}× · ${c.peers} peers</span></span>
   <span class="bar"><i style="width:${Math.max(3, 100 * c.implied / maxCat)}%"></i></span>
   <span class="amt">${money(c.implied)}</span></div>`).join('');

(function scatter() {
  const W = 340, H = 230, pad = 34;
  const xs = rows.map((r) => Math.log10(r.tvl_usd));
  const ys = rows.map((r) => Math.log10(r.implied_value_usd));
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const px = (v) => pad + (W - pad - 8) * (v - x0) / (x1 - x0);
  const py = (v) => H - pad - (H - pad - 10) * (v - y0) / (y1 - y0);
  const dots = rows.map((r) =>
    `<circle cx="${px(Math.log10(r.tvl_usd)).toFixed(1)}" cy="${py(Math.log10(r.implied_value_usd)).toFixed(1)}" r="${r.rank <= 5 ? 4 : 2.4}" fill="${r.watchlist ? '#f2c14e' : '#5fd4e6'}" opacity="${r.watchlist ? 0.95 : 0.55}"><title>#${r.rank} ${esc(r.name)} — ${money(r.implied_value_usd)}</title></circle>`).join('');
  const labels = rows.slice(0, 3).map((r) =>
    `<text x="${(px(Math.log10(r.tvl_usd)) + 7).toFixed(1)}" y="${(py(Math.log10(r.implied_value_usd)) + 3).toFixed(1)}" fill="#e8f1f2" font-size="10">${esc(r.name.split(' ')[0])}</text>`).join('');
  $('scatter').innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Scatter of TVL against implied value">
     <line x1="${px(x0)}" y1="${py(y0)}" x2="${px(x1)}" y2="${py(y1)}" stroke="#1e2e38" stroke-dasharray="4 4"/>
     ${dots}${labels}
     <text x="${pad}" y="${H - 8}" fill="#5f767e" font-size="10">TVL →</text>
     <text x="4" y="14" fill="#5f767e" font-size="10">implied ↑</text>
     <text x="${W - 118}" y="${H - 8}" fill="#f2c14e" font-size="10">● watchlist</text>
     <text x="${W - 62}" y="${H - 8}" fill="#5fd4e6" font-size="10">● early</text></svg>`;
})();

$('live-note').textContent =
  `${meta.live_count} protocols already record a token or a version of one, so they are ` +
  `separated from the board — the radar only ranks launches still to come. Largest by market cap:`;
$('live-list').innerHTML = meta.live_examples.map((p) =>
  `<li><span>${esc(p.name)} <span class="sym">${esc(p.symbol ?? '')}</span></span><span class="mcap">${money(p.mcap_usd)}</span></li>`).join('');

// ---- methodology + footer -------------------------------------------------
$('method-model').textContent =
  `Implied value = TVL × the median market-cap/TVL of live-token peers in the same category ` +
  `(global median ${meta.global_multiple}× across ${meta.global_peers} peers, thin categories shrunk toward it) ` +
  `× a stated launch prior for that kind of protocol × damped 7-day momentum × maturity ` +
  `(time tracked with no token recorded) × chain breadth × a size factor, because live peers' ` +
  `ratios fall as TVL grows. Every row's detail view shows its own six factors.`;
$('method-watch').textContent =
  `The watchlist (${meta.watchlist_total} protocols at or above ${money(meta.floor_usd)} TVL recording no token, ` +
  `wrapped/staked/bridged products excluded) is the floor, never the ceiling: the board also ranks ` +
  `${meta.early_count} early protocols below that floor, where farming is cheaper and competition thinner. ` +
  `Filter “Early only” to hunt there; “Watchlist only” for the proven-size board.`;
$('foot-source').textContent = `Source: ${meta.source}. Snapshot as of ${meta.as_of}; values are the model's claim, not a promise.`;

// ---- detail drawer --------------------------------------------------------
function factorLine(label, note, factor, scale) {
  const pct = Math.min(100, 100 * factor / scale);
  return `<div class="line"><span>${label} <span style="color:var(--faint)">${note}</span></span>
    <span class="bar"><i style="width:${pct}%"></i></span>
    <span class="factor">× ${factor}</span></div>`;
}

function openDetail(slug) {
  const r = rows.find((x) => x.slug === slug);
  if (!r) return;
  const drawer = $('drawer');
  drawer.innerHTML = `
    <button type="button" class="close" id="drawer-close">Close ✕</button>
    <div class="kicker">Rank #${r.rank} · tier ${r.tier} · radar score ${r.score}/100</div>
    <h2>${esc(r.name)}</h2>
    <p class="sub">${esc(r.category)} · ${esc(chainLine(r))} ·
      ${r.watchlist ? 'on the official watchlist' : 'early — below the watchlist floor'} ·
      records no token in the snapshot</p>
    <div class="big-value">${money(r.implied_value_usd)}
      <small>probability-weighted implied launch value (model claim, not a promise)</small></div>
    <div class="kv">
      <div><div class="k">TVL</div><div class="v">${money(r.tvl_usd)}</div></div>
      <div><div class="k">7-day momentum</div><div class="v">${changeHtml(r.change_7d)}</div></div>
      <div><div class="k">Tracked since</div><div class="v">${esc(r.listed_at ?? 'n/a')} · ${r.age_years}y</div></div>
      <div><div class="k">Farm budget</div><div class="v">${esc(r.capital)}</div></div>
      <div><div class="k">Gas</div><div class="v">${esc(r.gas)}</div></div>
      <div><div class="k">Time</div><div class="v">${esc(r.time)} · ${esc(r.cadence)}</div></div>
    </div>
    <h3>Why this value — the six factors</h3>
    <div class="breakdown">
      ${factorLine('Category multiple', `${r.peers} live peers`, r.multiple, 1)}
      ${factorLine('Launch prior', esc(r.category), r.prior, 1)}
      ${factorLine('Momentum', '7-day TVL, damped', r.momentum, 1.4)}
      ${factorLine('Maturity', `${r.age_years}y tokenless`, r.maturity, 1.1)}
      ${factorLine('Breadth', `${r.chains.length} chain${r.chains.length === 1 ? '' : 's'}`, r.breadth, 1.2)}
      ${factorLine('Size', 'ratio thins as TVL grows', r.size, 1.6)}
    </div>
    <p class="fine">${money(r.tvl_usd)} TVL × ${r.multiple} × ${r.prior} × ${r.momentum} ×
      ${r.maturity} × ${r.breadth} × ${r.size} = ${money(r.implied_value_usd)}.</p>
    <h3>Farm plan — ${esc(r.capital)}, ${esc(r.time)}, ${esc(r.cadence)}</h3>
    <ol class="steps">${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    <p class="fine">Signals: ${esc(r.signals.join(', ') || 'none')}. Farming can lose money;
      verify ${esc(r.name)} from its official links, never from a DM, before funding a wallet.</p>`;
  drawer.hidden = false;
  $('scrim').hidden = false;
  $('drawer-close').addEventListener('click', closeDetail);
  for (const el of document.querySelectorAll('.row')) {
    el.classList.toggle('selected', el.dataset.slug === slug);
  }
}
function closeDetail() {
  $('drawer').hidden = true;
  $('scrim').hidden = true;
}
$('scrim').addEventListener('click', closeDetail);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDetail(); });

// ---- hash presets (linkable views + the three screenshots) ----------------
(function fromHash() {
  const params = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (params.get('q')) { state.q = params.get('q'); $('q').value = state.q; }
  if (params.get('category')) { state.category = params.get('category'); $('f-category').value = state.category; }
  if (params.get('chain')) { state.chain = params.get('chain'); $('f-chain').value = state.chain; }
  if (params.get('tier')) { state.tier = params.get('tier'); $('f-tier').value = state.tier; }
  if (params.get('watch')) { state.watch = true; $('f-watch').checked = true; }
  if (params.get('early')) { state.early = true; $('f-early').checked = true; }
  if (params.get('sort')) { state.sort = params.get('sort'); $('sort').value = state.sort; }
  render();
  const detail = params.get('detail');
  if (detail) openDetail(detail === 'top' ? rows[0].slug : detail);
})();

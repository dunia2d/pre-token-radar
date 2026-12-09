// The radar model. Everything is derived from the sealed snapshot at run
// time, so the same program ranks a future snapshot full of protocols that
// do not exist yet:
//
//   implied value = TVL
//                 x category multiple   (median mcap/TVL of live-token peers
//                                        in the same category, shrunk toward
//                                        the global median when peers are few)
//                 x launch prior        (how often this kind of protocol
//                                        issues its own token at all)
//                 x momentum            (7-day TVL change, damped)
//                 x maturity            (time tracked with no token recorded)
//                 x breadth             (chains the TVL is spread across)
//                 x size                (live peers' mcap/TVL falls as TVL
//                                        grows: log-log slope about -0.45 in
//                                        this snapshot, so big TVL is not
//                                        valued at a small protocol's ratio)
//
// The result is a probability-weighted implied launch value, stated on the
// dashboard next to every row with its full breakdown. Protocols that
// already record a token are separated out, never ranked: the board is only
// for launches still to come.

import { farmPlan } from './farm.ts';

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Row {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_years: number;
  score: number;
  tier: string;
  watchlist: boolean;
  early: boolean;
  signals: string[];
  multiple: number;
  peers: number;
  prior: number;
  momentum: number;
  maturity: number;
  breadth: number;
  size: number;
  capital: string;
  gas: string;
  time: string;
  cadence: string;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const round = (x: number, dp: number) => Math.round(x * 10 ** dp) / 10 ** dp;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot has no protocols/watchlist arrays');
  }
  return raw;
}

/** Records no token in the snapshot: neither a CoinGecko id nor a ticker. */
export const recordsNoToken = (p: Protocol) => p.gecko_id === null && p.symbol === null;

/**
 * A wrapped, staked or bridged product of a token that already trades is not
 * a launch still to come. Same exclusion shape the watchlist uses, applied
 * to the whole universe so the early board below the floor stays clean.
 */
const PRODUCT_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX',
]);
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

export function isProductOfLiveToken(p: Protocol): boolean {
  return (
    (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) ||
    VERSION_SUFFIX.test(p.name) ||
    PRODUCT_WORD.test(p.name) ||
    EXCHANGE_PREFIX.test(p.name)
  );
}

/**
 * Launch prior by category: the chance this kind of protocol issues its own
 * token rather than staying a service, a curator of other people's vaults,
 * or infrastructure with no token to give. Stated on the dashboard.
 */
const LAUNCH_PRIOR: Record<string, number> = {
  Dexs: 0.8, Lending: 0.75, Derivatives: 0.8, 'Prediction Market': 0.85,
  Yield: 0.62, 'Yield Aggregator': 0.66, RWA: 0.55, CDP: 0.7,
  'CDP Manager': 0.6, Restaking: 0.68, 'Collateral Markets': 0.62,
  'Risk Curators': 0.34, 'Onchain Capital Allocator': 0.4,
  'Basis Trading': 0.58, 'Liquidity Manager': 0.6, 'Leveraged Farming': 0.55,
  Farm: 0.6, 'Staking Pool': 0.5, Chain: 0.52, Payments: 0.38,
  Privacy: 0.62, Indexes: 0.55, Options: 0.7, Insurance: 0.6,
  Launchpad: 0.72, 'NFT Marketplace': 0.65, Gaming: 0.7, Social: 0.72,
  'Anchor BTC': 0.42, 'Decentralized BTC': 0.45, CeDeFi: 0.4,
};
const DEFAULT_PRIOR = 0.55;

export interface CategoryComp {
  multiple: number;
  peers: number;
}

/** Median mcap/TVL of live-token peers per category, shrunk to the global median. */
export function categoryMultiples(protocols: Protocol[]): Map<string, CategoryComp> {
  const ratios = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    // Peers must record a real token (a CoinGecko id): symbol-only rows are
    // versions of tokens that already trade, not clean comparables.
    if (p.gecko_id === null || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, 0.005, 2);
    all.push(ratio);
    const key = p.category ?? 'Other';
    ratios.set(key, [...(ratios.get(key) ?? []), ratio]);
  }
  const global = all.length ? median(all) : 0.25;
  const out = new Map<string, CategoryComp>();
  for (const [category, values] of ratios) {
    // Twelve pseudo-peers at the global median keep thin categories honest:
    // a category with one wild peer must not mint a wild multiple.
    const shrunk = (values.length * median(values) + 12 * global) / (values.length + 12);
    out.set(category, { multiple: clamp(shrunk, 0.04, 0.45), peers: values.length });
  }
  out.set('__global__', { multiple: clamp(global, 0.04, 0.45), peers: all.length });
  return out;
}

function ageYears(listedAt: string | null, asOf: string): number {
  if (listedAt === null) return 1.5;
  const ms = Date.parse(asOf) - Date.parse(listedAt);
  return Number.isFinite(ms) ? clamp(ms / (365.25 * 86_400_000), 0, 12) : 1.5;
}

function signalsFor(p: Protocol, watch: boolean, early: boolean, age: number): string[] {
  const tags: string[] = [];
  if (watch) tags.push('watchlist');
  if (early) tags.push('early');
  if (p.tvl_usd >= 500_000_000) tags.push('whale TVL');
  if ((p.change_7d ?? 0) >= 10) tags.push('surging');
  if ((p.change_7d ?? 0) <= -10) tags.push('cooling');
  if (age >= 2) tags.push('veteran');
  if (age < 0.5) tags.push('new arrival');
  if (p.chains.length >= 4) tags.push('multichain');
  return tags;
}

export interface Radar {
  rows: Row[];
  meta: Record<string, unknown>;
}

export function buildRadar(snapshot: Snapshot): Radar {
  const watch = new Set(snapshot.watchlist);
  const multiples = categoryMultiples(snapshot.protocols);
  const global = multiples.get('__global__')!;

  const live = snapshot.protocols.filter((p) => !recordsNoToken(p));
  const candidates = snapshot.protocols.filter(
    (p) => recordsNoToken(p) && !isProductOfLiveToken(p),
  );
  // The watchlist is a floor: every watchlist slug must be ranked even if a
  // future snapshot's rule and ours ever disagree.
  const seen = new Set(candidates.map((p) => p.slug));
  for (const p of snapshot.protocols) {
    if (watch.has(p.slug) && !seen.has(p.slug)) candidates.push(p);
  }

  const scored = candidates.map((p) => {
    const category = p.category ?? 'Other';
    const comp = multiples.get(category) ?? global;
    const prior = LAUNCH_PRIOR[category] ?? DEFAULT_PRIOR;
    const momentum = 1 + clamp(p.change_7d ?? 0, -40, 40) * 0.008;
    const age = ageYears(p.listed_at, snapshot.as_of);
    const maturity = 0.82 + 0.18 * (1 - Math.exp(-age / 2));
    const breadth = 1 + Math.min(Math.max(p.chains.length - 1, 0), 8) * 0.015;
    const size = clamp((p.tvl_usd / 100_000_000) ** -0.45, 0.25, 1.5);
    const implied = Math.max(
      1_000,
      Math.round(p.tvl_usd * comp.multiple * prior * momentum * maturity * breadth * size),
    );
    return { p, category, comp, prior, momentum, age, maturity, breadth, size, implied };
  });

  scored.sort(
    (a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1),
  );

  const logMin = Math.log10(Math.max(1, scored[scored.length - 1]?.implied ?? 1));
  const logMax = Math.log10(Math.max(10, scored[0]?.implied ?? 10));
  let previous = Number.POSITIVE_INFINITY;

  const rows: Row[] = scored.map((s, i) => {
    // Rounding must never let a lower rank claim a higher value.
    const implied = Math.min(s.implied, previous);
    previous = implied;
    const valuePart = logMax > logMin ? (Math.log10(implied) - logMin) / (logMax - logMin) : 0.5;
    const score = Math.round(
      100 *
        clamp(
          0.55 * valuePart +
            0.15 * s.prior +
            0.12 * clamp(0.5 + (s.p.change_7d ?? 0) / 60, 0, 1) +
            0.1 * clamp(s.age / 3, 0, 1) +
            0.08 * clamp(s.p.chains.length / 6, 0, 1),
          0,
          1,
        ),
    );
    const plan = farmPlan(s.p);
    const early = !watch.has(s.p.slug);
    return {
      slug: s.p.slug,
      name: s.p.name,
      rank: i + 1,
      implied_value_usd: implied,
      farm_steps: plan.steps,
      category: s.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d === null ? null : round(s.p.change_7d, 2),
      listed_at: s.p.listed_at,
      age_years: round(s.age, 2),
      score,
      tier: score >= 72 ? 'S' : score >= 58 ? 'A' : score >= 44 ? 'B' : 'C',
      watchlist: watch.has(s.p.slug),
      early,
      signals: signalsFor(s.p, watch.has(s.p.slug), early, s.age),
      multiple: round(s.comp.multiple, 3),
      peers: s.comp.peers,
      prior: s.prior,
      momentum: round(s.momentum, 3),
      maturity: round(s.maturity, 3),
      breadth: round(s.breadth, 3),
      size: round(s.size, 3),
      capital: plan.capital,
      gas: plan.gas,
      time: plan.time,
      cadence: plan.cadence,
    };
  });

  const byCategory = new Map<string, { category: string; count: number; implied: number; multiple: number; peers: number }>();
  for (const r of rows) {
    const entry = byCategory.get(r.category) ?? {
      category: r.category, count: 0, implied: 0, multiple: r.multiple, peers: r.peers,
    };
    entry.count += 1;
    entry.implied += r.implied_value_usd;
    byCategory.set(r.category, entry);
  }
  const byChain = new Map<string, number>();
  for (const r of rows) for (const c of r.chains) byChain.set(c, (byChain.get(c) ?? 0) + 1);

  return {
    rows,
    meta: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      floor_usd: snapshot.floor_usd,
      scanned: snapshot.protocols.length,
      live_count: live.length,
      ranked: rows.length,
      watchlist_total: snapshot.watchlist.length,
      watchlist_covered: rows.filter((r) => r.watchlist).length,
      early_count: rows.filter((r) => r.early).length,
      total_implied_usd: rows.reduce((sum, r) => sum + r.implied_value_usd, 0),
      total_tvl_usd: rows.reduce((sum, r) => sum + r.tvl_usd, 0),
      global_multiple: round(global.multiple, 3),
      global_peers: global.peers,
      categories: [...byCategory.values()].sort((a, b) => b.implied - a.implied),
      chains: [...byChain.entries()]
        .map(([chain, count]) => ({ chain, count }))
        .sort((a, b) => b.count - a.count || (a.chain < b.chain ? -1 : 1)),
      live_examples: [...live]
        .filter((p) => p.mcap_usd !== null)
        .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
        .slice(0, 8)
        .map((p) => ({ name: p.name, symbol: p.symbol, mcap_usd: p.mcap_usd })),
    },
  };
}

/** The gate's board rules, checked before anything is written. */
export function boardIssue(rows: Row[], snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board holds ${rows.length} rows, needs 100-4000`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let previous = Number.POSITIVE_INFINITY;
  for (const [i, r] of rows.entries()) {
    if (!slugs.has(r.slug)) return `row ${i + 1} slug ${r.slug} is not in the snapshot`;
    if (seen.has(r.slug)) return `slug ${r.slug} appears twice`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `row ${i + 1} carries rank ${r.rank}`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} value is not a positive whole number`;
    if (r.implied_value_usd > previous) return `value rises at rank ${r.rank}`;
    previous = r.implied_value_usd;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const step of r.farm_steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `${r.slug} farm step is ${len} characters`;
    }
  }
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `watchlist slug ${slug} is not covered`;
  }
  if (new Set(rows.map((r) => r.implied_value_usd)).size < 2) return 'every implied value is the same';
  return null;
}

/** data.js: the dashboard's only data source, written beside the page. */
export function dataScript(radar: Radar): string {
  return `window.RADAR = ${JSON.stringify({ meta: radar.meta, rows: radar.rows })};\n`;
}

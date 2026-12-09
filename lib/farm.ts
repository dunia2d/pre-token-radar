// Farm-plan generator: concrete, category-aware steps with a capital tier,
// a gas budget and a weekly time budget. Every step is derived from the
// protocol's own snapshot fields (name, category, chains, TVL), so a future
// snapshot produces plans for protocols that do not exist yet.

export interface FarmSubject {
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
}

export interface FarmPlan {
  steps: string[];
  capital: string;
  gas: string;
  time: string;
  cadence: string;
}

/** The core on-chain action that earns standing, per DefiLlama category. */
const CORE_ACTION: Record<string, string> = {
  Dexs: 'swap and add liquidity to two or three core pools; keep one LP position open instead of only swapping through',
  Lending: 'supply a blue-chip asset, borrow a small amount against it, and repay on schedule so both sides of the market see you',
  Derivatives: 'open small, fully-collateralised positions and close them cleanly; volume with no liquidation is the signal that counts',
  'Prediction Market': 'trade several unrelated markets in small size and hold at least one position to resolution',
  Yield: 'deposit into a flagship vault, let it compound for a full epoch, then withdraw and re-deposit once',
  'Yield Aggregator': 'route deposits through two different strategies so the aggregator sees breadth, not one parked balance',
  RWA: 'complete any identity check early, then hold a tokenised-asset position through at least one distribution date',
  CDP: 'mint a modest amount of the stablecoin against over-collateral and keep the health factor comfortably above liquidation',
  'CDP Manager': 'automate one position (leverage or protection) and let the automation actually trigger at least once',
  Restaking: 'restake through the native route, delegate to an operator, and stay delegated across an epoch boundary',
  'Collateral Markets': 'post collateral, delegate it to a network or operator, and keep it slashable for a full epoch',
  'Risk Curators': 'deposit into a vault this curator manages on a lending market; the curator, not the market, is the relationship',
  'Onchain Capital Allocator': 'deposit into the allocator vault and hold through a rebalance so your balance is present when allocations move',
  'Basis Trading': 'hold the delta-neutral position through a funding cycle rather than entering and exiting the same day',
  'Liquidity Manager': 'place one managed liquidity position and leave it in range for at least two weeks',
  'Leveraged Farming': 'run one leveraged farm at conservative leverage and unwind it manually once, end to end',
  Farm: 'stake in a non-stable pool and compound rewards weekly instead of claiming daily',
  'Staking Pool': 'stake natively, claim rewards once, and re-stake them so the history shows compounding',
  Chain: 'bridge in, use three native apps, and keep a small balance active on the chain every week',
  Payments: 'make several real payments of different sizes to different counterparties over multiple weeks',
  Privacy: 'use the shielded route for a small amount and keep the note or key material backed up offline',
  Indexes: 'hold the index token through a rebalance and add once after it, not only before',
  'Cross Chain Bridge': 'bridge small amounts in both directions on different weeks, keeping every receipt',
  Options: 'buy one small option and let it expire or settle; writers and buyers both leave a record',
  Insurance: 'buy a small cover policy or underwrite a pool for one full policy period',
  Launchpad: 'register, complete the profile or KYC the pad requires, and join one sale at the minimum tier',
  'NFT Marketplace': 'list, bid and complete one small sale so all three sides of the marketplace know the wallet',
  Gaming: 'play the core loop weekly and hold the in-game asset the economy is built around',
  Social: 'post, follow and transact inside the app weekly; social graphs are the farmable asset here',
};

const DEFAULT_ACTION =
  'use the flagship product with real size, repeat weekly, and keep the position open across an epoch boundary';

/** Chains where a transaction is cheap enough for a weekly cadence on a small budget. */
const CHEAP_CHAINS = new Set([
  'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Solana', 'BSC', 'Binance', 'Avalanche',
  'Mantle', 'Linea', 'Scroll', 'zkSync Era', 'Starknet', 'Sui', 'Aptos', 'Tron',
  'Hyperliquid L1', 'Monad', 'Berachain', 'Plasma', 'Unichain', 'Ink', 'Pharos',
]);

export function capitalTier(tvlUsd: number): string {
  if (tvlUsd >= 500_000_000) return '$1,000-$5,000';
  if (tvlUsd >= 150_000_000) return '$500-$2,000';
  if (tvlUsd >= 50_000_000) return '$100-$500';
  return '$25-$100';
}

export function farmPlan(p: FarmSubject): FarmPlan {
  const chain = p.chains[0] ?? 'its home chain';
  const second = p.chains.find((c) => c !== chain);
  const capital = capitalTier(p.tvl_usd);
  const cheap = CHEAP_CHAINS.has(chain);
  const gas = cheap ? 'under $2/week in gas' : 'budget $5-$15/week for gas';
  const action = CORE_ACTION[p.category ?? ''] ?? DEFAULT_ACTION;
  const where = second ? `${chain} first, then repeat once on ${second}` : chain;

  const steps = [
    `Verify before you fund: open ${p.name} only from its DefiLlama listing or official docs, bookmark the app, and ignore token or airdrop links sent by DM (10 minutes, $0).`,
    `Set up a fresh wallet on ${where}; fund it with ${capital} of risk capital you can afford to lose, plus ${gas}. Never farm from the wallet that holds your savings.`,
    `Do the core action: ${action}. Split the capital into two or three tranches instead of one deposit, so the history shows a user, not a snapshot.`,
    `Repeat weekly for 6-8 weeks: vary the size and the day, top up once, and withdraw a small amount once to prove the exit works. Budget about 20 minutes a week.`,
    `Be visible off-chain too: join the official Discord or forum, claim any points or roles dashboard, link the same wallet, and test new features when they ship (15 minutes a week).`,
    `Manage the risk: cap this protocol at 5% of your farming capital, set a calendar review in 30 days, and exit early if TVL falls more than 25% in a week or audits go stale.`,
  ];
  return { steps, capital, gas, time: '~35 min/week', cadence: '6-8 weeks' };
}

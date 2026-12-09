# pre-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dunia2d/pre-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dunia2d/pre-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that answers one question: which protocol is worth
farming *before* its token exists? It reads the sealed DefiLlama snapshot
(758 protocols), sets aside the 416 that already record a token or a version
of one, and ranks the 198 pre-token protocols that remain — all 40 on the
official watchlist plus 158 early ones below the $50M floor — by a stated,
probability-weighted implied launch value. Every protocol gets a detail view
with its six-factor breakdown and a concrete six-step farm plan with capital,
gas and time budgets.

## The model

```
implied value = TVL
  × category multiple   median market-cap/TVL of live-token peers in the
                        same category (global median 0.214× over 128 peers;
                        thin categories shrunk toward it, capped at 0.45×)
  × launch prior        how often this kind of protocol issues its own token
                        (a DEX 0.80, a risk curator 0.34, payments 0.38, …)
  × momentum            7-day TVL change, damped to ±32%
  × maturity            time tracked with no token recorded
  × breadth             chains the TVL is spread across
  × size                live peers' mcap/TVL thins as TVL grows
                        (log-log slope ≈ −0.45 in the snapshot)
```

Everything is derived from the snapshot at run time — no hardcoded list of
names — so the same program ranks a future snapshot full of protocols that
do not exist yet. Wrapped, staked and bridged products of tokens that
already trade are excluded from the board; the watchlist is treated as a
floor, never a ceiling.

On the sealed snapshot the board totals $1.63B of implied value; #1 is
Steakhouse Financial at $82.7M (TVL $2.75B, discounted hard for being a
curator of other people's vaults). "Records no token" means the DefiLlama
record carries no CoinGecko id or ticker — not proof that no token exists —
and implied value is the model's claim, never a promise. Farming can lose
money; verify every protocol from its official links before funding a wallet.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input snapshot.json
# then open out/dashboard/index.html in a browser (no network needed)
```

Node 22.18 or later, standard library only. The program writes
`out/board.json` (198 ranked rows, watchlist covered), `out/data.js`,
`out/dashboard/`, `out/screenshots/` and `out/dossier.json`. It is
deterministic: the same snapshot produces the same bytes on every run.
Views are linkable: `#detail=<slug>`, `#chain=Solana&watch=1`,
`#category=Dexs`, `#early=1`, `#sort=score`.

## Layout

- `main.ts` — entrypoint: snapshot in, board + dashboard + dossier out
- `lib/model.ts` — classification, category multiples, the value model, gate checks
- `lib/farm.ts` — category-aware farm plans with capital/gas/time tiers
- `dashboard/` — the static page (search, filters, sort, detail drawer,
  category chart, TVL-vs-value scatter); renders offline from `data.js`
- `screenshots/` — the board, a protocol detail view, a filtered view
- `vendor/makefun-board.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

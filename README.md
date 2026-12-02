# DeadBolt

**Non-custodial recovery, inheritance and panic vaults on Solana, with private USD/GBP valuations powered by CoinGecko.**

DeadBolt lets you lock SOL and SPL tokens in your own on-chain vault with a dead-man's-switch timer. If your wallet is compromised, you or your safe wallet can sweep everything out with one transaction. If you stop checking in (90 days by default), your chosen beneficiary can claim the vault. Vault balances, fees and payouts are shown in live **USD or GBP**, calculated privately in your browser.

> Submission for **Long Tail: Consumer Apps with CoinGecko Data**. The hackathon additions are listed under [What was built from 1 Dec 2026](#what-was-built-from-1-dec-2026-onwards).

| | |
|---|---|
| **Network** | Solana **devnet** (Mainnet launch pending audit) |
| **Program ID** | [`ARNGGV2hi9ndYSm95cGqTcq1audRoNsgt1sstoCZuKpq`](https://solscan.io/account/ARNGGV2hi9ndYSm95cGqTcq1audRoNsgt1sstoCZuKpq?cluster=devnet) |
| **Stack** | Vite + React 19 + TypeScript, Tailwind, Solana Wallet Adapter, Anchor 0.31, Supabase Edge Functions |
| **Price data** | [CoinGecko](https://www.coingecko.com) API (Analyst tier via server proxy, public API fallback) |

---

## Screenshots

### Create Vault

| | |
|---|---|
| **1. Configure your vault & live CoinGecko fee receipt**<br>![Create Vault form with backup wallet, safe cold wallet and live GBP fee receipt](./docs/screenshots/01-create-vault-fee-receipt.png) | **2. Check-in timeout, Fortress preview & initial deposit**<br>![Check-in timeout presets, Fortress Multi-Shard Protection (coming soon) and 5 SOL deposit with GBP value](./docs/screenshots/02-checkin-fortress-deposit.png) |
| **3. Fee receipt in detail (5 SOL deposit)**<br>![Fee receipt showing deposit, 0.15 SOL/yr protocol fee, 0.5% rescue fee and total in SOL and GBP](./docs/screenshots/03-fee-receipt-detail.png) | **4. 1 / 3 / 5-Year Staking Break-Even Estimator**<br>![5-year JitoSOL staking estimator with 2.31 SOL break-even deposit](./docs/screenshots/04-staking-estimator.png) |

### My Vaults & Panic Dashboard

**5. Vault card with live GBP balance, 30-day SOL sparkline & one-click Kill Switch**

![My Vaults card: 84-day recovery countdown, 3.0009 SOL ≈ £166.28 balance, 30-day SOL sparkline, subscription status and Trigger Kill Switch button](./docs/screenshots/05-my-vaults-sparkline.png)

### Beneficiary Valuation & Tax Receipt

| | |
|---|---|
| **6. Receipt modal after an expired-vault claim**<br>![Beneficiary Valuation & Tax Receipt modal with UTC timestamp, vault, destination, transaction signature, swept/fee/received amounts and USD/GBP totals](./docs/screenshots/06-valuation-tax-receipt-modal.png) | **7. Clean white-page print preview**<br>![Browser print preview of the standalone white-background receipt](./docs/screenshots/07-receipt-print-preview.png) |

**8. Saved as a 1-page PDF**

![Receipt saved as a single-page PDF with CoinGecko historical price, totals, disclaimer and Solscan link](./docs/screenshots/08-receipt-pdf-one-page.png)

---

## Overview & Quick Setup (about 2 minutes)

**Requirements:** Node.js 20.19+ (or 22.12+), and a Solana wallet (Phantom, Solflare or Backpack) set to **Devnet**.

```bash
git clone https://github.com/jrdbacosta/DeadBolt deadbolt
cd deadbolt
cp .env.example .env        # every value is optional
npm install
npm run dev                 # http://localhost:5173
```

That's it. With an empty `.env` the app runs **keyless**:

- **Solana:** uses the public devnet RPC (`https://api.devnet.solana.com`).
- **Prices:** the browser calls CoinGecko's public API (`https://api.coingecko.com/api/v3`) directly. No key is needed, but heavy use may hit public rate limits.

### Optional: use the CoinGecko Analyst API (`pro-api.coingecko.com`)

The Analyst key is **never** shipped to the browser. It lives only in a Supabase Edge Function (`supabase/functions/coingecko`):

1. Create a Supabase project and deploy the `coingecko` function from `supabase/functions/coingecko/index.ts`.
2. Add `COINGECKO_API_KEY` as a secret on that project (Dashboard → Edge Functions → Secrets).
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`, then restart `npm run dev`.

The browser now asks the function for prices. The function calls `https://pro-api.coingecko.com/api/v3` with the `x-cg-pro-api-key` header. If the key is missing or Pro returns an error, it falls back to the public API, and if the function itself is unreachable, the browser falls back to the public API directly.

### Trying it out on devnet

1. Connect your wallet (top right). Use the in-app **faucet** button if you need devnet SOL.
2. **Create Vault:** enter a deposit. Live USD/GBP values appear under the deposit, the 0.15 SOL/yr fee and the 0.5% rescue fee. Try the 1/3/5-year estimator.
3. **My Vaults:** see your vault in fiat, with a 30-day SOL sparkline and a combined SOL + SPL token **Total Protected** value.
4. **Kill Switch:** deposit some SOL and devnet USDC into a test vault, then trigger it. SOL and USDC move in one signature, and the Beneficiary Valuation & Tax Receipt opens on confirmation. Close it, then reopen it with **View Valuation & Tax Receipt** on the swept vault card.
5. To test a beneficiary claim, create a vault with the **1 Min (Test)** timer (devnet only), wait a minute, then claim it from the backup wallet.

### Environment variables

| Variable | Where it's read | Purpose | Default if empty |
|---|---|---|---|
| `VITE_SOLANA_NETWORK` | Browser | Cluster for explorer links and test-only UI | `devnet` |
| `VITE_SOLANA_RPC_URL` | Browser | Solana RPC endpoint | `https://api.devnet.solana.com` |
| `VITE_SUPABASE_URL` | Browser | Supabase project URL (public) | Backend features off |
| `VITE_SUPABASE_ANON_KEY` | Browser | Supabase anon key (public, RLS-protected) | Backend features off |
| `COINGECKO_API_KEY` | **Server only** (Edge Function secret) | CoinGecko Analyst key | Public CoinGecko API |

Vite only exposes variables prefixed with `VITE_` to the browser. `COINGECKO_API_KEY` has no prefix, so it can't end up in the bundle even if it's placed in `.env` by mistake. `.env` and `.env.local` are git-ignored; only `.env.example` is committed.

---

## What was built from 1 Dec 2026 onwards

Everything below was built for this hackathon. It's frontend and server-proxy work only: the Anchor program wasn't changed for these features, and no on-chain staking exists.

### 1. CoinGecko Consumer Valuation suite
- Live **USD and GBP** values for SOL, USDC, USDT, cbBTC, wETH and JitoSOL, with 24h change and CoinGecko's own price timestamp.
- **Create Vault:** fiat equivalents under the deposit, the 0.15 SOL/yr subscription, the 0.5% emergency/recovery fee and the total due.
- **My Vaults:** each vault balance in fiat, plus a combined **Total Protected** figure per vault card that adds the live CoinGecko value of the vault's SOL **and** every priced SPL token inside it (e.g. SOL + USDC), shown in the active currency with the other in brackets.
- **Deposit Token:** the deposit dialog shows a live USD/GBP preview under the amount as you type (e.g. 50 USDC ≈ £39.20), from the same price feed.
- **Private by design:** valuations are calculated in the browser for the connected wallet only. Wallet addresses and balances are never sent to the price service or stored in any database; the proxy only receives public coin IDs.
- Prices are cached for 60 seconds on the client and on the server, and refresh only while the tab is visible.

### 2. GBP / USD toggle with locale auto-detection
- A toggle in the header switches every fiat figure on the site.
- The first visit picks **GBP** for UK browser locales (`en-GB`) or the `Europe/London` timezone, and **USD** otherwise. The user's choice is saved on their own device.

### 3. V2 Staking Preview: 1 / 3 / 5-Year Break-Even Estimator (Coming Soon)
- A simulation card in Create Vault projecting the vault's value after 1, 3 or 5 years at a fixed **6.5% JitoSOL APY** (compounded yearly) minus the annual renewal fees, next to the same vault unstaked.
- Highlights the **break-even deposit** where staking yield covers the subscription (0.15 SOL ÷ 6.5% ≈ **2.31 SOL**).
- Shows the live JitoSOL/SOL rate from CoinGecko. It holds the SOL price constant and is clearly labelled as a preview: vault funds are **not** staked today.

### 4. 30-Day Market Sparklines
- Each vault card shows a small SOL price sparkline for the last 30 days, with the % change, from CoinGecko's `market_chart` endpoint (USD series, down-sampled to ~60 points, cached for 30 minutes).

### 5. Atomic Multi-Asset Kill Switch (SOL + all SPL tokens, one signature)
- When the user triggers the **Emergency Kill Switch** or a beneficiary runs **Claim Expired Vault**, the app finds every SPL token in the vault with a balance (USDC, USDT, etc.). It appends a `sweep_tokens` instruction for each one to the **same transaction**, straight after the SOL sweep.
- The user signs **once** in Phantom or Solflare. SOL and every token move to the Safe or Backup wallet together, or nothing moves at all, so no token gets left behind by accident.
- Missing token accounts for the destination and treasury are created inside the same transaction.
- **Emergency safety first:** the whole transaction is simulated before the wallet is asked to sign. If any token would make it fail, or there are too many different tokens to fit in Solana's 1,232-byte transaction limit, the SOL is rescued on its own first. The user is told what's left, and the existing **Sweep** button on the vault card moves the remaining tokens.
- Frontend only: no change to the Anchor program. It works because `sweep_tokens` is allowed as soon as the vault is marked swept, which happens earlier in the same transaction.

### 6. Timestamped Beneficiary Valuation & Tax Receipt
- Opens automatically after an **Emergency Kill Switch** or an **expired-vault claim** confirms.
- **Multi-asset:** lists every asset swept (SOL and each SPL token), with the amount swept, the 0.5% fee, the net amount received, and its **USD and GBP value**, plus a combined total. Amounts are read from the confirmed transaction, or clearly marked as estimated if the lookup fails.
- Shows the transaction signature, the **UTC timestamp**, and the CoinGecko **spot price** for each asset, fetched fresh at execution. Tokens CoinGecko can't price are listed as "unpriced" and left out of the total.
- **Reopen any time:** every swept vault card in My Vaults has a **View Valuation & Tax Receipt** button. It rebuilds the receipt from the vault's transaction history on Solana, so it also works for a beneficiary on another device. Tokens swept later with the fallback **Sweep** button are included, each linked to its own transaction.
  - On the browser that ran the sweep, the receipt reuses the exact spot prices captured at execution (saved only in that browser).
  - Anywhere else, it uses CoinGecko's historical price closest to the transaction's block time, and the receipt says so.
- Links to the transaction on Solscan and to CoinGecko's historical SOL prices for probate and tax records.
- **Copy to clipboard** or **Print / Save as PDF**. Only the receipt prints, on white paper and on a single page, with no blank trailing pages.
- Labelled as an informational record, not tax advice. On devnet it notes that test tokens have no monetary value. Not stored by DeadBolt.

### 7. Security hardening for submission
- CoinGecko Analyst key moved behind a server proxy (never in the bundle or the repo).
- Solana RPC URL moved out of source code into `.env`; `.env` files git-ignored; `.env.example` added.

---

## How the CoinGecko API is used

All requests go through `supabase/functions/coingecko` (the server proxy) with base URL **`https://pro-api.coingecko.com/api/v3`** and the `x-cg-pro-api-key` header. Client code is in `src/lib/coingecko.ts`.

| Endpoint | Used for | Caching |
|---|---|---|
| `GET /simple/price?ids=solana,usd-coin,tether,coinbase-wrapped-btc,wrapped-ethereum,jito-staked-sol&vs_currencies=usd,gbp&include_24hr_change=true&include_last_updated_at=true` | Live USD/GBP vault valuations, fee equivalents, estimator inputs (SOL + JitoSOL) | 60 s (client + server) |
| `GET /coins/{id}/market_chart?vs_currency=usd&days=30` | 30-day sparklines and % change on vault cards | 30 min (client + server) |
| `GET /simple/price` (cache bypassed) | **Spot execution prices** for every asset on the Beneficiary Valuation & Tax Receipt, fetched the moment a sweep confirms | 10 s max server-side |
| `GET /coins/{id}/market_chart/range?vs_currency=usd\|gbp&from=…&to=…` | **Historical price** nearest the sweep's block time, used when a receipt is reopened on a device that didn't capture the spot price | 24 h server-side (historical prices don't change) |

- **Allow-list:** the proxy accepts only the six coin IDs above. Any other ID is rejected.
- **Resilience:** if CoinGecko is briefly unreachable, the proxy serves its last good response instead of failing.
- **Attribution:** "Price data provided by CoinGecko" links to [coingecko.com](https://www.coingecko.com) on Create Vault, My Vaults and every receipt.

---

## How Solana is used

DeadBolt's core is an Anchor program (`contracts/programs/workspace/src/lib.rs`) deployed on devnet.

- **Zero pooled risk:** each vault is its own PDA (seeds `["vault", owner, vault_id]`). Funds are never pooled with other users', so one vault can't be drained through another. SPL tokens sit in associated token accounts owned by that vault PDA.
- **Non-custodial:** the program has **no admin withdrawal instruction**. The admin can only change fees, and those are capped on-chain: the rescue fee at 5% and the annual fee at 1 SOL.
- **Fixed destinations:** the backup (beneficiary) wallet and the safe (panic) wallet are set when the vault is created, and no instruction can change them. Sweeps can only send funds to those two wallets, so a stolen owner key can't redirect a rescue.
- **Emergency Kill Switch:** the owner **or** the safe wallet can sweep the whole vault (SOL and its SPL tokens) to the safe wallet in a **single transaction**, which Solana usually confirms in about a second.
- **90-day inactivity recovery:** the owner checks in for free (gas only). If `last_check_in + timeout` passes, the beneficiary can claim the vault, and funds always go to the backup wallet. The timer defaults to 90 days and can be set from 1 day to 10 years.
- **Safety guarantee:** an unpaid annual renewal never blocks the kill switch, a beneficiary claim or an owner withdrawal.
- **Pricing on-chain:** 0.15 SOL/yr, with the rate locked per vault at creation, plus a 0.5% fee charged only when a rescue or claim actually runs. Deposits, check-ins, timer changes and withdrawals carry no DeadBolt fee.

---

## Repository layout

```
src/
  lib/coingecko.ts              CoinGecko client (proxy first, public API fallback, caching)
  lib/atomicSweep.ts            Kill switch / claim with all SPL token sweeps bundled in one transaction
  lib/valuationReceipt.ts       Multi-asset receipt builder (parses sweep txs, spot or historical prices, rebuild from chain)
  hooks/useFiat.tsx             Currency state, locale detection, live prices
  hooks/useCoinChart.ts         30-day chart data
  components/CurrencyToggle.tsx, FiatValue.tsx, Sparkline.tsx, PriceTrend.tsx,
             StakingEstimator.tsx, ValuationReceiptDialog.tsx, CoinGeckoAttribution.tsx
  lib/deadbolt.ts               Anchor SDK for the DeadBolt program
supabase/functions/coingecko/   Server proxy that holds the CoinGecko Analyst key
contracts/                      Anchor program + tests
```

---

## Disclaimer

DeadBolt is running on **devnet** and hasn't been audited yet. Fiat values, estimator projections and receipts are informational only and are **not** financial, tax or legal advice. Price data provided by [CoinGecko](https://www.coingecko.com).

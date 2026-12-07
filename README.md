# TokenPulse — Instant Solana Token Safety & Exit-Liquidity Consumer Card

> Built for the **Long Tail: CoinGecko API × Superteam Solana Hackathon** (*Consumer Apps* Track).

**TokenPulse** gives everyday Solana users a 2-second plain-English **"Check Before You Buy"** safety and exit-liquidity card for any of CoinGecko's 51M+ Solana tokens.

---

## Key Features
1. **Live Solana Mainnet Security Inspection (`/api/check/:mint`)**
   - Reads the SPL mint account directly via `@solana/web3.js` (`getParsedAccountInfo`) to verify whether **Mint Authority** and **Freeze Authority** are revoked.
   - Computes live **Top-10 Holder Concentration** via `getTokenLargestAccounts` against total supply.
2. **CoinGecko Onchain Liquidity, Orderflow & Exit Reality**
   - Combines **Trending Solana Pools** discovery (`/networks/solana/trending_pools`), ticker/pool search (`/search/pools`), token reserves & 24h volume (`/networks/solana/tokens/{mint}`), and pool-level 24h buy/sell transaction counts (`/networks/solana/tokens/{mint}/pools`).
   - Estimates real exit slippage (`bps`) for `$500` and `$5,000` sells on the deepest active pool.
3. **Consumer-First UX**
   - Plain-English **0–100 Safety & Liquidity Score** (`SAFE / LIQUID`, `CAUTION`, `HIGH RISK`), 1-click **Copy Verdict Summary**, **Phantom/Solflare Wallet Connect**, and direct **Jupiter Swap** launch link.

---

## How CoinGecko API Is Used
- `GET /onchain/networks/solana/trending_pools` — Live trending Solana token discovery feed.
- `GET /onchain/search/pools?query=...&network=solana` — Consumer ticker/name search.
- `GET /onchain/networks/solana/tokens/{mint}` — Live price, FDV, total reserve USD, and 24h volume.
- `GET /onchain/networks/solana/tokens/{mint}/pools` — Active DEX pools, 24h buy/sell orderflow, and liquidity depth.

*Data provided by [CoinGecko API](https://www.coingecko.com/en/api).*

---

## How Solana Is Used
- Live mainnet SPL Mint & Freeze Authority checks (`getParsedAccountInfo`).
- Live Top-10 Holder share computation (`getTokenLargestAccounts`).
- Browser Phantom/Solflare wallet connection + Jupiter Swap deep-link.

---

## Quick Start
```bash
git clone https://github.com/shenfu1991/tokenpulse-solana.git
cd tokenpulse-solana
cp .env.example .env
npm install
npm test
npm start
```
Open `http://localhost:3410`.

---

## Live Screenshots

### 1. Instant Solana Safety & Exit-Liquidity Card (Jupiter — Score 100 / SAFE)
![JUP Safety Card](screenshots/jup-safe.png)

### 2. One-Click Trending Solana Token Scan (Quantum Inu — Live CoinGecko Onchain Feed)
![Trending Token Scan](screenshots/trending-scan.png)

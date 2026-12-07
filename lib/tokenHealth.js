// Solana Mainnet On-Chain Token Security + CoinGecko Market Health Scoring Engine
const { Connection, PublicKey } = require('@solana/web3.js');
const { getTokenAndPools } = require('./coingecko');

const RPC_URL = process.env.SOLANA_RPC_URL || 'https://solana-rpc.publicnode.com';

function computeSafetyScore({ mintRevoked, freezeRevoked, top10Pct, totalReserveUsd, volume24hUsd, buys24h, sells24h }) {
  let score = 100;
  const flags = [];

  if (!mintRevoked) {
    score -= 28;
    flags.push({ level: 'danger', title: 'Mint Authority Active', detail: 'Creator can mint unlimited new tokens.' });
  } else {
    flags.push({ level: 'ok', title: 'Mint Authority Revoked', detail: 'Fixed supply — no new tokens can be minted.' });
  }

  if (!freezeRevoked) {
    score -= 22;
    flags.push({ level: 'danger', title: 'Freeze Authority Active', detail: 'Creator can freeze holder token accounts.' });
  } else {
    flags.push({ level: 'ok', title: 'Freeze Authority Revoked', detail: 'No wallet freeze backdoor.' });
  }

  if (top10Pct !== null) {
    if (top10Pct > 65) {
      score -= 20;
      flags.push({ level: 'danger', title: `High Whale Concentration (${top10Pct}%)`, detail: 'Top 10 accounts hold over 65% of supply.' });
    } else if (top10Pct > 40) {
      score -= 8;
      flags.push({ level: 'warn', title: `Moderate Concentration (${top10Pct}%)`, detail: 'Top 10 accounts hold 40–65% of supply (includes DEX pools).' });
    } else {
      flags.push({ level: 'ok', title: `Distributed Supply (${top10Pct}%)`, detail: 'Top 10 accounts hold under 40% of supply.' });
    }
  }

  if (totalReserveUsd < 25_000) {
    score -= 22;
    flags.push({ level: 'danger', title: 'Thin Liquidity (< $25k)', detail: 'High rug/slippage risk on exits.' });
  } else if (totalReserveUsd < 150_000) {
    score -= 10;
    flags.push({ level: 'warn', title: 'Moderate Liquidity ($25k–$150k)', detail: 'Use limit orders or small clips.' });
  } else {
    flags.push({ level: 'ok', title: `Deep Liquidity ($${Math.round(totalReserveUsd).toLocaleString()})`, detail: 'Healthy on-chain exit depth across Solana DEXes.' });
  }

  const totalTx = buys24h + sells24h;
  const buyRatioPct = totalTx > 0 ? Math.round((buys24h / totalTx) * 1000) / 10 : 50;
  if (totalTx < 20 || volume24hUsd < 5000) {
    score -= 8;
    flags.push({ level: 'warn', title: 'Low 24h Trading Activity', detail: 'Few active buyers/sellers in the past 24 hours.' });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = score >= 80 ? 'SAFE / LIQUID' : score >= 55 ? 'CAUTION' : 'HIGH RISK';
  return { score, verdict, buyRatioPct, flags };
}

async function inspectOnchainMint(mintAddress) {
  const pubkey = new PublicKey(mintAddress);
  const conn = new Connection(RPC_URL, 'confirmed');
  const [accInfo, largest] = await Promise.all([
    conn.getParsedAccountInfo(pubkey, 'confirmed'),
    conn.getTokenLargestAccounts(pubkey, 'confirmed').catch(() => null),
  ]);

  const parsed = accInfo?.value?.data?.parsed?.info || {};
  const mintAuthority = parsed.mintAuthority ?? null;
  const freezeAuthority = parsed.freezeAuthority ?? null;
  const supply = Number(parsed.supply || 0);
  const decimals = Number(parsed.decimals || 0);
  const uiSupply = decimals > 0 ? supply / 10 ** decimals : supply;

  let top10Pct = null;
  let topHolders = [];
  if (largest?.value?.length && uiSupply > 0) {
    topHolders = largest.value.slice(0, 10).map((h) => {
      const amt = Number(h.uiAmount || 0);
      const pct = Math.round((amt / uiSupply) * 10_000) / 100;
      return { address: h.address.toString(), amount: amt, pct };
    });
    const sumPct = topHolders.reduce((a, b) => a + b.pct, 0);
    top10Pct = Math.min(100, Math.round(sumPct * 10) / 10);
  }

  return {
    mintRevoked: mintAuthority === null,
    freezeRevoked: freezeAuthority === null,
    mintAuthority,
    freezeAuthority,
    decimals,
    uiSupply,
    top10Pct,
    topHolders: topHolders.slice(0, 5),
  };
}

async function checkTokenHealth(mintAddress) {
  try {
    new PublicKey(mintAddress);
  } catch (_) {
    throw new Error('Invalid Solana token mint address.');
  }

  const [marketData, onchain] = await Promise.all([
    getTokenAndPools(mintAddress),
    inspectOnchainMint(mintAddress),
  ]);

  const buys24h = marketData.pools.reduce((a, p) => a + p.buys24h, 0);
  const sells24h = marketData.pools.reduce((a, p) => a + p.sells24h, 0);
  const totalReserveUsd = marketData.token.totalReserveUsd || marketData.pools.reduce((a, p) => a + p.reserveUsd, 0);
  const volume24hUsd = marketData.token.volume24hUsd || marketData.pools.reduce((a, p) => a + p.volume24hUsd, 0);

  // Estimate exit slippage for a $500 and $5,000 sell on the deepest pool
  const topPoolReserve = marketData.pools[0]?.reserveUsd || totalReserveUsd;
  const exitImpact500Bps = topPoolReserve > 0 ? Math.round((500 / (topPoolReserve * 0.5 + 500)) * 10_000 * 10) / 10 : null;
  const exitImpact5kBps = topPoolReserve > 0 ? Math.round((5000 / (topPoolReserve * 0.5 + 5000)) * 10_000 * 10) / 10 : null;

  const scoring = computeSafetyScore({
    mintRevoked: onchain.mintRevoked,
    freezeRevoked: onchain.freezeRevoked,
    top10Pct: onchain.top10Pct,
    totalReserveUsd,
    volume24hUsd,
    buys24h,
    sells24h,
  });

  return {
    token: { ...marketData.token, totalReserveUsd, volume24hUsd },
    onchain,
    orderflow: { buys24h, sells24h, buyRatioPct: scoring.buyRatioPct },
    exitReality: { topPoolReserveUsd: topPoolReserve, exitImpact500Bps, exitImpact5kBps },
    score: scoring.score,
    verdict: scoring.verdict,
    flags: scoring.flags,
    pools: marketData.pools,
    jupiterSwapUrl: `https://jup.ag/swap/SOL-${mintAddress}`,
  };
}

module.exports = { checkTokenHealth, computeSafetyScore };

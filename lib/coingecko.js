// CoinGecko Onchain & Market Data Client for TokenPulse Consumer App
// Supports Pro/Analyst key (pro-api.coingecko.com), Demo key, and zero-config public fallback.

const CACHE = new Map();

function getCached(key, ttlMs) {
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.ts < ttlMs) return hit.data;
  return null;
}

function setCached(key, data) {
  CACHE.set(key, { ts: Date.now(), data });
  if (CACHE.size > 400) CACHE.delete(CACHE.keys().next().value);
}

function getTier() {
  if (process.env.COINGECKO_PRO_API_KEY) {
    return { tier: 'analyst_pro', isPro: true, header: 'x-cg-pro-api-key', key: process.env.COINGECKO_PRO_API_KEY };
  }
  if (process.env.COINGECKO_DEMO_API_KEY) {
    return { tier: 'demo', isPro: false, header: 'x-cg-demo-api-key', key: process.env.COINGECKO_DEMO_API_KEY };
  }
  return { tier: 'public', isPro: false, header: null, key: null };
}

async function fetchJson(url, headers = {}, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'TokenPulse-Solana/1.0', ...headers },
    });
    if (res.ok) return res.json();
    if (res.status === 429 && i < retries) {
      await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
      continue;
    }
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}: ${txt.slice(0, 140)}`);
  }
}

async function onchainFetch(path, ttlMs = 60_000) {
  const t = getTier();
  const url = t.isPro
    ? `https://pro-api.coingecko.com/api/v3/onchain${path}`
    : `https://api.geckoterminal.com/api/v2${path}`;
  const hit = getCached(url, ttlMs);
  if (hit) return hit;
  const headers = t.isPro ? { [t.header]: t.key } : { Accept: 'application/json;version=20230302' };
  const data = await fetchJson(url, headers);
  setCached(url, data);
  return data;
}

async function getTrendingSolanaPools(limit = 10) {
  const res = await onchainFetch('/networks/solana/trending_pools?page=1', 90_000);
  return (res?.data || []).slice(0, limit).map((p) => {
    const a = p.attributes || {};
    const baseRel = p.relationships?.base_token?.data?.id || '';
    const baseMint = baseRel.replace(/^solana_/, '');
    return {
      poolAddress: a.address,
      name: a.name,
      baseMint,
      priceUsd: Number(a.base_token_price_usd) || 0,
      change24h: Number(a.price_change_percentage?.h24) || 0,
      change1h: Number(a.price_change_percentage?.h1) || 0,
      volume24hUsd: Number(a.volume_usd?.h24) || 0,
      reserveUsd: Number(a.reserve_in_usd) || 0,
      buys24h: a.transactions?.h24?.buys || 0,
      sells24h: a.transactions?.h24?.sells || 0,
      dex: p.relationships?.dex?.data?.id || 'solana',
    };
  });
}

async function searchSolanaPools(query) {
  const res = await onchainFetch(`/search/pools?query=${encodeURIComponent(query)}&network=solana`, 60_000);
  return (res?.data || []).slice(0, 8).map((p) => {
    const a = p.attributes || {};
    const baseMint = (p.relationships?.base_token?.data?.id || '').replace(/^solana_/, '');
    return {
      poolAddress: a.address,
      name: a.name,
      baseMint,
      priceUsd: Number(a.base_token_price_usd) || 0,
      reserveUsd: Number(a.reserve_in_usd) || 0,
      volume24hUsd: Number(a.volume_usd?.h24) || 0,
      dex: p.relationships?.dex?.data?.id || 'solana',
    };
  });
}

async function getTokenAndPools(mint) {
  const [tokRes, poolsRes] = await Promise.all([
    onchainFetch(`/networks/solana/tokens/${mint}`, 90_000),
    onchainFetch(`/networks/solana/tokens/${mint}/pools?page=1`, 90_000),
  ]);
  const a = tokRes?.data?.attributes || {};
  const pools = (poolsRes?.data || []).slice(0, 6).map((p) => {
    const pa = p.attributes || {};
    return {
      poolAddress: pa.address,
      name: pa.name,
      dex: p.relationships?.dex?.data?.id || 'solana',
      reserveUsd: Number(pa.reserve_in_usd) || 0,
      volume24hUsd: Number(pa.volume_usd?.h24) || 0,
      change1h: Number(pa.price_change_percentage?.h1) || 0,
      change24h: Number(pa.price_change_percentage?.h24) || 0,
      buys1h: pa.transactions?.h1?.buys || 0,
      sells1h: pa.transactions?.h1?.sells || 0,
      buys24h: pa.transactions?.h24?.buys || 0,
      sells24h: pa.transactions?.h24?.sells || 0,
      createdAt: pa.pool_created_at || null,
    };
  });
  return {
    token: {
      mint,
      name: a.name || mint.slice(0, 6),
      symbol: a.symbol || mint.slice(0, 4).toUpperCase(),
      priceUsd: Number(a.price_usd) || 0,
      fdvUsd: Number(a.fdv_usd) || 0,
      marketCapUsd: Number(a.market_cap_usd) || 0,
      volume24hUsd: Number(a.volume_usd?.h24) || 0,
      totalReserveUsd: Number(a.total_reserve_in_usd) || 0,
      imageUrl: a.image_url || null,
      coingeckoCoinId: a.coingecko_coin_id || null,
    },
    pools,
  };
}

module.exports = { getTier, getTrendingSolanaPools, searchSolanaPools, getTokenAndPools };

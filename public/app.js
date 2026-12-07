const $ = (id) => document.getElementById(id);
let lastReport = null;

function fmtUsd(n) {
  if (!n && n !== 0) return '—';
  const v = Number(n);
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  if (v < 0.01 && v > 0) return `$${v.toExponential(2)}`;
  return `$${v.toFixed(4)}`;
}

async function init() {
  try {
    const h = await fetch('/api/health').then((r) => r.json());
    $('tierPill').textContent = `CoinGecko API: ${h.coingeckoTier.toUpperCase()}`;
  } catch (_) {}

  try {
    const t = await fetch('/api/trending').then((r) => r.json());
    if (t.ok && t.pools?.length) {
      $('trendingGrid').innerHTML = t.pools
        .map(
          (p) => `<div class="trend-card" data-mint="${p.baseMint}">
            <div class="trend-name">${p.name}</div>
            <div class="trend-meta mono">
              <span>${fmtUsd(p.priceUsd)}</span>
              <span style="color:${p.change24h >= 0 ? '#059669' : '#dc2626'}">${p.change24h >= 0 ? '+' : ''}${p.change24h.toFixed(1)}%</span>
            </div>
            <div class="trend-meta" style="margin-top:4px;"><span>TVL ${fmtUsd(p.reserveUsd)}</span><span>${p.dex}</span></div>
          </div>`
        )
        .join('');
      document.querySelectorAll('.trend-card').forEach((el) => {
        el.addEventListener('click', () => {
          $('queryInput').value = el.dataset.mint;
          runCheck(el.dataset.mint);
        });
      });
    }
  } catch (_) {
    $('trendingGrid').textContent = 'Unable to load trending pools right now.';
  }
}

$('walletBtn').addEventListener('click', async () => {
  const p = window.solana || window.solflare;
  if (!p) return alert('Install Phantom or Solflare to connect your wallet.');
  try {
    const r = await p.connect();
    const pk = r.publicKey.toString();
    $('walletBtn').textContent = `${pk.slice(0, 4)}…${pk.slice(-4)}`;
  } catch (_) {}
});

document.querySelectorAll('.chip[data-mint]').forEach((c) => {
  c.addEventListener('click', () => {
    $('queryInput').value = c.dataset.mint;
    runCheck(c.dataset.mint);
  });
});

$('checkBtn').addEventListener('click', async () => {
  const q = $('queryInput').value.trim();
  if (!q) return;
  // Base58 Solana mint address (32–44 chars)
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) {
    $('searchResults').classList.add('hidden');
    runCheck(q);
    return;
  }
  const st = $('statusBox');
  st.className = 'status';
  st.textContent = `Searching CoinGecko Solana pools for "${q}"…`;
  st.classList.remove('hidden');
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
    st.classList.add('hidden');
    if (res.ok && res.pools?.length) {
      $('searchResults').innerHTML = res.pools
        .map(
          (p) => `<div class="search-item" data-mint="${p.baseMint}">
            <span><strong>${p.name}</strong> (${p.dex})</span>
            <span class="mono">TVL ${fmtUsd(p.reserveUsd)}</span>
          </div>`
        )
        .join('');
      $('searchResults').classList.remove('hidden');
      document.querySelectorAll('.search-item').forEach((it) => {
        it.addEventListener('click', () => {
          $('searchResults').classList.add('hidden');
          $('queryInput').value = it.dataset.mint;
          runCheck(it.dataset.mint);
        });
      });
    } else {
      st.className = 'status err';
      st.textContent = `No Solana pools found for "${q}". Try pasting the exact SPL mint address.`;
      st.classList.remove('hidden');
    }
  } catch (e) {
    st.className = 'status err';
    st.textContent = e.message;
  }
});

async function runCheck(mint) {
  const st = $('statusBox');
  st.className = 'status';
  st.textContent = `Inspecting Solana mainnet mint authority, top-10 holders & CoinGecko pools for ${mint}…`;
  st.classList.remove('hidden');
  $('reportSection').classList.add('hidden');

  try {
    const d = await fetch(`/api/check/${encodeURIComponent(mint)}`).then((r) => r.json());
    if (!d.ok) throw new Error(d.error || 'Check failed');
    lastReport = d;

    const cls = d.score >= 80 ? '' : d.score >= 55 ? 'warn' : 'danger';
    $('scoreRing').textContent = d.score;
    $('scoreRing').className = `score-ring ${cls}`;
    $('tokTitle').textContent = `${d.token.name} (${d.token.symbol})`;
    $('tokPrice').textContent = `${fmtUsd(d.token.priceUsd)} · FDV ${fmtUsd(d.token.fdvUsd)}`;
    $('verdictBadge').textContent = d.verdict;
    $('verdictBadge').className = `verdict-badge ${cls}`;
    $('jupLink').href = d.jupiterSwapUrl;

    $('stLiq').textContent = fmtUsd(d.token.totalReserveUsd);
    $('stVol').textContent = `24h Vol: ${fmtUsd(d.token.volume24hUsd)}`;
    $('stBuyRatio').textContent = `${d.orderflow.buyRatioPct}% Buys`;
    $('buyBar').style.width = `${d.orderflow.buyRatioPct}%`;
    $('stTxCount').textContent = `${d.orderflow.buys24h.toLocaleString()} buys / ${d.orderflow.sells24h.toLocaleString()} sells`;
    $('stTop10').textContent = d.onchain.top10Pct !== null ? `${d.onchain.top10Pct}%` : 'N/A';
    $('stExit5k').textContent = d.exitReality.exitImpact5kBps !== null ? `${d.exitReality.exitImpact5kBps} bps ($5k)` : '—';
    $('stExit500').textContent = `$500 sell impact: ${d.exitReality.exitImpact500Bps ?? '—'} bps`;

    $('flagsList').innerHTML = d.flags
      .map((f) => `<div class="flag ${f.level}"><strong>${f.level === 'ok' ? '✅' : f.level === 'warn' ? '⚠️' : '🚨'} ${f.title}</strong><span>${f.detail}</span></div>`)
      .join('');

    $('poolsBody').innerHTML = (d.pools || [])
      .map(
        (p) => `<tr>
          <td><strong>${p.name}</strong></td>
          <td>${p.dex}</td>
          <td class="mono">${fmtUsd(p.reserveUsd)}</td>
          <td class="mono">${fmtUsd(p.volume24hUsd)}</td>
          <td class="mono" style="color:${p.change24h >= 0 ? '#059669' : '#dc2626'}">${p.change24h >= 0 ? '+' : ''}${p.change24h.toFixed(1)}%</td>
        </tr>`
      )
      .join('');

    st.classList.add('hidden');
    $('reportSection').classList.remove('hidden');
  } catch (e) {
    st.className = 'status err';
    st.textContent = `Error: ${e.message}`;
  }
}

$('copyCardBtn').addEventListener('click', () => {
  if (!lastReport) return;
  const txt = `TokenPulse Safety Card — ${lastReport.token.symbol} (${lastReport.score}/100 ${lastReport.verdict}) | Liquidity: ${fmtUsd(lastReport.token.totalReserveUsd)} | Mint Revoked: ${lastReport.onchain.mintRevoked} | Freeze Revoked: ${lastReport.onchain.freezeRevoked} | Top-10 Share: ${lastReport.onchain.top10Pct}%`;
  navigator.clipboard?.writeText(txt);
  $('copyCardBtn').textContent = 'Copied!';
  setTimeout(() => ($('copyCardBtn').textContent = 'Copy Verdict Summary'), 1500);
});

init();

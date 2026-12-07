require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getTier, getTrendingSolanaPools, searchSolanaPools } = require('./lib/coingecko');
const { checkTokenHealth } = require('./lib/tokenHealth');

const app = express();
const PORT = Number(process.env.PORT || 3410);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'TokenPulse Solana', coingeckoTier: getTier().tier });
});

app.get('/api/trending', async (req, res) => {
  try {
    const pools = await getTrendingSolanaPools(10);
    res.json({ ok: true, pools, attribution: 'Data provided by CoinGecko API' });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

app.get('/api/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ ok: true, pools: [] });
    const pools = await searchSolanaPools(q);
    res.json({ ok: true, pools, attribution: 'Data provided by CoinGecko API' });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

app.get('/api/check/:mint', async (req, res) => {
  try {
    const report = await checkTokenHealth((req.params.mint || '').trim());
    res.json({ ok: true, ...report, attribution: 'Market & pool data provided by CoinGecko API' });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`TokenPulse Solana listening on http://localhost:${PORT}`));
}

module.exports = app;

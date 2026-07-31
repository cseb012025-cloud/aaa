const http = require('http');
const https = require('https');

module.exports = async function handler(req, res) {
  const raw = req.query.url;
  let target;

  try {
    target = new URL(raw);
    if (!['http:', 'https:'].includes(target.protocol)) {
      throw new Error('bad protocol');
    }
  } catch (error) {
    return res.status(400).json({ error: 'INVALID_URL' });
  }

  const client = target.protocol === 'https:' ? https : http;
  const request = client.get(
    target,
    { timeout: 4000, headers: { 'User-Agent': 'DropLink-LinkPreview/1.0' } },
    (upstream) => {
      let body = '';
      let bytes = 0;
      const MAX_BYTES = 100 * 1024;

      upstream.on('data', (chunk) => {
        bytes += chunk.length;
        body += chunk.toString('utf8');
        if (bytes > MAX_BYTES) upstream.destroy();
      });

      upstream.on('end', () => {
        const match = body.match(/<title[^>]*>([^<]*)<\/title>/i);
        const title = match ? match[1].trim().slice(0, 200) : null;
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).json({ url: target.href, title });
      });
    }
  );

  request.on('timeout', () => request.destroy());
  request.on('error', () => {
    if (!res.headersSent) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ url: target.href, title: null });
    }
  });
};

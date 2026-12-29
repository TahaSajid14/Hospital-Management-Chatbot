const { getGroqKey } = require('./_store');

module.exports = (req, res) => {
  res.status(200).json({
    status: 'healthy',
    database: 'connected',
    mode: 'vercel-serverless',
    groqConfigured: Boolean(getGroqKey()),
    timestamp: new Date().toISOString(),
  });
};

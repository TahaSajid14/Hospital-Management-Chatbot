const { initStore, mapTokenDto } = require('./_store');

const VALID = {
  waiting: 'Waiting',
  inprogress: 'InProgress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

module.exports = (req, res) => {
  if (req.method !== 'PATCH') {
    return res.status(405).json({ message: 'Method not allowed.' });
  }

  const store = initStore();
  const id = Number(req.query?.id);
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const statusKey = String(body.status || '').toLowerCase();
  const nextStatus = VALID[statusKey];

  if (!nextStatus) {
    return res.status(400).json({ message: 'Status must be Waiting, InProgress, Completed, or Cancelled.' });
  }

  const token = store.tokens.find((t) => t.id === id);
  if (!token) return res.status(404).json({ message: 'Token not found.' });

  token.status = nextStatus;
  res.status(200).json(mapTokenDto(store, token));
};

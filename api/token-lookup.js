const { initStore, mapTokenDto } = require('./_store');

module.exports = (req, res) => {
  const store = initStore();
  const param = String(req.query?.tokenNumber || '').trim();

  if (req.method === 'DELETE') {
    const id = Number(param);
    const idx = store.tokens.findIndex((t) => t.id === id);
    if (idx === -1) return res.status(404).json({ message: 'Token not found.' });
    store.tokens.splice(idx, 1);
    return res.status(204).end();
  }

  const upper = param.toUpperCase();
  const token = [...store.tokens].reverse().find((t) => t.tokenNumber.toUpperCase() === upper);
  if (!token) return res.status(404).json({ message: `Token '${param}' was not found.` });

  res.status(200).json(mapTokenDto(store, token));
};

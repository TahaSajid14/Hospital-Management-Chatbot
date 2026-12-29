const { initStore, mapTokenDto, normalizeCnic, createToken } = require('./_store');

module.exports = (req, res) => {
  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const { token, error } = createToken(body);
    if (error) return res.status(400).json({ message: error });
    return res.status(201).json(token);
  }

  const store = initStore();
  const { date, departmentId, status, search } = req.query || {};

  let items = store.tokens.map((t) => mapTokenDto(store, t));

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    items = items.filter((t) => t.appointmentDate === String(date));
  }
  if (departmentId && Number(departmentId) > 0) {
    items = items.filter((t) => t.departmentId === Number(departmentId));
  }
  if (status) {
    items = items.filter((t) => t.status.toLowerCase() === String(status).toLowerCase());
  }
  if (search) {
    const term = String(search).trim().toLowerCase();
    const normCnic = normalizeCnic(search).toLowerCase();
    items = items.filter(
      (t) =>
        t.tokenNumber.toLowerCase().includes(term) ||
        t.fullName.toLowerCase().includes(term) ||
        t.fatherName.toLowerCase().includes(term) ||
        t.cnic.toLowerCase().includes(term) ||
        t.cnic.toLowerCase().includes(normCnic) ||
        t.phoneNumber.toLowerCase().includes(term)
    );
  }

  items.sort((a, b) => {
    if (a.appointmentDate !== b.appointmentDate) return b.appointmentDate.localeCompare(a.appointmentDate);
    if (a.departmentId !== b.departmentId) return a.departmentId - b.departmentId;
    return a.sequenceNumber - b.sequenceNumber;
  });

  res.status(200).json(items.slice(0, 200));
};

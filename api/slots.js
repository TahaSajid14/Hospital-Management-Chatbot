const { getSlotsForDepartment } = require('./_store');

module.exports = (req, res) => {
  const id = req.query?.id;
  const slots = getSlotsForDepartment(id, req.query?.date);
  if (!slots) {
    return res.status(404).json({ message: 'Department not found.' });
  }
  res.status(200).json(slots);
};

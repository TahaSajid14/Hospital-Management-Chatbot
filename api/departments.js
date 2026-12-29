const { getDepartmentsDto } = require('./_store');

module.exports = (req, res) => {
  res.status(200).json(getDepartmentsDto(req.query?.date));
};

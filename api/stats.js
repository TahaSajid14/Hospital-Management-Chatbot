const { initStore, parseDateOrToday } = require('./_store');

module.exports = (req, res) => {
  const store = initStore();
  const target = parseDateOrToday(req.query?.date);
  const tokens = store.tokens.filter((t) => t.appointmentDate === target);

  const byDepartment = store.departments.map((d) => {
    const dt = tokens.filter((t) => t.departmentId === d.id);
    return {
      departmentId: d.id,
      code: d.code,
      name: d.name,
      total: dt.length,
      waiting: dt.filter((t) => t.status === 'Waiting').length,
      inProgress: dt.filter((t) => t.status === 'InProgress').length,
      completed: dt.filter((t) => t.status === 'Completed').length,
      cancelled: dt.filter((t) => t.status === 'Cancelled').length,
    };
  });

  res.status(200).json({
    date: target,
    totalTokens: tokens.length,
    waiting: tokens.filter((t) => t.status === 'Waiting').length,
    inProgress: tokens.filter((t) => t.status === 'InProgress').length,
    completed: tokens.filter((t) => t.status === 'Completed').length,
    cancelled: tokens.filter((t) => t.status === 'Cancelled').length,
    byDepartment,
  });
};

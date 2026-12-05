const normalizeHasta = (value) => {
  if (!value) return value;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value} 23:59:59` : value;
};

const parseAnalyticsLimit = (value, defaultValue = 12, maxValue = 60) => {
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed)) return defaultValue;
  return Math.max(1, Math.min(maxValue, parsed));
};


export { normalizeHasta,parseAnalyticsLimit };

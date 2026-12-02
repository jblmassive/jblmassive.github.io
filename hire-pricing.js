const individuallyQuoted = new Set([
  'mk1-full-sound-system-setup', 'mk2-full-sound-system-setup', 'full-diagnostic-advisory',
  'delivery', 'boom-bus-hire', 'stage-management'
]);

function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const timestamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : NaN;
}

export function hireDays(first, last) {
  if (!first && !last) return 1;
  const days = (parseDate(last) - parseDate(first)) / 86400000 + 1;
  return Number.isInteger(days) && days >= 1 && days <= 366 ? days : null;
}

export function estimateLine(id, unitPence, quantity, days, overnight) {
  if (unitPence === null || (days > 1 && individuallyQuoted.has(id))) return null;
  const firstDay = unitPence * quantity;
  const additionalDay = overnight === 'Yes' ? Math.round(firstDay * 75 / 100) : firstDay;
  return firstDay + (days - 1) * additionalDay;
}

export function hireNote(days, overnight) {
  if (days <= 1) return '';
  const rate = overnight === 'Yes'
    ? 'Day one at full rate, then 75% per additional day on eligible equipment.'
    : 'Full equipment rate shown for each day until overnight storage is confirmed.';
  return days + ' hire days. ' + rate + ' Setup-inclusive packages and services are quoted separately.';
}

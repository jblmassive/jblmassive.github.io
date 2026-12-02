const individuallyQuoted = new Set([
  'mk1-full-sound-system-setup', 'mk2-full-sound-system-setup', 'full-diagnostic-advisory',
  'boom-bus-hire', 'stage-management'
]);

function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const timestamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : NaN;
}

export function hireDays(first, count) {
  if (!first && !count) return 1;
  const days = Number(count);
  return Number.isFinite(parseDate(first)) && /^\d+$/.test(String(count)) &&
    Number.isInteger(days) && days >= 1 && days <= 366 ? days : null;
}

export function collectionDate(first, days) {
  const start = parseDate(first);
  if (!Number.isFinite(start) || !Number.isInteger(days) || days < 1 || days > 366) return '';
  return new Date(start + days * 86400000).toISOString().slice(0, 10);
}

export function displayDate(value) {
  return Number.isFinite(parseDate(value)) ? value.slice(8, 10) + '/' + value.slice(5, 7) + '/' + value.slice(0, 4) : value;
}

export function roundedSubtotal(pence, days) {
  return days > 1 ? Math.ceil(pence / 500) * 500 : pence;
}

export function estimateLine(id, unitPence, quantity, days, overnight) {
  if (unitPence === null || (days > 1 && individuallyQuoted.has(id))) return null;
  if (id === 'delivery') return unitPence * quantity;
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

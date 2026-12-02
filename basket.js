const pricingUrl = new URL('./hire-pricing.js', import.meta.url);
pricingUrl.search = new URL(import.meta.url).search;
const { estimateLine, fullPriceLine, hireDays, hireNote, collectionDate, roundedSubtotal, displayDate } = await import(pricingUrl);

const storageKey = 'jbl-equipment-basket';
const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const formatPrice = (pence) => money.format(pence / 100);
const catalogue = new Map();
const quantities = new Map();

for (const row of document.querySelectorAll('[data-item]')) {
  const id = row.dataset.item;
  const name = row.querySelector('strong').textContent;
  const button = row.querySelector('[data-add]');
  catalogue.set(id, { name, price: row.dataset.price === '' ? null : Number(row.dataset.price) });
  button.setAttribute('aria-label', 'Add ' + name);
  button.addEventListener('click', () => changeQuantity(id, 1));
  button.hidden = false;
}

try {
  const saved = Object.entries(JSON.parse(localStorage.getItem(storageKey)) ?? {});
  for (const [id, quantity] of saved) {
    if (catalogue.has(id) && Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 99) {
      quantities.set(id, id === 'delivery' ? 1 : quantity);
    }
  }
} catch {
  // The basket remains usable when storage is unavailable.
}

const basket = document.querySelector('.equipment-basket');
const items = document.querySelector('#basket-items');
const status = document.querySelector('#basket-status');
const total = document.querySelector('#basket-total');
const totalLabel = basket.querySelector('.basket-total strong');
const priceBreakdown = document.querySelector('#basket-price-breakdown');
const fullPrice = document.querySelector('#basket-full-price');
const saving = document.querySelector('#basket-saving');
const unpriced = document.querySelector('#basket-unpriced');
const jump = document.querySelector('#basket-jump');

const hirePanel = document.querySelector('.basket-hire-dates');
const dayCount = hirePanel.querySelector('[data-hire-count]');
const dateNote = hirePanel.querySelector('[data-hire-date-note]');
const firstDay = document.querySelector('[data-hire-start]');
const overnight = document.querySelector('[data-hire-overnight]');
const hireSummary = document.querySelector('#basket-hire-note');
const hireStorageKey = 'jbl-hire-dates';
function startReorder(event, id, row) {
  if (event.button !== 0 || quantities.size < 2) return;
  event.preventDefault();
  const rect = row.getBoundingClientRect();
  const placeholder = document.createElement('li');
  placeholder.className = 'basket-drop-placeholder';
  placeholder.style.height = rect.height + 'px';
  row.after(placeholder);
  row.hidden = true;
  const ghost = row.cloneNode(true);
  ghost.classList.add('basket-drag-ghost');
  ghost.hidden = false;
  ghost.style.width = rect.width + 'px';
  ghost.style.left = rect.left + 'px';
  ghost.style.top = rect.top + 'px';
  document.body.append(ghost);
  const offsetY = event.clientY - rect.top;
  function move(pointer) {
    ghost.style.top = pointer.clientY - offsetY + 'px';
    const candidates = [...items.children].filter(child => child !== row && child !== placeholder);
    const next = candidates.find(child => pointer.clientY < child.getBoundingClientRect().top + child.getBoundingClientRect().height / 2);
    if (next) items.insertBefore(placeholder, next);
    else items.append(placeholder);
  }
  function finish(pointer) {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', cancel);
    const targetIndex = [...items.children].filter(child => child !== row).indexOf(placeholder);
    ghost.remove();
    placeholder.remove();
    row.hidden = false;
    if (pointer.type !== 'pointercancel') moveItem(id, targetIndex);
  }
  function cancel(pointer) { finish(pointer); }
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', cancel);
}

try {
  const saved = JSON.parse(sessionStorage.getItem(hireStorageKey));
  if (saved) {
    firstDay.value = saved.first;
    dayCount.value = saved.count ?? (saved.first && saved.last
      ? String(Math.round((Date.parse(saved.last) - Date.parse(saved.first)) / 86400000) + 1) : '1');
    overnight.value = saved.overnight || 'Not sure';
    if (Number(dayCount.value) > 1) hirePanel.open = true;
  }
} catch {
  // Dates remain editable when session storage is unavailable.
}

export function hireDetails() {
  return {
    'First hire day': firstDay.value,
    'Number of hire days': dayCount.value,
    'Collection from': firstDay.value ? collectionDate(firstDay.value, currentDays()) : '',
    'Equipment stays overnight': overnight.value
  };
}

export function validateHireDates(focus = false) {
  const valid = hireDays(firstDay.value, dayCount.value) !== null;
  dateNote.textContent = valid ? '' : 'Enter a number of hire days from 1 to 366.';
  if (!valid && focus) {
    hirePanel.open = true;
    dayCount.focus();
  }
  return valid;
}

function currentDays() {
  return hireDays(firstDay.value, dayCount.value) ?? 1;
}

function syncHireControls() {
  const collection = hireDays(firstDay.value, dayCount.value) !== null && firstDay.value
    ? 'Equipment collection from ' + displayDate(collectionDate(firstDay.value, currentDays())) + '.' : '';
  document.querySelector('[data-hire-collection]').textContent = collection;
}

function updateHireDates() {
  syncHireControls();
  try {
    sessionStorage.setItem(hireStorageKey, JSON.stringify({
      first: firstDay.value, count: dayCount.value, overnight: overnight.value
    }));
  } catch {
    // Keep the current dates in memory.
  }
  validateHireDates();
  renderBasket();
}
syncHireControls();
for (const control of [firstDay, dayCount, overnight]) control.addEventListener('input', updateHireDates);

export function resetHireDates() {
  firstDay.value = '';
  dayCount.value = '1';
  overnight.value = 'Not sure';
  updateHireDates();
}

export function clearBasket() {
  quantities.clear();
  commitBasket();
}

function commitBasket() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(quantities)));
  } catch {
    // Keep the current selection in memory.
  }
  renderBasket();
  basket.dispatchEvent(new Event('basketchange', { bubbles: true }));
}

function changeQuantity(id, change) {
  const quantity = Math.min(id === 'delivery' ? 1 : 99, (quantities.get(id) ?? 0) + change);
  if (quantity > 0) quantities.set(id, quantity);
  else quantities.delete(id);
  commitBasket();
}

function moveItem(id, targetIndex) {
  const ordered = [...quantities];
  const index = ordered.findIndex(([key]) => key === id);
  if (index < 0 || targetIndex < 0 || targetIndex >= ordered.length || index === targetIndex) return;
  const [entry] = ordered.splice(index, 1);
  ordered.splice(targetIndex, 0, entry);
  quantities.clear();
  for (const [key, quantity] of ordered) quantities.set(key, quantity);
  commitBasket();
}

function lineAmount(id, quantity) {
  return estimateLine(id, catalogue.get(id).price, quantity, currentDays(), overnight.value);
}

function pricingTotals() {
  let full = 0;
  let discounted = 0;
  let pricedCount = 0;
  let hasDiscount = false;
  for (const [id, quantity] of quantities) {
    const amount = lineAmount(id, quantity);
    if (amount === null) continue;
    full += fullPriceLine(id, catalogue.get(id).price, quantity, currentDays());
    discounted += amount;
    pricedCount++;
    if (currentDays() > 1 && id !== 'delivery') hasDiscount = true;
  }
  const final = roundedSubtotal(discounted, currentDays());
  return { full, final, saving: full - final, pricedCount, hasDiscount };
}

function linePrice(id, quantity) {
  const days = currentDays();
  const amount = days > 1
    ? fullPriceLine(id, catalogue.get(id).price, quantity, days)
    : lineAmount(id, quantity);
  if (amount !== null) return formatPrice(amount) + (days > 1 && id !== 'delivery' ? ' full price' : '');
  return currentDays() > 1 && catalogue.get(id).price !== null
    ? 'Multi-day price to confirm' : 'Price on request';
}

function renderBasket() {
  const focused = document.activeElement;
  const focusedControl = items.contains(focused) ? focused.getAttribute('aria-label') : null;
  items.replaceChildren();
  let count = 0;
  const unpricedNames = [];
  const pricing = pricingTotals();
  for (const [index, [id, quantity]] of [...quantities].entries()) {
    const item = catalogue.get(id);
    count += quantity;
    if (lineAmount(id, quantity) === null) unpricedNames.push(item.name);
    const row = document.createElement('li');
    row.className = 'basket-item';
    const name = document.createElement('strong');
    name.textContent = item.name;
    const controls = document.createElement('div');
    controls.className = 'basket-controls';
    for (const [label, text, change] of [
      ['Decrease quantity of ', '−', -1],
      ['Increase quantity of ', '+', 1],
      ['Remove ', 'Remove', -quantity]
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button small outline';
      button.textContent = text;
      button.setAttribute('aria-label', label + item.name);
      button.disabled = change > 0 && quantity === (id === 'delivery' ? 1 : 99);
      button.addEventListener('click', () => changeQuantity(id, change));
      if (change > 0) {
        const value = document.createElement('span');
        value.textContent = quantity;
        controls.append(value);
      }
      controls.append(button);
    }
    const handle = document.createElement('span');
    handle.className = 'basket-drag';
    handle.textContent = '⠿';
    handle.title = 'Drag to reorder';
    handle.setAttribute('aria-hidden', 'true');
    handle.addEventListener('pointerdown', event => startReorder(event, id, row));
    name.prepend(handle);
    for (const [offset, direction, symbol] of [[-1, 'up', '↑'], [1, 'down', '↓']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button small outline';
      button.textContent = symbol;
      button.setAttribute('aria-label', 'Move ' + item.name + ' ' + direction);
      button.disabled = index + offset < 0 || index + offset >= quantities.size;
      button.addEventListener('click', () => moveItem(id, index + offset));
      controls.append(button);
    }
    const price = document.createElement('span');
    price.textContent = linePrice(id, quantity);
    row.append(name, controls, price);
    items.append(row);
  }
  const amount = pricing.pricedCount ? formatPrice(pricing.final) : '—';
  status.textContent = count ? count + (count === 1 ? ' item' : ' items') + ' · ' +
    (pricing.pricedCount ? amount + ' estimated' : 'Price to be confirmed') +
    (unpricedNames.length ? ' · ' + unpricedNames.length + ' pending pricing' : '') : 'Your basket is empty.';
  totalLabel.textContent = unpricedNames.length ? (pricing.pricedCount ? 'Estimated total for priced items' : 'Price to be confirmed') : 'Estimated quote total';
  total.textContent = count ? amount : '£0.00';
  priceBreakdown.hidden = !pricing.hasDiscount;
  fullPrice.textContent = formatPrice(pricing.full);
  saving.textContent = '−' + formatPrice(pricing.saving);
  hireSummary.textContent = hireNote(currentDays(), overnight.value);
  hireSummary.hidden = !hireSummary.textContent;
  unpriced.hidden = !unpricedNames.length;
  unpriced.textContent = unpricedNames.length ? 'Not included: ' + unpricedNames.join(', ') + '. We’ll confirm these prices in the quote.' : '';
  jump.hidden = !count;
  jump.textContent = 'View basket · ' + status.textContent;
  if (focusedControl) {
    const replacement = Array.from(items.querySelectorAll('button:not(:disabled)'))
      .find((button) => button.getAttribute('aria-label') === focusedControl);
    (replacement ?? items.querySelector('button') ?? document.querySelector('.hire-category summary')).focus();
  }
}

renderBasket();
basket.hidden = false;

export function equipmentSelection() {
  return Array.from(quantities, ([id, quantity]) => ({ id, quantity }));
}


export function equipmentReview() {
  const lines = Array.from(quantities, ([id, quantity]) => {
    const item = catalogue.get(id);
    return quantity + ' × ' + item.name + ' · ' + linePrice(id, quantity);
  });
  const note = hireNote(currentDays(), overnight.value);
  const unpricedNames = [...quantities].filter(([id, quantity]) => lineAmount(id, quantity) === null)
    .map(([id]) => catalogue.get(id).name);
  const pricing = pricingTotals();
  const pricingNote = unpricedNames.length ? ' Not included: ' + unpricedNames.join(', ') + '. Prices confirmed in the quote.' : '';
  return {
    lines,
    subtotal: pricing.pricedCount ? formatPrice(pricing.final) : 'Price to be confirmed',
    totalLabel: unpricedNames.length ? 'Estimated total for priced items' : 'Estimated quote total',
    fullPrice: formatPrice(pricing.full),
    saving: '−' + formatPrice(pricing.saving),
    hasDiscount: pricing.hasDiscount,
    note: note + pricingNote
  };
}

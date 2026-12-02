const pricingUrl = new URL('./hire-pricing.js', import.meta.url);
pricingUrl.search = new URL(import.meta.url).search;
const { estimateLine, hireDays, hireNote } = await import(pricingUrl);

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
      quantities.set(id, quantity);
    }
  }
} catch {
  // The basket remains usable when storage is unavailable.
}

const basket = document.querySelector('.equipment-basket');
const items = document.querySelector('#basket-items');
const status = document.querySelector('#basket-status');
const total = document.querySelector('#basket-total');
const unpriced = document.querySelector('#basket-unpriced');
const jump = document.querySelector('#basket-jump');

const hireControls = [...document.querySelectorAll('.basket-hire-dates')].map(panel => ({
  panel,
  firstDay: panel.querySelector('[data-hire-start]'),
  lastDay: panel.querySelector('[data-hire-end]'),
  overnight: panel.querySelector('[data-hire-overnight]'),
  dateNote: panel.querySelector('[data-hire-date-note]')
}));
const { firstDay, lastDay, overnight } = hireControls[0];
const hireSummary = document.querySelector('#basket-hire-note');
const hireStorageKey = 'jbl-hire-dates';
let draggedId;

try {
  const saved = JSON.parse(sessionStorage.getItem(hireStorageKey));
  if (saved) {
    firstDay.value = saved.first;
    lastDay.value = saved.last;
    overnight.value = saved.overnight;
    if (firstDay.value || lastDay.value) {
      for (const { panel } of hireControls) panel.open = true;
    }
  }
} catch {
  // Dates remain editable when session storage is unavailable.
}

export function hireDetails() {
  if (!firstDay.value && !lastDay.value) return {};
  return {
    'First hire day': firstDay.value,
    'Last hire day': lastDay.value,
    'Equipment stays overnight': overnight.value
  };
}

export function validateHireDates(focus = false) {
  const valid = hireDays(firstDay.value, lastDay.value) !== null;
  for (const { dateNote } of hireControls) {
    dateNote.textContent = valid ? '' : 'Enter both hire days in order, for a hire of no more than 366 days.';
  }
  if (!valid && focus) {
    const visible = hireControls.find(({ panel }) => !panel.closest('[hidden]')) ?? hireControls[0];
    visible.panel.open = true;
    (visible.firstDay.value ? visible.lastDay : visible.firstDay).focus();
  }
  return valid;
}

function currentDays() {
  return hireDays(firstDay.value, lastDay.value) ?? 1;
}

function syncHireControls() {
  for (const controls of hireControls.slice(1)) {
    controls.firstDay.value = firstDay.value;
    controls.lastDay.value = lastDay.value;
    controls.overnight.value = overnight.value;
  }
}

function updateHireDates() {
  syncHireControls();
  try {
    sessionStorage.setItem(hireStorageKey, JSON.stringify({
      first: firstDay.value, last: lastDay.value, overnight: overnight.value
    }));
  } catch {
    // Keep the current dates in memory.
  }
  validateHireDates();
  renderBasket();
}
syncHireControls();
for (const controls of hireControls) {
  for (const key of ['firstDay', 'lastDay', 'overnight']) {
    controls[key].addEventListener('input', () => {
      hireControls[0][key].value = controls[key].value;
      updateHireDates();
      if (firstDay.value || lastDay.value) {
        for (const { panel } of hireControls) panel.open = true;
      }
    });
  }
}

export function resetHireDates() {
  firstDay.value = lastDay.value = '';
  overnight.value = 'Not sure';
  updateHireDates();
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
  const quantity = Math.min(99, (quantities.get(id) ?? 0) + change);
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

function subtotal() {
  return formatPrice([...quantities].reduce((sum, [id, quantity]) => sum + (lineAmount(id, quantity) ?? 0), 0));
}

function linePrice(id, quantity) {
  const amount = lineAmount(id, quantity);
  return amount === null ? 'Price on request' : formatPrice(amount);
}

function renderBasket() {
  const focused = document.activeElement;
  const focusedControl = items.contains(focused) ? focused.getAttribute('aria-label') : null;
  items.replaceChildren();
  let count = 0;
  let hasUnpriced = false;
  for (const [index, [id, quantity]] of [...quantities].entries()) {
    const item = catalogue.get(id);
    count += quantity;
    hasUnpriced ||= lineAmount(id, quantity) === null;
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
      button.disabled = change > 0 && quantity === 99;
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
    handle.draggable = true;
    handle.addEventListener('dragstart', event => {
      draggedId = id;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
    });
    handle.addEventListener('dragend', () => { draggedId = null; });
    row.addEventListener('dragover', event => {
      if (draggedId) event.preventDefault();
    });
    row.addEventListener('drop', event => {
      if (!draggedId) return;
      event.preventDefault();
      moveItem(draggedId, index);
      draggedId = null;
    });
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
  const amount = subtotal();
  status.textContent = count ? count + (count === 1 ? ' item' : ' items') + ' · ' + amount : 'Your basket is empty.';
  total.textContent = amount;
  hireSummary.textContent = hireNote(currentDays(), overnight.value);
  hireSummary.hidden = !hireSummary.textContent;
  unpriced.hidden = !hasUnpriced;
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
  return { lines, subtotal: subtotal(), note: hireNote(currentDays(), overnight.value) };
}

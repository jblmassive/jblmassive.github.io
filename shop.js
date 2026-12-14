(() => {
  const key = 'jbl-shop-shortlist';
  const cards = [...document.querySelectorAll('.shop-kit[data-product]')];
  const names = new Set(cards.map(card => card.dataset.product));
  const list = document.getElementById('shop-basket-items');
  const count = document.getElementById('shop-basket-count');
  const empty = document.getElementById('shop-basket-empty');
  const copy = document.getElementById('shop-copy');
  const status = document.getElementById('shop-copy-status');
  let basket = {};

  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || '{}');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      for (const [name, quantity] of Object.entries(saved)) {
        if (names.has(name) && Number.isInteger(quantity) && quantity > 0 && quantity <= 99) basket[name] = quantity;
      }
    }
  } catch (_) { /* Storage may be unavailable. The basket still works for this page. */ }

  const save = () => { try { sessionStorage.setItem(key, JSON.stringify(basket)); } catch (_) {} };
  const render = () => {
    list.replaceChildren();
    let total = 0;
    for (const [name, quantity] of Object.entries(basket)) {
      total += quantity;
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${quantity} × ${name}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove one ${name}`);
      remove.addEventListener('click', () => {
        if (--basket[name] <= 0) delete basket[name];
        save(); render();
      });
      row.append(label, remove);
      list.append(row);
    }
    count.textContent = String(total);
    empty.hidden = total > 0;
    copy.disabled = total === 0;
  };

  for (const card of cards) {
    card.querySelector('.shop-add').addEventListener('click', () => {
      const name = card.dataset.product;
      basket[name] = Math.min((basket[name] || 0) + 1, 99);
      status.textContent = `${name} added to basket.`;
      save(); render();
    });
  }

  copy.addEventListener('click', async () => {
    const text = Object.entries(basket).map(([name, quantity]) => `${quantity} × ${name}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Basket list copied.';
    } catch (_) {
      status.textContent = 'Copy unavailable in this browser.';
    }
  });
  render();
})();

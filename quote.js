// Keep the imported module on the same deployment revision as this script.
const basketUrl = new URL('./basket.js', import.meta.url);
basketUrl.search = new URL(import.meta.url).search;
const { equipmentSelection, equipmentReview, hireDetails, validateHireDates, resetHireDates, clearBasket } = await import(basketUrl);
const pricingUrl = new URL('./hire-pricing.js', import.meta.url);
pricingUrl.search = new URL(import.meta.url).search;
const { displayDate } = await import(pricingUrl);
const retryMessage = 'Your enquiry could not be sent. Please try again.';

const form = document.querySelector('#quote-form');
const status = document.querySelector('#quote-status');
const review = document.querySelector('#enquiry-review');
const reviewTitle = document.querySelector('#review-title');
const reviewButton = document.querySelector('#review-enquiry');
const editButton = document.querySelector('#edit-enquiry');
const next = document.querySelector('#quote-next');
const sendButton = form.querySelector('button[type="submit"]');
const groups = [document.querySelector('#event-step-heading'), ...form.querySelectorAll('fieldset')];
const prices = document.querySelector('#prices');
const quote = document.querySelector('#quote');
const progress = document.querySelector('.enquiry-steps');
const steps = [...progress.querySelectorAll('a')];
const confirmation = document.querySelector('#enquiry-confirmation');
const incomplete = document.querySelector('#review-incomplete');
const draftKey = 'jbl-event-enquiry-draft';
const eventDate = form.elements.namedItem('Event date');
const dateUnconfirmed = document.querySelector('#date-unconfirmed');
const unconfirmedDate = 'Date not confirmed';
const venueInput = form.elements.namedItem('Venue or town');
const venueAddress = form.elements.namedItem('Venue address');
const addressButton = document.querySelector('#find-venue-address');
const addressStatus = document.querySelector('#venue-lookup-status');
const addressResults = document.querySelector('#venue-lookup-results');
const googleVenueSearch = document.querySelector('#google-venue-search');
const googlePlaceSearch = document.querySelector('#google-place-search');
const googlePlaceWidget = document.querySelector('#google-place-widget');
const googleMapsKey = document.querySelector('meta[name="jbl-google-maps-key"]')?.content;
const addressCache = new Map();
let lastLookupAt = 0;
let lookupSequence = 0;

if (googleMapsKey) {
  const script = document.createElement('script');
  script.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({
    key: googleMapsKey, libraries: 'places', v: 'weekly', loading: 'async', callback: 'jblGooglePlacesReady'
  });
  script.async = true;
  window.jblGooglePlacesReady = async () => {
    try {
      const { PlaceAutocompleteElement } = await google.maps.importLibrary('places');
      const autocomplete = new PlaceAutocompleteElement();
      autocomplete.includedRegionCodes = ['gb', 'ie'];
      autocomplete.addEventListener('gmp-select', async ({ placePrediction }) => {
        try {
          const place = placePrediction.toPlace();
          await place.fetchFields({ fields: ['displayName', 'formattedAddress'] });
          if (place.displayName) venueInput.value = place.displayName.slice(0, 300);
          if (place.formattedAddress) venueAddress.value = place.formattedAddress.slice(0, 300);
          addressStatus.textContent = 'Venue selected. Check the details before sending.';
          updateDraft(enquiryDetails());
        } catch {
          addressStatus.textContent = 'Could not load that address. You can enter it manually below.';
        }
      });
      googlePlaceWidget.append(autocomplete);
      googlePlaceSearch.hidden = false;
      googlePlaceSearch.parentElement.classList.add('google-active');
    } catch {
      // The existing address search and manual field remain available.
    }
  };
  document.head.append(script);
}

googleVenueSearch.addEventListener('click', event => {
  const query = venueInput.value.trim();
  if (!query) {
    event.preventDefault();
    venueInput.focus();
    addressStatus.textContent = 'Enter a venue name first.';
    return;
  }
  googleVenueSearch.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
});

addressButton.addEventListener('click', async () => {
  const query = venueInput.value.trim();
  if (query.length < 3) {
    addressStatus.textContent = 'Enter at least three characters in Venue or town first.';
    venueInput.focus();
    return;
  }
  if (Date.now() - lastLookupAt < 1000 && !addressCache.has(query.toLowerCase())) return;
  const sequence = ++lookupSequence;
  addressButton.disabled = true;
  addressStatus.textContent = 'Searching addresses…';
  addressResults.hidden = true;
  addressResults.replaceChildren();
  try {
    let results = addressCache.get(query.toLowerCase());
    if (!results) {
      lastLookupAt = Date.now();
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.search = new URLSearchParams({ q: query, format: 'jsonv2', limit: '5',
        viewbox: '-11.2,55.6,-5.2,51.3', bounded: '1' }).toString();
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Address search unavailable');
      results = await response.json();
      addressCache.set(query.toLowerCase(), results);
    }
    if (sequence !== lookupSequence) return;
    for (const result of results) {
      const address = String(result.display_name ?? '').slice(0, 300);
      if (!address) continue;
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = address;
      button.addEventListener('click', () => {
        venueAddress.value = address;
        addressResults.hidden = true;
        addressStatus.textContent = 'Address selected. Check it before sending.';
        updateDraft(enquiryDetails());
      });
      item.append(button);
      addressResults.append(item);
    }
    addressResults.hidden = !addressResults.children.length;
    addressStatus.textContent = addressResults.children.length
      ? 'Choose the matching address, or type it manually below.'
      : 'No matching address found. You can type it manually below.';
  } catch {
    if (sequence === lookupSequence) addressStatus.textContent = 'Address search is unavailable. You can type the address manually below.';
  } finally {
    if (sequence === lookupSequence) addressButton.disabled = false;
  }
});

function syncDateField() {
  eventDate.disabled = dateUnconfirmed.checked;
}

function enquiryDetails() {
  const details = Object.fromEntries(new FormData(form));
  if (dateUnconfirmed.checked) details['Event date'] = unconfirmedDate;
  return { ...details, ...hireDetails() };
}


function updateDraft(details) {
  try {
    if (details) sessionStorage.setItem(draftKey, JSON.stringify(details));
    else sessionStorage.removeItem(draftKey);
  } catch {
    // The form retains its values during navigation without storage.
  }
}

try {
  const saved = JSON.parse(sessionStorage.getItem(draftKey));
  if (saved) {
    saved['Venue or town'] ||= [saved['Venue name'], saved['Town or city']].filter(Boolean).join(', ');
    dateUnconfirmed.checked = saved['Event date'] === unconfirmedDate;
  }
  for (const field of form.elements) {
    if (field.name && typeof saved?.[field.name] === 'string') field.value = saved[field.name];
  }
} catch {
  // An unavailable or invalid draft does not prevent using the form.
}

syncDateField();
form.addEventListener('input', () => {
  syncDateField();
  updateDraft(enquiryDetails());
});

function activate(step) {
  prices.hidden = step !== 1;
  quote.hidden = step === 1;
  steps.forEach((item, index) => {
    if (index === step - 1) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function showStepFromHash(focus = true) {
  const details = location.hash === '#quote';
  const reviewing = location.hash === '#review';
  if (reviewing && !confirmation.hidden) {
    activate(3);
    return;
  }
  confirmation.hidden = true;
  form.hidden = false;
  if (reviewing) {
    showReview(focus);
    return;
  }
  activate(details ? 2 : 1);
  showDetails();
  if (!focus) return;
  const target = location.hash === '#equipment-basket'
    ? document.querySelector('#equipment-basket')
    : document.querySelector(details ? '#quote-title' : '#price-title');
  target.scrollIntoView();
  if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
}
let reference;
let lastPayload;

function showDetails() {
  if (!eventDate.value && !dateUnconfirmed.checked) {
    eventDate.value = hireDetails()['First hire day'] || '';
  }
  groups.forEach((group) => { group.hidden = false; });
  next.hidden = false;
  review.hidden = true;
}

function showReview(focus = true) {
  const eventDetails = document.querySelector('#review-event');
  eventDetails.replaceChildren();
  for (const [field, answer] of Object.entries(enquiryDetails())) {
    if (!answer.trim()) continue;
    const label = document.createElement('dt');
    const value = document.createElement('dd');
    label.textContent = field;
    value.textContent = ['Event date', 'First hire day', 'Collection from'].includes(field) ? displayDate(answer) : answer;
    eventDetails.append(label, value);
  }
  incomplete.hidden = form.checkValidity();
  const equipment = equipmentReview();
  const list = document.querySelector('#review-equipment');
  list.replaceChildren();
  for (const line of equipment.lines.length ? equipment.lines : ['No equipment selected. You can still send your enquiry.']) {
    const item = document.createElement('li');
    item.textContent = line;
    list.append(item);
  }
  document.querySelector('#review-price-breakdown').hidden = !equipment.hasDiscount;
  document.querySelector('#review-full-price').textContent = equipment.fullPrice;
  document.querySelector('#review-saving').textContent = equipment.saving;
  const reviewHireNote = document.querySelector('#review-hire-note');
  reviewHireNote.textContent = equipment.note;
  reviewHireNote.hidden = !equipment.note;
  document.querySelector('#review-subtotal').textContent = equipment.lines.length
    ? (equipment.subtotal === 'Price to be confirmed' ? equipment.subtotal : equipment.totalLabel + ': ' + equipment.subtotal) : '';
  groups.forEach((group) => { group.hidden = true; });
  next.hidden = true;
  review.hidden = false;
  activate(3);
  if (focus) reviewTitle.focus();
}

progress.hidden = false;
showStepFromHash(Boolean(location.hash));
window.addEventListener('hashchange', () => showStepFromHash());
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href="#prices"], a[href="#quote"], a[href="#equipment-basket"], a[href="#review"]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (progress.contains(link)) {
    event.preventDefault();
    if (link.hash !== location.hash) history.pushState(null, '', link.hash);
    showStepFromHash(false);
    return;
  }
  if (link.hash === location.hash) {
    event.preventDefault();
    showStepFromHash();
  }
});
reviewButton.addEventListener('click', () => {
  if (form.reportValidity() && validateHireDates(true)) {
    status.textContent = '';
    location.hash = 'review';
  }
});
editButton.addEventListener('click', () => {
  if (location.hash !== '#quote') location.hash = 'quote';
  else showStepFromHash();
});
document.addEventListener('basketchange', () => {
  if (location.hash === '#review' && !review.hidden && !sendButton.disabled) showReview(false);
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sendButton.disabled) return;
  if (review.hidden) {
    reviewButton.click();
    return;
  }
  if (!form.checkValidity()) {
    history.replaceState(null, '', '#quote');
    showStepFromHash(false);
    form.reportValidity();
    return;
  }
  if (!validateHireDates()) {
    history.replaceState(null, '', '#quote');
    showStepFromHash(false);
    validateHireDates(true);
    return;
  }
  const details = enquiryDetails();
  const items = equipmentSelection();
  const payload = JSON.stringify({ details, items });
  if (payload !== lastPayload) reference = crypto.randomUUID();
  lastPayload = payload;
  sendButton.disabled = true;
  editButton.disabled = true;
  status.textContent = 'Sending your enquiry…';
  try {
    const response = await fetch('https://jungle-book-legion.ruddystarfish32.chatgpt.site/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference, details, items })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 409) lastPayload = null;
      status.textContent = response.status < 500 && typeof result?.error === 'string' && result.error.trim()
        ? result.error
        : retryMessage;
      return;
    }
    if (typeof result?.reference !== 'string' || !result.reference.trim()) {
      status.textContent = retryMessage;
      return;
    }
    form.reset();
    resetHireDates();
    clearBasket();
    syncDateField();
    updateDraft(null);
    activate(3);
    form.hidden = true;
    confirmation.hidden = false;
    // Keep this display format in sync with the enquiry email contract in README.md.
    const uuidPrefix = /^([a-f0-9]{8})-([a-f0-9]{4})-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.exec(result.reference);
    const displayReference = uuidPrefix
      ? 'JBL-' + (uuidPrefix[1] + uuidPrefix[2]).toUpperCase()
      : result.reference;
    confirmation.querySelector('#enquiry-reference').textContent = result.displayReference || displayReference;
    confirmation.querySelector('h2').focus();
    status.textContent = '';
    lastPayload = null;
  } catch {
    status.textContent = retryMessage;
  } finally {
    sendButton.disabled = false;
    editButton.disabled = false;
  }
});

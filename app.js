const STORAGE_KEY = 'ideas-personales-cifrado-v1';
const LEGACY_STORAGE_KEY = 'ideas-personales-v1';
const PBKDF2_ITERATIONS = 600_000;
const MIN_PASSWORD_LENGTH = 12;
const MAX_STORED_ITERATIONS = 1_000_000;
const statuses = ['Por explorar', 'En marcha', 'Hecha'];
const categories = ['Personal', 'Trabajo', 'Aprender', 'Otro'];
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const lockScreen = document.querySelector('#lock-screen');
const appShell = document.querySelector('#app-shell');
const lockTitle = document.querySelector('#lock-title');
const lockIntro = document.querySelector('#lock-intro');
const unlockForm = document.querySelector('#unlock-form');
const passwordInput = document.querySelector('#master-password');
const confirmField = document.querySelector('#confirm-field');
const confirmPasswordInput = document.querySelector('#confirm-password');
const unlockButton = document.querySelector('#unlock-button');
const lockError = document.querySelector('#lock-error');
const form = document.querySelector('#idea-form');
const titleInput = document.querySelector('#idea-title');
const noteInput = document.querySelector('#idea-note');
const categoryInput = document.querySelector('#idea-category');
const list = document.querySelector('#idea-list');
const count = document.querySelector('#idea-count');
const emptyState = document.querySelector('#empty-state');
const noResults = document.querySelector('#no-results');
const searchInput = document.querySelector('#idea-search');
const dialog = document.querySelector('#edit-dialog');
const editForm = document.querySelector('#edit-form');
const filterButtons = [...document.querySelectorAll('.filter-button')];
const storageStatus = document.querySelector('#storage-status');

let ideas = [];
let activeFilter = 'Todas';
let activeKey = null;
let activeSalt = null;
let activeIterations = PBKDF2_ITERATIONS;
let vaultExists = false;
let cryptoAvailable = false;
let saveQueue = Promise.resolve();

function setLockError(message) {
  lockError.textContent = message;
  lockError.hidden = !message;
}

function configureLockScreen() {
  setLockError('');
  try {
    vaultExists = Boolean(localStorage.getItem(STORAGE_KEY));
  } catch {
    vaultExists = false;
    setLockError('Este navegador no permite acceder al almacenamiento local.');
    unlockButton.disabled = true;
    return;
  }

  confirmField.hidden = vaultExists;
  confirmPasswordInput.required = !vaultExists;
  passwordInput.autocomplete = vaultExists ? 'current-password' : 'new-password';
  lockTitle.textContent = vaultExists ? 'Vuelve a tus ideas.' : 'Crea tu contraseña.';
  lockIntro.textContent = vaultExists
    ? 'Escribe tu contraseña maestra para descifrar y abrir tu colección.'
    : localStorage.getItem(LEGACY_STORAGE_KEY)
      ? 'Crea una contraseña maestra. También cifraremos tus ideas guardadas anteriormente.'
      : 'Elige una contraseña maestra para cifrar tus ideas en este dispositivo.';
  unlockButton.textContent = vaultExists ? 'Desbloquear' : 'Crear contraseña y abrir';
  cryptoAvailable = Boolean(window.isSecureContext && window.crypto?.subtle && window.crypto?.getRandomValues);
  if (!cryptoAvailable) {
    setLockError('Abre esta app en un contexto seguro, como HTTPS o localhost, para usar el cifrado.');
  }
  unlockButton.disabled = !cryptoAvailable;
}

function setUnlocked(unlocked) {
  appShell.hidden = !unlocked;
  lockScreen.hidden = unlocked;
  if (unlocked) titleInput.focus();
  else passwordInput.focus();
}

function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  if (typeof value !== 'string') throw new Error('Formato cifrado inválido.');
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function deriveEncryptionKey(password, salt, iterations) {
  const passwordKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function normalizeIdeas(value) {
  if (!Array.isArray(value)) throw new Error('El contenido de la colección no tiene un formato válido.');
  return value.map((idea) => {
    if (!idea || typeof idea.id !== 'string' || typeof idea.title !== 'string') {
      throw new Error('Una idea guardada no tiene un formato válido.');
    }
    return {
      id: idea.id,
      title: idea.title,
      note: typeof idea.note === 'string' ? idea.note : '',
      category: categories.includes(idea.category) ? idea.category : 'Otro',
      status: statuses.includes(idea.status) ? idea.status : statuses[0],
      createdAt: typeof idea.createdAt === 'string' ? idea.createdAt : new Date().toISOString(),
    };
  });
}

async function encryptIdeas(ideasToEncrypt, key, salt, iterations = PBKDF2_ITERATIONS) {
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    key,
    encoder.encode(JSON.stringify(ideasToEncrypt)),
  );
  return JSON.stringify({
    version: 1,
    cipher: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA-256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  });
}

async function decryptIdeas(storedValue, password) {
  const envelope = JSON.parse(storedValue);
  if (
    envelope.version !== 1 ||
    envelope.cipher !== 'AES-GCM-256' ||
    envelope.kdf !== 'PBKDF2-SHA-256' ||
    !Number.isInteger(envelope.iterations) ||
    envelope.iterations < PBKDF2_ITERATIONS ||
    envelope.iterations > MAX_STORED_ITERATIONS
  ) {
    throw new Error('La colección cifrada tiene un formato que esta versión no reconoce.');
  }

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) {
    throw new Error('La colección cifrada está incompleta.');
  }

  const key = await deriveEncryptionKey(password, salt, envelope.iterations);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    key,
    ciphertext,
  );
  return { key, salt, iterations: envelope.iterations, ideas: normalizeIdeas(JSON.parse(decoder.decode(plaintext))) };
}

function removeLegacyPlaintext() {
  if (localStorage.getItem(LEGACY_STORAGE_KEY) !== null) {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  }
  if (localStorage.getItem(LEGACY_STORAGE_KEY) !== null) {
    throw new Error('No se pudo borrar la copia anterior sin cifrar.');
  }
}

async function createVault(password) {
  const salt = randomBytes(16);
  const key = await deriveEncryptionKey(password, salt, PBKDF2_ITERATIONS);
  const legacyValue = localStorage.getItem(LEGACY_STORAGE_KEY);
  const savedIdeas = legacyValue ? normalizeIdeas(JSON.parse(legacyValue)) : [];
  const encrypted = await encryptIdeas(savedIdeas, key, salt);
  localStorage.setItem(STORAGE_KEY, encrypted);
  removeLegacyPlaintext();
  return { key, salt, iterations: PBKDF2_ITERATIONS, ideas: savedIdeas };
}

function saveIdeas() {
  if (!activeKey) return Promise.resolve(false);
  const snapshot = ideas.map((idea) => ({ ...idea }));
  const key = activeKey;
  const salt = activeSalt;
  const iterations = activeIterations;
  const operation = saveQueue.then(async () => {
    const encrypted = await encryptIdeas(snapshot, key, salt, iterations);
    localStorage.setItem(STORAGE_KEY, encrypted);
    storageStatus.textContent = 'Tus ideas están cifradas y guardadas en este navegador.';
    return true;
  }).catch(() => {
    storageStatus.textContent = 'No se pudo guardar el cifrado. Mantén esta página abierta para conservar tus cambios.';
    return false;
  });
  saveQueue = operation.then(() => undefined);
  return operation;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function render() {
  const query = searchInput.value.trim().toLocaleLowerCase('es');
  const visible = ideas.filter((idea) => {
    const matchesStatus = activeFilter === 'Todas' || idea.status === activeFilter;
    const searchable = `${idea.title} ${idea.note} ${idea.category}`.toLocaleLowerCase('es');
    return matchesStatus && searchable.includes(query);
  });

  count.textContent = String(ideas.length);
  list.replaceChildren(...visible.map(makeCard));
  emptyState.classList.toggle('is-hidden', ideas.length !== 0);
  noResults.classList.toggle('is-hidden', ideas.length === 0 || visible.length !== 0);
}

function makeCard(idea) {
  const card = makeElement('article', 'idea-card');
  const top = makeElement('div', 'card-top');
  top.append(makeElement('span', 'category', idea.category || 'Personal'));
  const status = makeElement('span', 'card-status', idea.status || statuses[0]);
  status.dataset.status = idea.status || statuses[0];
  top.append(status);

  const title = makeElement('h3', '', idea.title);
  const note = makeElement('p', '', idea.note || 'Sin descripción por ahora.');
  const bottom = makeElement('div', 'card-bottom');
  const date = makeElement('span', '', `Añadida ${formatDate(idea.createdAt)}`);
  const actions = makeElement('div', 'card-actions');
  const editButton = makeElement('button', 'icon-button', '✎');
  editButton.type = 'button';
  editButton.setAttribute('aria-label', `Editar ${idea.title}`);
  editButton.addEventListener('click', () => openEditor(idea));
  actions.append(editButton);
  bottom.append(date, actions);
  card.append(top, title, note, bottom);
  return card;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'hoy';
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(date);
}

function openEditor(idea) {
  editForm.elements.id.value = idea.id;
  editForm.elements.title.value = idea.title;
  editForm.elements.note.value = idea.note || '';
  editForm.elements.category.value = idea.category || 'Personal';
  editForm.elements.status.value = idea.status || statuses[0];
  dialog.showModal();
  editForm.elements.title.focus();
}

unlockForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  setLockError('');
  const password = passwordInput.value;
  const hadVault = Boolean(localStorage.getItem(STORAGE_KEY));

  if (!hadVault && Array.from(password).length < MIN_PASSWORD_LENGTH) {
    setLockError(`Elige una contraseña de al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
    passwordInput.focus();
    return;
  }
  if (!hadVault && password !== confirmPasswordInput.value) {
    setLockError('Las contraseñas no coinciden.');
    confirmPasswordInput.focus();
    return;
  }

  unlockButton.disabled = true;
  unlockButton.textContent = hadVault ? 'Descifrando…' : 'Cifrando…';
  try {
    const encryptedValue = localStorage.getItem(STORAGE_KEY);
    const result = encryptedValue ? await decryptIdeas(encryptedValue, password) : await createVault(password);
    if (encryptedValue) removeLegacyPlaintext();
    activeKey = result.key;
    activeSalt = result.salt;
    activeIterations = result.iterations;
    ideas = result.ideas;
    vaultExists = true;
    storageStatus.textContent = 'Tus ideas están cifradas y guardadas en este navegador.';
    searchInput.value = '';
    activeFilter = 'Todas';
    filterButtons.forEach((button) => {
      const active = button.dataset.filter === activeFilter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    render();
    setUnlocked(true);
  } catch {
    activeKey = null;
    activeSalt = null;
    ideas = [];
    configureLockScreen();
    setLockError(hadVault
      ? 'No se pudo abrir la colección. Revisa la contraseña; también podría estar dañada.'
      : 'No se pudo crear la colección cifrada. Revisa el espacio disponible en el navegador.');
  } finally {
    passwordInput.value = '';
    confirmPasswordInput.value = '';
    if (cryptoAvailable) unlockButton.disabled = false;
    unlockButton.textContent = vaultExists ? 'Desbloquear' : 'Crear contraseña y abrir';
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (!title) return titleInput.focus();

  const idea = {
    id: crypto.randomUUID(),
    title,
    note: noteInput.value.trim(),
    category: categoryInput.value,
    status: statuses[0],
    createdAt: new Date().toISOString(),
  };
  ideas.unshift(idea);
  if (!await saveIdeas()) {
    ideas = ideas.filter((item) => item.id !== idea.id);
    render();
    return;
  }
  form.reset();
  titleInput.focus();
  render();
});

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const idea = ideas.find((item) => item.id === editForm.elements.id.value);
  if (!idea) return dialog.close();
  const previous = { ...idea };
  idea.title = editForm.elements.title.value.trim();
  idea.note = editForm.elements.note.value.trim();
  idea.category = editForm.elements.category.value;
  idea.status = editForm.elements.status.value;
  if (!await saveIdeas()) {
    Object.assign(idea, previous);
    return;
  }
  dialog.close();
  render();
});

document.querySelector('#delete-idea').addEventListener('click', async () => {
  const previousIdeas = ideas;
  const id = editForm.elements.id.value;
  ideas = ideas.filter((idea) => idea.id !== id);
  if (!await saveIdeas()) {
    ideas = previousIdeas;
    render();
    return;
  }
  dialog.close();
  render();
});

document.querySelector('.close-button').addEventListener('click', () => dialog.close());
searchInput.addEventListener('input', render);
document.querySelector('#lock-button').addEventListener('click', () => {
  if (dialog.open) dialog.close();
  ideas = [];
  activeKey = null;
  activeSalt = null;
  activeFilter = 'Todas';
  list.replaceChildren();
  count.textContent = '0';
  form.reset();
  editForm.reset();
  searchInput.value = '';
  render();
  configureLockScreen();
  setUnlocked(false);
});

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    filterButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    render();
  });
});

configureLockScreen();

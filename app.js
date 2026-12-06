const STORAGE_KEY = 'ideas-personales-v1';
const statuses = ['Por explorar', 'En marcha', 'Hecha'];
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

let ideas = readIdeas();
let activeFilter = 'Todas';

function readIdeas() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((idea) => idea && typeof idea.id === 'string' && typeof idea.title === 'string') : [];
  } catch {
    return [];
  }
}

function saveIdeas() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ideas));
    document.querySelector('#storage-status').textContent = 'Tus ideas viven aquí, en tu navegador.';
  } catch {
    document.querySelector('#storage-status').textContent = 'No se pudo guardar. Revisa el espacio disponible del navegador.';
  }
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

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (!title) return titleInput.focus();

  ideas.unshift({
    id: crypto.randomUUID(),
    title,
    note: noteInput.value.trim(),
    category: categoryInput.value,
    status: statuses[0],
    createdAt: new Date().toISOString(),
  });
  saveIdeas();
  form.reset();
  titleInput.focus();
  render();
});

editForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const idea = ideas.find((item) => item.id === editForm.elements.id.value);
  if (!idea) return dialog.close();
  idea.title = editForm.elements.title.value.trim();
  idea.note = editForm.elements.note.value.trim();
  idea.category = editForm.elements.category.value;
  idea.status = editForm.elements.status.value;
  saveIdeas();
  dialog.close();
  render();
});

document.querySelector('#delete-idea').addEventListener('click', () => {
  const id = editForm.elements.id.value;
  ideas = ideas.filter((idea) => idea.id !== id);
  saveIdeas();
  dialog.close();
  render();
});

document.querySelector('.close-button').addEventListener('click', () => dialog.close());
searchInput.addEventListener('input', render);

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

render();

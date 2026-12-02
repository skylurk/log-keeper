const app = document.querySelector('#app');
const theme = document.querySelector('#theme');
const preferredTheme = matchMedia('(prefers-color-scheme: dark)');
function setTheme(value) {
  document.documentElement.dataset.theme = value;
  theme.textContent = value === 'dark' ? 'Light mode' : 'Dark mode';
}
setTheme(localStorage.getItem('maono-theme') || (preferredTheme.matches ? 'dark' : 'light'));
preferredTheme.addEventListener('change', event => {
  if (!localStorage.getItem('maono-theme')) setTheme(event.matches ? 'dark' : 'light');
});
theme.onclick = () => {
  const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('maono-theme', value);
  setTheme(value);
};

function element(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (typeof value === 'boolean') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}
const button = (text, action, className = 'quiet') => element('button', { type:'button', class:className, onclick:action }, text);
const submit = text => element('button', { type:'submit' }, text);
const hint = text => element('p', { class:'hint' }, text);
const label = (text, control) => element('label', {}, element('span', {}, text), control);
const errorBox = () => element('p', { class:'error', role:'alert' });
const get = (selector, root = document) => root.querySelector(selector);
async function api(path, method = 'GET', data) {
  const response = await fetch('/api/' + path, {
    method,
    ...(data === undefined ? {} : { headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(data) })
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status:response.status });
  return result;
}
function handle(form, feedback, action) {
  form.onsubmit = async event => {
    event.preventDefault();
    const submitter = get('[type=submit]', form);
    submitter.disabled = true;
    feedback.textContent = '';
    try { await action(); }
    catch (error) { feedback.textContent = error.message; }
    finally { submitter.disabled = false; }
  };
}
function select(items, current, action) {
  const control = element('select', { onchange:event => action(event.target.value) });
  for (const item of items) control.append(element('option', { value:item.id, selected:item.id === current }, item.name));
  return control;
}
function tabs(items, current, action) {
  return element('div', { class:'tabs' }, ...items.map(([id, name]) => {
    const control = button(name, () => action(id));
    control.setAttribute('aria-pressed', String(id === current));
    return control;
  }));
}

let firebaseAuth = false;
let branches = [];
let visitorBranch;
let visitorForm;
let visitorMode = 'in';
function desk() {
  const branch = branches.find(item => item.id === visitorBranch) || branches[0];
  visitorBranch = branch?.id;
  const formConfig = branch?.forms.find(item => item.id === visitorForm) || branch?.forms[0];
  const panel = element('section', { class:'card stack', 'aria-label':'Visitor form' });
  const hero = element('section', { class:'hero' },
    element('h1', {}, 'Welcome to Maono.'),
    element('p', {}, 'Check in when you arrive and check out when you leave.'));
  app.replaceChildren(element('div', { class:'desk' }, hero, panel));
  if (!branch) { panel.append(hint('No branches are available yet.')); return; }

  if (!branch.canCheckout) visitorMode = 'in';
  if (branch.canCheckout) panel.append(tabs([['in','Check in'], ['out','Check out']], visitorMode, mode => {
    visitorMode = mode;
    desk();
    get('#app [aria-pressed=true]')?.focus();
  }));
  panel.append(label('Branch', select(branches, branch.id, id => {
    visitorBranch = id;
    visitorForm = null;
    desk();
    get('#app select')?.focus();
  })));
  const form = element('form');
  const error = errorBox();
  if (visitorMode === 'out') {
    const code = element('input', { required:true, maxlength:16, minlength:16, autocomplete:'off', spellcheck:false, placeholder:'Enter your 16-character code' });
    form.append(element('h2', {}, 'Check out'), label('Checkout code', code), error, submit('Check out'));
    handle(form, error, async () => {
      await api('checkout', 'POST', { branch:branch.id, code:code.value });
      confirmation(panel, 'You’re checked out', 'Thanks for visiting Maono.');
    });
  } else {
    if (!formConfig) { panel.append(hint('This branch does not have a check-in form yet.')); return; }
    if (branch.forms.length > 1) {
      const forms = select(branch.forms, formConfig.id, id => {
        visitorForm = id;
        desk();
        app.querySelectorAll('select')[1]?.focus();
      });
      panel.append(label('Form', forms));
    }
    form.append(element('h2', {}, formConfig.name));
    const controls = formConfig.fields.map(field => {
      const attrs = { required:field.required, name:field.id };
      const control = field.type === 'textarea'
        ? element('textarea', { ...attrs, maxlength:2000, rows:3 })
        : element('input', { ...attrs, type:field.type, maxlength:300, ...(field.type === 'number' ? { step:'any' } : {}) });
      form.append(label(field.name + (field.required ? ' *' : ''), control));
      return [field.id, control];
    });
    form.append(error, submit('Check in'), hint('* Required field'));
    handle(form, error, async () => {
      const result = await api('visits', 'POST', { branch:branch.id, form:formConfig.id,
        values:Object.fromEntries(controls.map(([id, control]) => [id, control.value])) });
      confirmation(panel, 'You’re checked in', result.code ? 'Keep this code to check out when you leave.' : 'Thanks for checking in.', result.code);
    });
  }
  panel.append(form);
}
function confirmation(panel, title, message, code) {
  const heading = element('h2', { tabindex:'-1' }, title);
  panel.replaceChildren(heading, hint(message));
  if (code) panel.append(element('strong', { class:'code' }, code));
  panel.append(button('Back to visitor desk', () => { visitorMode = 'in'; desk(); get('#app select')?.focus(); }));
  heading.focus();
}

function signIn() {
  const form = element('form');
  const email = element('input', { type:'email', autocomplete:'username', required:true });
  const password = element('input', { type:'password', autocomplete:'current-password', required:true });
  const error = errorBox();
  if (firebaseAuth) form.append(label('Admin email', email));
  form.append(label('Admin password', password), error, submit('Sign in'));
  app.replaceChildren(element('section', { class:'card narrow' }, element('h1', {}, 'Admin sign-in'), form));
  handle(form, error, async () => { await api('login', 'POST', { email:email.value, password:password.value }); await route(); });
}

let adminTab = 'forms';
let draft;
let visitOffset = 0;
function admin() {
  const content = element('section', { class:'card stack' });
  app.replaceChildren(element('div', { class:'admin-heading' }, element('h1', {}, 'Administration'),
    button('Sign out', async () => {
      try { await api('logout', 'POST'); draft = null; visitOffset = 0; signIn(); }
      catch (error) { const feedback = errorBox(); feedback.textContent = error.message; content.prepend(feedback); }
    })),
    tabs([['forms','Branches & forms'], ['visits','Visitor log']], adminTab, tab => {
      adminTab = tab;
      admin();
      get('#app [aria-pressed=true]')?.focus();
    }), content);
  if (adminTab === 'visits') { showVisits(content); return; }
  draft ||= structuredClone(branches[0]) || newBranch();
  branchEditor(content);
}
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
const newBranch = () => ({ id:newId(), name:'', checkout:false, forms:[] });
const newField = () => ({ id:newId(), name:'', type:'text', required:false });
const input = (value, change) => element('input', { value, required:true, maxlength:100, oninput:event => change(event.target.value) });
const checkbox = (text, checked, change) => element('label', { class:'check' },
  element('input', { type:'checkbox', checked, onchange:event => change(event.target.checked) }), text);

function branchEditor(panel, notice = '') {
  const form = element('form');
  const error = errorBox();
  const success = element('p', { class:'success', role:'status' }, notice);
  const chooser = select([...branches, ...(!branches.some(branch => branch.id === draft.id) ? [{ id:draft.id, name:'New branch' }] : [])],
    draft.id, id => {
      draft = structuredClone(branches.find(branch => branch.id === id));
      branchEditor(panel);
      get('select', panel)?.focus();
    });
  panel.replaceChildren(element('h2', {}, 'Branches & forms'), label('Editing branch', chooser),
    element('div', {}, button('New branch', () => {
      draft = newBranch();
      branchEditor(panel);
      get('input', panel)?.focus();
    })), form);
  form.append(label('Branch name', input(draft.name, value => draft.name = value)),
    checkbox('Give visitors a checkout code at check-in', draft.checkout, value => draft.checkout = value));

  const groups = element('div', { class:'groups' });
  function drawGroups() {
    groups.replaceChildren();
    for (const config of draft.forms) {
      const section = element('fieldset', { class:'group' }, element('legend', {}, config.name || 'New form'),
        label('Form name', input(config.name, value => config.name = value)));
      for (const field of config.fields) {
        const types = [['text','Short text'],['textarea','Long text'],['email','Email'],['tel','Phone'],['number','Number'],['date','Date']]
          .map(([id, name]) => ({ id, name }));
        section.append(element('div', { class:'field' },
          label('Field name', input(field.name, value => field.name = value)),
          label('Field type', select(types, field.type, id => field.type = id)),
          checkbox('Required', field.required, value => field.required = value),
          button('Remove field', () => {
            config.fields = config.fields.filter(item => item !== field);
            drawGroups();
          })));
      }
      section.append(element('div', { class:'actions' }, button('Add field', () => {
        config.fields.push(newField());
        drawGroups();
        const previousForm = groups.children[draft.forms.indexOf(config)];
        Array.from(previousForm.querySelectorAll('.field input:not([type=checkbox])')).at(-1)?.focus();
      }), button('Remove form', () => {
        draft.forms = draft.forms.filter(item => item !== config);
        drawGroups();
      })));
      groups.append(section);
    }
  }
  drawGroups();
  form.append(groups, element('div', { class:'actions' }, button('Add form', () => {
    draft.forms.push({ id:newId(), name:'', fields:[newField()] });
    drawGroups();
    get('fieldset:last-child input', groups)?.focus();
  }), submit('Save branch')), error, success);
  handle(form, error, async () => {
    const saved = await api('admin/branches', 'PUT', draft);
    const position = branches.findIndex(branch => branch.id === saved.id);
    if (position === -1) branches.push(saved);
    else branches[position] = saved;
    draft = structuredClone(saved);
    branchEditor(panel, 'Branch saved.');
    get('[type=submit]', panel)?.focus();
  });
}

async function showVisits(panel) {
  panel.append(element('h2', {}, 'Visitor log'));
  try {
    const { visits, more } = await api('admin/visits?offset=' + visitOffset);
    if (!visits.length) { panel.append(hint('No visits on this page.')); }
    else {
      const head = element('tr', {}, ...['Branch / form','Checked in','Checkout','Responses'].map(name => element('th', { scope:'col' }, name)));
      const date = value => new Date(value).toLocaleString([], { dateStyle:'medium', timeStyle:'short' });
      const rows = visits.map(visit => {
        const answers = element('details', {}, element('summary', {}, 'View responses'),
          ...visit.answers.map(answer => element('p', {}, element('strong', {}, answer.name), element('br'), answer.value || '—')));
        return element('tr', {}, element('td', {}, visit.branch_name, element('br'), hint(visit.form_name)),
          element('td', {}, date(visit.arrived)), element('td', {}, visit.departed ? date(visit.departed) : visit.checkout ? 'Still checked in' : 'Unavailable'), element('td', {}, answers));
      });
      panel.append(element('div', { class:'table-wrap', tabindex:'0', 'aria-label':'Visit records' },
        element('table', {}, element('thead', {}, head), element('tbody', {}, ...rows))));
    }
    const actions = element('div', { class:'actions' });
    if (visitOffset) actions.append(button('Previous page', () => { visitOffset -= 50; admin(); }));
    if (more) actions.append(button('Next page', () => { visitOffset += 50; admin(); }));
    panel.append(actions);
  } catch (error) {
    if (error.status === 401) { signIn(); return; }
    const feedback = errorBox();
    feedback.textContent = error.message;
    panel.append(feedback);
  }
}
let navigation = 0;
async function route() {
  const current = ++navigation;
  const adminPage = location.hash === '#admin';
  get('#admin-link').removeAttribute('aria-current');
  get('#visit-link').removeAttribute('aria-current');
  get(adminPage ? '#admin-link' : '#visit-link').setAttribute('aria-current', 'page');
  app.replaceChildren(hint('Loading…'));
  try {
    const [data, config] = await Promise.all([api('branches'), adminPage ? api('config') : null]);
    if (current !== navigation) return;
    branches = data;
    if (!adminPage) { desk(); return; }
    firebaseAuth = config.firebaseAuth;
    await api('admin/session');
    if (current === navigation) admin();
  } catch (error) {
    if (current !== navigation) return;
    if (adminPage && error.status === 401) signIn();
    else app.replaceChildren(element('p', { class:'error', role:'alert' }, error.message), button('Try again', route));
  }
}
window.addEventListener('hashchange', route);
route();

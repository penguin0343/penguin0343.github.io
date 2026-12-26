const byId = id => document.getElementById(id);
const base = document.querySelector('meta[name="atlas-api-origin"]')?.content || import.meta.url;

async function auth(path, { method = 'GET', body } = {}) {
  const response = await fetch(new URL('./api/v1/auth/' + path, base), {
    method, credentials: 'include', cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 404 && path === 'session') throw new Error('Đăng nhập cần kết nối với máy chủ tài khoản.');
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Không thể xử lý yêu cầu tài khoản.');
  return result;
}

const dialog = byId('account-dialog');
const form = byId('account-form');
const profile = byId('account-profile');
const panel = byId('account-admin-panel');
const open = byId('account-open');
const admin = byId('account-admin');
const username = byId('account-username');
const password = byId('account-password');
const status = byId('account-status');
const submit = byId('account-submit');
const mode = byId('account-mode');
const previous = byId('account-previous');
const next = byId('account-next');
const list = byId('account-users');
let current = null;
let registering = false;
let pageOffset = 0;

function showAccount(account) {
  const accountChanged = current?.id !== account?.id || current?.role !== account?.role;
  current = account;
  open.textContent = account ? 'Tài khoản' : 'Đăng nhập';
  profile.hidden = !account;
  form.hidden = Boolean(account);
  if (accountChanged) {
    panel.hidden = true;
    list.replaceChildren();
  }
  if (account) {
    admin.hidden = account.role !== 'admin';
    byId('account-name').textContent = account.username;
    byId('account-role').textContent = account.role;
  }
}

function showMode(value) {
  registering = value;
  byId('account-title').textContent = value ? 'Tạo tài khoản' : 'Tài khoản';
  submit.textContent = value ? 'Đăng ký' : 'Đăng nhập';
  mode.textContent = value ? 'Đã có tài khoản' : 'Tạo tài khoản';
  password.autocomplete = value ? 'new-password' : 'current-password';
  password.minLength = value ? 12 : 1;
  byId('password-help').hidden = !value;
  password.value = '';
  status.textContent = '';
}

async function listAccounts(offset = 0) {
  previous.disabled = true;
  next.disabled = true;
  const page = await auth('admin/users?offset=' + offset);
  pageOffset = page.offset;
  panel.hidden = false;
  const rows = page.items.map(account => {
    const row = document.createElement('div');
    row.className = 'account-row';
    const label = document.createElement('span');
    label.textContent = account.username;
    const change = document.createElement('select');
    change.setAttribute('aria-label', 'Quyền của ' + account.username);
    for (const role of ['user', 'admin']) change.add(new Option(role, role));
    change.value = account.role;
    change.disabled = account.id === current?.id;
    change.addEventListener('change', async () => {
      change.disabled = true;
      try {
        const updated = await auth('admin/users/' + encodeURIComponent(account.id), {
          method: 'PATCH', body: { role: change.value },
        });
        account.role = updated.account.role;
        status.textContent = 'Đã cập nhật quyền cho ' + account.username + '.';
      } catch (error) {
        change.value = account.role;
        status.textContent = error.message;
      } finally {
        change.disabled = false;
      }
    });
    row.append(label, change);
    return row;
  });
  list.replaceChildren(...rows);
  previous.disabled = offset === 0;
  next.disabled = !page.hasMore;
}

async function openAccountPage(offset) {
  status.textContent = '';
  try {
    await listAccounts(offset);
  } catch (error) {
    status.textContent = error.message;
  }
}

open.addEventListener('click', async () => {
  panel.hidden = true;
  form.hidden = true;
  profile.hidden = true;
  showMode(false);
  status.textContent = 'Đang kiểm tra phiên đăng nhập…';
  dialog.showModal();
  try {
    showAccount((await auth('session')).account);
    status.textContent = '';
  } catch (error) {
    status.textContent = error.message;
  }
});

dialog.addEventListener('close', () => { password.value = ''; });
mode.addEventListener('click', () => {
  showMode(!registering);
  username.focus();
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true;
  mode.disabled = true;
  status.textContent = '';
  try {
    const { account } = await auth(registering ? 'register' : 'login', {
      method: 'POST', body: { username: username.value, password: password.value },
    });
    showMode(false);
    showAccount(account);
  } catch (error) {
    status.textContent = error.message;
  } finally {
    password.value = '';
    submit.disabled = false;
    mode.disabled = false;
  }
});
byId('account-logout').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await auth('logout', { method: 'POST' });
    showMode(false);
    showAccount(null);
    username.focus();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
admin.addEventListener('click', () => openAccountPage(0));
previous.addEventListener('click', () => openAccountPage(pageOffset - 50));
next.addEventListener('click', () => openAccountPage(pageOffset + 50));

auth('session').then(({ account }) => {
  if (!dialog.open && account) open.textContent = 'Tài khoản';
}).catch(() => {});

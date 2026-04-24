const apiProtocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
function resolveAppBasePath() {
  const pathname = String(window.location.pathname || '/');
  return pathname.startsWith('/status/') || pathname === '/status' ? '/status' : '';
}

function resolveApiBase() {
  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const host = window.location.hostname || '127.0.0.1';
  const port = String(window.location.port || '').trim();
  const appBasePath = resolveAppBasePath();

  if (window.location.protocol === 'file:') {
    return `${protocol}//127.0.0.1:8000/api`;
  }

  if (appBasePath) {
    return `${protocol}//${host}${port ? `:${port}` : ''}${appBasePath}/api`;
  }

  if (port === '8080') {
    return `${protocol}//${host}:8000/api`;
  }

  if (port === '8081') {
    return `${protocol}//${host}:8001/api`;
  }

  if (!port || port === '80' || port === '443' || port === '8000' || port === '8001') {
    return `${protocol}//${host}${port ? `:${port}` : ''}/api`;
  }

  return `${protocol}//${host}:8000/api`;
}

const API_BASE = resolveApiBase();
const APP_BASE_PATH = resolveAppBasePath();
const page = document.body.dataset.page;
let token = sessionStorage.getItem('access_token') || '';
let role = sessionStorage.getItem('role') || '';
let currentUsername = sessionStorage.getItem('username') || '';
const eyeOpenIcon = `<span class="eye-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12C3.8 8.7 7.3 6 12 6C16.7 6 20.2 8.7 22 12C20.2 15.3 16.7 18 12 18C7.3 18 3.8 15.3 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/></svg></span>`;
const eyeClosedIcon = `<span class="eye-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12C3.8 8.7 7.3 6 12 6C16.7 6 20.2 8.7 22 12C20.2 15.3 16.7 18 12 18C7.3 18 3.8 15.3 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="4" y1="20" x2="20" y2="4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>`;
const SESSION_VALIDATION_INTERVAL_MS = 60000;
const SESSION_INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;
let sessionInvalidated = false;
let sessionValidationTimer = null;
let inactivityTimer = null;
const sessionInfo = document.getElementById('sessionInfo');
const AUDIT_ACTION_LABELS = {
  INSERT: 'Creados',
  UPDATE: 'Actualizados',
  DELETE: 'Borrados',
  MASS_IMPORT: 'Carga Masiva',
};

function formatAuditActionLabel(actionValue) {
  const actionKey = String(actionValue || '').trim().toUpperCase();
  return AUDIT_ACTION_LABELS[actionKey] || String(actionValue || '');
}

function isReloadNavigation() {
  try {
    const entries = performance.getEntriesByType('navigation');
    if (Array.isArray(entries) && entries.length > 0) {
      return entries[0].type === 'reload';
    }
    if (performance && performance.navigation) {
      return performance.navigation.type === 1;
    }
  } catch (_error) {
  }
  return false;
}

function isBackForwardNavigation() {
  try {
    const entries = performance.getEntriesByType('navigation');
    if (Array.isArray(entries) && entries.length > 0) {
      return entries[0].type === 'back_forward';
    }
    if (performance && performance.navigation) {
      return performance.navigation.type === 2;
    }
  } catch (_error) {
  }
  return false;
}

function clearSessionState() {
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('role');
  sessionStorage.removeItem('username');
  sessionStorage.removeItem('deleted_users_count');
}

function stopInactivityTimer() {
  if (!inactivityTimer) return;
  window.clearTimeout(inactivityTimer);
  inactivityTimer = null;
}

function resetInactivityTimer() {
  if (!token || role !== 'superadministrador' || sessionInvalidated) return;
  stopInactivityTimer();
  inactivityTimer = window.setTimeout(() => {
    sessionInvalidated = false;
    invalidateSession('Sesión finalizada por inactividad. Inicie sesión nuevamente.');
  }, SESSION_INACTIVITY_TIMEOUT_MS);
}

function bindInactivityWatchers() {
  const events = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
  events.forEach((eventName) => {
    document.addEventListener(eventName, () => {
      resetInactivityTimer();
    }, { passive: true });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      resetInactivityTimer();
    }
  });
}

function invalidateSession(message = 'La sesión expiró. Inicie sesión nuevamente.') {
  if (sessionInvalidated) return;
  sessionInvalidated = true;
  stopInactivityTimer();
  if (sessionValidationTimer) {
    window.clearInterval(sessionValidationTimer);
    sessionValidationTimer = null;
  }
  token = '';
  role = '';
  currentUsername = '';
  clearSessionState();
  sessionStorage.setItem('logout_message', message);
  redirectToLogin();
}

function redirectToLogin() {
  const loginPath = `${APP_BASE_PATH}/index.html`;
  if (isInIframe) {
    window.parent.location.replace(loginPath);
  } else {
    window.location.replace(loginPath);
  }
}

function decodeTokenPayload(jwt) {
  try {
    const payload = jwt.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(normalized));
  } catch (_error) {
    return null;
  }
}

function decodeUsernameFromToken(jwt) {
  try {
    const payload = jwt.split('.')[1];
    if (!payload) return '';
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(atob(normalized));
    return decoded?.sub ? String(decoded.sub) : '';
  } catch (_error) {
    return '';
  }
}

function renderSessionInfo() {
  if (!sessionInfo) return;
  if (!token || !role) {
    sessionInfo.textContent = '';
    return;
  }
  const username = currentUsername || decodeUsernameFromToken(token) || 'usuario';
  sessionInfo.innerHTML = `
    <span class="session-user">Usuario: ${username}</span>
    <button id="logoutBtn" class="logout-btn" type="button">Cerrar sesión</button>
  `;
}

const isInIframe = window.parent && window.parent !== window;

if (isReloadNavigation()) {
  clearSessionState();
  redirectToLogin();
}

if (isBackForwardNavigation()) {
  invalidateSession();
}

window.history.replaceState({ super_guard: true }, document.title, window.location.href);
window.history.pushState({ super_guard: true }, document.title, window.location.href);
window.addEventListener('popstate', () => {
  invalidateSession();
});

const tokenPayload = token ? decodeTokenPayload(token) : null;
const tokenRole = String(tokenPayload?.role || '').trim().toLowerCase();
const tokenExp = Number(tokenPayload?.exp || 0);
const tokenExpired = tokenExp > 0 && (Date.now() >= tokenExp * 1000);

if (!token || role !== 'superadministrador' || tokenRole !== 'superadministrador' || tokenExpired) {
  invalidateSession();
} else {
  resetInactivityTimer();
}

renderSessionInfo();

if (sessionInfo) {
  sessionInfo.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.id !== 'logoutBtn') return;
    invalidateSession();
  });
}

async function validateSessionWithServer() {
  if (!token || role !== 'superadministrador') {
    invalidateSession();
    return false;
  }

  try {
    const response = await fetch(`${API_BASE}/permissions/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      invalidateSession();
      return false;
    }
    return true;
  } catch (_error) {
    return false;
  }
}

function startSessionValidationLoop() {
  void validateSessionWithServer();

  sessionValidationTimer = window.setInterval(() => {
    void validateSessionWithServer();
  }, SESSION_VALIDATION_INTERVAL_MS);

  window.addEventListener('focus', () => {
    void validateSessionWithServer();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void validateSessionWithServer();
    }
  });
}

startSessionValidationLoop();
bindInactivityWatchers();

const pageMessage = document.getElementById('pageMessage');
const outputTableWrapper = document.getElementById('outputTableWrapper');
const outputTable = document.getElementById('outputTable');

function normalizeErrorDetail(detail) {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && item.msg) return String(item.msg);
        return JSON.stringify(item);
      })
      .join(' | ');
  }
  if (detail && typeof detail === 'object') {
    if (detail.message) return String(detail.message);
    if (detail.msg) return String(detail.msg);
    return JSON.stringify(detail);
  }
  return 'Error de solicitud';
}

function setBusy(button, busy, busyText) {
  if (!button) return;
  if (!button.dataset.defaultText) {
    button.dataset.defaultText = button.textContent;
  }
  button.disabled = busy;
  button.textContent = busy ? busyText : button.dataset.defaultText;
}

function scrollToVisibleMessage(element) {
  if (!(element instanceof HTMLElement)) return;
  const headerOffset = 110;
  const top = window.scrollY + element.getBoundingClientRect().top - headerOffset;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: 'smooth',
  });
}

function setPageMessage(text, { scroll = true } = {}) {
  if (!pageMessage) return;
  pageMessage.textContent = text;
  if (scroll && String(text || '').trim()) {
    scrollToVisibleMessage(pageMessage);
  }
}

function showMessage(text) {
  setPageMessage(repairMojibakeText(text));
  if (outputTableWrapper && outputTable) {
    outputTableWrapper.classList.add('hidden');
    outputTable.innerHTML = '';
  }
}

function formatAuditDateTime(value) {
  if (value == null || value === '') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');

  return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
}

function repairMojibakeText(value) {
  if (value == null) return '';
  const text = String(value);
  if (!/[\u00C3\u00C2\uFFFD]/.test(text)) return text;

  try {
    const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
    const decoded = new TextDecoder('utf-8').decode(bytes);
    return /[\u00C3\u00C2\uFFFD]/.test(decoded) ? text : decoded;
  } catch (_error) {
    return text;
  }
}

function confirmAction(message) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'confirm-dialog';
    dialog.innerHTML = `
      <p class="confirm-message"></p>
      <div class="confirm-actions">
        <button type="button" class="confirm-btn cancel">Cancelar</button>
        <button type="button" class="confirm-btn accept">Aceptar</button>
      </div>
    `;

    const messageNode = dialog.querySelector('.confirm-message');
    const cancelBtn = dialog.querySelector('.confirm-btn.cancel');
    const acceptBtn = dialog.querySelector('.confirm-btn.accept');
    if (messageNode) messageNode.textContent = repairMojibakeText(message);

    const cleanup = (result) => {
      overlay.remove();
      resolve(result);
    };

    cancelBtn?.addEventListener('click', () => cleanup(false));
    acceptBtn?.addEventListener('click', () => cleanup(true));
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) cleanup(false);
    });

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
  });
}

function confirmByTyping(expectedText, message) {
  return Promise.resolve(true);
  return new Promise((resolve) => {
    const normalizedExpected = String(expectedText || '').trim();
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'confirm-dialog';
    dialog.innerHTML = `
      <p class="confirm-message"></p>
      <label class="confirm-typing-label">
        Escriba exactamente:
        <strong class="confirm-typing-expected"></strong>
      </label>
      <input type="text" class="confirm-typing-input" autocomplete="off" />
      <div class="confirm-actions">
        <button type="button" class="confirm-btn cancel">Cancelar</button>
        <button type="button" class="confirm-btn accept">Confirmar</button>
      </div>
    `;

    const messageNode = dialog.querySelector('.confirm-message');
    const expectedNode = dialog.querySelector('.confirm-typing-expected');
    const input = dialog.querySelector('.confirm-typing-input');
    const cancelBtn = dialog.querySelector('.confirm-btn.cancel');
    const acceptBtn = dialog.querySelector('.confirm-btn.accept');

    if (messageNode) messageNode.textContent = repairMojibakeText(message);
    if (expectedNode) expectedNode.textContent = normalizedExpected;

    const cleanup = (result) => {
      overlay.remove();
      resolve(result);
    };

    const validate = () => {
      if (!(input instanceof HTMLInputElement) || !(acceptBtn instanceof HTMLButtonElement)) return;
      acceptBtn.disabled = input.value.trim() !== normalizedExpected;
    };

    cancelBtn?.addEventListener('click', () => cleanup(false));
    acceptBtn?.addEventListener('click', () => cleanup(true));
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) cleanup(false);
    });
    input?.addEventListener('input', validate);

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    validate();
    input?.focus();
  });
}

function bindPasswordToggle(button, input) {
  if (!(button instanceof HTMLButtonElement) || !(input instanceof HTMLInputElement)) return;
  button.innerHTML = eyeOpenIcon;
  button.setAttribute('aria-label', 'Mostrar contraseña');
  button.setAttribute('title', 'Mostrar contraseña');
  button.addEventListener('click', () => {
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    button.setAttribute('aria-label', showing ? 'Mostrar contraseña' : 'Ocultar contraseña');
    button.setAttribute('title', showing ? 'Mostrar contraseña' : 'Ocultar contraseña');
    button.innerHTML = showing ? eyeOpenIcon : eyeClosedIcon;
  });
}

function showTable(rows) {
  if (!outputTableWrapper || !outputTable) {
    showMessage(JSON.stringify(rows, null, 2));
    return;
  }
  if (!rows.length) {
    showMessage(page === 'audit' ? 'Sin transacciones registradas.' : 'Sin resultados.');
    return;
  }

  const allColumns = Array.from(
    rows.reduce((acc, row) => {
      Object.keys(row).forEach((key) => acc.add(key));
      return acc;
    }, new Set())
  );

  const auditHeaderAliases = {
    actor_username: 'Usuario',
    action: 'Acción',
    entity: 'Entidad',
    entity_id: 'Identificador de entidad',
    detail: 'Detalle',
    created_at: 'Fecha y hora',
  };

  const columns = page === 'audit'
    ? allColumns.filter((key) => key !== 'id' && key !== 'actor_user_id' && key !== 'entity_id')
    : allColumns;

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  columns.forEach((column) => {
    const th = document.createElement('th');
    th.textContent = page === 'audit' ? (auditHeaderAliases[column] || column) : column;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);

  const tbody = document.createElement('tbody');
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    columns.forEach((column) => {
      const td = document.createElement('td');
      if (page === 'audit' && column === 'created_at') {
        td.textContent = formatAuditDateTime(row[column]);
      } else if (page === 'audit' && column === 'action') {
        td.textContent = formatAuditActionLabel(row[column]);
      } else if (page === 'audit') {
        td.textContent = repairMojibakeText(row[column]);
      } else {
        td.textContent = row[column] == null ? '' : String(row[column]);
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  outputTable.innerHTML = '';
  outputTable.appendChild(thead);
  outputTable.appendChild(tbody);
  outputTableWrapper.classList.remove('hidden');
  setPageMessage(
    page === 'audit'
      ? `Transacciones registradas: ${rows.length}`
      : `Resultados encontrados: ${rows.length}`
  );
  scrollToVisibleMessage(outputTableWrapper);
}

async function api(path, options = {}) {
  const headers = options.headers || {};
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  const isJsonResponse = contentType.includes('application/json');
  const data = isJsonResponse ? await response.json().catch(() => ({})) : {};
  if (response.status === 401 || response.status === 403) {
    invalidateSession();
    throw new Error('Sesión no válida. Inicie sesión nuevamente.');
  }
  if (!isJsonResponse) {
    throw new Error(`La respuesta del servidor no es JSON. Verifique que el frontend apunte al backend correcto. (endpoint: ${API_BASE}${path}, status: ${response.status})`);
  }
  if (!response.ok) {
    const footer = ` (endpoint: ${API_BASE}${path}, status: ${response.status})`;
    const detail = normalizeErrorDetail(data.detail || response.statusText || 'Error de solicitud');
    throw new Error(`${detail}${footer}`);
  }
  return data;
}

if (page === 'users') {
  const crudMenu = document.querySelector('.crud-vertical-menu');
  const crudMenuButtons = Array.from(document.querySelectorAll('.crud-menu-btn'));
  const crudPanels = Array.from(document.querySelectorAll('.crud-panel'));
  const createUserForm = document.getElementById('createUserForm');
  const adminPasswordResetForm = document.getElementById('adminPasswordResetForm');
  const adminPasswordResetUserSelect = document.getElementById('adminPasswordResetUserSelect');
  const changePasswordForm = document.getElementById('changePasswordForm');
  const passwordToggleButtons = Array.from(document.querySelectorAll('[data-toggle-password]'));
  let userPasswordUpdateSupported = true;
  const adminPasswordResetMenuBtn = document.querySelector('.crud-menu-btn[data-panel="crudAdminPasswordResetPanel"]');

  if (adminPasswordResetMenuBtn) {
    adminPasswordResetMenuBtn.textContent = 'Restaurar Contraseña de Administradores';
  }

  passwordToggleButtons.forEach((toggleButton) => {
    const inputName = toggleButton.getAttribute('data-target-name');
    if (!inputName) return;
    const targetInput = document.querySelector(`input[name="${inputName}"]`);
    bindPasswordToggle(toggleButton, targetInput);
  });

  const deleteUserForm = document.getElementById('deleteUserForm');
  const readUsersTableWrapper = document.getElementById('readUsersTableWrapper');
  const readUsersTable = document.getElementById('readUsersTable');
  const readUsersSearchWrapper = document.getElementById('readUsersSearchWrapper');
  const readUsersSearchInput = document.getElementById('readUsersSearchInput');
  const readUSersSearchCount = document.getElementById('readUsersSearchCount');
  const readUsersSummary = document.getElementById('readUsersSummary');
  const updateUsersTableWrapper = document.getElementById('updateUsersTableWrapper');
  const updateUsersTable = document.getElementById('updateUsersTable');
  const updateUsersSearchWrapper = document.getElementById('updateUsersSearchWrapper');
  const updateUsersSearchInput = document.getElementById('updateUsersSearchInput');
  const updateUsersSearchCount = document.getElementById('updateUsersSearchCount');
  const updateUsersSummary = document.getElementById('updateUsersSummary');
  const deleteUsersTableWrapper = document.getElementById('deleteUsersTableWrapper');
  const deleteUsersTable = document.getElementById('deleteUsersTable');
  let selectedDeleteUserId = '';
  let deletedUsersCount = Number(sessionStorage.getItem('deleted_users_count') || '0');
  let allLoadedUsers = [];

  const renderDeleteStatus = () => {
    if (!pageMessage) return;
    sessionStorage.setItem('deleted_users_count', String(deletedUsersCount));
    setPageMessage(deletedUsersCount > 0 ? `Usuarios eliminados: ${deletedUsersCount}` : '', { scroll: false });
  };

  const renderUsersSummary = (users, summaryElement) => {
    if (!summaryElement) return;
    const totalUsers = users.length;
    const activeUsers = users.filter((u) => u.is_active).length;
    const inactiveUsers = totalUsers - activeUsers;
    const adminCount = users.filter((u) => String(u.role || '').toLowerCase() === 'administrador').length;

    summaryElement.innerHTML = `
      <div class="users-summary-stat">
        <span class="users-summary-stat-label">Total</span>
        <span class="users-summary-stat-value">${totalUsers}</span>
      </div>
      <div class="users-summary-stat">
        <span class="users-summary-stat-label">Activos</span>
        <span class="users-summary-stat-value">${activeUsers}</span>
      </div>
      <div class="users-summary-stat">
        <span class="users-summary-stat-label">Inactivos</span>
        <span class="users-summary-stat-value">${inactiveUsers}</span>
      </div>
      <div class="users-summary-stat">
        <span class="users-summary-stat-label">Admins</span>
        <span class="users-summary-stat-value">${adminCount}</span>
      </div>
    `;
    summaryElement.classList.remove('hidden');
  };

  const filterUsersBySearch = (users, searchTerm) => {
    if (!searchTerm.trim()) return users;
    const term = String(searchTerm).toLowerCase().trim();
    return users.filter((user) => String(user.username || '').toLowerCase().includes(term));
  };

  const setupSearchListeners = (searchInput, searchCountElement, users, onFilter) => {
    if (!searchInput) return;
    const handleFilter = () => {
      const filtered = filterUsersBySearch(users, searchInput.value);
      if (searchCountElement) {
        searchCountElement.textContent = `${filtered.length} de ${users.length}`;
      }
      onFilter(filtered);
    };
    searchInput.oninput = handleFilter;
    handleFilter();
  };

  const hideUsersTables = () => {
    [readUsersTableWrapper, updateUsersTableWrapper, deleteUsersTableWrapper].forEach((wrapper) => {
      if (!wrapper) return;
      wrapper.classList.add('hidden');
      const table = wrapper.querySelector('table');
      if (table) table.innerHTML = '';
    });
  };

  const resetUsersSearchState = () => {
    if (readUsersSearchInput) {
      readUsersSearchInput.value = '';
    }
    if (readUSersSearchCount) {
      readUSersSearchCount.textContent = '';
    }
    readUsersSearchWrapper?.classList.add('hidden');

    if (updateUsersSearchInput) {
      updateUsersSearchInput.value = '';
    }
    if (updateUsersSearchCount) {
      updateUsersSearchCount.textContent = '';
    }
    updateUsersSearchWrapper?.classList.add('hidden');
  };

  const showDeleteUsersTable = (users) => {
    if (!deleteUsersTable || !deleteUsersTableWrapper) return;

    const rows = users.filter((user) => String(user.role || '').toLowerCase() !== 'superadministrador');
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    ['Validar', 'Nombre de usuario', 'Rol', 'Estado'].forEach((title) => {
      const th = document.createElement('th');
      th.textContent = title;
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);

    const tbody = document.createElement('tbody');
    const checkboxes = [];
    rows.forEach((user) => {
      const tr = document.createElement('tr');

      const validateCell = document.createElement('td');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = String(user.id) === selectedDeleteUserId;
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          checkboxes.forEach((other) => {
            if (other !== checkbox) other.checked = false;
          });
          selectedDeleteUserId = String(user.id);
        } else if (selectedDeleteUserId === String(user.id)) {
          selectedDeleteUserId = '';
        }
      });
      checkboxes.push(checkbox);
      validateCell.appendChild(checkbox);
      tr.appendChild(validateCell);

      const usernameCell = document.createElement('td');
      usernameCell.textContent = String(user.username);
      tr.appendChild(usernameCell);

      const roleCell = document.createElement('td');
      roleCell.textContent = String(user.role);
      tr.appendChild(roleCell);

      const statusCell = document.createElement('td');
      statusCell.textContent = user.is_active ? 'Activo' : 'Inactivo';
      tr.appendChild(statusCell);

      tbody.appendChild(tr);
    });

    deleteUsersTable.innerHTML = '';
    deleteUsersTable.appendChild(thead);
    deleteUsersTable.appendChild(tbody);
    deleteUsersTableWrapper.classList.remove('hidden');
  };

  const showUsersTable = (users, { editable = false, table, wrapper, statusText = '' } = {}) => {
    if (!table || !wrapper) {
      showMessage(JSON.stringify(users, null, 2));
      return;
    }

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const headers = ['Nombre de usuario', 'Rol', 'Estado'];
    if (editable && userPasswordUpdateSupported) {
      headers.push('Actualizar contraseña');
    }
    headers.forEach((title) => {
      const th = document.createElement('th');
      th.textContent = title;
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);

    const tbody = document.createElement('tbody');
    users.forEach((user) => {
      const tr = document.createElement('tr');
      const currentRole = String(user.role || '').toLowerCase();

      const usernameCell = document.createElement('td');
      usernameCell.textContent = String(user.username);
      tr.appendChild(usernameCell);

      const roleCell = document.createElement('td');
      if (editable && currentRole !== 'superadministrador') {
        const roleSelect = document.createElement('select');
        const roleOptions = [
          { value: 'usuario', label: 'Usuario' },
          { value: 'administrador', label: 'Administrador' },
        ];

        roleOptions.forEach((roleOption) => {
          const option = document.createElement('option');
          option.value = roleOption.value;
          option.textContent = roleOption.label;
          option.selected = roleOption.value === currentRole;
          roleSelect.appendChild(option);
        });

        roleSelect.addEventListener('change', async () => {
          const selectedRole = roleSelect.value;
          if (selectedRole === currentRole) return;

          const confirmRoleChange = await confirmAction(
            `CAMBIO DE ROL\n\nUsuario: ${user.username}\nRol actual: ${currentRole}\nNuevo rol: ${selectedRole}\n\n¿Confirma esta acción?`
          );
          if (!confirmRoleChange) {
            roleSelect.value = currentRole;
            return;
          }

          try {
            await api(`/users/${user.id}/role`, {
              method: 'PATCH',
              body: JSON.stringify({ role: selectedRole }),
            });
            showMessage(`Rol actualizado para ${user.username}: ${selectedRole}`);
            await refreshUsersTablesSilently();
          } catch (error) {
            roleSelect.value = currentRole;
            showMessage(error.message);
          }
        });

        roleCell.appendChild(roleSelect);
      } else {
        roleCell.textContent = currentRole === 'superadministrador' ? 'Superadministrador' : String(user.role);
      }
      tr.appendChild(roleCell);

      const activeCell = document.createElement('td');
      if (editable) {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = Boolean(user.is_active);
        checkbox.disabled = user.role === 'superadministrador';
        checkbox.addEventListener('change', async () => {
          const newStatus = checkbox.checked ? 'habilitado' : 'inhabilitado';
          const confirmUpdate = await confirmAction(
            `CAMBIO DE ESTADO\n\nUsuario: ${user.username}\nEstado actual: ${user.is_active ? 'Activo' : 'Inactivo'}\nNuevo estado: ${newStatus}\n\n¿Confirma esta acción?`
          );
          if (!confirmUpdate) {
            checkbox.checked = !checkbox.checked;
            return;
          }
          try {
            await api(`/users/${user.id}/active`, {
              method: 'PATCH',
              body: JSON.stringify({ is_active: checkbox.checked }),
            });
            showMessage(`Estado actualizado para ${user.username}: ${checkbox.checked ? 'habilitado' : 'inhabilitado'}`);
            await refreshUsersTablesSilently();
          } catch (error) {
            checkbox.checked = !checkbox.checked;
            showMessage(error.message);
          }
        });
        activeCell.appendChild(checkbox);
      } else {
        activeCell.textContent = user.is_active ? 'Activo' : 'Inactivo';
      }
      tr.appendChild(activeCell);

      if (editable && userPasswordUpdateSupported) {
        const passwordCell = document.createElement('td');
        if (currentRole !== 'superadministrador') {
          const rowWrapper = document.createElement('div');
          rowWrapper.className = 'password-update-row';

          const passwordField = document.createElement('div');
          passwordField.className = 'password-field';

          const passwordInput = document.createElement('input');
          passwordInput.type = 'password';
          passwordInput.placeholder = 'Nueva contraseña';
          passwordInput.minLength = 8;

          const toggleBtn = document.createElement('button');
          toggleBtn.type = 'button';
          toggleBtn.className = 'password-toggle-btn';
          bindPasswordToggle(toggleBtn, passwordInput);

          const updateBtn = document.createElement('button');
          updateBtn.type = 'button';
          updateBtn.className = 'plain-update-btn';
          updateBtn.textContent = 'Actualizar';
          updateBtn.addEventListener('click', async () => {
            const newPassword = String(passwordInput.value || '').trim();
            if (!newPassword) {
              showMessage('Debe ingresar la nueva contraseña.');
              return;
            }
            if (newPassword.length < 8) {
              showMessage('La contraseña debe tener al menos 8 caracteres.');
              return;
            }
            if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/.test(newPassword)) {
              showMessage('La contraseña debe incluir mayúscula, minúscula, número y símbolo.');
              return;
            }
            const confirmNewPassword = await confirmAction(`¿Confirma cambiar la contraseña de ${user.username}?`);
            if (!confirmNewPassword) return;
            try {
              await api(`/users/${user.id}/password-reset`, {
                method: 'PATCH',
                body: JSON.stringify({ new_password: newPassword }),
              });
              showMessage(`Contraseña actualizada para ${user.username}. El usuario deberá cambiarla en su próximo inicio de sesión.`);
              passwordInput.value = '';
            } catch (error) {
              showMessage(String(error?.message || error || 'Error desconocido'));
            }
          });

          passwordField.appendChild(passwordInput);
          passwordField.appendChild(toggleBtn);
          rowWrapper.appendChild(passwordField);
          rowWrapper.appendChild(updateBtn);
          passwordCell.appendChild(rowWrapper);
        } else {
          passwordCell.textContent = '-';
        }
        tr.appendChild(passwordCell);
      }

      tbody.appendChild(tr);
    });

    table.innerHTML = '';
    table.appendChild(thead);
    table.appendChild(tbody);
    wrapper.classList.remove('hidden');
    if (pageMessage && statusText) {
      pageMessage.textContent = statusText;
    }
  };

  const loadUsers = async () => {
    const users = await api('/users');
    return Array.isArray(users) ? users : [];
  };

  const loadUsersCapabilities = async () => {
    try {
      const apiRoot = API_BASE.replace(/\/api$/, '');
      const response = await fetch(`${apiRoot}/openapi.json`);
      const schema = await response.json().catch(() => ({}));
      const paths = schema && typeof schema === 'object' ? schema.paths || {} : {};
      userPasswordUpdateSupported = Boolean(paths['/api/users/{user_id}/password-reset']?.patch);
      if (!userPasswordUpdateSupported) {
        // Mensaje eliminado: ya existe endpoint para actualizar contraseñas de otros usuarios.
      }
    } catch (_error) {
      userPasswordUpdateSupported = true;
    }
  };

  const loadUsersReadOnly = async () => {
    const users = await loadUsers();
    allLoadedUsers = users;
    showUsersTable(users, {
      editable: false,
      table: readUsersTable,
      wrapper: readUsersTableWrapper,
      statusText: `Usuarios consultados: ${users.length}`,
    });
    renderUsersSummary(users, readUsersSummary);
    readUsersSearchWrapper?.classList.remove('hidden');
    setupSearchListeners(readUsersSearchInput, readUSersSearchCount, users, (filtered) => {
      showUsersTable(filtered, {
        editable: false,
        table: readUsersTable,
        wrapper: readUsersTableWrapper,
        statusText: '',
      });
    });
  };

  const loadUsersForUpdate = async () => {
    const users = await loadUsers();
    allLoadedUsers = users;
    showUsersTable(users, { editable: true, table: updateUsersTable, wrapper: updateUsersTableWrapper });
    renderUsersSummary(users, updateUsersSummary);
    updateUsersSearchWrapper?.classList.remove('hidden');
    setupSearchListeners(updateUsersSearchInput, updateUsersSearchCount, users, (filtered) => {
      showUsersTable(filtered, { editable: true, table: updateUsersTable, wrapper: updateUsersTableWrapper });
    });
  };

  const loadUsersForDelete = async () => {
    const users = await loadUsers();
    if (!users.some((user) => String(user.id) === selectedDeleteUserId)) {
      selectedDeleteUserId = '';
    }
    showDeleteUsersTable(users);
  };

  const loadAdminUsersForPasswordReset = async () => {
    if (!adminPasswordResetUserSelect) return;
    const users = await loadUsers();
    const adminUsers = users
      .filter((user) => String(user.role || '').toLowerCase() === 'administrador')
      .sort((a, b) => String(a.username || '').localeCompare(String(b.username || '')));

    adminPasswordResetUserSelect.innerHTML = '<option value="" selected disabled>Seleccione un administrador</option>';
    adminUsers.forEach((user) => {
      const option = document.createElement('option');
      option.value = String(user.id);
      option.textContent = String(user.username);
      adminPasswordResetUserSelect.appendChild(option);
    });
  };

  const refreshUsersTablesSilently = async () => {
    const users = await loadUsers();
    allLoadedUsers = users;
    showUsersTable(users, {
      editable: false,
      table: readUsersTable,
      wrapper: readUsersTableWrapper,
    });
    renderUsersSummary(users, readUsersSummary);
    if (readUsersSearchInput) {
      readUsersSearchInput.value = '';
      readUSersSearchCount.textContent = '';
    }
    showUsersTable(users, {
      editable: true,
      table: updateUsersTable,
      wrapper: updateUsersTableWrapper,
    });
    renderUsersSummary(users, updateUsersSummary);
    if (updateUsersSearchInput) {
      updateUsersSearchInput.value = '';
      updateUsersSearchCount.textContent = '';
    }
    if (!users.some((user) => String(user.id) === selectedDeleteUserId)) {
      selectedDeleteUserId = '';
    }
    showDeleteUsersTable(users);
  };

  const setActivePanel = async (panelId) => {
    crudPanels.forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== panelId);
    });
    crudMenuButtons.forEach((button) => {
      const isActive = button.getAttribute('data-panel') === panelId;
      button.classList.toggle('active', isActive);
    });
    hideUsersTables();
    resetUsersSearchState();

    setPageMessage('', { scroll: false });

    if (panelId === 'crudReadPanel') {
      try {
        await loadUsersReadOnly();
      } catch (error) {
        showMessage(error.message);
      }
      return;
    }

    if (panelId === 'crudUpdatePanel') {
      try {
        await loadUsersForUpdate();
      } catch (error) {
        showMessage(error.message);
      }
      return;
    }

    if (panelId === 'crudDeletePanel') {
      try {
        await loadUsersForDelete();
      } catch (error) {
        showMessage(error.message);
      }
      return;
    }

    if (panelId === 'crudAdminPasswordResetPanel') {
      try {
        await loadAdminUsersForPasswordReset();
      } catch (error) {
        showMessage(error.message);
      }
    }
  };

  if (crudMenu) {
    crudMenu.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLButtonElement)) return;
      const panelId = target.getAttribute('data-panel');
      if (!panelId) return;
      void setActivePanel(panelId);
    });
  }

  if (createUserForm) {
    createUserForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = createUserForm.querySelector('button[type="submit"]');
      let attemptedUsername = '';
      setBusy(submitBtn, true, 'Creando...');
      try {
        const payload = Object.fromEntries(new FormData(event.target).entries());
        attemptedUsername = String(payload.username || '').trim();
        const password = String(payload.password || '');
        if (!attemptedUsername || !String(payload.role || '').trim() || !password) {
          showMessage('Todos los campos son obligatorios.');
          return;
        }
        if (password.length < 8) {
          showMessage('La contraseña debe tener al menos 8 caracteres.');
          return;
        }
        const strongPassword = /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/.test(password);
        if (!strongPassword) {
          showMessage('La contraseña debe incluir mayúscula, minúscula, número y símbolo.');
          return;
        }
        const confirmCreate = await confirmAction('¿Está seguro que los datos están correctos antes de crear el usuario?');
        if (!confirmCreate) {
          event.target.reset();
          showMessage('');
          return;
        }
        const data = await api('/users', { method: 'POST', body: JSON.stringify(payload) });
        showMessage(`El usuario "${attemptedUsername}" fue creado con éxito.`);
        event.target.reset();
        await refreshUsersTablesSilently();
      } catch (error) {
        const detail = String(error?.message || '').toLowerCase();
        if (detail.includes('ya existe')) {
          event.target.reset();
          showMessage(`El usuario ${attemptedUsername || 'indicado'} ya existe, por lo tanto no se pudo crear.`);
        } else {
          showMessage(error.message);
        }
      } finally {
        setBusy(submitBtn, false);
      }
    });
  }

  if (adminPasswordResetForm) {
    adminPasswordResetForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = adminPasswordResetForm.querySelector('button[type="submit"]');
      setBusy(submitBtn, true, 'Restaurando...');
      try {
        const payload = Object.fromEntries(new FormData(event.target).entries());
        const selectedUserId = String(payload.admin_user_id || '').trim();
        const newPassword = String(payload.admin_reset_new_password || '').trim();

        if (!selectedUserId) {
          showMessage('Debe seleccionar un administrador.');
          return;
        }
        if (!newPassword) {
          showMessage('Debe ingresar la nueva contraseña.');
          return;
        }
        if (newPassword.length < 8) {
          showMessage('La contraseña debe tener al menos 8 caracteres.');
          return;
        }
        if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/.test(newPassword)) {
          showMessage('La contraseña debe incluir mayúscula, minúscula, número y símbolo.');
          return;
        }

        const adminLabel = adminPasswordResetUserSelect?.selectedOptions?.[0]?.textContent || 'el administrador seleccionado';
        const confirmReset = await confirmAction(`¿Confirma restaurar la contraseña de ${adminLabel}?`);
        if (!confirmReset) {
          return;
        }
        const typedConfirmation = await confirmByTyping(
          adminLabel,
          `Confirmación final. Para continuar, escriba exactamente el nombre del administrador al que se le restaurará la contraseña.`
        );
        if (!typedConfirmation) {
          showMessage('La restauración de contraseña fue cancelada.');
          return;
        }

        await api(`/users/${selectedUserId}/password-reset`, {
          method: 'PATCH',
          body: JSON.stringify({ new_password: newPassword }),
        });

        showMessage(`Contraseña restaurada para ${adminLabel}. El administrador deberá cambiarla en su próximo inicio de sesión.`);
        event.target.reset();
        await loadAdminUsersForPasswordReset();
      } catch (error) {
        showMessage(String(error?.message || error || 'Error desconocido'));
      } finally {
        setBusy(submitBtn, false);
      }
    });
  }

  void loadUsersCapabilities();

  if (changePasswordForm) {
    passwordToggleButtons.forEach((toggleButton) => {
      toggleButton.addEventListener('click', () => {
        const inputName = toggleButton.getAttribute('data-target-name');
        if (!inputName) return;
        const targetInput = changePasswordForm.querySelector(`input[name="${inputName}"]`);
        if (!(targetInput instanceof HTMLInputElement)) return;

        const showPassword = targetInput.type === 'password';
        targetInput.type = showPassword ? 'text' : 'password';
        toggleButton.setAttribute('aria-label', showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña');
        toggleButton.setAttribute('title', showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña');
      });
    });

    changePasswordForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = changePasswordForm.querySelector('button[type="submit"]');
      setBusy(submitBtn, true, 'Actualizando...');
      try {
        const formData = new FormData(changePasswordForm);
        const currentPassword = String(formData.get('current_password') || '');
        const newPassword = String(formData.get('new_password') || '');
        const confirmNewPassword = String(formData.get('confirm_new_password') || '');

        if (!currentPassword || !newPassword || !confirmNewPassword) {
          showMessage('Todos los campos son obligatorios.');
          return;
        }
        if (currentPassword !== currentPassword.trim()) {
          showMessage('La contraseña anterior no puede iniciar ni terminar con espacios.');
          return;
        }
        if (newPassword !== newPassword.trim() || confirmNewPassword !== confirmNewPassword.trim()) {
          showMessage('La nueva contraseña no puede iniciar ni terminar con espacios.');
          return;
        }
        if (newPassword !== confirmNewPassword) {
          showMessage('La nueva contraseña y su confirmación deben coincidir.');
          return;
        }
        const strongPasswordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;
        if (!strongPasswordPattern.test(newPassword)) {
          showMessage('La nueva contraseña debe incluir mayúscula, minúscula, número y símbolo.');
          return;
        }

        const confirmUpdate = await confirmAction('¿Está seguro de cambiar su contraseña?');
        if (!confirmUpdate) {
          return;
        }

        await api('/users/me/password', {
          method: 'PATCH',
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
            confirm_new_password: confirmNewPassword,
          }),
        });

        showMessage('Contraseña del superadministrador actualizada correctamente.');
        changePasswordForm.reset();
      } catch (error) {
        showMessage(error.message);
      } finally {
        setBusy(submitBtn, false);
      }
    });
  }

  if (deleteUserForm) {
    deleteUserForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const selectedId = selectedDeleteUserId;
      if (!selectedId) {
        showMessage('Seleccione un usuario para eliminar');
        return;
      }

      const selectedRow = deleteUsersTable?.querySelector(`tbody tr input[type="checkbox"]:checked`)?.closest('tr');
      const selectedLabel = selectedRow?.children?.[1]?.textContent || 'usuario seleccionado';
      const confirmDelete = await confirmAction(`¿Está seguro de eliminar ${selectedLabel}?`);
      if (!confirmDelete) return;

      const submitBtn = deleteUserForm.querySelector('button[type="submit"]');
      setBusy(submitBtn, true, 'Eliminando...');
      try {
        const data = await api(`/users/${selectedId}`, { method: 'DELETE' });
        deletedUsersCount += 1;
        renderDeleteStatus();
        selectedDeleteUserId = '';
        await refreshUsersTablesSilently();
      } catch (error) {
        showMessage(error.message);
      } finally {
        setBusy(submitBtn, false);
      }
    });
  }

  void loadUsersForDelete();
}

if (page === 'upload') {
  const replaceForm = document.getElementById('replaceForm');
  const replaceFileInput = replaceForm?.querySelector('input[name="file"]');
  const previewImportBtn = document.getElementById('previewImportBtn');
  const executeImportBtn = document.getElementById('executeImportBtn');
  const uploadPreviewCard = document.getElementById('uploadPreviewCard');
  const uploadPreviewSummary = document.getElementById('uploadPreviewSummary');
  const uploadConflictList = document.getElementById('uploadConflictList');
  let latestImportPreview = null;
  let analyzedFileSignature = null;

  const buildFileSignature = (file) => {
    if (!file) return null;
    return [file.name, file.size, file.lastModified].join('::');
  };

  const isCurrentFileAnalyzed = () => {
    const selectedFile = replaceFileInput?.files?.[0];
    if (!selectedFile || !latestImportPreview || !analyzedFileSignature) {
      return false;
    }
    return analyzedFileSignature === buildFileSignature(selectedFile);
  };

  const syncExecuteImportState = () => {
    if (!executeImportBtn) return;
    const readyToImport = isCurrentFileAnalyzed();
    executeImportBtn.classList.toggle('button-awaiting-analysis', !readyToImport);
    executeImportBtn.setAttribute('aria-disabled', readyToImport ? 'false' : 'true');
    executeImportBtn.title = readyToImport
      ? 'Importar registros del archivo analizado.'
      : 'Debe analizar primero el archivo seleccionado.';
  };

  const resetReplaceFileInput = () => {
    if (!replaceFileInput) return;
    replaceFileInput.value = '';
  };

  const clearImportPreview = ({ keepSelectedFile = true } = {}) => {
    latestImportPreview = null;
    analyzedFileSignature = null;
    if (uploadPreviewSummary) {
      uploadPreviewSummary.innerHTML = '';
    }
    if (uploadConflictList) {
      uploadConflictList.innerHTML = '';
    }
    uploadPreviewCard?.classList.add('hidden');
    syncExecuteImportState();
    if (!keepSelectedFile) {
      resetReplaceFileInput();
    }
  };

  const renderSummaryStats = (stats) => {
    if (!uploadPreviewSummary) return;

    const entries = [
      ['Filas', stats.total_filas ?? stats.filas_procesadas ?? 0],
      ['Cédulas archivo', stats.total_cedulas_archivo ?? '-'],
      ['Cédulas nuevas', stats.total_cedulas_nuevas ?? '-'],
      ['Conflictos', stats.total_conflictos ?? stats.conflictos_resueltos ?? 0],
      ['Insertados', stats.registros_insertados ?? '-'],
      ['Actualizados', stats.registros_existentes_actualizados ?? '-'],
    ];

    uploadPreviewSummary.innerHTML = entries
      .map(
        ([label, value]) => `
          <div class="upload-summary-stat">
            <span class="upload-summary-label">${label}</span>
            <span class="upload-summary-value">${value}</span>
          </div>
        `
      )
      .join('');
  };

  const createIdentityLine = (label, value) => {
    const line = document.createElement('p');
    line.className = 'upload-identity-line';
    line.textContent = `${label}: ${value || '(vacío)'}`;
    return line;
  };

  const createIdentityBox = (title, identity) => {
    const box = document.createElement('div');
    box.className = 'upload-identity-box';

    const titleNode = document.createElement('p');
    titleNode.className = 'upload-identity-title';
    titleNode.textContent = title;
    box.appendChild(titleNode);
    box.appendChild(createIdentityLine('Primer apellido', identity.primer_apellido));
    box.appendChild(createIdentityLine('Segundo apellido', identity.segundo_apellido));
    box.appendChild(createIdentityLine('Nombres', identity.nombres));
    return box;
  };

  const createManualField = (label, name, value = '') => {
    const wrapper = document.createElement('label');
    wrapper.textContent = label;

    const input = document.createElement('input');
    input.type = 'text';
    input.name = name;
    input.value = value || '';
    wrapper.appendChild(input);
    return wrapper;
  };

  const renderConflictCards = (conflicts) => {
    if (!uploadConflictList) return;
    uploadConflictList.innerHTML = '';

    conflicts.forEach((conflict) => {
      const card = document.createElement('section');
      card.className = 'upload-conflict-card';
      card.dataset.cedula = conflict.cedula;

      const title = document.createElement('h4');
      title.textContent = `Conflicto de identidad para la cédula ${conflict.cedula}`;
      card.appendChild(title);

      const meta = document.createElement('p');
      meta.className = 'upload-conflict-meta';
      meta.textContent = `Registros existentes: ${conflict.existing_records_count} | Filas del archivo: ${conflict.uploaded_rows_count} | Variantes actuales en BD: ${conflict.existing_variants_count}`;
      card.appendChild(meta);

      const identityGrid = document.createElement('div');
      identityGrid.className = 'upload-identity-grid';
      identityGrid.appendChild(createIdentityBox('Base de datos', conflict.existing_identity));
      identityGrid.appendChild(createIdentityBox('Archivo cargado', conflict.uploaded_identity));
      card.appendChild(identityGrid);

      const options = document.createElement('div');
      options.className = 'upload-resolution-options';

      const strategies = [
        { value: 'database', label: 'Conservar identidad actual de la base de datos' },
        { value: 'uploaded', label: 'Usar identidad del archivo cargado' },
        { value: 'manual', label: 'Ingresar identidad manual' },
      ];

      strategies.forEach((strategy, index) => {
        const label = document.createElement('label');
        label.className = 'upload-resolution-option';

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `resolution_${conflict.cedula}`;
        radio.value = strategy.value;
        radio.checked = index === 0;

        label.appendChild(radio);
        label.appendChild(document.createTextNode(strategy.label));
        options.appendChild(label);
      });

      card.appendChild(options);

      const manualFields = document.createElement('div');
      manualFields.className = 'upload-manual-fields hidden';
      manualFields.appendChild(createManualField('Primer apellido', 'primer_apellido', conflict.uploaded_identity.primer_apellido));
      manualFields.appendChild(createManualField('Segundo apellido', 'segundo_apellido', conflict.uploaded_identity.segundo_apellido || ''));
      manualFields.appendChild(createManualField('Nombres', 'nombres', conflict.uploaded_identity.nombres));
      card.appendChild(manualFields);

      card.addEventListener('change', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || target.type !== 'radio') return;
        manualFields.classList.toggle('hidden', target.value !== 'manual');
      });

      uploadConflictList.appendChild(card);
    });
  };

  const collectConflictResolutions = () => {
    if (!latestImportPreview || !Array.isArray(latestImportPreview.conflictos)) {
      return [];
    }

    return latestImportPreview.conflictos.map((conflict) => {
      const card = uploadConflictList?.querySelector(`[data-cedula="${conflict.cedula}"]`);
      const selected = card?.querySelector(`input[name="resolution_${conflict.cedula}"]:checked`);
      if (!(selected instanceof HTMLInputElement)) {
        throw new Error(`Seleccione una resolución para la cédula ${conflict.cedula}.`);
      }

      const resolution = {
        cedula: conflict.cedula,
        strategy: selected.value,
      };

      if (selected.value !== 'manual') {
        return resolution;
      }

      const primerApellido = card?.querySelector('input[name="primer_apellido"]');
      const segundoApellido = card?.querySelector('input[name="segundo_apellido"]');
      const nombres = card?.querySelector('input[name="nombres"]');
      const manualResolution = {
        ...resolution,
        primer_apellido: String(primerApellido?.value || '').trim(),
        segundo_apellido: String(segundoApellido?.value || '').trim(),
        nombres: String(nombres?.value || '').trim(),
      };

      if (!manualResolution.primer_apellido || !manualResolution.nombres) {
        throw new Error(`La resolución manual para la cédula ${conflict.cedula} exige primer apellido y nombres.`);
      }
      return manualResolution;
    });
  };

  replaceFileInput?.addEventListener('change', () => {
    clearImportPreview({ keepSelectedFile: true });
    if (pageMessage) {
      pageMessage.textContent = '';
    }
    syncExecuteImportState();
  });

  replaceForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const selectedFile = replaceFileInput?.files?.[0];
    if (!selectedFile) {
      showMessage('Seleccione un archivo Excel antes de analizarlo.');
      return;
    }

    clearImportPreview({ keepSelectedFile: true });
    setBusy(previewImportBtn, true, 'Analizando...');
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      const data = await api('/situaciones/import-from-excel/preview', { method: 'POST', body: fd });
      latestImportPreview = data;
      analyzedFileSignature = buildFileSignature(selectedFile);
      renderSummaryStats(data);
      renderConflictCards(Array.isArray(data.conflictos) ? data.conflictos : []);
      uploadPreviewCard?.classList.remove('hidden');
      syncExecuteImportState();
      if ((data.total_conflictos || 0) > 0) {
        showMessage('Análisis completado. Debe resolver los conflictos detectados antes de importar.');
      } else {
        showMessage('Análisis completado. No se detectaron conflictos de identidad. Ya puede importar el archivo.');
      }
    } catch (error) {
      const detail = String(error.message || '').trim();
      if (/^No autorizado$/i.test(detail)) {
        showMessage('No fue posible analizar el archivo: sesión no válida o vencida. Inicie sesión nuevamente con un usuario superadministrador.');
      } else if (/superadministrador/i.test(detail) || /No tiene permisos/i.test(detail)) {
        showMessage('Esta operación solo está permitida para superadministrador.');
      } else {
        showMessage(`No fue posible analizar el archivo. Detalle: ${detail}`);
      }
    } finally {
      setBusy(previewImportBtn, false);
    }
  });

  executeImportBtn?.addEventListener('click', async () => {
    const selectedFile = replaceFileInput?.files?.[0];
    if (!selectedFile) {
      showMessage('Seleccione nuevamente el archivo Excel antes de importar.');
      return;
    }
    if (!latestImportPreview || !isCurrentFileAnalyzed()) {
      syncExecuteImportState();
      showMessage('Debe analizar primero el archivo actualmente seleccionado antes de importar.');
      return;
    }

    let resolutions = [];
    try {
      resolutions = collectConflictResolutions();
    } catch (error) {
      showMessage(error.message);
      return;
    }

    const confirmDialog = await confirmAction(
      `¿Confirma la importación incremental?\n\nFilas: ${latestImportPreview.total_filas || 0}\nConflictos a resolver: ${latestImportPreview.total_conflictos || 0}\n\nLos nuevos registros se agregarán a la base de datos y las cédulas en conflicto se unificarán según la opción elegida.`
    );
    if (!confirmDialog) {
      return;
    }

    setBusy(executeImportBtn, true, 'Importando...');
    try {
      const fd = new FormData();
      fd.append('confirm_import', 'true');
      fd.append('resolutions_json', JSON.stringify(resolutions));
      fd.append('file', selectedFile);
      const data = await api('/situaciones/import-from-excel', { method: 'POST', body: fd });
      renderSummaryStats(data);
      if (uploadConflictList) {
        uploadConflictList.innerHTML = '';
      }
      uploadPreviewCard?.classList.remove('hidden');
      showMessage(data.resumen || 'Importación incremental completada correctamente.');
      executeImportBtn.disabled = true;
      resetReplaceFileInput();
      latestImportPreview = null;
    } catch (error) {
      const detail = String(error.message || '').trim();
      showMessage(`No fue posible completar la importación. Detalle: ${detail}`);
    } finally {
      setBusy(executeImportBtn, false);
      syncExecuteImportState();
    }
  });

  syncExecuteImportState();
}


if (page === 'audit') {
  const loadAuditBtn = document.getElementById('loadAuditBtn');
  const auditFiltersBlock = document.getElementById('auditFiltersBlock');
  const auditFilterAction = document.getElementById('auditFilterAction');
  const auditFilterUser = document.getElementById('auditFilterUser');
  const auditFilterDateFrom = document.getElementById('auditFilterDateFrom');
  const auditFilterDateTo = document.getElementById('auditFilterDateTo');
  const auditExportBtn = document.getElementById('auditExportBtn');
  const auditClearFiltersBtn = document.getElementById('auditClearFiltersBtn');
  const auditFilterStats = document.getElementById('auditFilterStats');
  let allAuditData = [];

  const formatDateForFilter = (dateStr) => {
    if (!dateStr) return null;
    const date = new Date(dateStr + 'T00:00:00');
    return date.getTime();
  };

  const formatDateForCSV = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
  };

  const filterAuditData = (data) => {
    const action = String(auditFilterAction?.value || '').trim().toUpperCase();
    const user = String(auditFilterUser?.value || '').trim().toLowerCase();
    const dateFromStr = auditFilterDateFrom?.value;
    const dateToStr = auditFilterDateTo?.value;
    const dateFromTime = formatDateForFilter(dateFromStr);
    const dateToTime = formatDateForFilter(dateToStr);

    return data.filter((row) => {
      const actionMatch = !action || String(row.action || '').toUpperCase() === action;
      const userMatch = !user || String(row.actor_username || '').toLowerCase().includes(user);
      
      let dateMatch = true;
      if (dateFromTime || dateToTime) {
        const rowDate = new Date(row.created_at);
        const rowTime = rowDate.getTime();
        if (dateFromTime && rowTime < dateFromTime) dateMatch = false;
        if (dateToTime && rowTime > dateToTime + 86400000) dateMatch = false;
      }
      
      return actionMatch && userMatch && dateMatch;
    });
  };

  const updateFilterStats = (data) => {
    if (!auditFilterStats) return;
    const insertCount = data.filter((r) => r.action === 'INSERT').length;
    const updateCount = data.filter((r) => r.action === 'UPDATE').length;
    const deleteCount = data.filter((r) => r.action === 'DELETE').length;
    const massImportCount = data.filter((r) => r.action === 'MASS_IMPORT').length;

    auditFilterStats.innerHTML = `
      <div class="audit-filter-stat">
        <span class="audit-filter-stat-label">Total</span>
        <span class="audit-filter-stat-value">${data.length}</span>
      </div>
      <div class="audit-filter-stat">
        <span class="audit-filter-stat-label">Creados</span>
        <span class="audit-filter-stat-value">${insertCount}</span>
      </div>
      <div class="audit-filter-stat">
        <span class="audit-filter-stat-label">Actualizados</span>
        <span class="audit-filter-stat-value">${updateCount}</span>
      </div>
      <div class="audit-filter-stat">
        <span class="audit-filter-stat-label">Borrados</span>
        <span class="audit-filter-stat-value">${deleteCount}</span>
      </div>
      <div class="audit-filter-stat">
        <span class="audit-filter-stat-label">Carga Masiva</span>
        <span class="audit-filter-stat-value">${massImportCount}</span>
      </div>
    `;
  };

  const exportToCSV = (data) => {
    if (!Array.isArray(data) || data.length === 0) {
      showMessage('No hay datos para exportar.');
      return;
    }

    const headers = ['ID', 'Usuario', 'Acción', 'Entidad', 'Detalle', 'Fecha y Hora'];
    const rows = data.map((row) => [
      String(row.id || ''),
      repairMojibakeText(row.actor_username || 'N/A'),
      repairMojibakeText(row.action || ''),
      repairMojibakeText(row.entity || ''),
      repairMojibakeText(row.detail || ''),
      formatDateForCSV(row.created_at),
    ]);

    const csvContent = [
      headers.map((h) => `"${h}"`).join(','),
      ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `auditoría_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showMessage('Archivo CSV exportado correctamente.');
  };

  const setupFilterListeners = () => {
    const filterInputs = [auditFilterAction, auditFilterUser, auditFilterDateFrom, auditFilterDateTo];
    filterInputs.forEach((input) => {
      if (!input) return;
      input.addEventListener('change', () => {
        const filtered = filterAuditData(allAuditData);
        showTable(filtered);
        updateFilterStats(filtered);
      });
      input.addEventListener('input', () => {
        const filtered = filterAuditData(allAuditData);
        showTable(filtered);
        updateFilterStats(filtered);
      });
    });
  };

  if (auditClearFiltersBtn) {
    auditClearFiltersBtn.addEventListener('click', () => {
      if (auditFilterAction) auditFilterAction.value = '';
      if (auditFilterUser) auditFilterUser.value = '';
      if (auditFilterDateFrom) auditFilterDateFrom.value = '';
      if (auditFilterDateTo) auditFilterDateTo.value = '';
      showTable(allAuditData);
      updateFilterStats(allAuditData);
    });
  }

  if (auditExportBtn) {
    auditExportBtn.addEventListener('click', () => {
      const filtered = filterAuditData(allAuditData);
      exportToCSV(filtered);
    });
  }

  loadAuditBtn.addEventListener('click', async () => {
    setBusy(loadAuditBtn, true, 'Cargando...');
    try {
      const data = await api('/audit/logs');
      allAuditData = Array.isArray(data) ? data : [];
      showTable(allAuditData);
      updateFilterStats(allAuditData);
      setupFilterListeners();
      if (auditFiltersBlock) {
        auditFiltersBlock.classList.remove('hidden');
      }
    } catch (error) {
      showMessage(error.message);
    } finally {
      setBusy(loadAuditBtn, false);
    }
  });
}




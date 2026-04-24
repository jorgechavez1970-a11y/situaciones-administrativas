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
const FRONTEND_BUILD = '20260223-add-fecha-terminacion';
const SESSION_INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;

let token = '';
let currentRole = '';
let currentUsername = sessionStorage.getItem('username') || '';
let mustChangePassword = sessionStorage.getItem('password_change_required') === 'true';
let sessionInvalidated = false;
let inactivityTimer = null;
let catalog = [];
let activeUpdateCedula = '';
let activeUpdateId = null;
let activeUpdateRow = null;
let activeUpdateRowsForCedula = 1;
let activeDeleteCedula = '';
let activeDeleteId = null;
let activeDeleteRow = null;
let isUpdateModeActive = false;
let activeRecordActionMode = 'create';
let isIdentityLockedForMultiCedulaUpdate = false;

const outputMessage = document.getElementById('outputMessage');
const notFoundCedulas = document.getElementById('notFoundCedulas');
const outputTableWrapper = document.getElementById('outputTableWrapper');
const outputTable = document.getElementById('outputTable');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const clearQueryBtn = document.getElementById('clearQueryBtn');
const resultsSection = document.getElementById('resultsSection');
const sessionInfo = document.getElementById('sessionInfo');
let latestTableRows = [];
let latestTableColumns = [];
let activeResultsSelectionMode = '';
let activeResultsSelectionHandler = null;
const RESULTS_PAGE_SIZE = 50;
let currentResultsPage = 1;
let resultsPaginationContainer = null;
let resultsPaginationSummary = null;
let resultsPaginationIndicator = null;
let resultsPaginationPrevBtn = null;
let resultsPaginationNextBtn = null;
let paginatedResultsRows = [];
let paginatedResultsColumns = [];
let paginatedResultsSelectable = false;
let paginatedResultsOnRowSelect = null;
let paginatedResultsAlertMode = false;
let activeResultsContextMessage = '';
let pendingApiRequests = 0;
let alertsReferenceToday = null;
const PROCESSING_STATUS_MESSAGE = 'Procesando...';

const loginSection = document.getElementById('loginSection');
const forcePasswordSection = document.getElementById('forcePasswordSection');
const internalMenuSection = document.getElementById('internalMenuSection');
const internalMenuLinks = Array.from(document.querySelectorAll('.internal-menu-link'));
const searchSection = document.getElementById('searchSection');
const crudSection = document.getElementById('crudSection');
const adminSection = document.getElementById('adminSection');
const superSection = document.getElementById('superSection');
const terminationAlertsSection = document.getElementById('terminationAlertsSection');
const terminationAlertsSummary = document.getElementById('terminationAlertsSummary');
const terminationAlertsList = document.getElementById('terminationAlertsList');
const alertsUpcomingBtn = document.getElementById('alertsUpcomingBtn');
const alertsOverdueBtn = document.getElementById('alertsOverdueBtn');
const alertsSituacionFilter = document.getElementById('alertsSituacionFilter');
const alertsMenuLink = document.getElementById('alertsMenuLink');
const alertsMenuSpinner = document.getElementById('alertsMenuSpinner');
const alertsMenuSubtitle = document.getElementById('alertsMenuSubtitle');
let activeInternalSectionId = 'searchSection';
let cachedUpcomingAlerts = [];
let cachedOverdueAlerts = [];
let activeAlertsView = 'upcoming';

const advancedSituacionSelect = document.getElementById('advancedSituacionSelect');
const recordSituacionSelect = document.getElementById('recordSituacionSelect');

const permissionsChecklist = document.getElementById('permissionsChecklist');
const permissionsUser = document.getElementById('permissionsUser');
const permissionsSummary = document.getElementById('permissionsSummary');
const permissionsTemplate = document.getElementById('permissionsTemplate');
const applyTemplateBtn = document.getElementById('applyTemplateBtn');
const revertPermissionsBtn = document.getElementById('revertPermissionsBtn');
const permissionsDiffPreview = document.getElementById('permissionsDiffPreview');
const adminPasswordResetForm = document.getElementById('adminPasswordResetForm');
const adminPasswordResetInput = document.getElementById('adminPasswordResetInput');
const adminPasswordResetBtn = document.getElementById('adminPasswordResetBtn');
const adminPasswordResetMsg = document.getElementById('adminPasswordResetMsg');
// --- Admin password reset logic ---
if (adminPasswordResetForm && adminPasswordResetInput && adminPasswordResetBtn && adminPasswordResetMsg && permissionsUser) {
  adminPasswordResetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    adminPasswordResetMsg.textContent = '';
    const userId = permissionsUser.value;
    const newPassword = adminPasswordResetInput.value.trim();
    if (!userId) {
      adminPasswordResetMsg.textContent = 'Seleccione un usuario.';
      return;
    }
    if (!newPassword) {
      adminPasswordResetMsg.textContent = 'Ingrese la nueva contraseña.';
      return;
    }
    if (newPassword.length < 8) {
      adminPasswordResetMsg.textContent = 'La contraseña debe tener al menos 8 caracteres.';
      return;
    }
    try {
      await api(`/users/${userId}/password-reset`, {
        method: 'PATCH',
        body: JSON.stringify({ new_password: newPassword }),
      });
      adminPasswordResetMsg.textContent = 'Contraseña restablecida correctamente.';
      adminPasswordResetForm.reset();
    } catch (error) {
      // Solo mostrar el error si el adminSection está visible
      if (!adminSection.classList.contains('hidden')) {
        adminPasswordResetMsg.textContent = error?.message || 'No fue posible restablecer la contraseña.';
      }
    }
  });
}
const loginError = document.getElementById('loginError');
const loginForm = document.getElementById('loginForm');
const loginPassword = document.getElementById('loginPassword');
const togglePassword = document.getElementById('togglePassword');
const forcePasswordForm = document.getElementById('forcePasswordForm');
const forceCurrentPassword = document.getElementById('forceCurrentPassword');
const forceNewPassword = document.getElementById('forceNewPassword');
const forceConfirmPassword = document.getElementById('forceConfirmPassword');
const forcePasswordError = document.getElementById('forcePasswordError');
const forcePasswordSuccess = document.getElementById('forcePasswordSuccess');
const toggleForceCurrentPassword = document.getElementById('toggleForceCurrentPassword');
const toggleForceNewPassword = document.getElementById('toggleForceNewPassword');
const toggleForceConfirmPassword = document.getElementById('toggleForceConfirmPassword');
const searchCedulaForm = document.getElementById('searchCedulaForm');
const searchExcelForm = document.getElementById('searchExcelForm');
const advancedSearchForm = document.getElementById('advancedSearchForm');
const recordForm = document.getElementById('recordForm');
const recordActionReasonInput = document.getElementById('recordActionReason');
const updateBtn = document.getElementById('updateBtn');
const deleteBtn = document.getElementById('deleteBtn');
const cancelRecordActionBtn = document.getElementById('cancelRecordActionBtn');
const updateFieldSelector = document.getElementById('updateFieldSelector');
const permissionsForm = document.getElementById('permissionsForm');
let basePermissionsBySituacion = {};

if (updateFieldSelector) {
  updateFieldSelector.hidden = true;
  updateFieldSelector.classList.add('hidden');
  updateFieldSelector.style.display = 'none';
}

const UPDATE_FIELD_LABELS = {
  primer_apellido: 'Primer Apellido',
  segundo_apellido: 'Segundo Apellido',
  nombres: 'Nombres',
  fecha_solicitud: 'Fecha de Solicitud',
  fecha_terminacion: 'Fecha de Terminación',
  situacion_administrativa_especial: 'Novedad Administrativa Especial',
  observaciones: 'Observaciones',
  soportes_faltantes: 'Soportes Faltantes',
  seguimiento: 'Seguimiento',
  motivo: 'Motivo de actualización',
};

const IDENTITY_FIELDS = ['primer_apellido', 'segundo_apellido', 'nombres'];

const SITUATION_RESULT_COLUMN_ORDER = [
  'cedula',
  'primer_apellido',
  'segundo_apellido',
  'nombres',
  'fecha_solicitud',
  'fecha_terminacion',
  'situacion_administrativa_especial',
  'observaciones',
  'soportes_faltantes',
  'seguimiento',
];

const RESULT_COLUMN_LABELS = {
  cedula: 'Cédula',
  primer_apellido: 'Primer Apellido',
  segundo_apellido: 'Segundo Apellido',
  nombres: 'Nombres',
  fecha_solicitud: 'Fecha de Solicitud',
  fecha_terminacion: 'Fecha de Terminación',
  situacion_administrativa_especial: 'Novedad Administrativa Especial',
  estado_alerta: 'Estado de Alerta',
  observaciones: 'Observaciones',
  soportes_faltantes: 'Soportes Faltantes',
  seguimiento: 'Seguimiento',
};

const eyeOpenIcon = `<span class="eye-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12C3.8 8.7 7.3 6 12 6C16.7 6 20.2 8.7 22 12C20.2 15.3 16.7 18 12 18C7.3 18 3.8 15.3 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/></svg></span>`;
const eyeClosedIcon = `<span class="eye-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12C3.8 8.7 7.3 6 12 6C16.7 6 20.2 8.7 22 12C20.2 15.3 16.7 18 12 18C7.3 18 3.8 15.3 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="4" y1="20" x2="20" y2="4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>`;

document.body.classList.add('login-only');
normalizeVisibleText();
document.body.classList.remove('app-internal');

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

function clearSessionState() {
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('role');
  sessionStorage.removeItem('username');
  sessionStorage.removeItem('password_change_required');
  sessionStorage.removeItem('deleted_users_count');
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

function stopInactivityTimer() {
  if (!inactivityTimer) return;
  window.clearTimeout(inactivityTimer);
  inactivityTimer = null;
}

function resetInactivityTimer() {
  if (!token || !currentRole || sessionInvalidated) return;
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

if (isReloadNavigation() || isBackForwardNavigation()) {
  clearSessionState();
}

window.history.replaceState({ app_guard: true }, document.title, window.location.href);
window.history.pushState({ app_guard: true }, document.title, window.location.href);
window.addEventListener('popstate', () => {
  sessionInvalidated = false;
  invalidateSession('La navegación entre páginas no está permitida sin volver a autenticarse.');
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    sessionInvalidated = false;
    invalidateSession('La sesión no se puede restaurar desde caché del navegador. Inicie sesión nuevamente.');
  }
});

bindInactivityWatchers();

function invalidateSession(message = 'La sesión expiró. Inicie sesión nuevamente.') {
  if (sessionInvalidated) return;
  sessionInvalidated = true;
  stopInactivityTimer();

  token = '';
  currentRole = '';
  currentUsername = '';
  mustChangePassword = false;
  clearSessionState();

  loginSection?.classList.remove('hidden');
  forcePasswordSection?.classList.add('hidden');
  document.body.classList.remove('app-internal');
  document.body.classList.add('login-only');
normalizeVisibleText();
  activeInternalSectionId = 'searchSection';
  applyRoleVisibility();
  renderSessionInfo();
  loginForm?.reset();
  showLoginError(message);
}

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase();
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

function normalizeLegacyTerminology(value) {
  if (value == null) return '';
  return String(value)
    .replace(/Situaciones Administrativas Especiales/g, 'Novedades Administrativas Especiales')
    .replace(/situaciones administrativas especiales/g, 'novedades administrativas especiales')
    .replace(/Situaci[oó]n Administrativa Especial/g, 'Novedad Administrativa Especial')
    .replace(/situaci[oó]n administrativa especial/g, 'novedad administrativa especial');
}

function normalizeVisibleText(root = document.body) {
  if (!root) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const original = node.nodeValue || '';
    const fixed = normalizeLegacyTerminology(repairMojibakeText(original));
    if (fixed !== original) {
      node.nodeValue = fixed;
    }
    node = walker.nextNode();
  }

  root.querySelectorAll('[placeholder],[title],[aria-label]').forEach((element) => {
    ['placeholder', 'title', 'aria-label'].forEach((attr) => {
      const current = element.getAttribute(attr);
      if (!current) return;
      const fixed = normalizeLegacyTerminology(repairMojibakeText(current));
      if (fixed !== current) {
        element.setAttribute(attr, fixed);
      }
    });
  });
}

function renderSessionInfo() {
  if (!sessionInfo) return;
  if (!token || !currentRole) {
    sessionInfo.textContent = '';
    return;
  }
  const username = currentUsername || decodeUsernameFromToken(token) || 'usuario';
  sessionInfo.innerHTML = `
    <span class="session-user">Usuario: ${username}</span>
    <button id="logoutBtn" class="logout-btn" type="button">Cerrar sesi\u00f3n</button>
  `;
}

if (sessionInfo) {
  sessionInfo.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.id !== 'logoutBtn') return;
    sessionInvalidated = false;
    invalidateSession('Sesi\u00f3n cerrada correctamente.');
  });
}

bindPasswordToggle(togglePassword, loginPassword, {
  show: 'Mostrar contrase\u00f1a',
  hide: 'Ocultar contrase\u00f1a',
});
bindPasswordToggle(toggleForceCurrentPassword, forceCurrentPassword, {
  show: 'Mostrar contrase\u00f1a actual',
  hide: 'Ocultar contrase\u00f1a actual',
});
bindPasswordToggle(toggleForceNewPassword, forceNewPassword, {
  show: 'Mostrar nueva contrase\u00f1a',
  hide: 'Ocultar nueva contrase\u00f1a',
});
bindPasswordToggle(toggleForceConfirmPassword, forceConfirmPassword, {
  show: 'Mostrar confirmaci\u00f3n de contrase\u00f1a',
  hide: 'Ocultar confirmaci\u00f3n de contrase\u00f1a',
});

function normalizeErrorDetail(detail) {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && item.msg) {
          const message = String(item.msg || '');
          const loc = Array.isArray(item.loc) ? item.loc : [];
          const fieldName = String(loc[loc.length - 1] || '');
          if (fieldName === 'cedula' && /at least\s+5\s+characters/i.test(message)) {
            return 'La c\u00e9dula debe tener al menos 5 d\u00edgitos';
          }
          return message;
        }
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

function showLoginError(message) {
  if (!loginError) return;
  if (!message) {
    loginError.textContent = '';
    loginError.classList.add('hidden');
    return;
  }
  loginError.textContent = repairMojibakeText(message);
  loginError.classList.remove('hidden');
}

function showForcePasswordError(message) {
  if (!forcePasswordError) return;
  if (!message) {
    forcePasswordError.textContent = '';
    forcePasswordError.classList.add('hidden');
    return;
  }
  forcePasswordError.textContent = repairMojibakeText(message);
  forcePasswordError.classList.remove('hidden');
}

function showForcePasswordSuccess(message) {
  if (!forcePasswordSuccess) return;
  if (!message) {
    forcePasswordSuccess.textContent = '';
    forcePasswordSuccess.classList.add('hidden');
    return;
  }
  forcePasswordSuccess.textContent = repairMojibakeText(message);
  forcePasswordSuccess.classList.remove('hidden');
}

function bindPasswordToggle(button, input, labels) {
  if (!button || !input) return;
  button.innerHTML = eyeOpenIcon;
  button.addEventListener('click', () => {
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    button.setAttribute('aria-label', showing ? labels.show : labels.hide);
    button.setAttribute('title', showing ? labels.show : labels.hide);
    button.innerHTML = showing ? eyeOpenIcon : eyeClosedIcon;
  });
}

function showMessage(data) {
  if (!outputMessage || !outputTableWrapper || !outputTable) {
    console.log(typeof data === 'string' ? repairMojibakeText(data) : JSON.stringify(data, null, 2));
    return;
  }
  resultsSection?.classList.remove('hidden');
  outputMessage.classList.remove('processing-status');
  activeResultsContextMessage = '';
  latestTableRows = [];
  latestTableColumns = [];
  outputTableWrapper.classList.add('hidden');
  if (notFoundCedulas) {
    notFoundCedulas.classList.add('hidden');
    notFoundCedulas.innerHTML = '';
  }
  if (exportCsvBtn) exportCsvBtn.classList.add('hidden');
  if (clearQueryBtn) clearQueryBtn.classList.add('hidden');
  outputTable.innerHTML = '';
  activeResultsSelectionMode = '';
  activeResultsSelectionHandler = null;
  resetResultsPagination();
  outputMessage.textContent = typeof data === 'string' ? repairMojibakeText(data) : JSON.stringify(data, null, 2);
}

function clearResultsBox() {
  activeResultsContextMessage = '';
  latestTableRows = [];
  latestTableColumns = [];
  if (outputTable) outputTable.innerHTML = '';
  if (outputMessage) outputMessage.textContent = '';
  if (outputTableWrapper) outputTableWrapper.classList.add('hidden');
  if (notFoundCedulas) {
    notFoundCedulas.classList.add('hidden');
    notFoundCedulas.innerHTML = '';
  }
  if (exportCsvBtn) exportCsvBtn.classList.add('hidden');
  if (clearQueryBtn) clearQueryBtn.classList.add('hidden');
  activeResultsSelectionMode = '';
  activeResultsSelectionHandler = null;
  resetResultsPagination();
  resultsSection?.classList.add('hidden');
}

function clearSectionFormsState() {
  searchCedulaForm?.reset();
  searchExcelForm?.reset();
  advancedSearchForm?.reset();

  if (recordForm) {
    resetRecordForm();
  }
}

function clearSearchResults() {
  latestTableRows = [];
  latestTableColumns = [];
  outputTable.innerHTML = '';
  outputMessage.textContent = '';
  outputMessage.classList.remove('processing-status');
  outputTableWrapper.classList.add('hidden');
  if (notFoundCedulas) {
    notFoundCedulas.classList.add('hidden');
    notFoundCedulas.innerHTML = '';
  }
  if (exportCsvBtn) exportCsvBtn.classList.add('hidden');
  if (clearQueryBtn) clearQueryBtn.classList.add('hidden');
  activeResultsSelectionMode = '';
  activeResultsSelectionHandler = null;
  resetResultsPagination();
  resultsSection?.classList.add('hidden');
  searchCedulaForm?.reset();
  searchExcelForm?.reset();
  advancedSearchForm?.reset();
}

function toLocalIsoDate(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

async function getBackendReferenceDate() {
  const healthUrl = `${API_BASE.replace(/\/api$/, '')}/health`;
  try {
    const response = await fetch(healthUrl, { method: 'GET' });
    const dateHeader = response.headers.get('date');
    if (dateHeader) {
      const parsed = new Date(dateHeader);
      if (!Number.isNaN(parsed.getTime())) {
        return new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
      }
    }
  } catch (_error) {
  }

  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function getDaysRemainingFromIso(isoDate, referenceDate = null) {
  const [year, month, day] = String(isoDate || '').split('-').map((value) => Number(value));
  if (!year || !month || !day) return null;

  const target = new Date(year, month - 1, day);
  const base = referenceDate instanceof Date
    ? referenceDate
    : (() => {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    })();
  const startToday = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const msDiff = target.getTime() - startToday.getTime();
  return Math.round(msDiff / 86400000);
}

function getDaysRemainingText(isoDate) {
  const dayDiff = getDaysRemainingFromIso(isoDate, alertsReferenceToday);
  if (dayDiff === null) return 'próxima a vencer';

  if (dayDiff < 0) {
    const overdueDays = Math.abs(dayDiff);
    if (overdueDays === 1) return 'venció hace 1 día';
    return `venció hace ${overdueDays} días`;
  }
  if (dayDiff === 0) return 'vence hoy';
  if (dayDiff === 1) return 'vence en 1 día';
  return `vence en ${dayDiff} días`;
}

function setAlertsMenuLoading(isLoading) {
  if (!alertsMenuSubtitle || !alertsMenuLink) return;
  if (isLoading) {
    alertsMenuSubtitle.textContent = 'Consultando alertas por vencerse...';
    alertsMenuLink.classList.remove('has-alerts');
    alertsMenuSpinner?.classList.remove('hidden');
    return;
  }
  alertsMenuSpinner?.classList.add('hidden');
}

function updateAlertsMenuIndicator(alertCount) {
  if (!alertsMenuSubtitle || !alertsMenuLink) return;

  if (alertCount > 0) {
    alertsMenuSubtitle.textContent = `Tiene ${alertCount} alerta(s) por vencerse`;
    alertsMenuLink.classList.add('has-alerts');
    return;
  }

  alertsMenuSubtitle.textContent = 'No tiene alertas por vencerse';
  alertsMenuLink.classList.remove('has-alerts');
}

function setAlertsView(view) {
  activeAlertsView = view === 'overdue' ? 'overdue' : 'upcoming';
  alertsUpcomingBtn?.classList.toggle('active', activeAlertsView === 'upcoming');
  alertsUpcomingBtn?.setAttribute('aria-pressed', activeAlertsView === 'upcoming' ? 'true' : 'false');
  alertsOverdueBtn?.classList.toggle('active', activeAlertsView === 'overdue');
  alertsOverdueBtn?.setAttribute('aria-pressed', activeAlertsView === 'overdue' ? 'true' : 'false');
  if (alertsSituacionFilter) {
    alertsSituacionFilter.disabled = activeAlertsView !== 'overdue';
  }
}

function populateAlertsSituacionFilter() {
  if (!alertsSituacionFilter) return;

  const previousValue = String(alertsSituacionFilter.value || '');
  alertsSituacionFilter.innerHTML = '<option value="">-- Todas --</option>';

  catalog
    .slice()
    .sort((a, b) => String(a?.nombre || '').localeCompare(String(b?.nombre || '')))
    .forEach((item) => {
      const option = document.createElement('option');
      option.value = String(item?.nombre || '');
      option.textContent = String(item?.nombre || '');
      alertsSituacionFilter.appendChild(option);
    });

  if (previousValue && Array.from(alertsSituacionFilter.options).some((option) => option.value === previousValue)) {
    alertsSituacionFilter.value = previousValue;
  }
}

function getFilteredTerminationAlerts(rows, view) {
  const normalizedRows = Array.isArray(rows) ? rows : [];
  if (view !== 'overdue' || !alertsSituacionFilter) {
    return normalizedRows;
  }

  const selectedSituacion = String(alertsSituacionFilter.value || '').trim().toLowerCase();
  if (!selectedSituacion) {
    return normalizedRows;
  }

  return normalizedRows.filter((row) => (
    String(row?.situacion_administrativa_especial || '').trim().toLowerCase() === selectedSituacion
  ));
}

function renderTerminationAlerts(rows, options = {}) {
  if (!terminationAlertsSection || !terminationAlertsSummary || !terminationAlertsList) return;

  const view = options.view === 'overdue' ? 'overdue' : 'upcoming';
  setAlertsView(view);

  const emptyMessage = view === 'overdue'
    ? 'No tiene novedades administrativas especiales vencidas.'
    : 'No tiene alertas por vencerse.';
  const summaryMessage = view === 'overdue'
    ? 'novedad(es) vencida(s)'
    : 'novedad(es) en ventana de alerta';
  const subtitleText = view === 'overdue'
    ? 'Fechas de terminación anteriores a hoy.'
    : 'Fechas de terminación de hoy y los próximos 3 días.';
  const resultsContext = view === 'overdue'
    ? 'Alertas vencidas.'
    : 'Alertas por vencerse.';

  const alertsSubtitle = terminationAlertsSection.querySelector('.termination-alerts-subtitle');
  if (alertsSubtitle) {
    alertsSubtitle.textContent = subtitleText;
  }

  const normalizedRows = getFilteredTerminationAlerts(rows, view);
  if (normalizedRows.length === 0) {
    terminationAlertsSummary.textContent = emptyMessage;
    terminationAlertsList.innerHTML = '';
    updateAlertsMenuIndicator(cachedUpcomingAlerts.length);
    showMessage(emptyMessage);
    return;
  }

  updateAlertsMenuIndicator(cachedUpcomingAlerts.length);
  terminationAlertsSummary.textContent = `Hay ${normalizedRows.length} ${summaryMessage}.`;

  terminationAlertsList.innerHTML = '';
  const sortedRows = normalizedRows
    .slice()
    .sort((a, b) => {
      const left = String(a.fecha_terminacion || '');
      const right = String(b.fecha_terminacion || '');
      return view === 'overdue'
        ? right.localeCompare(left)
        : left.localeCompare(right);
    });

  const rowsWithAlertState = sortedRows.map((row) => {
    const fecha = normalizeDateString(row?.fecha_terminacion);
    return {
      ...row,
      estado_alerta: getDaysRemainingText(fecha),
    };
  });

  showTableResults(rowsWithAlertState, {
    messageContext: resultsContext,
    alertMode: true,
    columnOrder: [
      'cedula',
      'primer_apellido',
      'segundo_apellido',
      'nombres',
      'fecha_solicitud',
      'fecha_terminacion',
      'estado_alerta',
      'situacion_administrativa_especial',
      'observaciones',
      'soportes_faltantes',
      'seguimiento',
    ],
  });
}

async function loadTerminationAlerts() {
  if (!terminationAlertsSection || !token) return;
  setAlertsMenuLoading(true);

  const normalizedRole = normalizeRole(currentRole);
  const isAdminOrUser = normalizedRole === 'administrador' || normalizedRole === 'usuario';
  if (!isAdminOrUser) {
    terminationAlertsSection.classList.add('hidden');
    updateAlertsMenuIndicator(0);
    setAlertsMenuLoading(false);
    return;
  }

  const today = await getBackendReferenceDate();
  alertsReferenceToday = today;
  const inThreeDays = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const desde = toLocalIsoDate(today);
  const hasta = toLocalIsoDate(inThreeDays);
  const overdueDesde = '1900-01-01';
  const overdueHasta = toLocalIsoDate(yesterday);

  try {
    const [upcomingData, overdueData] = await Promise.all([
      api(`/situaciones?fecha_terminacion_desde=${encodeURIComponent(desde)}&fecha_terminacion_hasta=${encodeURIComponent(hasta)}`),
      api(`/situaciones?fecha_terminacion_desde=${encodeURIComponent(overdueDesde)}&fecha_terminacion_hasta=${encodeURIComponent(overdueHasta)}`),
    ]);

    const apiRows = Array.isArray(upcomingData) ? upcomingData : [];
    const overdueRows = Array.isArray(overdueData) ? overdueData : [];
    const filteredRows = applyClientDateRangeFilters(apiRows, {
      fechaTerminacionDesde: desde,
      fechaTerminacionHasta: hasta,
    });
    const recentAndUpcoming = filteredRows.filter((row) => {
      const daysRemaining = getDaysRemainingFromIso(normalizeDateString(row.fecha_terminacion), alertsReferenceToday);
      return daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 3;
    });
    cachedUpcomingAlerts = recentAndUpcoming;
    cachedOverdueAlerts = applyClientDateRangeFilters(overdueRows, {
      fechaTerminacionDesde: overdueDesde,
      fechaTerminacionHasta: overdueHasta,
    }).filter((row) => {
      const daysRemaining = getDaysRemainingFromIso(normalizeDateString(row.fecha_terminacion), alertsReferenceToday);
      return daysRemaining !== null && daysRemaining < 0;
    });
    renderTerminationAlerts(activeAlertsView === 'overdue' ? cachedOverdueAlerts : cachedUpcomingAlerts, {
      view: activeAlertsView,
    });
  } catch (_error) {
    terminationAlertsSummary.textContent = 'No fue posible cargar las alertas por vencerse.';
    terminationAlertsList.innerHTML = '';
    cachedUpcomingAlerts = [];
    cachedOverdueAlerts = [];
    updateAlertsMenuIndicator(0);
  } finally {
    setAlertsMenuLoading(false);
  }
}

if (alertsUpcomingBtn) {
  alertsUpcomingBtn.addEventListener('click', () => {
    renderTerminationAlerts(cachedUpcomingAlerts, { view: 'upcoming' });
  });
}

if (alertsOverdueBtn) {
  alertsOverdueBtn.addEventListener('click', () => {
    renderTerminationAlerts(cachedOverdueAlerts, { view: 'overdue' });
  });
}

if (alertsSituacionFilter) {
  alertsSituacionFilter.addEventListener('change', () => {
    if (activeAlertsView === 'overdue') {
      renderTerminationAlerts(cachedOverdueAlerts, { view: 'overdue' });
    }
  });
}

function ensureResultsPaginationControls() {
  if (!resultsSection || !outputTableWrapper) return;
  if (resultsPaginationContainer && resultsPaginationContainer.isConnected) return;

  const container = document.createElement('div');
  container.className = 'results-pagination hidden';

  const summary = document.createElement('span');
  summary.className = 'results-pagination-summary';

  const controls = document.createElement('div');
  controls.className = 'results-pagination-controls';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'results-page-btn';
  prevBtn.textContent = 'Anterior';

  const indicator = document.createElement('span');
  indicator.className = 'results-page-indicator';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'results-page-btn';
  nextBtn.textContent = 'Siguiente';

  prevBtn.addEventListener('click', () => {
    renderResultsPage(currentResultsPage - 1);
  });

  nextBtn.addEventListener('click', () => {
    renderResultsPage(currentResultsPage + 1);
  });

  controls.appendChild(prevBtn);
  controls.appendChild(indicator);
  controls.appendChild(nextBtn);
  container.appendChild(summary);
  container.appendChild(controls);
  outputTableWrapper.insertAdjacentElement('afterend', container);

  resultsPaginationContainer = container;
  resultsPaginationSummary = summary;
  resultsPaginationIndicator = indicator;
  resultsPaginationPrevBtn = prevBtn;
  resultsPaginationNextBtn = nextBtn;
}

function resetResultsPagination() {
  currentResultsPage = 1;
  paginatedResultsRows = [];
  paginatedResultsColumns = [];
  paginatedResultsSelectable = false;
  paginatedResultsOnRowSelect = null;
  paginatedResultsAlertMode = false;
  if (resultsPaginationContainer) {
    resultsPaginationContainer.classList.add('hidden');
  }
}

function getAlertSeverityClass(row) {
  const fecha = normalizeDateString(row?.fecha_terminacion);
  const dayDiff = getDaysRemainingFromIso(fecha, alertsReferenceToday);
  if (dayDiff === 0) return 'alert-severity-today';
  if (dayDiff === 1) return 'alert-severity-soon';
  if (dayDiff >= 2 && dayDiff <= 3) return 'alert-severity-upcoming';
  return '';
}

function renderResultsPage(requestedPage) {
  if (!outputMessage || !outputTableWrapper || !outputTable) return;
  if (!paginatedResultsRows.length) {
    resetResultsPagination();
    return;
  }

  ensureResultsPaginationControls();

  const totalRows = paginatedResultsRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / RESULTS_PAGE_SIZE));
  currentResultsPage = Math.min(Math.max(1, requestedPage), totalPages);

  const startIndex = (currentResultsPage - 1) * RESULTS_PAGE_SIZE;
  const endIndexExclusive = Math.min(startIndex + RESULTS_PAGE_SIZE, totalRows);
  const visibleRows = paginatedResultsRows.slice(startIndex, endIndexExclusive);

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  if (paginatedResultsSelectable) {
    const selectHeader = document.createElement('th');
    selectHeader.textContent = 'Seleccionar';
    headerRow.appendChild(selectHeader);
  }

  paginatedResultsColumns.forEach((column) => {
    const th = document.createElement('th');
    th.classList.add(`col-${column}`);
    th.textContent = RESULT_COLUMN_LABELS[column] || column;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);

  const tbody = document.createElement('tbody');
  visibleRows.forEach((row) => {
    const tr = document.createElement('tr');
    if (paginatedResultsSelectable) {
      tr.classList.add('results-row-selectable');
      const selectorCell = document.createElement('td');
      selectorCell.classList.add('results-row-selector-cell');
      selectorCell.textContent = 'Seleccionar';
      tr.appendChild(selectorCell);
      tr.addEventListener('click', () => {
        tbody.querySelectorAll('tr').forEach((element) => element.classList.remove('results-row-selected'));
        tr.classList.add('results-row-selected');
        if (paginatedResultsOnRowSelect) {
          paginatedResultsOnRowSelect(row);
        }
      });
    }

    paginatedResultsColumns.forEach((column) => {
      const td = document.createElement('td');
      td.classList.add(`col-${column}`);
      const value = row[column];
      if (column === 'cedula' && value != null) {
        td.textContent = String(value).replace(/\D+/g, '');
      } else {
        td.textContent = value == null ? '' : String(value);
      }
      if (paginatedResultsAlertMode && column === 'estado_alerta') {
        const severityClass = getAlertSeverityClass(row);
        if (severityClass) {
          td.classList.add('alert-severity-cell', severityClass);
        }
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  outputTable.innerHTML = '';
  outputTable.appendChild(thead);
  outputTable.appendChild(tbody);

  const fromRow = startIndex + 1;
  const toRow = endIndexExclusive;
  const contextPrefix = activeResultsContextMessage ? `${activeResultsContextMessage} ` : '';
  outputMessage.textContent = `${contextPrefix}Resultados encontrados: ${totalRows}. Mostrando ${fromRow}-${toRow}.`;
  outputTableWrapper.classList.remove('hidden');

  if (resultsPaginationContainer && resultsPaginationSummary && resultsPaginationIndicator && resultsPaginationPrevBtn && resultsPaginationNextBtn) {
    if (totalRows > RESULTS_PAGE_SIZE) {
      resultsPaginationContainer.classList.remove('hidden');
      resultsPaginationSummary.textContent = `Filas ${fromRow}-${toRow} de ${totalRows}`;
      resultsPaginationIndicator.textContent = `Página ${currentResultsPage} de ${totalPages}`;
      resultsPaginationPrevBtn.disabled = currentResultsPage <= 1;
      resultsPaginationNextBtn.disabled = currentResultsPage >= totalPages;
    } else {
      resultsPaginationContainer.classList.add('hidden');
    }
  }
}

function showTableResults(data, options = {}) {
  if (!outputMessage || !outputTableWrapper || !outputTable) {
    console.table(Array.isArray(data) ? data : [data]);
    return;
  }
  resultsSection?.classList.remove('hidden');

  const selectable = Boolean(options?.selectable);
  const alertMode = Boolean(options?.alertMode);
  const onRowSelect = typeof options?.onRowSelect === 'function' ? options.onRowSelect : null;
  activeResultsContextMessage = typeof options?.messageContext === 'string' ? options.messageContext.trim() : '';

  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  if (!rows.length) {
    if (activeResultsContextMessage) {
      showMessage(`${activeResultsContextMessage} Coincidencias: 0.`);
    } else {
      showMessage('Sin resultados.');
    }
    return;
  }

  const discoveredColumns = Array.from(
    rows.reduce((acc, row) => {
      Object.keys(row).forEach((key) => {
        if (key !== 'id') {
          acc.add(key);
        }
      });
      return acc;
    }, new Set())
  );

  const hasSituationShape = rows.some((row) => (
    row && typeof row === 'object' && (
      Object.prototype.hasOwnProperty.call(row, 'cedula') ||
      Object.prototype.hasOwnProperty.call(row, 'situacion_administrativa_especial')
    )
  ));

  const columns = hasSituationShape
    ? [
      ...SITUATION_RESULT_COLUMN_ORDER.filter((key) => discoveredColumns.includes(key)),
      ...discoveredColumns.filter((key) => !SITUATION_RESULT_COLUMN_ORDER.includes(key)),
    ]
    : discoveredColumns;

  const customColumnOrder = Array.isArray(options?.columnOrder)
    ? options.columnOrder.filter((key) => discoveredColumns.includes(key))
    : null;
  const finalColumns = customColumnOrder && customColumnOrder.length
    ? [
      ...customColumnOrder,
      ...discoveredColumns.filter((key) => !customColumnOrder.includes(key)),
    ]
    : columns;

  paginatedResultsRows = rows;
  paginatedResultsColumns = finalColumns;
  paginatedResultsSelectable = selectable;
  paginatedResultsOnRowSelect = onRowSelect;
  paginatedResultsAlertMode = alertMode;
  currentResultsPage = 1;

  latestTableRows = rows;
  latestTableColumns = finalColumns;
  activeResultsSelectionMode = selectable ? String(options?.selectionMode || '') : '';
  activeResultsSelectionHandler = selectable ? onRowSelect : null;
  if (notFoundCedulas) {
    notFoundCedulas.classList.add('hidden');
    notFoundCedulas.innerHTML = '';
  }
  renderResultsPage(1);
  if (exportCsvBtn) exportCsvBtn.classList.remove('hidden');
  if (clearQueryBtn) clearQueryBtn.classList.remove('hidden');
}

function loadRecordForUpdateSelection(row, cedula, totalRowsForCedula = 1) {
  const selectedId = Number(row?.id);
  if (!Number.isInteger(selectedId) || selectedId <= 0) {
    showMessage('No se pudo seleccionar el registro porque no tiene identificador válido.');
    return;
  }

  activeUpdateCedula = String(cedula || row?.cedula || '').replace(/\D+/g, '').trim();
  activeUpdateId = selectedId;
  activeUpdateRow = row;
  activeUpdateRowsForCedula = totalRowsForCedula;
  isUpdateModeActive = true;
  activeRecordActionMode = 'update';
  syncRecordActionButtons();
  setIdentityFieldsLockForMultiCedulaUpdate(false);
  fillRecordFormFromRow(row);
  setCedulaLockForUpdate(true);
  showTableResults(row);
  if (outputMessage) {
    outputMessage.textContent = totalRowsForCedula > 1
      ? 'Registro seleccionado. Marque los campos a modificar, diligencie el motivo, ajuste los valores y vuelva a oprimir "Actualizar por Cédula" para guardar. Si actualiza Nombres o Apellidos, antes verá una advertencia porque el cambio se aplicará a todos los registros que tengan esta misma cédula.'
      : 'Registro seleccionado. Marque los campos a modificar, diligencie el motivo, ajuste los valores y vuelva a oprimir "Actualizar por Cédula" para guardar.';
  }
  setUpdateFieldSelectorVisibility(true);
  clearUpdateSelectionMode();
  selectUpdateFields(['motivo']);
  scrollToResults();
}

async function loadRecordForDeleteSelection(row, cedula) {
  const selectedId = Number(row?.id);
  if (!Number.isInteger(selectedId) || selectedId <= 0) {
    showMessage('No se pudo seleccionar el registro porque no tiene identificador válido.');
    return;
  }

  const normalizedCedula = String(cedula || row?.cedula || '').replace(/\D+/g, '').trim();
  setRecordActionMode('delete');
  activeDeleteCedula = normalizedCedula;
  activeDeleteId = selectedId;
  activeDeleteRow = row;
  setUpdateFieldSelectorVisibility(false);
  clearUpdateSelectionMode();
  setCedulaLockForUpdate(true);
  fillRecordFormFromRow(row);
  if (recordCedulaInput) {
    recordCedulaInput.value = normalizedCedula;
  }
  syncUpdateFieldInteractivity();

  showTableResults(row);
  if (outputMessage) {
    outputMessage.textContent = `Registro #${selectedId} seleccionado para la cédula ${normalizedCedula}. Diligencie el motivo y vuelva a oprimir "Eliminar por Cédula" para continuar.`;
  }
  scrollToResults();
}

function showNotFoundCedulas(cedulas) {
  if (!notFoundCedulas || !Array.isArray(cedulas) || !cedulas.length) return;
  notFoundCedulas.innerHTML = `
    <strong>Cédulas no encontradas (${cedulas.length}):</strong>
    <ul>${cedulas.map((cedula) => `<li>${cedula}</li>`).join('')}</ul>
  `;
  notFoundCedulas.classList.remove('hidden');
}

function showCreateResult(data) {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    showTableResults(data);
    if (outputMessage) {
      outputMessage.textContent = 'Registro creado correctamente.';
    }
    return;
  }
  showMessage('Registro creado correctamente.');
}

function showUpdateResult(data) {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    showTableResults(data);
    if (outputMessage) {
      outputMessage.textContent = 'Registro actualizado correctamente.';
    }
    return;
  }
  showMessage('Registro actualizado correctamente.');
}

function showDeleteResult(data) {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    showTableResults(data);
    if (outputMessage) {
      outputMessage.textContent = 'Registro eliminado correctamente.';
    }
    return;
  }
  showMessage('Registro eliminado correctamente.');
}

function isCedulaPersonalDataConflict(error) {
  if (!error || error.status !== 409) return false;
  const detail = error.rawDetail;
  return Boolean(detail && typeof detail === 'object' && detail.code === 'cedula_personal_data_conflict');
}

async function resolveCedulaPersonalDataConflict(error, payload) {
  const detail = error?.rawDetail && typeof error.rawDetail === 'object' ? error.rawDetail : {};
  const existing = detail?.existing && typeof detail.existing === 'object' ? detail.existing : {};

  const existingPrimerApellido = String(existing.primer_apellido || '').trim();
  const existingSegundoApellido = String(existing.segundo_apellido || '').trim();
  const existingNombres = String(existing.nombres || '').trim();

  const requestedPrimerApellido = String(payload.primer_apellido || '').trim();
  const requestedSegundoApellido = String(payload.segundo_apellido || '').trim();
  const requestedNombres = String(payload.nombres || '').trim();

  const resolution = await chooseCedulaConflictResolution(
    `${existingPrimerApellido} ${existingSegundoApellido} ${existingNombres}`.trim(),
    `${requestedPrimerApellido} ${requestedSegundoApellido} ${requestedNombres}`.trim()
  );

  if (!resolution) {
    showMessage('Operaci\u00f3n cancelada por el usuario. No se realiz\u00f3 la creaci\u00f3n.');
    return null;
  }

  return {
    ...payload,
    confirmar_unificacion_datos_personales: true,
    estrategia_unificacion_datos_personales: resolution,
  };
}

let confirmDialogState = null;

function ensureConfirmDialog() {
  if (confirmDialogState) return confirmDialogState;

  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay hidden';
  overlay.innerHTML = `
    <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
      <h3 id="confirmTitle">Confirmaci\u00f3n</h3>
      <p id="confirmMessage"></p>
      <div class="confirm-actions">
        <button id="confirmCancelBtn" type="button">Cancelar</button>
        <button id="confirmAcceptBtn" type="button">Aceptar</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const messageEl = overlay.querySelector('#confirmMessage');
  const acceptBtn = overlay.querySelector('#confirmAcceptBtn');
  const cancelBtn = overlay.querySelector('#confirmCancelBtn');

  confirmDialogState = {
    overlay,
    messageEl,
    acceptBtn,
    cancelBtn,
    resolver: null,
  };

  const resolveDialog = (value) => {
    if (confirmDialogState?.resolver) {
      const resolver = confirmDialogState.resolver;
      confirmDialogState.resolver = null;
      confirmDialogState.overlay.classList.add('hidden');
      resolver(value);
    }
  };

  acceptBtn.addEventListener('click', () => resolveDialog(true));
  cancelBtn.addEventListener('click', () => resolveDialog(false));
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) resolveDialog(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && confirmDialogState && !confirmDialogState.overlay.classList.contains('hidden')) {
      resolveDialog(false);
    }
  });

  return confirmDialogState;
}

function confirmAction(message) {
  const dialog = ensureConfirmDialog();
  if (!dialog || !dialog.messageEl) {
    return Promise.resolve(window.confirm(message));
  }

  dialog.messageEl.textContent = repairMojibakeText(message);
  dialog.overlay.classList.remove('hidden');

  return new Promise((resolve) => {
    dialog.resolver = resolve;
  });
}

async function chooseCedulaConflictResolution(existingLabel, requestedLabel) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="conflictResolutionTitle">
        <h3 id="conflictResolutionTitle">Conflicto de Datos Personales</h3>
        <p class="confirm-message">Esta cédula ya tiene nombres/apellidos registrados diferentes.</p>
        <p class="confirm-message"><strong>Actual:</strong> ${existingLabel}</p>
        <p class="confirm-message"><strong>Ingresado:</strong> ${requestedLabel}</p>
        <div class="confirm-actions">
          <button type="button" class="confirm-btn cancel">Cancelar</button>
          <button type="button" class="confirm-btn secondary">Usar datos actuales</button>
          <button type="button" class="confirm-btn accept">Usar datos ingresados</button>
        </div>
      </div>
    `;

    const cleanup = (value) => {
      overlay.remove();
      resolve(value);
    };

    overlay.querySelector('.confirm-btn.cancel')?.addEventListener('click', () => cleanup(null));
    overlay.querySelector('.confirm-btn.secondary')?.addEventListener('click', () => cleanup('existing'));
    overlay.querySelector('.confirm-btn.accept')?.addEventListener('click', () => cleanup('requested'));
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) cleanup(null);
    });

    document.body.appendChild(overlay);
  });
}

function scrollToResults() {
  if (!resultsSection || resultsSection.classList.contains('hidden')) return;
  resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function scrollToRecordFormTop() {
  const target = recordForm || crudSection;
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isFutureDateString(value) {
  const normalized = normalizeDateString(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;
  return normalized > getTodayIsoDate();
}

function validateFechaSolicitudNotFuture(value) {
  if (!isFutureDateString(value)) return '';
  return 'La Fecha de Solicitud no puede ser posterior a la fecha actual.';
}

function normalizeOptionalDateValue(payload, key) {
  if (!payload || !Object.prototype.hasOwnProperty.call(payload, key)) return;
  const rawValue = payload[key];
  if (rawValue == null) {
    payload[key] = null;
    return;
  }
  const trimmed = String(rawValue).trim();
  payload[key] = trimmed || null;
}

function applyMaxDateToFechaInputs() {
  const maxDate = getTodayIsoDate();
  const dateInputs = document.querySelectorAll('input[type="date"][name="fecha_solicitud"]');
  dateInputs.forEach((input) => {
    input.setAttribute('max', maxDate);
  });
}

function setIdentityFieldsLockForMultiCedulaUpdate(locked) {
  isIdentityLockedForMultiCedulaUpdate = Boolean(locked);
  updateSelectedFieldHighlights();
  syncUpdateFieldInteractivity();
}

function escapeCsvValue(value) {
  const raw = value == null ? '' : String(value);
  const escaped = raw.replace(/"/g, '""');
  return `"${escaped}"`;
}

function buildCsvContent(columns, rows) {
  const headerLine = columns.map((column) => escapeCsvValue(column)).join(',');
  const dataLines = rows.map((row) => columns.map((column) => escapeCsvValue(row[column])).join(','));
  return [headerLine, ...dataLines].join('\n');
}

if (exportCsvBtn) {
  exportCsvBtn.addEventListener('click', () => {
    if (!latestTableColumns.length || !latestTableRows.length) {
      showMessage('No hay resultados para exportar.');
      return;
    }

    const csvContent = buildCsvContent(latestTableColumns, latestTableRows);
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const fileName = `resultados_busqueda_${stamp}.csv`;
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });
}

if (clearQueryBtn) {
  clearQueryBtn.addEventListener('click', () => {
    clearSearchResults();
  });
}

if (cancelRecordActionBtn) {
  cancelRecordActionBtn.addEventListener('click', () => {
    cancelRecordAction();
  });
}

const searchCedulaInput = searchCedulaForm?.querySelector('input[name="cedula"]');
if (searchCedulaInput) {
  searchCedulaInput.addEventListener('keydown', (event) => {
    const allowedKeys = ['Backspace', 'Delete', 'Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (allowedKeys.includes(event.key) || event.ctrlKey || event.metaKey) return;
    if (!/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  });

  searchCedulaInput.addEventListener('paste', (event) => {
    const pastedText = event.clipboardData?.getData('text') || '';
    if (!/^\d+$/.test(pastedText.trim())) {
      event.preventDefault();
      searchCedulaInput.value = pastedText.replace(/\D+/g, '');
    }
  });

  searchCedulaInput.addEventListener('input', () => {
    searchCedulaInput.value = searchCedulaInput.value.replace(/\D+/g, '');
  });
}

const recordCedulaInput = recordForm?.querySelector('input[name="cedula"]');
if (recordCedulaInput) {
  recordCedulaInput.addEventListener('beforeinput', (event) => {
    if (event.inputType && event.inputType.startsWith('delete')) return;
    const value = event.data || '';
    if (value && /\D/.test(value)) {
      event.preventDefault();
    }
  });

  recordCedulaInput.addEventListener('keydown', (event) => {
    const allowedKeys = ['Backspace', 'Delete', 'Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (allowedKeys.includes(event.key) || event.ctrlKey || event.metaKey) return;
    if (!/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  });

  recordCedulaInput.addEventListener('paste', (event) => {
    const pastedText = event.clipboardData?.getData('text') || '';
    if (!/^\d+$/.test(pastedText.trim())) {
      event.preventDefault();
      recordCedulaInput.value = pastedText.replace(/\D+/g, '');
    }
  });

  recordCedulaInput.addEventListener('input', () => {
    recordCedulaInput.value = recordCedulaInput.value.replace(/\D+/g, '');
  });

  recordCedulaInput.addEventListener('drop', (event) => {
    event.preventDefault();
  });

  recordCedulaInput.addEventListener('blur', () => {
    recordCedulaInput.value = recordCedulaInput.value.replace(/\D+/g, '');
  });
}

applyMaxDateToFechaInputs();

function validateCreateRequiredFields(payload) {
  const requiredFields = [
    ['cedula', 'Cédula'],
    ['primer_apellido', 'Primer Apellido'],
    ['nombres', 'Nombres'],
    ['fecha_solicitud', 'Fecha de Solicitud'],
    ['situacion_administrativa_especial', 'Novedad Administrativa Especial'],
    ['observaciones', 'Observaciones'],
    ['soportes_faltantes', 'Soportes Faltantes'],
    ['seguimiento', 'Seguimiento'],
  ];

  normalizeOptionalDateValue(payload, 'fecha_terminacion');

  for (const [key, label] of requiredFields) {
    const raw = payload[key];
    const value = typeof raw === 'string' ? raw.trim() : String(raw || '').trim();
    payload[key] = value;
    if (!value) {
      return `El campo ${label} es obligatorio.`;
    }
  }

  payload.segundo_apellido = typeof payload.segundo_apellido === 'string'
    ? payload.segundo_apellido.trim()
    : String(payload.segundo_apellido || '').trim();

  if (!/^\d+$/.test(payload.cedula)) {
    return 'La cédula debe contener únicamente dígitos.';
  }
  if (payload.cedula.length < 5) {
    return 'La c\u00e9dula debe tener al menos 5 d\u00edgitos.';
  }
  if (payload.cedula.length > 20) {
    return 'La cédula no puede tener más de 20 dígitos.';
  }

  const futureDateError = validateFechaSolicitudNotFuture(payload.fecha_solicitud);
  if (futureDateError) {
    return futureDateError;
  }
  return '';
}

function getMissingRequiredFields(payload) {
  const requiredFields = [
    ['primer_apellido', 'Primer Apellido'],
    ['nombres', 'Nombres'],
    ['fecha_solicitud', 'Fecha de Solicitud'],
    ['situacion_administrativa_especial', 'Novedad Administrativa Especial'],
    ['observaciones', 'Observaciones'],
    ['soportes_faltantes', 'Soportes Faltantes'],
    ['seguimiento', 'Seguimiento'],
  ];

  return requiredFields
    .filter(([key]) => !String(payload[key] || '').trim())
    .map(([key, label]) => ({ key, label }));
}

function resetRecordForm() {
  if (!recordForm) return;
  recordForm.reset();
  activeRecordActionMode = 'create';
  activeUpdateCedula = '';
  activeUpdateId = null;
  activeUpdateRow = null;
  activeUpdateRowsForCedula = 1;
  activeDeleteCedula = '';
  activeDeleteId = null;
  activeDeleteRow = null;
  isUpdateModeActive = false;
  setIdentityFieldsLockForMultiCedulaUpdate(false);
  setCedulaLockForUpdate(false);
  if (recordSituacionSelect) {
    recordSituacionSelect.value = '';
  }
  if (updateFieldSelector) {
    const selectors = updateFieldSelector.querySelectorAll('input[name="update_fields"]');
    selectors.forEach((checkbox) => {
      checkbox.checked = false;
    });
    setUpdateFieldSelectorVisibility(false);
  }
  updateSelectedFieldHighlights();
  syncUpdateFieldInteractivity();
  if (recordActionReasonInput) {
    recordActionReasonInput.value = '';
  }
  syncRecordActionButtons();
}

function getRecordActionReason() {
  return String(recordActionReasonInput?.value || '').trim();
}

function getRecordFormField(fieldName) {
  if (fieldName === 'motivo') {
    return recordActionReasonInput;
  }
  return recordForm?.querySelector(`[name="${fieldName}"]`) || null;
}

function setRecordActionMode(mode) {
  activeRecordActionMode = mode;
  syncUpdateFieldInteractivity();
  syncRecordActionButtons();
}

function syncRecordActionButtons() {
  if (!cancelRecordActionBtn) return;
  const showCancel = activeRecordActionMode === 'update' || activeRecordActionMode === 'delete';
  cancelRecordActionBtn.hidden = !showCancel;
  cancelRecordActionBtn.classList.toggle('hidden', !showCancel);
  cancelRecordActionBtn.style.display = showCancel ? '' : 'none';
  cancelRecordActionBtn.disabled = !showCancel;
}

function cancelRecordAction() {
  resetRecordForm();
  clearResultsBox();
  scrollToRecordFormTop();
}

function setUpdateFieldSelectorVisibility(visible) {
  if (!updateFieldSelector) return;
  updateFieldSelector.hidden = !visible;
  updateFieldSelector.classList.toggle('hidden', !visible);
  updateFieldSelector.style.display = visible ? 'grid' : 'none';
}

function setCedulaLockForUpdate(locked) {
  if (!recordCedulaInput) return;
  recordCedulaInput.readOnly = locked;
  recordCedulaInput.classList.toggle('cedula-locked', locked);
  if (locked) {
    recordCedulaInput.setAttribute('aria-readonly', 'true');
  } else {
    recordCedulaInput.removeAttribute('aria-readonly');
  }
}

function fillRecordFormFromRow(row) {
  if (!recordForm || !row) return;

  recordForm.cedula.value = String(row.cedula || '');
  if (recordCedulaInput) {
    recordCedulaInput.value = String(row.cedula || '');
  }

  const fields = [
    'primer_apellido',
    'segundo_apellido',
    'nombres',
    'fecha_solicitud',
    'fecha_terminacion',
    'situacion_administrativa_especial',
    'observaciones',
    'soportes_faltantes',
    'seguimiento',
  ];

  fields.forEach((fieldName) => {
    const input = recordForm.querySelector(`[name="${fieldName}"]`);
    if (!input) return;
    input.value = String(row[fieldName] ?? '');
  });

  if (recordSituacionSelect) {
    recordSituacionSelect.value = String(row.situacion_administrativa_especial || '');
  }
}

function normalizeDateString(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function applyClientDateRangeFilters(rows, filters = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const solicitudDesde = normalizeDateString(filters.fechaSolicitudDesde);
  const solicitudHasta = normalizeDateString(filters.fechaSolicitudHasta);
  const terminacionDesde = normalizeDateString(filters.fechaTerminacionDesde);
  const terminacionHasta = normalizeDateString(filters.fechaTerminacionHasta);

  return rows.filter((row) => {
    const fechaSolicitud = normalizeDateString(row?.fecha_solicitud);
    const fechaTerminacion = normalizeDateString(row?.fecha_terminacion);

    if (solicitudDesde && solicitudHasta) {
      if (!fechaSolicitud || fechaSolicitud < solicitudDesde || fechaSolicitud > solicitudHasta) {
        return false;
      }
    }

    if (terminacionDesde && terminacionHasta) {
      if (!fechaTerminacion || fechaTerminacion < terminacionDesde || fechaTerminacion > terminacionHasta) {
        return false;
      }
    }

    return true;
  });
}

function pickRowForCedula(rows, payload = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  if (rows.length === 1) return rows[0];

  const targetSituacion = String(payload.situacion_administrativa_especial || '').trim().toLowerCase();
  const targetFecha = normalizeDateString(payload.fecha_solicitud);

  const filtered = rows.filter((row) => {
    const rowSituacion = String(row.situacion_administrativa_especial || '').trim().toLowerCase();
    const rowFecha = normalizeDateString(row.fecha_solicitud);

    const situacionMatches = targetSituacion ? rowSituacion === targetSituacion : true;
    const fechaMatches = targetFecha ? rowFecha === targetFecha : true;
    return situacionMatches && fechaMatches;
  });

  if (filtered.length === 1) {
    return filtered[0];
  }

  return null;
}

function getSelectedUpdateFields() {
  if (!updateFieldSelector) return [];
  return Array.from(updateFieldSelector.querySelectorAll('input[name="update_fields"]:checked'))
    .map((checkbox) => checkbox.value)
    .filter((value) => Object.prototype.hasOwnProperty.call(UPDATE_FIELD_LABELS, value));
}

function updateSelectedFieldHighlights() {
  if (!recordForm) return;

  Object.keys(UPDATE_FIELD_LABELS).forEach((fieldName) => {
    const input = getRecordFormField(fieldName);
    if (!input) return;
    input.classList.remove('update-target-selected');
    const wrapperLabel = input.closest('label');
    if (wrapperLabel) {
      wrapperLabel.classList.remove('update-target-selected');
    }
  });

  getSelectedUpdateFields().forEach((fieldName) => {
    const input = getRecordFormField(fieldName);
    if (!input) return;
    input.classList.add('update-target-selected');
    const wrapperLabel = input.closest('label');
    if (wrapperLabel) {
      wrapperLabel.classList.add('update-target-selected');
    }
  });
}

function syncUpdateFieldInteractivity() {
  if (!recordForm) return;
  const selectedFields = new Set(getSelectedUpdateFields());
  const isUpdateAction = isUpdateModeActive && activeRecordActionMode === 'update';
  const isDeleteAction = activeRecordActionMode === 'delete';

  Object.keys(UPDATE_FIELD_LABELS).forEach((fieldName) => {
    const input = getRecordFormField(fieldName);
    if (!input) return;
    const shouldDisableForIdentityLock = false;
    let shouldDisable;

    if (fieldName === 'motivo') {
      shouldDisable = isUpdateAction ? !selectedFields.has('motivo') : !isDeleteAction;
    } else if (isUpdateAction) {
      shouldDisable = shouldDisableForIdentityLock || !selectedFields.has(fieldName);
    } else if (isDeleteAction) {
      shouldDisable = true;
    } else {
      shouldDisable = shouldDisableForIdentityLock;
    }

    input.disabled = shouldDisable;
    input.classList.toggle('update-target-disabled', shouldDisable);
    const wrapperLabel = input.closest('label');
    if (wrapperLabel) {
      wrapperLabel.classList.toggle('update-target-disabled', shouldDisable);
    }
  });
}

function clearUpdateSelectionMode() {
  if (!updateFieldSelector) return;
  const selectors = updateFieldSelector.querySelectorAll('input[name="update_fields"]');
  selectors.forEach((checkbox) => {
    checkbox.checked = false;
  });
  updateSelectedFieldHighlights();
  syncUpdateFieldInteractivity();
}

function selectUpdateFields(fieldNames) {
  if (!updateFieldSelector) return;
  const selectedSet = new Set(fieldNames);
  const selectors = updateFieldSelector.querySelectorAll('input[name="update_fields"]');
  selectors.forEach((checkbox) => {
    if (checkbox.disabled) {
      checkbox.checked = false;
      return;
    }
    checkbox.checked = selectedSet.has(checkbox.value);
  });
  updateSelectedFieldHighlights();
  syncUpdateFieldInteractivity();
}

function showProcessingStatus() {
  if (!outputMessage) return;
  outputMessage.classList.add('processing-status');
  outputMessage.innerHTML = `<span class="processing-status-wrap"><span class="processing-spinner" aria-hidden="true"></span><span>${PROCESSING_STATUS_MESSAGE}</span></span>`;
}

function hideProcessingStatusIfIdle() {
  if (!outputMessage) return;
  if (pendingApiRequests === 0 && outputMessage.classList.contains('processing-status')) {
    outputMessage.classList.remove('processing-status');
    outputMessage.textContent = '';
  }
}

async function api(path, options = {}) {
  pendingApiRequests += 1;
  showProcessingStatus();

  const headers = options.headers || {};
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    const isJsonResponse = contentType.includes('application/json');
    const data = isJsonResponse ? await res.json().catch(() => ({})) : {};
    if (!isJsonResponse) {
      throw new Error(`La respuesta del servidor no es JSON. Verifique que el frontend apunte al backend correcto. (endpoint: ${API_BASE}${path}, status: ${res.status})`);
    }
    if (!res.ok) {
      if (res.status === 401 && Boolean(token) && path !== '/auth/login') {
        invalidateSession('La sesión no es válida o expiró. Inicie sesión nuevamente.');
        const authError = new Error('La sesión no es válida o expiró. Inicie sesión nuevamente.');
        authError.status = res.status;
        authError.rawDetail = data.detail;
        throw authError;
      }
      const message = normalizeErrorDetail(data.detail);
      const error = new Error(message || 'Error de solicitud');
      error.status = res.status;
      error.rawDetail = data.detail;
      throw error;
    }
    return data;
  } finally {
    pendingApiRequests = Math.max(0, pendingApiRequests - 1);
    hideProcessingStatusIfIdle();
  }
}

function showForcePasswordSection() {
  mustChangePassword = true;
  sessionStorage.setItem('password_change_required', 'true');
  loginSection?.classList.add('hidden');
  forcePasswordSection?.classList.remove('hidden');
  document.body.classList.add('login-only');
  normalizeVisibleText();
  document.body.classList.remove('app-internal');
  internalMenuSection?.classList.add('hidden');
  searchSection?.classList.add('hidden');
  crudSection?.classList.add('hidden');
  adminSection?.classList.add('hidden');
  superSection?.classList.add('hidden');
  showLoginError('');
  showForcePasswordError('');
  showForcePasswordSuccess('');
  showMessage('Debe cambiar su contraseña antes de continuar.');
}

function hideForcePasswordSection() {
  mustChangePassword = false;
  sessionStorage.removeItem('password_change_required');
  forcePasswordSection?.classList.add('hidden');
  showForcePasswordError('');
  showForcePasswordSuccess('');
}

async function enterAuthenticatedApp(message) {
  hideForcePasswordSection();
  loginSection?.classList.add('hidden');
  document.body.classList.remove('login-only');
  document.body.classList.add('app-internal');
  applyRoleVisibility();
  normalizeVisibleText();
  await loadCatalog();
  await loadUsersForPermissions();
  await loadTerminationAlerts();
  resetInactivityTimer();
  renderSessionInfo();
  showMessage(message);
}

async function loadCatalog() {
  catalog = await api('/catalog/situaciones');

  advancedSituacionSelect.innerHTML = '<option value="">-- Todas --</option>';
  recordSituacionSelect.innerHTML = '<option value="">Seleccione</option>';
  populateAlertsSituacionFilter();

  for (const item of catalog) {
    const advanced = document.createElement('option');
    advanced.value = String(item.id);
    advanced.textContent = item.nombre;
    advancedSituacionSelect.appendChild(advanced);

    const record = document.createElement('option');
    record.value = String(item.nombre);
    record.textContent = item.nombre;
    recordSituacionSelect.appendChild(record);
  }
}

function applyRoleVisibility() {
  if (mustChangePassword) {
    internalMenuSection?.classList.add('hidden');
    searchSection?.classList.add('hidden');
    crudSection?.classList.add('hidden');
    adminSection?.classList.add('hidden');
    terminationAlertsSection?.classList.add('hidden');
    superSection?.classList.add('hidden');
    return;
  }

  const normalizedRole = normalizeRole(currentRole);
  const isAdmin = normalizedRole === 'administrador';
  const isSuperadmin = normalizedRole === 'superadministrador';
  const canUseInternalMenu = Boolean(normalizedRole) && !isSuperadmin;

  if (isSuperadmin) {
    if (internalMenuSection) internalMenuSection.classList.add('hidden');
    internalMenuLinks.forEach((link) => {
      link.classList.add('hidden');
      link.classList.remove('active');
    });
    searchSection.classList.add('hidden');
    crudSection.classList.add('hidden');
    adminSection.classList.add('hidden');
    terminationAlertsSection?.classList.add('hidden');
    superSection.classList.remove('hidden');
    return;
  }

  const availableSections = isAdmin
    ? ['searchSection', 'crudSection', 'adminSection', 'terminationAlertsSection']
    : (canUseInternalMenu ? ['searchSection', 'crudSection', 'terminationAlertsSection'] : []);

  if (availableSections.length > 0 && !availableSections.includes(activeInternalSectionId)) {
    [activeInternalSectionId] = availableSections;
  }

  if (internalMenuSection) {
    internalMenuSection.classList.toggle('hidden', !canUseInternalMenu);
  }

  internalMenuLinks.forEach((link) => {
    const target = link.dataset.target || '';
    const isAvailable = availableSections.includes(target);
    link.classList.toggle('hidden', !canUseInternalMenu || !isAvailable);
    link.classList.toggle('active', canUseInternalMenu && isAvailable && target === activeInternalSectionId);
  });

  if (internalMenuSection) {
    const visibleLinks = internalMenuLinks.filter((link) => !link.classList.contains('hidden')).length;
    internalMenuSection.classList.toggle('menu-two-cards', visibleLinks === 2);
    internalMenuSection.classList.toggle('menu-three-cards', !isAdmin && visibleLinks === 3);
    internalMenuSection.classList.toggle('menu-four-cards', isAdmin && canUseInternalMenu);
  }

  searchSection.classList.toggle('hidden', !canUseInternalMenu || activeInternalSectionId !== 'searchSection');
  crudSection.classList.toggle('hidden', !canUseInternalMenu || activeInternalSectionId !== 'crudSection');
  adminSection.classList.toggle('hidden', !isAdmin || activeInternalSectionId !== 'adminSection');
  terminationAlertsSection?.classList.toggle('hidden', !canUseInternalMenu || activeInternalSectionId !== 'terminationAlertsSection');
  if (activeInternalSectionId === 'terminationAlertsSection') {
    resultsSection?.classList.add('hidden');
  }

  superSection.classList.add('hidden');
  normalizeVisibleText();
}

internalMenuLinks.forEach((link) => {
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    const target = link.dataset.target || '';
    if (!target) return;
    clearResultsBox();
    clearSectionFormsState();
    activeInternalSectionId = target;
    applyRoleVisibility();

    if (target === 'adminSection' && permissionsUser) {
      try {
        if (!permissionsUser.value && permissionsUser.options.length > 0) {
          permissionsUser.value = permissionsUser.options[0].value;
        }
        await renderPermissionChecklist();
      } catch (_error) {
        showMessage('No fue posible cargar los permisos del usuario seleccionado.');
      }
    }

    if (target === 'terminationAlertsSection') {
      await loadTerminationAlerts();
    }
  });
});

async function loadUsersForPermissions() {
  if (currentRole !== 'administrador') return;

  const users = await api('/users');
  const previousSelection = permissionsUser.value;
  permissionsUser.innerHTML = '';
  for (const user of users) {
    if (user.role !== 'usuario') continue;
    const opt = document.createElement('option');
    opt.value = String(user.id);
    opt.textContent = `${user.username} (${user.role})`;
    permissionsUser.appendChild(opt);
  }

  if (permissionsUser.options.length > 0) {
    const hasPrevious = Array.from(permissionsUser.options).some((option) => option.value === previousSelection);
    permissionsUser.value = hasPrevious ? previousSelection : permissionsUser.options[0].value;
  }

  await renderPermissionChecklist();
}

function getDefaultPermissionState() {
  const state = {};
  for (const item of catalog) {
    state[String(item.id)] = {
      can_view: false,
      can_create: false,
      can_update: false,
      can_delete: false,
    };
  }
  return state;
}

function buildPermissionStateFromApi(existing) {
  const state = getDefaultPermissionState();
  if (!Array.isArray(existing)) return state;

  existing.forEach((item) => {
    const key = String(item.situacion_id || '');
    if (!state[key]) return;
    state[key] = {
      can_view: Boolean(item.can_view),
      can_create: Boolean(item.can_create),
      can_update: Boolean(item.can_update),
      can_delete: Boolean(item.can_delete),
    };
  });
  return state;
}

function buildPermissionStateFromChecklist() {
  const state = getDefaultPermissionState();
  for (const item of catalog) {
    const key = String(item.id);
    state[key] = {
      can_view: Boolean(permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="view"]`)?.checked),
      can_create: Boolean(permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="create"]`)?.checked),
      can_update: Boolean(permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="update"]`)?.checked),
      can_delete: Boolean(permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="delete"]`)?.checked),
    };
  }
  return state;
}

function countActivePermissions(state) {
  return Object.values(state).reduce((total, item) => total + (
    (item.can_view ? 1 : 0) +
    (item.can_create ? 1 : 0) +
    (item.can_update ? 1 : 0) +
    (item.can_delete ? 1 : 0)
  ), 0);
}

function applyPermissionStateToChecklist(state) {
  for (const item of catalog) {
    const key = String(item.id);
    const rowState = state[key] || {
      can_view: false,
      can_create: false,
      can_update: false,
      can_delete: false,
    };
    ['view', 'create', 'update', 'delete'].forEach((action) => {
      const checkbox = permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="${action}"]`);
      if (!checkbox) return;
      checkbox.checked = Boolean(rowState[`can_${action}`]);
    });
  }
}

function getPermissionsDiff(baseState, currentState) {
  const changedSituaciones = [];
  let added = 0;
  let removed = 0;
  let changedFlags = 0;

  for (const item of catalog) {
    const key = String(item.id);
    const previous = baseState[key] || {
      can_view: false,
      can_create: false,
      can_update: false,
      can_delete: false,
    };
    const current = currentState[key] || {
      can_view: false,
      can_create: false,
      can_update: false,
      can_delete: false,
    };

    const actions = ['view', 'create', 'update', 'delete'];
    const rowChanged = actions.some((action) => previous[`can_${action}`] !== current[`can_${action}`]);
    if (rowChanged) {
      changedSituaciones.push(item.nombre);
    }

    actions.forEach((action) => {
      const wasEnabled = Boolean(previous[`can_${action}`]);
      const isEnabled = Boolean(current[`can_${action}`]);
      if (wasEnabled === isEnabled) return;
      changedFlags += 1;
      if (isEnabled) {
        added += 1;
      } else {
        removed += 1;
      }
    });
  }

  return {
    added,
    removed,
    changedFlags,
    changedSituaciones,
    activeBefore: countActivePermissions(baseState),
    activeAfter: countActivePermissions(currentState),
  };
}

function renderPermissionsDiffPreview() {
  if (!permissionsDiffPreview) return;
  const currentState = buildPermissionStateFromChecklist();
  const diff = getPermissionsDiff(basePermissionsBySituacion, currentState);

  if (permissionsSummary) {
    permissionsSummary.textContent = `Permisos activos: ${diff.activeAfter} (base: ${diff.activeBefore})`;
  }

  if (diff.changedFlags === 0) {
    permissionsDiffPreview.classList.add('hidden');
    permissionsDiffPreview.textContent = '';
    return;
  }

  const previewNames = diff.changedSituaciones.slice(0, 4).join(', ');
  const extraCount = Math.max(0, diff.changedSituaciones.length - 4);
  const extraText = extraCount > 0 ? ` +${extraCount} más` : '';
  permissionsDiffPreview.textContent = `Cambios pendientes: ${diff.changedFlags}. Activados: ${diff.added}. Desactivados: ${diff.removed}. Situaciones afectadas: ${previewNames || 'N/A'}${extraText}.`;
  permissionsDiffPreview.classList.remove('hidden');
}

function getTemplatePermissionState(templateName) {
  const state = getDefaultPermissionState();

  for (const key of Object.keys(state)) {
    if (templateName === 'view_only') {
      state[key] = { can_view: true, can_create: false, can_update: false, can_delete: false };
    } else if (templateName === 'crud_full') {
      state[key] = { can_view: true, can_create: true, can_update: true, can_delete: true };
    } else if (templateName === 'create_update_no_delete') {
      state[key] = { can_view: true, can_create: true, can_update: true, can_delete: false };
    } else if (templateName === 'clear_all') {
      state[key] = { can_view: false, can_create: false, can_update: false, can_delete: false };
    }
  }

  return state;
}

async function renderPermissionChecklist() {
  permissionsChecklist.innerHTML = '';
  for (const item of catalog) {
    const row = document.createElement('div');
    row.className = 'permissions-row';
    row.innerHTML = `
      <strong>${item.nombre}</strong>
      <label class="permission-option"><input type="checkbox" data-sit="${item.id}" data-action="view" /><span>Ver</span></label>
      <label class="permission-option"><input type="checkbox" data-sit="${item.id}" data-action="create" /><span>Crear</span></label>
      <label class="permission-option"><input type="checkbox" data-sit="${item.id}" data-action="update" /><span>Editar</span></label>
      <label class="permission-option"><input type="checkbox" data-sit="${item.id}" data-action="delete" /><span>Eliminar</span></label>
    `;
    permissionsChecklist.appendChild(row);
  }

  const selectedUser = permissionsUser.value;
  if (!selectedUser) {
    if (permissionsSummary) permissionsSummary.textContent = 'Permisos activos: 0';
    return;
  }
  const existing = await api(`/permissions/users/${selectedUser}`);
  basePermissionsBySituacion = buildPermissionStateFromApi(existing);
  applyPermissionStateToChecklist(basePermissionsBySituacion);
  renderPermissionsDiffPreview();

  if (!Array.isArray(existing) || existing.length === 0) {
    showMessage('El usuario seleccionado no tiene permisos asignados aún. Marque los permisos y guarde los cambios.');
    return;
  }
}

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLoginError('');
    try {
      const form = new FormData(e.target);
      const payload = Object.fromEntries(form.entries());
      const data = await api('/auth/login', { method: 'POST', body: JSON.stringify(payload) });
      token = data.access_token;
      currentRole = normalizeRole(data.role);
      currentUsername = String(payload.username || '');
      mustChangePassword = Boolean(data.password_change_required);
      sessionInvalidated = false;
      sessionStorage.setItem('access_token', token);
      sessionStorage.setItem('role', currentRole);
      sessionStorage.setItem('username', currentUsername);
      sessionStorage.setItem('password_change_required', mustChangePassword ? 'true' : 'false');
      sessionStorage.removeItem('logout_message');
      sessionStorage.removeItem('deleted_users_count');
      localStorage.removeItem('access_token');
      localStorage.removeItem('role');
      resetInactivityTimer();
      renderSessionInfo();
      if (mustChangePassword) {
        loginForm.reset();
        showForcePasswordSection();
        return;
      }

      await enterAuthenticatedApp('Sesión iniciada correctamente.');
    } catch (error) {
      const detail = (error?.message || '').toLowerCase();
      if (
        error?.status === 401 ||
        error?.status === 422 ||
        detail.includes('credenciales inválidas') ||
        detail.includes('credenciales invalidas') ||
        detail.includes('at least 8 characters')
      ) {
        showLoginError('Usuario o Contraseña Inválidos. Por favor intente de nuevo');
        return;
      }
      showLoginError(typeof error?.message === 'string' ? error.message : 'Error de inicio de sesión.');
    }
  });
}

const pendingLogoutMessage = sessionStorage.getItem('logout_message');
if (pendingLogoutMessage) {
  sessionStorage.removeItem('logout_message');
  showLoginError(pendingLogoutMessage);
}

if (forcePasswordForm) {
  forcePasswordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showForcePasswordError('');
    try {
      const form = new FormData(e.target);
      const currentPassword = String(form.get('current_password') || '');
      const newPassword = String(form.get('new_password') || '');
      const confirmNewPassword = String(form.get('confirm_new_password') || '');

      if (!currentPassword || !newPassword || !confirmNewPassword) {
        showForcePasswordError('Todos los campos son obligatorios.');
        return;
      }
      if (currentPassword !== currentPassword.trim()) {
        showForcePasswordError('La contraseña actual no puede iniciar ni terminar con espacios.');
        return;
      }
      if (newPassword !== newPassword.trim() || confirmNewPassword !== confirmNewPassword.trim()) {
        showForcePasswordError('La nueva contraseña no puede iniciar ni terminar con espacios.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        showForcePasswordError('La nueva contraseña y su confirmación deben coincidir.');
        return;
      }
      if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/.test(newPassword)) {
        showForcePasswordError('La nueva contraseña debe incluir mayúscula, minúscula, número y símbolo.');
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

      showForcePasswordError('');
      showForcePasswordSuccess('Contraseña actualizada correctamente. Ingresando al sistema...');
      forcePasswordForm.reset();
      mustChangePassword = false;
      sessionStorage.removeItem('password_change_required');
      window.setTimeout(async () => {
        await enterAuthenticatedApp('Contraseña actualizada correctamente. Ya puede usar el sistema.');
      }, 1200);
    } catch (error) {
      showForcePasswordSuccess('');
      showForcePasswordError(typeof error?.message === 'string' ? error.message : 'No fue posible cambiar la contraseña.');
    }
  });
}

if (searchCedulaForm) {
  searchCedulaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const cedula = (searchCedulaInput?.value || '').replace(/\D+/g, '').trim();
    if (searchCedulaInput) searchCedulaInput.value = cedula;
    if (!cedula) {
      showMessage('La cédula solo puede contener números.');
      scrollToResults();
      return;
    }
    try {
      const data = await api(`/situaciones/by-cedula/${cedula}`);
      const rows = Array.isArray(data) ? data : (data ? [data] : []);
      showTableResults(rows);
      form.reset();
    } catch (error) {
      showMessage(error.message);
    } finally {
      scrollToResults();
    }
  });
}

if (searchExcelForm) {
  searchExcelForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      if (!form.file.files[0]) {
        showMessage('Seleccione un archivo Excel');
        scrollToResults();
        return;
      }
      const fd = new FormData();
      fd.append('file', form.file.files[0]);
      const data = await api('/situaciones/search/cedulas-excel', { method: 'POST', body: fd });
      const encontrados = Array.isArray(data?.encontrados)
        ? data.encontrados
        : (Array.isArray(data) ? data : []);
      const noEncontrados = Array.isArray(data?.no_encontrados) ? data.no_encontrados : [];

      showTableResults(encontrados);
      showNotFoundCedulas(noEncontrados);
      form.reset();
    } catch (error) {
      showMessage(error.message);
      form.reset();
    } finally {
      scrollToResults();
    }
  });
}

if (advancedSearchForm) {
  advancedSearchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const params = new URLSearchParams();
    const keywordInput = form.elements?.palabra_clave;
    const keywordValue = keywordInput && typeof keywordInput.value === 'string' ? keywordInput.value.trim() : '';
    const fechaSolicitudDesde = form.elements?.fecha_solicitud_desde?.value?.trim() || '';
    const fechaSolicitudHasta = form.elements?.fecha_solicitud_hasta?.value?.trim() || '';
    const fechaTerminacionDesde = form.elements?.fecha_terminacion_desde?.value?.trim() || '';
    const fechaTerminacionHasta = form.elements?.fecha_terminacion_hasta?.value?.trim() || '';

    if ((fechaSolicitudDesde && !fechaSolicitudHasta) || (!fechaSolicitudDesde && fechaSolicitudHasta)) {
      showMessage('Para Fecha Solicitud debe indicar Desde y Hasta.');
      scrollToResults();
      return;
    }
    if (fechaSolicitudDesde && fechaSolicitudHasta && fechaSolicitudDesde > fechaSolicitudHasta) {
      showMessage('Rango inválido en Fecha Solicitud: Desde no puede ser mayor que Hasta.');
      scrollToResults();
      return;
    }
    if ((fechaTerminacionDesde && !fechaTerminacionHasta) || (!fechaTerminacionDesde && fechaTerminacionHasta)) {
      showMessage('Para Fecha Terminación debe indicar Desde y Hasta.');
      scrollToResults();
      return;
    }
    if (fechaTerminacionDesde && fechaTerminacionHasta && fechaTerminacionDesde > fechaTerminacionHasta) {
      showMessage('Rango inválido en Fecha Terminación: Desde no puede ser mayor que Hasta.');
      scrollToResults();
      return;
    }

    [
      'palabra_clave',
      'nombres',
      'primer_apellido',
      'segundo_apellido',
      'fecha_solicitud_desde',
      'fecha_solicitud_hasta',
      'fecha_terminacion_desde',
      'fecha_terminacion_hasta',
      'situacion_id',
    ].forEach((field) => {
      const element = form.elements?.[field];
      if (!element || typeof element.value !== 'string') return;

      const value = element.value.trim();
      if (value) {
        if (field === 'situacion_id') {
          const selected = catalog.find((item) => String(item.id) === value);
          if (selected) params.set('situacion', selected.nombre);
        } else if (field === 'palabra_clave') {
          params.set('keyword', value);
        } else {
          params.set(field, value);
        }
      }
    });

    try {
      const data = await api(`/situaciones?${params.toString()}`);
      const apiRows = Array.isArray(data) ? data : [];
      const filteredRows = applyClientDateRangeFilters(apiRows, {
        fechaSolicitudDesde,
        fechaSolicitudHasta,
        fechaTerminacionDesde,
        fechaTerminacionHasta,
      });
      const keywordContext = keywordValue ? `Se buscó por la palabra "${keywordValue}".` : '';
      showTableResults(filteredRows, { messageContext: keywordContext });
      form.reset();
    } catch (error) {
      showMessage(error.message);
    } finally {
      scrollToResults();
    }
  });
}

if (recordForm) {
  recordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    let createSucceeded = false;

    clearUpdateSelectionMode();

    const payload = Object.fromEntries(new FormData(e.target).entries());
    payload.cedula = String(payload.cedula || '').replace(/\D+/g, '').trim();
    normalizeOptionalDateValue(payload, 'fecha_terminacion');
    if (recordCedulaInput) recordCedulaInput.value = payload.cedula;

    const requiredError = validateCreateRequiredFields(payload);
    if (requiredError) {
      showMessage(requiredError);
      resetRecordForm();
      scrollToResults();
      return;
    }

    const confirmCreate = await confirmAction('¿Está seguro de crear este registro?');
    if (!confirmCreate) {
      resetRecordForm();
      scrollToResults();
      return;
    }

    try {
      let createPayload = { ...payload };
      let data = null;

      while (true) {
        try {
          data = await api('/situaciones', { method: 'POST', body: JSON.stringify(createPayload) });
          break;
        } catch (error) {
          if (!isCedulaPersonalDataConflict(error)) {
            throw error;
          }

          const resolvedPayload = await resolveCedulaPersonalDataConflict(error, createPayload);
          if (!resolvedPayload) {
            return;
          }
          createPayload = resolvedPayload;
        }
      }

      resetRecordForm();
      createSucceeded = true;
      showCreateResult(data);
    } catch (error) {
      showMessage(error.message);
    } finally {
      if (!createSucceeded) {
        resetRecordForm();
      }
      scrollToResults();
    }
  });
}

if (updateBtn && recordForm) {
  updateBtn.addEventListener('click', async () => {
    const currentReason = getRecordActionReason();
    setRecordActionMode('update');
    const payload = Object.fromEntries(new FormData(recordForm).entries());
    payload.cedula = String(payload.cedula || '').replace(/\D+/g, '').trim();
    normalizeOptionalDateValue(payload, 'fecha_terminacion');
    if (recordCedulaInput) recordCedulaInput.value = payload.cedula;
    if (!payload.cedula) {
      showMessage('El campo Cédula es obligatorio.');
      resetRecordForm();
      scrollToResults();
      return;
    }

    if (!isUpdateModeActive || activeUpdateCedula !== payload.cedula || !activeUpdateId) {
      try {
        const data = await api(`/situaciones/by-cedula/${payload.cedula}`);
        const rows = Array.isArray(data) ? data : (data ? [data] : []);
        if (!rows.length) {
          showMessage('Registro no encontrado');
          scrollToResults();
          return;
        }

        const current = pickRowForCedula(rows, payload);
        if (!current) {
          showTableResults(rows, {
            selectable: true,
            selectionMode: 'update',
            onRowSelect: (selectedRow) => loadRecordForUpdateSelection(selectedRow, payload.cedula, rows.length),
          });
          if (outputMessage) {
            outputMessage.textContent = 'Se encontraron múltiples registros para esta cédula. Haga clic en la fila que desea actualizar.';
          }
          scrollToResults();
          return;
        }

        loadRecordForUpdateSelection(current, payload.cedula, rows.length);
      } catch (error) {
        showMessage(error.message);
      }
      return;
    }

    const selectedFields = getSelectedUpdateFields();
    if (!selectedFields.length) {
      showMessage('Seleccione al menos un campo para modificar antes de actualizar.');
      scrollToResults();
      return;
    }

    const motivoActualizacion = currentReason || getRecordActionReason();
    if (!motivoActualizacion) {
      showMessage('Debe indicar el motivo de la actualización.');
      scrollToResults();
      return;
    }

    const changedFieldLabels = [];
    for (const fieldName of selectedFields) {
      const fieldLabel = UPDATE_FIELD_LABELS[fieldName] || fieldName;
      if (fieldName === 'motivo') {
        changedFieldLabels.push(fieldLabel);
        continue;
      }
      const fieldValue = payload[fieldName] == null ? '' : String(payload[fieldName]).trim();
      const allowEmptyValue = fieldName === 'fecha_terminacion' || fieldName === 'segundo_apellido';
      if (!fieldValue) {
        if (allowEmptyValue) {
          changedFieldLabels.push(`${fieldLabel} (vaciar)`);
          continue;
        }
        showMessage(`Debe diligenciar el campo ${fieldLabel} porque fue seleccionado para actualización.`);
        scrollToResults();
        return;
      }
      changedFieldLabels.push(fieldLabel);
    }

    try {
      const current = activeUpdateRow || await api(`/situaciones/${activeUpdateId}`);
      const requestedSegundoApellido = String(payload.segundo_apellido || '').trim();
      const updatePayload = {
        primer_apellido: String(payload.primer_apellido || '').trim() || String(current.primer_apellido || '').trim(),
        segundo_apellido: selectedFields.includes('segundo_apellido')
          ? requestedSegundoApellido
          : String(current.segundo_apellido || '').trim(),
        nombres: String(payload.nombres || '').trim() || String(current.nombres || '').trim(),
        fecha_solicitud: String(payload.fecha_solicitud || '').trim() || String(current.fecha_solicitud || '').trim(),
        fecha_terminacion: null,
        situacion_administrativa_especial: String(payload.situacion_administrativa_especial || '').trim() || String(current.situacion_administrativa_especial || '').trim(),
        observaciones: String(payload.observaciones || '').trim() || String(current.observaciones || '').trim(),
        soportes_faltantes: String(payload.soportes_faltantes || '').trim() || String(current.soportes_faltantes || '').trim(),
        seguimiento: String(payload.seguimiento || '').trim() || String(current.seguimiento || '').trim(),
        motivo: motivoActualizacion,
      };

      if (selectedFields.includes('fecha_terminacion')) {
        updatePayload.fecha_terminacion = payload.fecha_terminacion ? String(payload.fecha_terminacion).trim() : null;
      } else {
        const currentEndDate = String(current.fecha_terminacion || '').trim();
        updatePayload.fecha_terminacion = currentEndDate || null;
      }

      const futureDateError = validateFechaSolicitudNotFuture(updatePayload.fecha_solicitud);
      if (futureDateError) {
        showMessage(futureDateError);
        scrollToResults();
        return;
      }

      const updateValidationPayload = {
        cedula: payload.cedula,
        ...updatePayload,
      };
      const missingRequiredFields = getMissingRequiredFields(updateValidationPayload);
      if (missingRequiredFields.length) {
        selectUpdateFields(missingRequiredFields.map((item) => item.key));
        showMessage(
          `Faltan campos obligatorios: ${missingRequiredFields.map((item) => item.label).join(', ')}. Complételos y vuelva a presionar "Actualizar por Cédula".`
        );
        scrollToResults();
        return;
      }

      const identityFieldsSelected = selectedFields.filter((fieldName) => IDENTITY_FIELDS.includes(fieldName));
      if (activeUpdateRowsForCedula > 1 && identityFieldsSelected.length) {
        const confirmIdentityPropagation = await confirmAction(
          `Advertencia: ${identityFieldsSelected.map((fieldName) => UPDATE_FIELD_LABELS[fieldName]).join(', ')} se actualizará para los ${activeUpdateRowsForCedula} registros que tienen la misma cédula ${payload.cedula}. ¿Desea continuar con este cambio?`
        );
        if (!confirmIdentityPropagation) {
          showMessage('Actualización cancelada. No se realizaron cambios en nombres o apellidos.');
          scrollToResults();
          return;
        }
      }
      const confirmUpdate = await confirmAction(
        `Se actualizará el registro #${activeUpdateId} (cédula ${payload.cedula}) en los campos: ${changedFieldLabels.join(', ')}. ¿Está seguro de continuar?`
      );
      if (!confirmUpdate) {
        scrollToResults();
        return;
      }

      const data = await api(`/situaciones/${activeUpdateId}`, {
        method: 'PUT',
        body: JSON.stringify(updatePayload),
      });
      showUpdateResult(data);
    } catch (error) {
      showMessage(error.message);
    } finally {
      resetRecordForm();
      scrollToResults();
    }
  });
}

if (deleteBtn && recordForm) {
  deleteBtn.addEventListener('click', async () => {
    setRecordActionMode('delete');
    const cedula = String(recordForm.cedula.value || '').replace(/\D+/g, '').trim();
    if (recordCedulaInput) recordCedulaInput.value = cedula;
    if (!cedula) {
      showMessage('El campo Cédula es obligatorio.');
      resetRecordForm();
      scrollToResults();
      return;
    }

    try {
      const payload = Object.fromEntries(new FormData(recordForm).entries());
      if (activeDeleteCedula !== cedula || !activeDeleteId || !activeDeleteRow) {
        const data = await api(`/situaciones/by-cedula/${cedula}`);
        const rows = Array.isArray(data) ? data : (data ? [data] : []);
        if (!rows.length) {
          showMessage('Registro no encontrado');
          scrollToResults();
          return;
        }

        const current = pickRowForCedula(rows, payload);
        if (!current) {
          showTableResults(rows, {
            selectable: true,
            selectionMode: 'delete',
            onRowSelect: (selectedRow) => {
              loadRecordForDeleteSelection(selectedRow, cedula);
            },
          });
          if (outputMessage) {
            outputMessage.textContent = 'Se encontraron múltiples registros para esta cédula. Haga clic en la fila que desea eliminar.';
          }
          scrollToResults();
          return;
        }

        await loadRecordForDeleteSelection(current, cedula);
        return;
      }

      const motivoEliminacion = getRecordActionReason();
      if (!motivoEliminacion) {
        showMessage('Debe diligenciar el motivo y volver a oprimir "Eliminar por Cédula" para continuar.');
        scrollToResults();
        return;
      }

      const confirmDelete = await confirmAction('¿Está seguro de eliminar este registro?');
      if (!confirmDelete) {
        scrollToResults();
        return;
      }

      await api(`/situaciones/${activeDeleteId}`, {
        method: 'DELETE',
        body: JSON.stringify({ motivo: motivoEliminacion }),
      });
      const deletedRow = {
        id: Number(activeDeleteId),
        cedula: String(activeDeleteRow.cedula || cedula),
        primer_apellido: String(activeDeleteRow.primer_apellido || '').trim(),
        segundo_apellido: String(activeDeleteRow.segundo_apellido || '').trim(),
        nombres: String(activeDeleteRow.nombres || '').trim(),
        fecha_solicitud: String(activeDeleteRow.fecha_solicitud || '').trim(),
        fecha_terminacion: String(activeDeleteRow.fecha_terminacion || '').trim(),
        situacion_administrativa_especial: String(activeDeleteRow.situacion_administrativa_especial || '').trim(),
        observaciones: String(activeDeleteRow.observaciones || '').trim(),
        soportes_faltantes: String(activeDeleteRow.soportes_faltantes || '').trim(),
        seguimiento: String(activeDeleteRow.seguimiento || '').trim(),
      };
      showDeleteResult(deletedRow);
      resetRecordForm();
    } catch (error) {
      showMessage(error.message);
      scrollToResults();
    }
  });
}

if (permissionsUser) {
  permissionsUser.addEventListener('change', renderPermissionChecklist);
}

if (permissionsChecklist) {
  permissionsChecklist.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'checkbox') return;
    renderPermissionsDiffPreview();
  });
}

if (applyTemplateBtn && permissionsTemplate) {
  applyTemplateBtn.addEventListener('click', async () => {
    const templateName = String(permissionsTemplate.value || '');
    if (!templateName) {
      showMessage('Seleccione una plantilla para aplicar.');
      return;
    }
    if (!permissionsUser.value) {
      showMessage('Seleccione un usuario antes de aplicar una plantilla.');
      return;
    }

    const templateState = getTemplatePermissionState(templateName);
    applyPermissionStateToChecklist(templateState);
    renderPermissionsDiffPreview();
    showMessage('Plantilla aplicada. Revise la vista previa de cambios y luego guarde.');
  });
}

if (revertPermissionsBtn) {
  revertPermissionsBtn.addEventListener('click', () => {
    if (!permissionsUser?.value) {
      showMessage('Seleccione un usuario antes de revertir cambios.');
      return;
    }
    applyPermissionStateToChecklist(basePermissionsBySituacion);
    renderPermissionsDiffPreview();
    if (permissionsTemplate) {
      permissionsTemplate.value = '';
    }
    showMessage('Cambios revertidos al estado cargado desde la base de datos.');
  });
}

if (updateFieldSelector) {
  updateFieldSelector.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.name !== 'update_fields') return;
    updateSelectedFieldHighlights();
    syncUpdateFieldInteractivity();
  });
}

if (permissionsForm && permissionsUser && permissionsChecklist) {
  permissionsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const userId = permissionsUser.value;
    if (!userId) {
      showMessage('Seleccione usuario');
      return;
    }
    const currentState = buildPermissionStateFromChecklist();
    const diff = getPermissionsDiff(basePermissionsBySituacion, currentState);
    if (diff.changedFlags === 0) {
      showMessage('No hay cambios pendientes en permisos para guardar.');
      return;
    }

    const permissions = catalog.map((item) => ({
      situacion_id: item.id,
      can_view: Boolean(currentState[String(item.id)]?.can_view),
      can_create: Boolean(currentState[String(item.id)]?.can_create),
      can_update: Boolean(currentState[String(item.id)]?.can_update),
      can_delete: Boolean(currentState[String(item.id)]?.can_delete),
    }));

    const confirmPermissions = await confirmAction(
      `¿Está seguro de cambiar los permisos?\n\nCambios: ${diff.changedFlags}\nActivados: ${diff.added}\nDesactivados: ${diff.removed}\nPermisos activos (base -> nuevo): ${diff.activeBefore} -> ${diff.activeAfter}`
    );
    if (!confirmPermissions) {
      return;
    }

    try {
      const data = await api(`/permissions/users/${userId}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      });
      await renderPermissionChecklist();
      basePermissionsBySituacion = buildPermissionStateFromChecklist();
      renderPermissionsDiffPreview();
      const refreshed = await api(`/permissions/users/${userId}`);
      const activePermissions = Array.isArray(refreshed)
        ? refreshed.reduce((total, item) => total + (
          (item.can_view ? 1 : 0) +
          (item.can_create ? 1 : 0) +
          (item.can_update ? 1 : 0) +
          (item.can_delete ? 1 : 0)
        ), 0)
        : 0;
      if (permissionsSummary) {
        permissionsSummary.textContent = `Permisos activos: ${activePermissions}`;
      }
      const message = typeof data === 'object' && data && typeof data.message === 'string'
        ? data.message
        : 'Permisos actualizados';
      showMessage(`${message}. Permisos activos: ${activePermissions}.`);
      scrollToResults();
    } catch (error) {
      showMessage(error.message);
      scrollToResults();
    }
  });
}

const createUserForm = document.getElementById('createUserForm');
if (createUserForm) {
  createUserForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = Object.fromEntries(new FormData(e.target).entries());
      const data = await api('/users', { method: 'POST', body: JSON.stringify(payload) });
      await loadUsersForPermissions();
      showMessage(data);
    } catch (error) {
      showMessage(error.message);
    }
  });
}

const replaceForm = document.getElementById('replaceForm');
if (replaceForm) {
  replaceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const confirmDialog = await confirmAction('¿Está seguro de continuar? Esta operación reemplazará completamente los datos existentes.');
    if (!confirmDialog) return;

    try {
      const fd = new FormData();
      fd.append('confirm_replace', 'true');
      fd.append('file', e.target.file.files[0]);
      const data = await api('/situaciones/replace-from-excel', { method: 'POST', body: fd });
      showMessage(`Estado: ${data.exitoso ? 'exitoso' : 'fallido'} | Registros actualizados: ${data.registros_actualizados ?? 0}`);
    } catch (error) {
      showMessage(`Estado: fallido | Registros actualizados: 0 | Detalle: ${error.message}`);
    }
  });
}

const loadAuditBtn = document.getElementById('loadAuditBtn');
if (loadAuditBtn) {
  loadAuditBtn.addEventListener('click', async () => {
    try {
      const data = await api('/audit/logs');
      showMessage(data);
    } catch (error) {
      showMessage(error.message);
    }
  });
}

async function restoreSession() {
  const storedToken = sessionStorage.getItem('access_token') || '';
  const storedRole = sessionStorage.getItem('role') || '';
  if (!storedToken || !storedRole) {
    return;
  }

  const tokenPayload = decodeTokenPayload(storedToken);
  const tokenExp = Number(tokenPayload?.exp || 0);
  const tokenExpired = tokenExp > 0 && Date.now() >= tokenExp * 1000;
  if (tokenExpired) {
    invalidateSession('La sesión expiró. Inicie sesión nuevamente.');
    return;
  }

  token = storedToken;
  currentRole = normalizeRole(storedRole);
  currentUsername = sessionStorage.getItem('username') || decodeUsernameFromToken(token);
  mustChangePassword = sessionStorage.getItem('password_change_required') === 'true';
  sessionInvalidated = false;

  try {
    if (mustChangePassword) {
      resetInactivityTimer();
      renderSessionInfo();
      showForcePasswordSection();
      return;
    }
    await api('/permissions/me');
    resetInactivityTimer();
    renderSessionInfo();
    if (window.location.search) {
      const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
      window.history.replaceState({}, document.title, cleanUrl);
    }
    await enterAuthenticatedApp('Sesión restaurada correctamente.');
  } catch (_error) {
    sessionInvalidated = false;
    invalidateSession('La sesión expiró. Inicie sesión nuevamente.');
  }
}

// La sesión siempre requiere autenticación explícita en cada apertura de la página.
updateSelectedFieldHighlights();
syncUpdateFieldInteractivity();
setUpdateFieldSelectorVisibility(false);
syncRecordActionButtons();
restoreSession();









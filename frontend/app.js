const API_BASE = 'http://127.0.0.1:8000/api';
const FRONTEND_BUILD = '20260223-add-fecha-terminacion';

let token = '';
let currentRole = '';
let currentUsername = sessionStorage.getItem('username') || '';
let catalog = [];
let activeUpdateCedula = '';
let activeUpdateId = null;
let activeUpdateRow = null;
let isUpdateModeActive = false;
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

const loginSection = document.getElementById('loginSection');
const internalMenuSection = document.getElementById('internalMenuSection');
const internalMenuLinks = Array.from(document.querySelectorAll('.internal-menu-link'));
const searchSection = document.getElementById('searchSection');
const crudSection = document.getElementById('crudSection');
const adminSection = document.getElementById('adminSection');
const superSection = document.getElementById('superSection');
let activeInternalSectionId = 'searchSection';

const advancedSituacionSelect = document.getElementById('advancedSituacionSelect');
const recordSituacionSelect = document.getElementById('recordSituacionSelect');

const permissionsChecklist = document.getElementById('permissionsChecklist');
const permissionsUser = document.getElementById('permissionsUser');
const permissionsSummary = document.getElementById('permissionsSummary');
const loginError = document.getElementById('loginError');
const loginForm = document.getElementById('loginForm');
const loginPassword = document.getElementById('loginPassword');
const togglePassword = document.getElementById('togglePassword');
const searchCedulaForm = document.getElementById('searchCedulaForm');
const searchExcelForm = document.getElementById('searchExcelForm');
const advancedSearchForm = document.getElementById('advancedSearchForm');
const recordForm = document.getElementById('recordForm');
const updateBtn = document.getElementById('updateBtn');
const deleteBtn = document.getElementById('deleteBtn');
const updateFieldSelector = document.getElementById('updateFieldSelector');
const permissionsForm = document.getElementById('permissionsForm');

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
  situacion_administrativa_especial: 'Situación Administrativa Especial',
  observaciones: 'Observaciones',
  soportes_faltantes: 'Soportes Faltantes',
  seguimiento: 'Seguimiento',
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
  situacion_administrativa_especial: 'Situación Administrativa Especial',
  observaciones: 'Observaciones',
  soportes_faltantes: 'Soportes Faltantes',
  seguimiento: 'Seguimiento',
};

const eyeOpenIcon = `<span class="eye-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12C3.8 8.7 7.3 6 12 6C16.7 6 20.2 8.7 22 12C20.2 15.3 16.7 18 12 18C7.3 18 3.8 15.3 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/></svg></span>`;
const eyeClosedIcon = `<span class="eye-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12C3.8 8.7 7.3 6 12 6C16.7 6 20.2 8.7 22 12C20.2 15.3 16.7 18 12 18C7.3 18 3.8 15.3 2 12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="4" y1="20" x2="20" y2="4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>`;

document.body.classList.add('login-only');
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

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase();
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
    <button id="logoutBtn" class="logout-btn" type="button">Cerrar sesión</button>
  `;
}

if (sessionInfo) {
  sessionInfo.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.id !== 'logoutBtn') return;
    token = '';
    currentRole = '';
    currentUsername = '';
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('role');
    sessionStorage.removeItem('username');
    sessionStorage.removeItem('deleted_users_count');
    window.location.href = 'index.html';
  });
}

if (togglePassword && loginPassword) {
  togglePassword.innerHTML = eyeOpenIcon;
  togglePassword.addEventListener('click', () => {
    const showing = loginPassword.type === 'text';
    loginPassword.type = showing ? 'password' : 'text';
    togglePassword.setAttribute('aria-label', showing ? 'Mostrar contraseña' : 'Ocultar contraseña');
    togglePassword.setAttribute('title', showing ? 'Mostrar contraseña' : 'Ocultar contraseña');
    togglePassword.innerHTML = showing ? eyeOpenIcon : eyeClosedIcon;
  });
}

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
            return 'La cédula debe tener al menos 5 dígitos';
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
  loginError.textContent = message;
  loginError.classList.remove('hidden');
}

function showMessage(data) {
  if (!outputMessage || !outputTableWrapper || !outputTable) {
    console.log(typeof data === 'string' ? data : JSON.stringify(data, null, 2));
    return;
  }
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
  outputMessage.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
}

function clearResultsBox() {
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
  outputTableWrapper.classList.add('hidden');
  if (notFoundCedulas) {
    notFoundCedulas.classList.add('hidden');
    notFoundCedulas.innerHTML = '';
  }
  if (exportCsvBtn) exportCsvBtn.classList.add('hidden');
  if (clearQueryBtn) clearQueryBtn.classList.add('hidden');
  activeResultsSelectionMode = '';
  activeResultsSelectionHandler = null;
  searchCedulaForm?.reset();
  searchExcelForm?.reset();
  advancedSearchForm?.reset();
}

function showTableResults(data, options = {}) {
  if (!outputMessage || !outputTableWrapper || !outputTable) {
    console.table(Array.isArray(data) ? data : [data]);
    return;
  }

  const selectable = Boolean(options?.selectable);
  const onRowSelect = typeof options?.onRowSelect === 'function' ? options.onRowSelect : null;

  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  if (!rows.length) {
    showMessage('Sin resultados.');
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

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  if (selectable) {
    const selectHeader = document.createElement('th');
    selectHeader.textContent = 'Seleccionar';
    headerRow.appendChild(selectHeader);
  }
  columns.forEach((column) => {
    const th = document.createElement('th');
    th.classList.add(`col-${column}`);
    th.textContent = RESULT_COLUMN_LABELS[column] || column;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);

  const tbody = document.createElement('tbody');
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    if (selectable) {
      tr.classList.add('results-row-selectable');
      const selectorCell = document.createElement('td');
      selectorCell.classList.add('results-row-selector-cell');
      selectorCell.textContent = 'Seleccionar';
      tr.appendChild(selectorCell);
      tr.addEventListener('click', () => {
        tbody.querySelectorAll('tr').forEach((element) => element.classList.remove('results-row-selected'));
        tr.classList.add('results-row-selected');
        if (onRowSelect) {
          onRowSelect(row);
        }
      });
    }
    columns.forEach((column) => {
      const td = document.createElement('td');
      td.classList.add(`col-${column}`);
      const value = row[column];
      if (column === 'cedula' && value != null) {
        td.textContent = String(value).replace(/\D+/g, '');
      } else {
        td.textContent = value == null ? '' : String(value);
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  outputTable.innerHTML = '';
  outputTable.appendChild(thead);
  outputTable.appendChild(tbody);
  latestTableRows = rows;
  latestTableColumns = columns;
  activeResultsSelectionMode = selectable ? String(options?.selectionMode || '') : '';
  activeResultsSelectionHandler = selectable ? onRowSelect : null;
  outputMessage.textContent = `Resultados encontrados: ${rows.length}`;
  if (notFoundCedulas) {
    notFoundCedulas.classList.add('hidden');
    notFoundCedulas.innerHTML = '';
  }
  outputTableWrapper.classList.remove('hidden');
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
  isUpdateModeActive = true;
  setIdentityFieldsLockForMultiCedulaUpdate(totalRowsForCedula > 1);
  fillRecordFormFromRow(row);
  setCedulaLockForUpdate(true);
  showTableResults(row);
  if (outputMessage) {
    outputMessage.textContent = totalRowsForCedula > 1
      ? 'Registro seleccionado. Como la cédula tiene múltiples registros, Nombres y Apellidos quedan bloqueados. Seleccione otros campos y presione nuevamente "Actualizar por Cédula".'
      : 'Registro seleccionado. Seleccione los campos a modificar, ajuste los valores y presione nuevamente "Actualizar por Cédula".';
  }
  setUpdateFieldSelectorVisibility(true);
  clearUpdateSelectionMode();
  scrollToRecordFormTop();
}

async function loadRecordForDeleteSelection(row, cedula) {
  const selectedId = Number(row?.id);
  if (!Number.isInteger(selectedId) || selectedId <= 0) {
    showMessage('No se pudo seleccionar el registro porque no tiene identificador válido.');
    return;
  }

  const normalizedCedula = String(cedula || row?.cedula || '').replace(/\D+/g, '').trim();
  fillRecordFormFromRow(row);
  if (recordCedulaInput) {
    recordCedulaInput.value = normalizedCedula;
  }

  showTableResults(row);
  if (outputMessage) {
    outputMessage.textContent = `Registro #${selectedId} seleccionado para la cédula ${normalizedCedula}.`;
  }
  scrollToResults();

  const confirmDelete = await confirmAction('¿Está seguro de eliminar este registro?');
  if (!confirmDelete) {
    scrollToResults();
    return;
  }

  try {
    await api(`/situaciones/${selectedId}`, { method: 'DELETE' });
    const deletedRow = {
      id: selectedId,
      cedula: String(row.cedula || normalizedCedula),
      primer_apellido: String(row.primer_apellido || '').trim(),
      segundo_apellido: String(row.segundo_apellido || '').trim(),
      nombres: String(row.nombres || '').trim(),
      fecha_solicitud: String(row.fecha_solicitud || '').trim(),
        fecha_terminacion: String(row.fecha_terminacion || '').trim(),
      situacion_administrativa_especial: String(row.situacion_administrativa_especial || '').trim(),
      observaciones: String(row.observaciones || '').trim(),
      soportes_faltantes: String(row.soportes_faltantes || '').trim(),
      seguimiento: String(row.seguimiento || '').trim(),
    };
    showDeleteResult(deletedRow);
  } catch (error) {
    showMessage(error.message);
  } finally {
    resetRecordForm();
    scrollToResults();
  }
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

  const confirmUnify = await confirmAction(
    [
      'Esta cédula ya tiene nombres/apellidos registrados diferentes.',
      `Actual: ${existingPrimerApellido} ${existingSegundoApellido} ${existingNombres}`.trim(),
      `Ingresado: ${requestedPrimerApellido} ${requestedSegundoApellido} ${requestedNombres}`.trim(),
      '¿Autoriza unificar y guardar usando los datos ya existentes?',
    ].join('\n')
  );

  if (!confirmUnify) {
    showMessage('Operación cancelada por el usuario. No se realizó la creación.');
    return null;
  }

  return {
    ...payload,
    confirmar_unificacion_datos_personales: true,
  };
}

let confirmDialogState = null;

function ensureConfirmDialog() {
  if (confirmDialogState) return confirmDialogState;

  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay hidden';
  overlay.innerHTML = `
    <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
      <h3 id="confirmTitle">Confirmación</h3>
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

  dialog.messageEl.textContent = message;
  dialog.overlay.classList.remove('hidden');

  return new Promise((resolve) => {
    dialog.resolver = resolve;
  });
}

function scrollToResults() {
  if (!resultsSection) return;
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

function validateFechaTerminacionNotFuture(value) {
  const raw = value == null ? '' : String(value).trim();
  if (!raw) return '';
  if (!isFutureDateString(raw)) return '';
  return 'La Fecha de Terminación no puede ser posterior a la fecha actual.';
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
  const dateInputs = document.querySelectorAll(
    'input[type="date"][name="fecha_solicitud"], input[type="date"][name="fecha_terminacion"]'
  );
  dateInputs.forEach((input) => {
    input.setAttribute('max', maxDate);
  });
}

function setIdentityFieldsLockForMultiCedulaUpdate(locked) {
  isIdentityLockedForMultiCedulaUpdate = Boolean(locked);
  if (!recordForm) return;

  IDENTITY_FIELDS.forEach((fieldName) => {
    const input = recordForm.querySelector(`[name="${fieldName}"]`);
    if (!input) return;
    input.readOnly = isIdentityLockedForMultiCedulaUpdate;
  });

  if (!updateFieldSelector) {
    updateSelectedFieldHighlights();
    syncUpdateFieldInteractivity();
    return;
  }

  const selectors = updateFieldSelector.querySelectorAll('input[name="update_fields"]');
  selectors.forEach((checkbox) => {
    if (!IDENTITY_FIELDS.includes(checkbox.value)) return;
    checkbox.checked = false;
    checkbox.disabled = isIdentityLockedForMultiCedulaUpdate;
    const wrapperLabel = checkbox.closest('label');
    if (wrapperLabel) {
      wrapperLabel.classList.toggle('update-target-disabled', isIdentityLockedForMultiCedulaUpdate);
    }
  });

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
    ['situacion_administrativa_especial', 'Situación Administrativa Especial'],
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
    return 'La cédula debe tener al menos 5 dígitos.';
  }
  if (payload.cedula.length > 20) {
    return 'La cédula no puede tener más de 20 dígitos.';
  }

  const futureDateError = validateFechaSolicitudNotFuture(payload.fecha_solicitud);
  if (futureDateError) {
    return futureDateError;
  }
  const futureEndDateError = validateFechaTerminacionNotFuture(payload.fecha_terminacion);
  if (futureEndDateError) {
    return futureEndDateError;
  }
  return '';
}

function getMissingRequiredFields(payload) {
  const requiredFields = [
    ['primer_apellido', 'Primer Apellido'],
    ['nombres', 'Nombres'],
    ['fecha_solicitud', 'Fecha de Solicitud'],
    ['situacion_administrativa_especial', 'Situación Administrativa Especial'],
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
  activeUpdateCedula = '';
  activeUpdateId = null;
  activeUpdateRow = null;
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
    const input = recordForm.querySelector(`[name="${fieldName}"]`);
    if (!input) return;
    input.classList.remove('update-target-selected');
    const wrapperLabel = input.closest('label');
    if (wrapperLabel) {
      wrapperLabel.classList.remove('update-target-selected');
    }
  });

  getSelectedUpdateFields().forEach((fieldName) => {
    const input = recordForm.querySelector(`[name="${fieldName}"]`);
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
  const hasSelection = selectedFields.size > 0;

  Object.keys(UPDATE_FIELD_LABELS).forEach((fieldName) => {
    const input = recordForm.querySelector(`[name="${fieldName}"]`);
    if (!input) return;
    const shouldDisableForIdentityLock = isIdentityLockedForMultiCedulaUpdate && IDENTITY_FIELDS.includes(fieldName);
    const shouldDisable = shouldDisableForIdentityLock || (hasSelection && !selectedFields.has(fieldName));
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

async function api(path, options = {}) {
  const headers = options.headers || {};
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = normalizeErrorDetail(data.detail);
    const error = new Error(message || 'Error de solicitud');
    error.status = res.status;
    error.rawDetail = data.detail;
    throw error;
  }
  return data;
}

async function loadCatalog() {
  catalog = await api('/catalog/situaciones');

  advancedSituacionSelect.innerHTML = '<option value="">-- Todas --</option>';
  recordSituacionSelect.innerHTML = '<option value="">Seleccione</option>';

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
    superSection.classList.remove('hidden');
    return;
  }

  const availableSections = isAdmin
    ? ['searchSection', 'crudSection', 'adminSection']
    : (canUseInternalMenu ? ['searchSection', 'crudSection'] : []);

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
  }

  searchSection.classList.toggle('hidden', !canUseInternalMenu || activeInternalSectionId !== 'searchSection');
  crudSection.classList.toggle('hidden', !canUseInternalMenu || activeInternalSectionId !== 'crudSection');
  adminSection.classList.toggle('hidden', !isAdmin || activeInternalSectionId !== 'adminSection');

  superSection.classList.add('hidden');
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
  const activePermissions = Array.isArray(existing)
    ? existing.reduce((total, item) => total + (
      (item.can_view ? 1 : 0) +
      (item.can_create ? 1 : 0) +
      (item.can_update ? 1 : 0) +
      (item.can_delete ? 1 : 0)
    ), 0)
    : 0;
  if (permissionsSummary) {
    permissionsSummary.textContent = `Permisos activos: ${activePermissions}`;
  }

  if (!Array.isArray(existing) || existing.length === 0) {
    showMessage('El usuario seleccionado no tiene permisos asignados aún. Marque los permisos y guarde los cambios.');
    return;
  }

  for (const permission of existing) {
    ['view', 'create', 'update', 'delete'].forEach((action) => {
      const checkbox = permissionsChecklist.querySelector(`input[data-sit="${permission.situacion_id}"][data-action="${action}"]`);
      if (checkbox) {
        checkbox.checked = permission[`can_${action}`];
      }
    });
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
      sessionStorage.setItem('access_token', token);
      sessionStorage.setItem('role', currentRole);
      sessionStorage.setItem('username', currentUsername);
      sessionStorage.removeItem('deleted_users_count');
      localStorage.removeItem('access_token');
      localStorage.removeItem('role');

      loginSection.classList.add('hidden');
      document.body.classList.remove('login-only');
      document.body.classList.add('app-internal');
      applyRoleVisibility();
      await loadCatalog();
      await loadUsersForPermissions();
      renderSessionInfo();
      showMessage('Sesión iniciada correctamente.');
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
    ['nombres', 'primer_apellido', 'segundo_apellido', 'fecha_solicitud', 'fecha_terminacion', 'situacion_id'].forEach((field) => {
      const element = form.elements?.[field];
      if (!element || typeof element.value !== 'string') return;

      const value = element.value.trim();
      if (value) {
        if (field === 'situacion_id') {
          const selected = catalog.find((item) => String(item.id) === value);
          if (selected) params.set('situacion', selected.nombre);
        } else {
          params.set(field, value);
        }
      }
    });

    try {
      const data = await api(`/situaciones?${params.toString()}`);
      showTableResults(data);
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

      showCreateResult(data);
    } catch (error) {
      showMessage(error.message);
    } finally {
      resetRecordForm();
      scrollToResults();
    }
  });
}

if (updateBtn && recordForm) {
  updateBtn.addEventListener('click', async () => {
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
      } finally {
        scrollToResults();
      }
      return;
    }

    const selectedFields = getSelectedUpdateFields();
    if (!selectedFields.length) {
      showMessage('Seleccione al menos un campo para modificar antes de actualizar.');
      scrollToResults();
      return;
    }

    const changedFieldLabels = [];
    for (const fieldName of selectedFields) {
      if (isIdentityLockedForMultiCedulaUpdate && IDENTITY_FIELDS.includes(fieldName)) {
        showMessage('Nombres y Apellidos no se pueden modificar cuando la cédula tiene múltiples registros.');
        scrollToResults();
        return;
      }
      const fieldLabel = UPDATE_FIELD_LABELS[fieldName] || fieldName;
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
      };

      if (selectedFields.includes('fecha_terminacion')) {
        updatePayload.fecha_terminacion = payload.fecha_terminacion ? String(payload.fecha_terminacion).trim() : null;
      } else {
        const currentEndDate = String(current.fecha_terminacion || '').trim();
        updatePayload.fecha_terminacion = currentEndDate || null;
      }

      if (isIdentityLockedForMultiCedulaUpdate) {
        updatePayload.primer_apellido = String(current.primer_apellido || '').trim();
        updatePayload.segundo_apellido = String(current.segundo_apellido || '').trim();
        updatePayload.nombres = String(current.nombres || '').trim();
      }

      const futureDateError = validateFechaSolicitudNotFuture(updatePayload.fecha_solicitud);
      if (futureDateError) {
        showMessage(futureDateError);
        scrollToResults();
        return;
      }
      const futureEndDateError = validateFechaTerminacionNotFuture(updatePayload.fecha_terminacion);
      if (futureEndDateError) {
        showMessage(futureEndDateError);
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

      showTableResults(current);
      if (outputMessage) {
        outputMessage.textContent = `Registro #${current.id} encontrado para la cédula ${cedula}.`;
      }

      scrollToResults();

      const confirmDelete = await confirmAction('¿Está seguro de eliminar este registro?');
      if (!confirmDelete) {
        scrollToResults();
        return;
      }

      await api(`/situaciones/${current.id}`, { method: 'DELETE' });
      const deletedRow = {
        id: Number(current.id),
        cedula: String(current.cedula || cedula),
        primer_apellido: String(current.primer_apellido || '').trim(),
        segundo_apellido: String(current.segundo_apellido || '').trim(),
        nombres: String(current.nombres || '').trim(),
        fecha_solicitud: String(current.fecha_solicitud || '').trim(),
        fecha_terminacion: String(current.fecha_terminacion || '').trim(),
        situacion_administrativa_especial: String(current.situacion_administrativa_especial || '').trim(),
        observaciones: String(current.observaciones || '').trim(),
        soportes_faltantes: String(current.soportes_faltantes || '').trim(),
        seguimiento: String(current.seguimiento || '').trim(),
      };
      showDeleteResult(deletedRow);
    } catch (error) {
      showMessage(error.message);
    } finally {
      resetRecordForm();
      scrollToResults();
    }
  });
}

if (permissionsUser) {
  permissionsUser.addEventListener('change', renderPermissionChecklist);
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
    const permissions = catalog.map((item) => ({
      situacion_id: item.id,
      can_view: permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="view"]`).checked,
      can_create: permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="create"]`).checked,
      can_update: permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="update"]`).checked,
      can_delete: permissionsChecklist.querySelector(`input[data-sit="${item.id}"][data-action="delete"]`).checked,
    }));

    const confirmPermissions = await confirmAction('¿Está seguro de cambiar los permisos?');
    if (!confirmPermissions) {
      return;
    }

    try {
      const data = await api(`/permissions/users/${userId}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      });
      await renderPermissionChecklist();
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
  const params = new URLSearchParams(window.location.search);
  const allowRestore = params.get('from') === 'super';
  if (!allowRestore) {
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('role');
    return;
  }

  const storedToken = sessionStorage.getItem('access_token') || '';
  const storedRole = sessionStorage.getItem('role') || '';
  if (!storedToken || !storedRole) {
    return;
  }

  token = storedToken;
  currentRole = normalizeRole(storedRole);
  currentUsername = sessionStorage.getItem('username') || decodeUsernameFromToken(token);

  try {
    await loadCatalog();
    loginSection.classList.add('hidden');
    document.body.classList.remove('login-only');
    document.body.classList.add('app-internal');
    applyRoleVisibility();
    await loadUsersForPermissions();
    renderSessionInfo();
    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, document.title, cleanUrl);
    showMessage('Sesión restaurada correctamente.');
  } catch (_error) {
    token = '';
    currentRole = '';
    currentUsername = '';
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('role');
    sessionStorage.removeItem('username');
    sessionStorage.removeItem('deleted_users_count');
    loginSection.classList.remove('hidden');
    document.body.classList.remove('app-internal');
    renderSessionInfo();
    showMessage('La sesión expiró. Inicie sesión nuevamente.');
  }
}

restoreSession();
updateSelectedFieldHighlights();
syncUpdateFieldInteractivity();
setUpdateFieldSelectorVisibility(false);

const API_BASE = 'http://127.0.0.1:8000/api';
const page = document.body.dataset.page;
let token = sessionStorage.getItem('access_token') || '';
let role = sessionStorage.getItem('role') || '';
let currentUsername = sessionStorage.getItem('username') || '';
const sessionInfo = document.getElementById('sessionInfo');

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

if ((!token || !role) && isInIframe) {
  try {
    token = window.parent.sessionStorage.getItem('access_token') || '';
    role = window.parent.sessionStorage.getItem('role') || '';
    currentUsername = window.parent.sessionStorage.getItem('username') || currentUsername;
    if (token && role) {
      sessionStorage.setItem('access_token', token);
      sessionStorage.setItem('role', role);
      if (currentUsername) {
        sessionStorage.setItem('username', currentUsername);
      }
    }
  } catch (_error) {
  }
}

const navigationEntry = performance.getEntriesByType('navigation')[0];
const isReload = navigationEntry?.type === 'reload';
if (isReload && !isInIframe) {
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('role');
  window.location.href = 'index.html';
}

if (!token || role !== 'superadministrador') {
  if (isInIframe) {
    window.parent.location.href = 'index.html';
  } else {
    window.location.href = 'index.html';
  }
}

renderSessionInfo();

if (sessionInfo) {
  sessionInfo.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.id !== 'logoutBtn') return;
    token = '';
    role = '';
    currentUsername = '';
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('role');
    sessionStorage.removeItem('username');
    sessionStorage.removeItem('deleted_users_count');
    if (isInIframe) {
      window.parent.location.href = 'index.html';
    } else {
      window.location.href = 'index.html';
    }
  });
}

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

function showMessage(text) {
  if (pageMessage) {
    pageMessage.textContent = text;
  }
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
    if (messageNode) messageNode.textContent = message;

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
  if (pageMessage) {
    pageMessage.textContent = page === 'audit'
      ? `Transacciones registradas: ${rows.length}`
      : `Resultados encontrados: ${rows.length}`;
  }
}

async function api(path, options = {}) {
  const headers = options.headers || {};
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(normalizeErrorDetail(data.detail));
  }
  return data;
}

if (page === 'users') {
  const crudMenu = document.querySelector('.crud-vertical-menu');
  const crudMenuButtons = Array.from(document.querySelectorAll('.crud-menu-btn'));
  const crudPanels = Array.from(document.querySelectorAll('.crud-panel'));
  const createUserForm = document.getElementById('createUserForm');
  const loadUsersBtn = document.getElementById('loadUsersBtn');
  const loadUsersUpdateBtn = document.getElementById('loadUsersUpdateBtn');
  const changePasswordForm = document.getElementById('changePasswordForm');
  const passwordToggleButtons = Array.from(document.querySelectorAll('[data-toggle-password]'));
  const deleteUserForm = document.getElementById('deleteUserForm');
  const readUsersTableWrapper = document.getElementById('readUsersTableWrapper');
  const readUsersTable = document.getElementById('readUsersTable');
  const updateUsersTableWrapper = document.getElementById('updateUsersTableWrapper');
  const updateUsersTable = document.getElementById('updateUsersTable');
  const deleteUsersTableWrapper = document.getElementById('deleteUsersTableWrapper');
  const deleteUsersTable = document.getElementById('deleteUsersTable');
  let selectedDeleteUserId = '';
  let deletedUsersCount = Number(sessionStorage.getItem('deleted_users_count') || '0');

  const renderDeleteStatus = () => {
    if (!pageMessage) return;
    sessionStorage.setItem('deleted_users_count', String(deletedUsersCount));
    pageMessage.textContent = deletedUsersCount > 0 ? `Usuarios eliminados: ${deletedUsersCount}` : '';
  };

  const hideUsersTables = () => {
    [readUsersTableWrapper, updateUsersTableWrapper, deleteUsersTableWrapper].forEach((wrapper) => {
      if (!wrapper) return;
      wrapper.classList.add('hidden');
      const table = wrapper.querySelector('table');
      if (table) table.innerHTML = '';
    });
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
    ['Nombre de usuario', 'Rol', 'Estado'].forEach((title) => {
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
            `¿Está seguro de modificar el rol de ${user.username} a ${selectedRole}?`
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
          const confirmUpdate = await confirmAction(`¿Está seguro de modificar el estado de ${user.username}?`);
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

  const loadUsersReadOnly = async () => {
    const users = await loadUsers();
    showUsersTable(users, {
      editable: false,
      table: readUsersTable,
      wrapper: readUsersTableWrapper,
      statusText: `Usuarios consultados: ${users.length}`,
    });
  };

  const loadUsersForUpdate = async () => {
    const users = await loadUsers();
    showUsersTable(users, { editable: true, table: updateUsersTable, wrapper: updateUsersTableWrapper });
  };

  const loadUsersForDelete = async () => {
    const users = await loadUsers();
    if (!users.some((user) => String(user.id) === selectedDeleteUserId)) {
      selectedDeleteUserId = '';
    }
    showDeleteUsersTable(users);
  };

  const refreshUsersTablesSilently = async () => {
    const users = await loadUsers();
    showUsersTable(users, {
      editable: false,
      table: readUsersTable,
      wrapper: readUsersTableWrapper,
    });
    showUsersTable(users, {
      editable: true,
      table: updateUsersTable,
      wrapper: updateUsersTableWrapper,
    });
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

    if (pageMessage) {
      pageMessage.textContent = '';
    }

    if (panelId === 'crudDeletePanel') {
      try {
        await loadUsersForDelete();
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
        if (!String(payload.username || '').trim() || !String(payload.role || '').trim()) {
          showMessage('Todos los campos son obligatorios.');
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

  if (loadUsersBtn) {
    loadUsersBtn.addEventListener('click', async () => {
      setBusy(loadUsersBtn, true, 'Cargando...');
      try {
        const users = await loadUsers();
        showUsersTable(users, {
          editable: false,
          table: readUsersTable,
          wrapper: readUsersTableWrapper,
          statusText: `Usuarios consultados: ${users.length}`,
        });
      } catch (error) {
        showMessage(error.message);
      } finally {
        setBusy(loadUsersBtn, false);
      }
    });
  }

  if (loadUsersUpdateBtn) {
    loadUsersUpdateBtn.addEventListener('click', async () => {
      setBusy(loadUsersUpdateBtn, true, 'Cargando...');
      try {
        await loadUsersForUpdate();
      } catch (error) {
        showMessage(error.message);
      } finally {
        setBusy(loadUsersUpdateBtn, false);
      }
    });
  }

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

  const resetReplaceFileInput = () => {
    if (!replaceFileInput) return;
    replaceFileInput.value = '';
  };

  replaceForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const selectedFile = replaceFileInput?.files?.[0];
    if (!selectedFile) {
      showMessage('Seleccione un archivo Excel antes de ejecutar el reemplazo.');
      return;
    }

    const confirmDialog = await confirmAction('¿Está seguro de continuar? Esta operación reemplazará completamente los datos existentes.');
    if (!confirmDialog) {
      resetReplaceFileInput();
      return;
    }

    const submitBtn = replaceForm.querySelector('button[type="submit"]');
    setBusy(submitBtn, true, 'Procesando...');
    try {
      const fd = new FormData();
      fd.append('confirm_replace', 'true');
      fd.append('file', selectedFile);
      const data = await api('/situaciones/replace-from-excel', { method: 'POST', body: fd });
      showMessage(`Estado: ${data.exitoso ? 'exitoso' : 'fallido'} | Registros actualizados: ${data.registros_actualizados ?? 0}`);
    } catch (error) {
      showMessage(`Estado: fallido | Registros actualizados: 0 | Detalle: ${error.message}`);
    } finally {
      resetReplaceFileInput();
      setBusy(submitBtn, false);
    }
  });
}

if (page === 'audit') {
  const loadAuditBtn = document.getElementById('loadAuditBtn');
  loadAuditBtn.addEventListener('click', async () => {
    setBusy(loadAuditBtn, true, 'Cargando...');
    try {
      const data = await api('/audit/logs');
      showTable(Array.isArray(data) ? data : []);
    } catch (error) {
      showMessage(error.message);
    } finally {
      setBusy(loadAuditBtn, false);
    }
  });
}

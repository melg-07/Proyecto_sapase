function buildCurrentUser(u) {
  return {
    id:       u.id,
    name:     u.nombre,
    user:     u.usuario,
    rol:      u.rol,
    area:     u.area     || '',
    area_id:  u.area_id  || null,
    subarea:    u.subarea    || '',
    subarea_id: u.subarea_id || null,
    correo:   u.correo   || '',
    telefono: u.telefono || '',
    cargo:    u.cargo    || '',
    active:   !!u.activo,
  };
}

async function bootApp() {
  const [areas, areasParaPeticion, rawDemandas] = await Promise.all([
    apiGetAreas(),
    apiGetAreasParaPeticion(),
    apiGetDemandas(),
  ]);
  _areasCache = areas.map(normalizeArea);
  _peticionAreasCache = areasParaPeticion.map(normalizeArea);
  demandas    = rawDemandas.map(normalizeDemanda);

  document.getElementById('user-name').textContent      = currentUser.name.split(' ')[0];
  document.getElementById('user-avatar').textContent    = getInitials(currentUser.name);
  document.getElementById('user-rol-top').textContent   = currentUser.rol;
  populateAllSelects();
  updateStats();
  renderDashboard();
  renderAreasGrid();
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app').style.display          = 'block';

  const defaultPage = isAdminLevel(currentUser.rol)                    ? 'dashboard'
                     : currentUser.rol === 'Consulta'                  ? 'archivos'
                     : isAreaUsuario(currentUser.rol)                  ? 'archivos'
                     : isSubareaUsuario(currentUser.rol)                ? 'archivos'
                     : isJefeArea(currentUser.rol)                     ? 'archivos'
                     : 'formulario';
  await restorePendingNewDemand();
  const savedPage = sessionStorage.getItem('sapase_page');
  showPage(savedPage || defaultPage);

  refreshReportesPendientes();
}

// Login
async function doLogin() {
  const u     = document.getElementById('username').value.trim();
  const p     = document.getElementById('password').value.trim();
  const errEl = document.getElementById('login-error');
  errEl.style.display = 'none';

  try {
    const resp = await apiLogin(u, p);
    setTokenForCurrentPage(resp.token);
    currentUser = buildCurrentUser(resp.user);
    sessionStorage.removeItem('sapase_page');
    demandas = [];
    _consultaDemandas = [];
    _areasCache = [];
    _peticionAreasCache = [];
    _usersCache = [];
    filteredDemandas = [];
    selectedArea = null;
    _reportesPendientes = 0;
    await bootApp();
  } catch (err) {
    apiLogout();
    currentUser = null;
    clearTokenForCurrentPage();
    document.getElementById('app').style.display = 'none';
    document.getElementById('login-screen').style.display = 'flex';
    errEl.textContent   = err.message || 'Usuario o contraseña incorrectos.';
    errEl.style.display = 'block';
  }
}

// Restaura la sesion al recargar la pagina, si hay un token guardado y valido
async function restoreSession() {
  if (!getToken()) return;
  try {
    const u = await apiMiPerfil();
    currentUser = buildCurrentUser(u);
    await bootApp();
  } catch (err) {
    clearTokenForCurrentPage();
    currentUser = null;
  }
}

// Logout
function doLogout(force = false) {
  if (_pendingNewDemand && !force) {
    showToast('Adjunta al menos un documento a la petición actual antes de salir', 'error');
    return;
  }

  apiLogout();
  currentUser      = null;
  demandas         = [];
  _consultaDemandas = [];
  _areasCache      = [];
  _peticionAreasCache = [];
  _usersCache      = [];
  filteredDemandas = [];
  selectedArea     = null;
  _reportesPendientes = 0;
  _currentPage     = null;
  sessionStorage.removeItem('sapase_page');
  if (!_pendingNewDemand) sessionStorage.removeItem(_pendingNewDemandStorageKey);
  _pendingNewDemand = null;
  clearTokenForCurrentPage();

  document.getElementById('app').style.display          = 'none';
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('password').value             = '';
  document.getElementById('login-error').style.display  = 'none';
}

// Sidebar
function renderSidebar(activePage) {
  const isFullAdmin = currentUser && currentUser.rol === 'Administrador';
  const isAdminLvl  = currentUser && isAdminLevel(currentUser.rol);
  const isConsulta  = currentUser && currentUser.rol === 'Consulta';
  const isJefe      = currentUser && isJefeArea(currentUser.rol);
  const puedeConsultaGlobal = puedeConsultarTodasLasAreas();
  const isAreaUser  = currentUser && (isAreaUsuario(currentUser.rol) || isSubareaUsuario(currentUser.rol) || isJefe);
  let html = '';

  if (isAdminLvl) {
    html += navSection('Principal');
    html += navItem('dashboard',  'Dashboard',    activePage);
    html += navItem('formulario', 'Nueva Petición', activePage);
    html += navSection('Gestión');
    html += navItem('archivos',      'Archivos',      activePage);
    html += navItem('areas',         'Áreas',         activePage);
    html += navItem('gestion-subareas', 'Subareas',   activePage);
    html += navItem('observaciones', 'Observaciones', activePage, obsBadgeHTML());
    if (isFullAdmin) {
      html += navItem('consulta', 'Consulta', activePage);
      html += navItem('areas-subareas', 'Áreas y Subáreas', activePage);
      html += navSection('Sistema');
      html += navItem('usuarios',      'Usuarios',      activePage);
      html += navItem('configuracion', 'Configuración', activePage);
    }
  } else if (isConsulta) {
    html += navSection('Gestión');
    html += navItem('archivos', 'Archivos', activePage);
    html += navItem('observaciones', 'Observaciones', activePage, obsBadgeHTML());
  } else if (isJefe) {
    html += navSection('Gestión');
    html += navItem('archivos',      'Archivos',      activePage);
    html += navItem('observaciones', 'Observaciones', activePage, obsBadgeHTML());
    html += navItem('subareas',      'Subáreas',      activePage);
    if (isDireccionGeneralArea(currentUser.area)) {
      html += navItem('areas-subareas', 'Áreas y Subáreas', activePage);
    }
    if (puedeConsultaGlobal) html += navItem('consulta', 'Consulta', activePage);
  } else if (isAreaUser) {
    html += navSection('Gestión');
    html += navItem('archivos', 'Archivos', activePage);
    html += navItem('observaciones', 'Observaciones', activePage, obsBadgeHTML());
  } else {
    html += navSection('Gestión');
    html += navItem('formulario', 'Nueva Petición', activePage);
    html += navItem('archivos',   'Archivos',      activePage);
    html += navItem('observaciones', 'Observaciones', activePage, obsBadgeHTML());
  }

  document.getElementById('sidebar-content').innerHTML = html;
}

function navSection(label) {
  return `<div class="nav-section">${label}</div>`;
}

function navItem(page, label, active, extra) {
  const cls = page === active ? ' active' : '';
  return `<div class="nav-item${cls}" onclick="showPage('${page}')"><span class="nav-dot"></span>${label}${extra || ''}</div>`;
}

// Puntito rojo con el número de observaciones pendientes de corregir
function obsBadgeHTML() {
  if (!_reportesPendientes) return '';
  return `<span style="background:#c62828; color:#fff; font-size:10px; font-weight:700; border-radius:10px; padding:1px 6px; margin-left:6px;">${_reportesPendientes}</span>`;
}

// Navegación
function showPage(name) {
  const isFullAdmin = currentUser && currentUser.rol === 'Administrador';
  const isAdminLvl  = currentUser && isAdminLevel(currentUser.rol);
  const isConsulta  = currentUser && currentUser.rol === 'Consulta';
  const isJefe      = currentUser && isJefeArea(currentUser.rol);
  const puedeConsultaGlobal = puedeConsultarTodasLasAreas();
  const isAreaUser  = currentUser && (isAreaUsuario(currentUser.rol) || isSubareaUsuario(currentUser.rol) || isJefe);

  if (isConsulta) {
    if (!['archivos', 'observaciones'].includes(name)) name = 'archivos';
  } else if (isAdminLvl) {
    if (!isFullAdmin && ['usuarios', 'configuracion', 'consulta', 'areas-subareas'].includes(name)) name = 'dashboard';
    if (['subareas'].includes(name)) name = 'gestion-subareas';
  } else if (isJefe) {
    const paginasJefe = ['archivos', 'observaciones', 'subareas'];
    if (isDireccionGeneralArea(currentUser.area)) paginasJefe.push('areas-subareas');
    if (puedeConsultaGlobal) paginasJefe.push('consulta');
    if (!paginasJefe.includes(name)) name = 'archivos';
  } else if (isAreaUser) {
    if (!['archivos', 'observaciones'].includes(name)) name = 'archivos';
  } else if (!['formulario', 'archivos', 'observaciones'].includes(name)) {
    name = 'formulario';
  }

  if (_pendingNewDemand && name !== 'formulario') {
    showToast('Adjunta al menos un documento a la petición actual antes de salir o crear otra', 'error');
    name = 'formulario';
  }

  sessionStorage.setItem('sapase_page', name);
  _currentPage = name;

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const pg = document.getElementById('page-' + name);
  if (pg) pg.classList.add('active');

  renderSidebar(name);
  if (window.innerWidth <= 768) closeSidebar();

  if (name === 'formulario') initForm();

  const btnNuevaArea = document.getElementById('btn-nueva-area');
  if (btnNuevaArea) {
    btnNuevaArea.style.display = (name === 'areas' && isAdminLvl) ? 'inline-flex' : 'none';
  }

  // Jefe de area, usuario de area y usuario de subarea solo ven las peticiones
  // de su propia area/subarea (el backend ya las filtra)
  const filterAreaSel = document.getElementById('filter-area');
  if (filterAreaSel) {
    const showAreaFilter = currentUser && (isAdminLvl || isConsulta);
    filterAreaSel.style.display = showAreaFilter ? '' : 'none';
  }

  if (name === 'archivos')  { renderArchivos(); }
  if (name === 'consulta') { renderConsultaGlobal(); }
  if (name === 'areas')     {
    renderAreasGrid();
    if (isJefe && currentUser.area) showAreaDetail(currentUser.area);
    else hideAreaDetail();
  }
  if (name === 'dashboard') { updateStats(); renderDashboard(); }
  if (name === 'usuarios')  { renderUsuarios(); }
  if (name === 'configuracion') { renderConfiguracion(); }
  if (name === 'observaciones') { renderObservaciones(); }
  if (name === 'subareas') { renderSubareasPanel(); }
  if (name === 'areas-subareas') { renderAreasSubareasPanel(); }
  if (name === 'gestion-subareas') { renderGestionSubareas(); }
}

// Perfil
function openUserProfile() {
  if (!currentUser) return;
  const u = currentUser;
  document.getElementById('profile-avatar-big').textContent = getInitials(u.name);
  document.getElementById('profile-name').textContent       = u.name;
  document.getElementById('profile-cargo').textContent      = u.cargo || u.rol;

  const fields = [
    ['Usuario',  u.user],
    ['Rol',      u.rol],
    ['Correo',   u.correo   || '—'],
    ['Telefono', u.telefono || '—'],
    ['Cargo',    u.cargo    || '—'],
    ['Area',     u.area     || '—'],
    ['Subarea',  u.subarea  || '—'],
    ['Estado',   u.active   ? 'Activo' : 'Inactivo'],
  ];

  document.getElementById('profile-fields').innerHTML = fields.map(([label, val]) => `
    <div class="profile-row">
      <span class="profile-label">${label}</span>
      <span class="profile-value">${val}</span>
    </div>
  `).join('');

  document.getElementById('modal-profile').classList.add('open');
}
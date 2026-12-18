window.onload = function () {
  loadLogos();
  restoreSession();
};

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebar-backdrop').classList.toggle('open');
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-backdrop').classList.remove('open');
}

// Stats
function updateStats() {
  document.getElementById('stat-total').textContent      = demandas.length;
  document.getElementById('stat-pendientes').textContent = demandas.filter(d => d.estado === 'Pendiente').length;
  document.getElementById('stat-atendidas').textContent  = demandas.filter(d => d.estado === 'Atendida por el area').length;
  document.getElementById('stat-finalizadas').textContent = demandas.filter(d => d.estado === 'Finalizado').length;
  document.getElementById('stat-areas').textContent      = _areasCache.filter(a => a.activa).length;
}

// Dashboard
function renderDashboard() {
  const tbody = document.getElementById('dashboard-table');
  const list  = demandas.slice(0, 10);
  tbody.innerHTML = list.map(d => `
    <tr>
      <td><span class="folio-cell">${d.folio}</span></td>
      <td>${d.fechaHoraCaptura || d.fecha}</td>
      <td>${d.remitente}</td>
      <td><small>${formatoAreasAsignadas(d)}</small></td>
      <td>${d.asunto}</td>
      <td><span class="badge ${badgeClass(d.estado)}">${d.estado}</span></td>
    </tr>
  `).join('') || '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:20px;">Sin demandas registradas</td></tr>';
}

// Áreas
function renderAreasGrid() {
  const isJefe     = currentUser && isJefeArea(currentUser.rol);
  const isAreaUser = currentUser && (isAreaUsuario(currentUser.rol) || isJefe);

  const wrap = document.getElementById('areas-dropdown-wrap');
  if (wrap) wrap.style.display = isAreaUser ? 'none' : '';

  const btnCerrar = document.getElementById('btn-cerrar-area');
  if (btnCerrar) btnCerrar.style.display = isAreaUser ? 'none' : '';

  const title    = document.getElementById('areas-page-title');
  const subtitle = document.getElementById('areas-page-subtitle');
  if (title)    title.textContent    = isJefe ? 'Mi Area' : 'Areas';
  if (subtitle) subtitle.textContent = isJefe ? 'Resumen y peticiones de tu area' : 'Gestion por departamento';

  const sel = document.getElementById('areas-dropdown');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">— Seleccione un area —</option>';
  _areasCache.forEach(a => {
    const opt = document.createElement('option');
    opt.value = a.nombre;
    opt.textContent = `${a.nombre}${!a.activa ? ' — Inactiva' : ''}`;
    sel.appendChild(opt);
  });
  if (prev) sel.value = prev;
  if (selectedArea) _updateAreaInfoPanel(selectedArea);
}

function _updateAreaInfoPanel(areaNombre) {
  const idx = _areasCache.findIndex(a => a.nombre === areaNombre);
  if (idx < 0) return;
  const a          = _areasCache[idx];
  const lista      = demandas.filter(d => demandaPerteneceArea(d, a.nombre));
  const total      = lista.length;
  const pendientes = lista.filter(d => d.estado === 'Pendiente').length;
  const enProceso  = lista.filter(d => d.estado === 'En proceso').length;
  const atendidas  = lista.filter(d => d.estado === 'Atendida por el area').length;
  const finalizadas = lista.filter(d => d.estado === 'Finalizado').length;
  const isAdmin    = currentUser && isAdminLevel(currentUser.rol);

  document.getElementById('area-info-num').textContent  = `AREA ${String(idx + 1).padStart(2, '0')}`;
  document.getElementById('area-info-name').textContent = a.nombre;
  document.getElementById('area-info-jefe').textContent = a.jefe_area ? `Jefe de Area: ${a.jefe_area}` : 'Jefe de Area: —';
  document.getElementById('area-info-badge').innerHTML  = a.activa
    ? '<span class="badge badge-green">Activa</span>'
    : '<span class="badge badge-red">Inactiva</span>';
  document.getElementById('area-info-count').innerHTML  = `
    <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:center;">
      <div style="text-align:center;">
        <div style="font-size:18px; font-weight:700; color:var(--guinda-dark);">${total}</div>
        <div style="font-size:10px; color:var(--gray); text-transform:uppercase; letter-spacing:.5px;">Total</div>
      </div>
      <div style="width:1px; background:#ddd; align-self:stretch;"></div>
      <div style="text-align:center;">
        <div style="font-size:18px; font-weight:700; color:var(--gold);">${pendientes}</div>
        <div style="font-size:10px; color:var(--gray); text-transform:uppercase; letter-spacing:.5px;">Pendientes</div>
      </div>
      <div style="width:1px; background:#ddd; align-self:stretch;"></div>
      <div style="text-align:center;">
        <div style="font-size:18px; font-weight:700; color:#1565C0;">${enProceso}</div>
        <div style="font-size:10px; color:var(--gray); text-transform:uppercase; letter-spacing:.5px;">En Proceso</div>
      </div>
      <div style="width:1px; background:#ddd; align-self:stretch;"></div>
      <div style="text-align:center;">
        <div style="font-size:18px; font-weight:700; color:#2E7D32;">${atendidas}</div>
        <div style="font-size:10px; color:var(--gray); text-transform:uppercase; letter-spacing:.5px;">Atendidas por el area</div>
      </div>
      <div style="width:1px; background:#ddd; align-self:stretch;"></div>
      <div style="text-align:center;">
        <div style="font-size:18px; font-weight:700; color:#C62828;">${finalizadas}</div>
        <div style="font-size:10px; color:var(--gray); text-transform:uppercase; letter-spacing:.5px;">Finalizados</div>
      </div>
    </div>`;
  document.getElementById('area-info-toggle').innerHTML  = isAdmin
    ? `<button class="btn btn-outline btn-sm" onclick="openEditArea(${a.id})">Editar</button>
       <button class="btn btn-outline btn-sm area-toggle-btn" onclick="toggleAreaEstado(${a.id})">${a.activa ? 'Desactivar' : 'Activar'}</button>`
    : '';
}

function openEditArea(id) {
  const a = _areasCache.find(x => x.id === id);
  if (!a) return;
  document.getElementById('ea-id').value     = a.id;
  document.getElementById('ea-nombre').value = a.nombre;
  document.getElementById('ea-jefe').value   = a.jefe_area || '';
  document.getElementById('modal-editar-area').classList.add('open');
}

async function saveEditArea() {
  const id     = document.getElementById('ea-id').value;
  const nombre = document.getElementById('ea-nombre').value.trim().toUpperCase();
  const jefe   = document.getElementById('ea-jefe').value.trim();
  if (!nombre) { showToast('Escribe el nombre del area', 'error'); return; }
  if (_areasCache.find(a => a.nombre === nombre && String(a.id) !== String(id))) {
    showToast('Ya existe un area con ese nombre', 'error');
    return;
  }

  try {
    await apiEditarArea(id, nombre, jefe);
    const a = _areasCache.find(x => String(x.id) === String(id));
    if (a) { a.nombre = nombre; a.jefe_area = jefe; }
    renderAreasGrid();
    populateAllSelects();
    if (selectedArea && a) { selectedArea = nombre; showAreaDetail(nombre); }
    closeModal('modal-editar-area');
    showToast('Area actualizada: ' + nombre, 'success');
  } catch (err) {
    showToast(err.message || 'Error al actualizar area', 'error');
  }
}

function onAreaDropdownChange(nombre) {
  if (!nombre) {
    document.getElementById('area-info-panel').style.display = 'none';
    document.getElementById('area-detail').style.display     = 'none';
    selectedArea = null;
    return;
  }
  showAreaDetail(nombre);
}

async function toggleAreaEstado(id) {
  try {
    const res = await apiToggleArea(id);
    const a = _areasCache.find(x => x.id === id);
    if (a) a.activa = res.activa;
    renderAreasGrid();
    populateAllSelects();
    updateStats();
    showToast('Area ' + (a && a.activa ? 'activada' : 'desactivada') + (a ? ': ' + a.nombre : ''), a && a.activa ? 'success' : 'info');
  } catch (err) {
    showToast(err.message || 'Error al cambiar estado', 'error');
  }
}

function openNuevaArea() {
  document.getElementById('na-nombre').value = '';
  document.getElementById('modal-nueva-area').classList.add('open');
  document.getElementById('na-nombre').focus();
}

async function saveNuevaArea() {
  const nombre = document.getElementById('na-nombre').value.trim().toUpperCase();
  if (!nombre) { showToast('Escribe el nombre del area', 'error'); return; }
  if (_areasCache.find(a => a.nombre === nombre)) { showToast('Ya existe un area con ese nombre', 'error'); return; }

  try {
    const area = await apiCrearArea(nombre);
    _areasCache.push(normalizeArea(area));
    renderAreasGrid();
    populateAllSelects();
    updateStats();
    closeModal('modal-nueva-area');
    showToast('Area agregada: ' + nombre, 'success');
  } catch (err) {
    showToast(err.message || 'Error al crear area', 'error');
  }
}

// Detalle de área
function showAreaDetail(area) {
  selectedArea = area;
  _updateAreaInfoPanel(area);
  document.getElementById('area-info-panel').style.display = 'block';
  document.getElementById('area-detail').style.display     = 'block';
  document.getElementById('area-detail-title').textContent = area;
  filterAreaDetail();
  document.getElementById('area-detail').scrollIntoView({ behavior: 'smooth' });
}

function hideAreaDetail() {
  document.getElementById('area-detail').style.display     = 'none';
  document.getElementById('area-info-panel').style.display = 'none';
  const sel = document.getElementById('areas-dropdown');
  if (sel) sel.value = '';
  selectedArea = null;
}

// Resumen de peticiones por subarea
async function renderSubareasPanel() {
  const tbody = document.getElementById('subareas-panel-table');
  if (!tbody) return;
  if (!currentUser || !currentUser.area_id) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:20px;">Sin area asignada</td></tr>';
    return;
  }

  try {
    const subareas = await apiGetSubareas(currentUser.area_id);
    tbody.innerHTML = subareas.map(s => {
      const lista      = demandas.filter(d => Number(d.subarea_id) === Number(s.id)
        || (d.areasAsignadas || []).some(area =>
          (area.subareas || []).some(subarea => Number(subarea.id) === Number(s.id))));
      const total      = lista.length;
      const pendientes = lista.filter(d => d.estado === 'Pendiente').length;
      const enProceso  = lista.filter(d => d.estado === 'En proceso').length;
      const atendidas  = lista.filter(d => d.estado === 'Atendida por el area').length;
      const finalizados = lista.filter(d => d.estado === 'Finalizado').length;
      return `
        <tr>
          <td>${s.nombre}</td>
          <td>${total}</td>
          <td>${pendientes}</td>
          <td>${enProceso}</td>
          <td>${atendidas}</td>
          <td>${finalizados}</td>
        </tr>`;
    }).join('') || '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:20px;">Sin subareas</td></tr>';
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:20px;">Error al cargar las subareas</td></tr>';
  }
}

// Resumen global de areas y subareas para Direccion General
let _areasSubareasSelectedId = null;
let _areasSubareasSelectedSubareas = [];
let _areasSubareasLoading = false;
let _areasSubareasError = '';

async function renderAreasSubareasPanel() {
  const areasBody = document.getElementById('areas-subareas-table');
  if (!areasBody) return;

  areasBody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:20px;">Cargando...</td></tr>';

  try {
    _consultaDemandas = (await apiGetDemandasConsultaGlobal()).map(normalizeDemanda);
    const otrasAreas = _areasCache.filter(area => String(area.id) !== String(currentUser.area_id));
    if (_areasSubareasSelectedId && !otrasAreas.some(area => String(area.id) === String(_areasSubareasSelectedId))) {
      _areasSubareasSelectedId = null;
    }
    _areasSubareasSelectedSubareas = [];
    _areasSubareasLoading = !!_areasSubareasSelectedId;
    _areasSubareasError = '';
    renderAreasSubareasRows();
    if (_areasSubareasSelectedId) await loadSelectedAreaSubareas(_areasSubareasSelectedId);
  } catch (err) {
    areasBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:20px;">${_escapeFileName(err.message || 'Error al cargar las peticiones')}</td></tr>`;
  }
}

function selectAreaSubareas(areaId) {
  const area = _areasCache.find(item => String(item.id) === String(areaId));
  if (!area || String(area.id) === String(currentUser.area_id)) return;

  if (String(_areasSubareasSelectedId) === String(area.id)) {
    _areasSubareasSelectedId = null;
    _areasSubareasSelectedSubareas = [];
    _areasSubareasLoading = false;
    _areasSubareasError = '';
    renderAreasSubareasRows();
    return;
  }
  _areasSubareasSelectedId = area.id;
  _areasSubareasSelectedSubareas = [];
  _areasSubareasLoading = true;
  _areasSubareasError = '';
  renderAreasSubareasRows();
  loadSelectedAreaSubareas(area.id);
}

async function loadSelectedAreaSubareas(areaId) {
  const area = _areasCache.find(item => String(item.id) === String(areaId));
  if (!area) return;
  try {
    const subareas = await apiGetSubareasConsultaGlobal(area.id);
    if (String(_areasSubareasSelectedId) !== String(area.id)) return;
    _areasSubareasSelectedSubareas = subareas;
    _areasSubareasLoading = false;
  } catch (err) {
    if (String(_areasSubareasSelectedId) !== String(area.id)) return;
    _areasSubareasError = err.message || 'Error al cargar las subáreas';
    _areasSubareasLoading = false;
  }
  renderAreasSubareasRows();
}

function renderAreasSubareasRows() {
  const tbody = document.getElementById('areas-subareas-table');
  if (!tbody) return;
  const otrasAreas = _areasCache.filter(area => String(area.id) !== String(currentUser.area_id));
  tbody.innerHTML = otrasAreas.map(area => {
    const areaId = Number(area.id);
    const selected = String(area.id) === String(_areasSubareasSelectedId);
    const lista = _consultaDemandas.filter(d => demandaPerteneceArea(d, area.nombre));
    const pendientes = lista.filter(d => d.estado === 'Pendiente').length;
    const enProceso = lista.filter(d => d.estado === 'En proceso').length;
    const atendidas = lista.filter(d => d.estado === 'Atendida por el area').length;
    const finalizados = lista.filter(d => d.estado === 'Finalizado').length;
    const nombre = `${area.nombre}${!area.activa ? ' (Inactiva)' : ''}`;
    const areaRow = `
      <tr role="button" tabindex="0" aria-expanded="${selected}" style="cursor:pointer;${selected ? ' background:var(--cream);' : ''}"
          onclick="selectAreaSubareas(${areaId})"
          onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();selectAreaSubareas(${areaId})}">
        <td>${_escapeFileName(nombre)}</td>
        <td>${lista.length}</td>
        <td>${pendientes}</td>
        <td>${enProceso}</td>
        <td>${atendidas}</td>
        <td>${finalizados}</td>
      </tr>`;
    if (!selected) return areaRow;

    let subareasRows = '';
    if (_areasSubareasLoading) {
      subareasRows = '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:12px;">Cargando subáreas...</td></tr>';
    } else if (_areasSubareasError) {
      subareasRows = `<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:12px;">${_escapeFileName(_areasSubareasError)}</td></tr>`;
    } else if (!_areasSubareasSelectedSubareas.length) {
      subareasRows = '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:12px;">Sin subáreas</td></tr>';
    } else {
      subareasRows = _areasSubareasSelectedSubareas.map(subarea => {
        const subareaDemandas = _consultaDemandas.filter(d =>
          Number(d.subarea_id) === Number(subarea.id)
          || (d.areasAsignadas || []).some(assigned =>
            (assigned.subareas || []).some(item => Number(item.id) === Number(subarea.id)))
        );
        const subareaPendientes = subareaDemandas.filter(d => d.estado === 'Pendiente').length;
        const subareaEnProceso = subareaDemandas.filter(d => d.estado === 'En proceso').length;
        const subareaAtendidas = subareaDemandas.filter(d => d.estado === 'Atendida por el area').length;
        const subareaFinalizadas = subareaDemandas.filter(d => d.estado === 'Finalizado').length;
        return `
          <tr style="background:#faf8f5;">
            <td><span style="padding-left:20px;">↳ ${_escapeFileName(subarea.nombre)}</span></td>
            <td>${subareaDemandas.length}</td>
            <td>${subareaPendientes}</td>
            <td>${subareaEnProceso}</td>
            <td>${subareaAtendidas}</td>
            <td>${subareaFinalizadas}</td>
          </tr>`;
      }).join('');
    }
    return areaRow + subareasRows;
  }).join('') || '<tr><td colspan="6" style="text-align:center; color:var(--gray); padding:20px;">No hay otras áreas para mostrar</td></tr>';
}

// Gestion de subareas
let _gsSelectedAreaId = null;

function renderGestionSubareas() {
  const sel = document.getElementById('gs-area-dropdown');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">— Seleccione un área —</option>' +
    _areasCache.map(a => `<option value="${a.id}">${a.nombre}${!a.activa ? ' — Inactiva' : ''}</option>`).join('');
  if (prev) sel.value = prev;

  if (_gsSelectedAreaId && _areasCache.some(a => String(a.id) === String(_gsSelectedAreaId))) {
    sel.value = _gsSelectedAreaId;
    loadGestionSubareas(_gsSelectedAreaId);
  } else {
    _gsSelectedAreaId = null;
    document.getElementById('gs-subareas-wrap').style.display = 'none';
  }
}

function onGestionSubareasAreaChange(areaId) {
  _gsSelectedAreaId = areaId || null;
  if (!areaId) {
    document.getElementById('gs-subareas-wrap').style.display = 'none';
    return;
  }
  loadGestionSubareas(areaId);
}

async function loadGestionSubareas(areaId) {
  const wrap  = document.getElementById('gs-subareas-wrap');
  const tbody = document.getElementById('gs-subareas-table');
  const area  = _areasCache.find(a => String(a.id) === String(areaId));
  wrap.style.display = 'block';
  document.getElementById('gs-subareas-title').textContent = area ? `Subareas de ${area.nombre}` : 'Subareas';
  document.getElementById('gs-nueva-subarea').value = '';
  tbody.innerHTML = '<tr><td colspan="2" style="text-align:center; color:var(--gray); padding:20px;">Cargando...</td></tr>';

  try {
    const subareas = await apiGetSubareas(areaId);
    tbody._subareas = subareas;
    tbody.innerHTML = subareas.map(s => `
      <tr>
        <td>${s.nombre}</td>
        <td style="display:flex; gap:8px;">
          <button class="btn btn-outline btn-sm" onclick="openEditGestionSubarea(${s.id})">Editar</button>
          <button class="btn btn-outline btn-sm" onclick="deleteGestionSubarea(${s.id})">Eliminar</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="2" style="text-align:center; color:var(--gray); padding:20px;">Sin subareas</td></tr>';
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="2" style="text-align:center; color:var(--gray); padding:20px;">Error al cargar las subareas</td></tr>';
  }
}

async function addGestionSubarea() {
  if (!_gsSelectedAreaId) { showToast('Selecciona un area primero', 'error'); return; }
  const input  = document.getElementById('gs-nueva-subarea');
  const nombre = input.value.trim();
  if (!nombre) { showToast('Escribe el nombre de la subarea', 'error'); return; }

  try {
    await apiCrearSubarea(_gsSelectedAreaId, nombre);
    input.value = '';
    await loadGestionSubareas(_gsSelectedAreaId);
    showToast('Subarea agregada: ' + nombre, 'success');
  } catch (err) {
    showToast(err.message || 'Error al crear la subarea', 'error');
  }
}

function openEditGestionSubarea(id) {
  const tbody = document.getElementById('gs-subareas-table');
  const s = (tbody._subareas || []).find(x => x.id === id);
  if (!s) return;
  document.getElementById('es2-id').value     = s.id;
  document.getElementById('es2-nombre').value = s.nombre;
  document.getElementById('modal-editar-subarea').classList.add('open');
}

async function saveEditGestionSubarea() {
  const id     = document.getElementById('es2-id').value;
  const nombre = document.getElementById('es2-nombre').value.trim();
  if (!nombre) { showToast('Escribe el nombre de la subarea', 'error'); return; }

  try {
    await apiEditarSubarea(id, nombre);
    closeModal('modal-editar-subarea');
    await loadGestionSubareas(_gsSelectedAreaId);
    showToast('Subarea actualizada: ' + nombre, 'success');
  } catch (err) {
    showToast(err.message || 'Error al actualizar la subarea', 'error');
  }
}

async function deleteGestionSubarea(id) {
  if (!confirm('¿Eliminar esta subarea? Esta acción no se puede deshacer.')) return;
  try {
    await apiEliminarSubarea(id);
    await loadGestionSubareas(_gsSelectedAreaId);
    showToast('Subarea eliminada', 'success');
  } catch (err) {
    showToast(err.message || 'Error al eliminar la subarea', 'error');
  }
}

function filterAreaDetail() {
  const q       = (document.getElementById('area-search')?.value || '').toLowerCase();
  const fs      = document.getElementById('area-filter-status')?.value    || '';
  const fp      = document.getElementById('area-filter-prioridad')?.value || '';
  const isAdmin = currentUser && isAdminLevel(currentUser.rol);
  const list    = demandas.filter(d =>
    demandaPerteneceArea(d, selectedArea) &&
    (!q  || d.folio.toLowerCase().includes(q) ||
      String(d.ref || '').toLowerCase().includes(q) ||
      String(d.ref2 || '').toLowerCase().includes(q) ||
      d.remitente.toLowerCase().includes(q) ||
      d.asunto.toLowerCase().includes(q)) &&
    (!fs || d.estado    === fs) &&
    (!fp || d.prioridad === fp)
  );
  const tbody = document.getElementById('area-detail-table');
  tbody.innerHTML = list.map(d => `
    <tr>
      <td><span class="folio-cell">${d.folio}</span></td>
      <td>${d.fechaHoraCaptura || d.fecha}</td>
      <td>${d.remitente}</td>
      <td>${d.asunto}</td>
      <td>
        <select style="font-size:11px; padding:3px 6px; border:1px solid #ddd; border-radius:4px;"
                onfocus="this.dataset.prev=this.value"
                onchange="changeEstadoArea('${d.id}', this.value, this)">
          <option ${d.estado==='Pendiente'  ?'selected':''}>Pendiente</option>
          <option ${d.estado==='En proceso' ?'selected':''}>En proceso</option>
          <option ${d.estado==='Atendida por el area' ?'selected':''}>Atendida por el area</option>
          <option ${d.estado==='Finalizado' ?'selected':''}>Finalizado</option>
        </select>
      </td>
      <td>
        <select style="font-size:11px; padding:3px 6px; border:1px solid #ddd; border-radius:4px;"
                onfocus="this.dataset.prev=this.value"
                onchange="changePrioridadArea('${d.id}', this.value, this)">
          <option ${d.prioridad==='Alta'  ?'selected':''}>Alta</option>
          <option ${d.prioridad==='Media' ?'selected':''}>Media</option>
          <option ${d.prioridad==='Baja'  ?'selected':''}>Baja</option>
        </select>
      </td>
      <td>
        <div style="display:flex; gap:4px; flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" onclick="viewDemanda('${d.id}')">Ver</button>
          <button class="btn btn-guinda btn-sm" onclick="exportSinglePDF('${d.id}')">Imprimir</button>
          <button class="btn btn-blue btn-sm" onclick="openEditDemanda('${d.id}')">Editar</button>
          ${isAdmin ? `<button class="btn btn-red btn-sm" onclick="deleteDemanda('${d.id}')">Eliminar</button>` : ''}
        </div>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="8" style="text-align:center; color:var(--gray); padding:20px;">Sin demandas en esta area</td></tr>';
}

function exportAreaExcel() {
  const list = demandas.filter(d => demandaPerteneceArea(d, selectedArea));
  exportToExcel(list, selectedArea);
}

async function changePrioridadArea(id, prioridad, selectEl) {
  try {
    await apiEditarDemanda(id, { prioridad });
    const d = demandas.find(x => x.id === id);
    if (d) { d.prioridad = prioridad; }
    if (selectEl) selectEl.dataset.prev = prioridad;
    filterArchivos();
    showToast('Prioridad actualizada', 'success');
    await refreshOpenDemandDetail(id);
  } catch (err) {
    showToast(err.message || 'Error al cambiar prioridad', 'error');
    if (selectEl && selectEl.dataset.prev) selectEl.value = selectEl.dataset.prev;
  }
}

async function changeEstadoArea(id, estado, selectEl) {
  _pendingEstadoId  = id;
  _pendingEstadoVal = estado;
  _pendingEstadoSel = selectEl;
  _pendingEditEstadoPayload = null;
  document.getElementById('cambio-estado-titulo').textContent = `Adjunta un documento para cambiar el estado a: ${estado}`;
  _clearEstadoFile();
  document.getElementById('cambio-estado-nota').value = '';
  document.getElementById('modal-cambio-estado').classList.add('open');
}

function handleEstadoDrop(event) {
  event.preventDefault();
  document.getElementById('cambio-estado-dropzone').style.borderColor = '#ccc';
  const file = event.dataTransfer.files[0];
  if (file) _setEstadoFile(file);
}

function handleEstadoFile(file) {
  if (file) _setEstadoFile(file);
}

function _setEstadoFile(file) {
  _pendingEstadoFile = file;
  document.getElementById('cambio-estado-filename').textContent = file.name;
  document.getElementById('cambio-estado-preview').style.display = 'flex';
}

function _clearEstadoFile() {
  _pendingEstadoFile = null;
  const inp = document.getElementById('cambio-estado-file');
  if (inp) inp.value = '';
  document.getElementById('cambio-estado-preview').style.display = 'none';
}

function cancelCambioEstado() {
  const reopenEdit = !!_pendingEditEstadoPayload;
  if (_pendingEstadoSel && _pendingEstadoSel.dataset.prev !== undefined) {
    _pendingEstadoSel.value = _pendingEstadoSel.dataset.prev;
  }
  _clearEstadoFile();
  closeModal('modal-cambio-estado');
  _pendingEstadoId = _pendingEstadoVal = _pendingEstadoSel = null;
  _pendingEditEstadoPayload = null;
  if (reopenEdit) document.getElementById('modal-edit-demanda').classList.add('open');
}

async function confirmCambioEstado() {
  if (!_pendingEstadoFile) {
    showToast('Debes adjuntar un archivo para continuar', 'error');
    return;
  }
  const nota = document.getElementById('cambio-estado-nota').value.trim();
  if (!nota) {
    showToast('Debes agregar una nota para continuar', 'error');
    document.getElementById('cambio-estado-nota').focus();
    return;
  }
  let editChangesSaved = false;
  try {
    const id = _pendingEstadoId;
    if (_pendingEditEstadoPayload) {
      const editPayload = _pendingEditEstadoPayload;
      const editResult = await apiEditarDemanda(id, editPayload);
      _pendingEditEstadoPayload = null;
      const editNorm = normalizeDemanda(editResult);
      const editIdx = demandas.findIndex(x => x.id === id);
      if (editIdx >= 0) demandas[editIdx] = editNorm;
      editChangesSaved = true;
      filterArchivos();
      if (selectedArea) filterAreaDetail();
    }
    const updated = await apiCambiarEstado(id, _pendingEstadoVal, _pendingEstadoFile, nota);
    const norm    = normalizeDemanda(updated);
    const idx     = demandas.findIndex(x => x.id === id);
    if (idx >= 0) demandas[idx] = norm;
    if (_pendingEstadoSel) _pendingEstadoSel.dataset.prev = _pendingEstadoVal;
    filterArchivos();
    filterAreaDetail();
    updateStats();
    renderDashboard();
    if (selectedArea) _updateAreaInfoPanel(selectedArea);
    showToast(`Estado cambiado a: ${_pendingEstadoVal}`, 'success');
    _clearEstadoFile();
    closeModal('modal-cambio-estado');
    _pendingEstadoId = _pendingEstadoVal = _pendingEstadoSel = null;
    _pendingEditEstadoPayload = null;
    await refreshOpenDemandDetail(id);
  } catch (err) {
    const errorMessage = err.message || 'Error al cambiar estado';
    showToast(
      editChangesSaved
        ? 'Los demás cambios se guardaron, pero el estado no cambió: ' + errorMessage
        : errorMessage,
      'error'
    );
    if (_pendingEstadoSel && _pendingEstadoSel.dataset.prev !== undefined) {
      _pendingEstadoSel.value = _pendingEstadoSel.dataset.prev;
    }
  }
}

// Subir Documentos en Formulario
let _subirDocumentosStaged = [];
let _subirDocumentosDemandaId = null;
let _subirDocumentosConsultaGlobal = false;
let _savingPendingDemandDocs = false;

function addPendingUploadedDocument(file, previewUrl = null) {
  _pendingUploadedDocs.push({
    name: file.name,
    path: file.name,
    file,
    previewUrl: previewUrl || URL.createObjectURL(file),
  });
  renderUploadedDocs();
  renderPendingNewDemandState();
}

function _escapeFileName(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function _addFilesToStaged(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  files.forEach(file => _subirDocumentosStaged.push({ file, previewUrl: URL.createObjectURL(file) }));
  _renderSubirDocumentosPreview();
}

function _renderSubirDocumentosPreview() {
  const list = document.getElementById('subir-documentos-preview-list');
  if (!list) return;
  if (!_subirDocumentosStaged.length) {
    list.innerHTML = '';
    return;
  }
  list.innerHTML = _subirDocumentosStaged.map(({ file, previewUrl }, idx) => `
    <li style="display:flex; align-items:center; gap:8px; padding:8px 10px; margin-bottom:6px; background:var(--cream); border-radius:6px; font-size:12px;">
      <a href="${_escapeFileName(previewUrl)}" target="_blank" rel="noopener" style="flex:1; word-break:break-all; color:#1565c0;">${_escapeFileName(file.name)}</a>
      <button type="button" style="background:none; border:none; cursor:pointer; color:#999; font-size:16px; line-height:1;"
              onclick="_removeStagedDocumento(${idx})">&#215;</button>
    </li>
  `).join('');
}

function _removeStagedDocumento(idx) {
  URL.revokeObjectURL(_subirDocumentosStaged[idx].previewUrl);
  _subirDocumentosStaged.splice(idx, 1);
  _renderSubirDocumentosPreview();
}

function handleSubirDocumentosDrop(event) {
  event.preventDefault();
  document.getElementById('subir-documentos-dropzone').style.borderColor = '#ccc';
  _addFilesToStaged(event.dataTransfer.files);
}

function handleSubirDocumentosFile(files) {
  _addFilesToStaged(files);
  const inp = document.getElementById('subir-documentos-file');
  if (inp) inp.value = '';
}

function _clearSubirDocumentosFile() {
  _subirDocumentosStaged.forEach(item => URL.revokeObjectURL(item.previewUrl));
  _subirDocumentosStaged = [];
  const inp = document.getElementById('subir-documentos-file');
  if (inp) inp.value = '';
  _renderSubirDocumentosPreview();
}

function cancelSubirDocumentos() {
  _clearSubirDocumentosFile();
  _subirDocumentosDemandaId = null;
  _subirDocumentosConsultaGlobal = false;
  document.getElementById('subir-documentos-title').textContent = 'Subir Documentos';
  document.getElementById('subir-documentos-description').textContent = 'Adjunta los documentos que deseas incluir en esta petición.';
  document.getElementById('subir-documentos-confirm').textContent = 'Agregar Documento(s)';
  closeModal('modal-subir-documentos');
}

async function confirmSubirDocumentos() {
  if (!_subirDocumentosStaged.length) {
    showToast('Debes adjuntar al menos un archivo', 'error');
    return;
  }

  if (_pendingNewDemand
      && String(_subirDocumentosDemandaId) === String(_pendingNewDemand.id)) {
    const staged = _subirDocumentosStaged;
    _subirDocumentosStaged = [];
    staged.forEach(({ file, previewUrl }) => addPendingUploadedDocument(file, previewUrl));
    cancelSubirDocumentos();
    showToast(`${staged.length} documento(s) listo(s) para guardar en la petición`, 'success');
    return;
  }

  if (_subirDocumentosDemandaId) {
    if (!puedeAgregarAdjuntosConsultaGlobal()) {
      showToast('Solo la jefa de área de Contact Center puede agregar documentos a una petición existente', 'error');
      return;
    }
    try {
      const demandaId = _subirDocumentosDemandaId;
      const guardados = await apiGuardarAdjuntosDemandaJefe(
        demandaId,
        _subirDocumentosStaged.map(({ file }) => ({ name: file.name, file })),
        _subirDocumentosConsultaGlobal
      );
      const demanda = _consultaDemandas.find(item => String(item.id) === String(demandaId))
        || demandas.find(item => String(item.id) === String(demandaId));
      if (demanda) {
        demanda.adjuntos = [...(demanda.adjuntos || []), ...guardados];
      }
      const total = guardados.length;
      cancelSubirDocumentos();
      showToast(`${total} documento(s) agregado(s) a la petición`, 'success');
      await refreshOpenDemandDetail(demandaId);
    } catch (err) {
      showToast(err.message || 'Error al agregar documentos a la petición', 'error');
    }
    return;
  }

  const staged = _subirDocumentosStaged;
  _subirDocumentosStaged = [];
  staged.forEach(({ file, previewUrl }) => addPendingUploadedDocument(file, previewUrl));
  showToast(`${staged.length} documento(s) agregado(s)`, 'success');
  const inp = document.getElementById('subir-documentos-file');
  if (inp) inp.value = '';
  _renderSubirDocumentosPreview();
  closeModal('modal-subir-documentos');
}

async function guardarDocumentosPendientes() {
  if (!_pendingNewDemand || _savingPendingDemandDocs) return;
  if (!_pendingUploadedDocs.length) {
    showToast('Escanea o sube al menos un documento antes de guardar', 'error');
    return;
  }

  const button = document.getElementById('btn-guardar-documentos-pendientes');
  _savingPendingDemandDocs = true;
  if (button) {
    button.disabled = true;
    button.textContent = 'Guardando documentos...';
  }
  renderPendingNewDemandState();

  try {
    const expectedCount = _pendingUploadedDocs.length;
    const guardados = await apiGuardarAdjuntosDemanda(
      _pendingNewDemand.id,
      _pendingUploadedDocs.map(({ name, file }) => ({ name, file }))
    );
    if (!Array.isArray(guardados) || guardados.length !== expectedCount) {
      throw new Error('No se pudieron guardar todos los documentos; revisa los archivos e intenta de nuevo');
    }
    finishNewDemandAfterDocuments(guardados);
  } catch (err) {
    showToast(err.message || 'Error al guardar los documentos de la petición', 'error');
  } finally {
    _savingPendingDemandDocs = false;
    if (button) button.textContent = 'Guardar documentos';
    renderPendingNewDemandState();
  }
}

const SCANNER_AGENT_URL = (localStorage.getItem('sapase_scanner_agent_url') || 'http://127.0.0.1:5175').replace(/\/$/, '');
const SCAN2FORM_BRIDGE_URL = 'http://127.0.0.1:3000';

async function getScan2FormClient() {
  try {
    const { Scan2Form } = await import(`${SCAN2FORM_BRIDGE_URL}/dist/esm/scanner-client.js`);
    const scanner = new Scan2Form({ bridgeUrl: SCAN2FORM_BRIDGE_URL, requestTimeoutMs: 180000 });
    const health = await scanner.getHealth();
    return health.success
      ? { scanner, unavailableReason: '' }
      : { scanner: null, unavailableReason: health.error || 'El puente Scan2Form no está disponible.' };
  } catch (err) {
    return { scanner: null, unavailableReason: err.message || 'No se pudo conectar con Scan2Form.' };
  }
}

async function escanearConAgenteSAPASE() {
  const res = await fetch(SCANNER_AGENT_URL + '/scan', { method: 'POST' });
  if (!res.ok) {
    let errMsg = 'No se pudo completar el escaneo';
    try {
      const errData = await res.json();
      errMsg = errData.error || errMsg;
    } catch (_) {}
    throw new Error(errMsg);
  }

  const blob = await res.blob();
  if (!blob || blob.size === 0) throw new Error('El escáner no devolvió ningún documento');

  const fileName = `Escaneo-${new Date().toISOString().replace(/[:.]/g, '-')}.pdf`;
  return new File([blob], fileName, { type: blob.type || 'application/pdf' });
}

async function escanearDocumento() {
  const btn = document.getElementById('btn-escanear-documentos');
  const originalText = btn ? btn.innerHTML : null;
  if (btn) { btn.disabled = true; btn.innerHTML = 'Escaneando...'; }
  showToast('Escaneando documento, espera un momento...', 'success');

  try {
    const { scanner, unavailableReason } = await getScan2FormClient();
    let file;
    let engineMessage;
    if (scanner) {
      const result = await scanner.scan({ format: 'pdf' });
      if (!result.success || !result.file) {
        throw new Error(result.error || 'Scan2Form no devolvió ningún documento.');
      }
      file = result.file;
      engineMessage = 'Documento escaneado y agregado a la lista';
    } else {
      console.warn('[SAPASE] Scan2Form no está disponible; se usará el agente anterior:', unavailableReason);
      try {
        file = await escanearConAgenteSAPASE();
      } catch (legacyError) {
        throw new Error(`Scan2Form: ${unavailableReason}. Agente SAPASE: ${legacyError.message}`);
      }
      engineMessage = 'Documento escaneado y agregado a la lista';
    }

    addPendingUploadedDocument(file);
    showToast(engineMessage, 'success');
  } catch (err) {
    const errorMessage = err && err.message ? err.message : 'Error al escanear';
    const msg = errorMessage.includes('Failed to fetch')
      ? 'No se pudo conectar con los puentes de escaneo. Inicia iniciar-scan2form.bat o iniciar-agente.bat y verifica que el origen de SAPASE esté permitido.'
      : errorMessage;
    console.error('[SAPASE] Error al escanear el documento:', err);
    showToast(msg, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = originalText; }
  }
}
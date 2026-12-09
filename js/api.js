// URL relativa: funciona desde cualquier IP porque usa el mismo origen que la pagina
const API_BASE = '/api';

let _token = sessionStorage.getItem('sapase_token');

function setToken(t)  { _token = t; sessionStorage.setItem('sapase_token', t); }
function getToken()   { return _token; }
function clearToken() { _token = null; sessionStorage.removeItem('sapase_token'); }

function getSessionStorageKey() {
  return 'sapase_token_' + (window.location.pathname || 'default');
}

function setTokenForCurrentPage(t) {
  setToken(t);
  sessionStorage.removeItem(getSessionStorageKey());
}

function clearTokenForCurrentPage() {
  clearToken();
  sessionStorage.removeItem(getSessionStorageKey());
}

async function apiFetch(endpoint, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const requestToken = endpoint === '/auth/login' ? null : _token;
  if (requestToken) headers['Authorization'] = 'Bearer ' + requestToken;

  const res = await fetch(API_BASE + endpoint, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });

  let data;
  try {
    data = await res.json();
  } catch (_) {
    throw new Error(`Error del servidor (${res.status})`);
  }

  if (!res.ok) {
    if (res.status === 401 && requestToken && requestToken === _token) {
      clearTokenForCurrentPage();
      doLogout(true);
    }
    throw new Error(data.error || 'Error en la solicitud');
  }

  return data;
}

// Auth

async function apiLogin(usuario, password) {
  return apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ usuario, password }),
  });
}

async function apiLogout() {
  const token = getToken();
  if (!token) return;
  try {
    await fetch(API_BASE + '/auth/logout', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
    });
  } catch (_) {}
}

// Áreas

async function apiGetAreas() {
  const res = await apiFetch('/areas');
  return res.data;
}

async function apiGetAreasParaPeticion() {
  const res = await apiFetch('/areas/para-peticion');
  return res.data;
}

async function apiCrearArea(nombre, jefe_area) {
  const res = await apiFetch('/areas', {
    method: 'POST',
    body: JSON.stringify({ nombre, jefe_area }),
  });
  return res.data;
}

async function apiEditarArea(id, nombre, jefe_area) {
  const res = await apiFetch('/areas/' + id, {
    method: 'PUT',
    body: JSON.stringify({ nombre, jefe_area }),
  });
  return res.data;
}

async function apiToggleArea(id) {
  const res = await apiFetch('/areas/' + id + '/toggle', { method: 'PATCH' });
  return res;
}

// Subareas

async function apiGetSubareas(area_id) {
  const res = await apiFetch('/subareas?area_id=' + area_id);
  return res.data;
}

async function apiGetSubareasConsultaGlobal(area_id) {
  const res = await apiFetch('/subareas/consulta/global?area_id=' + area_id);
  return res.data;
}

async function apiCrearSubarea(area_id, nombre) {
  const res = await apiFetch('/subareas', {
    method: 'POST',
    body: JSON.stringify({ area_id, nombre }),
  });
  return res.data;
}

async function apiEditarSubarea(id, nombre) {
  const res = await apiFetch('/subareas/' + id, {
    method: 'PUT',
    body: JSON.stringify({ nombre }),
  });
  return res.data;
}

async function apiEliminarSubarea(id) {
  return apiFetch('/subareas/' + id, { method: 'DELETE' });
}

// Usuarios

async function apiGetUsuarios() {
  const res = await apiFetch('/usuarios');
  return res.data;
}

async function apiCrearUsuario(data) {
  const res = await apiFetch('/usuarios', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

async function apiEditarUsuario(id, data) {
  await apiFetch('/usuarios/' + id, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

async function apiEliminarUsuario(id) {
  return apiFetch('/usuarios/' + id, { method: 'DELETE' });
}

async function apiMiPerfil() {
  const res = await apiFetch('/usuarios/me');
  return res.data;
}

// Peticiones

async function apiGetDemandas(filtros = {}) {
  const params = new URLSearchParams();
  if (filtros.area)   params.set('area',   filtros.area);
  if (filtros.estado) params.set('estado', filtros.estado);
  if (filtros.q)      params.set('q',      filtros.q);
  const qs = params.toString();
  const res = await apiFetch('/demandas' + (qs ? '?' + qs : ''));
  return res.data;
}

async function apiGetDemandasConsultaGlobal() {
  const res = await apiFetch('/demandas/consulta/global');
  return res.data;
}

async function apiGetDemanda(id) {
  const res = await apiFetch('/demandas/' + id);
  return res.data;
}

async function apiGetDemandaConsultaGlobal(id) {
  const res = await apiFetch('/demandas/consulta/global/' + id);
  return res.data;
}

async function apiCrearDemanda(data, archivos) {
  const fd = new FormData();
  Object.entries(data).forEach(([key, value]) => fd.append(key, value == null ? '' : value));
  (archivos || []).forEach(item => {
    if (item && item.file instanceof File) {
      fd.append('archivo', item.file, item.name || item.file.name);
    }
  });

  const currentToken = sessionStorage.getItem(getSessionStorageKey()) || _token;
  const res = await fetch(API_BASE + '/demandas', {
    method: 'POST',
    headers: currentToken ? { 'Authorization': 'Bearer ' + currentToken } : {},
    body: fd,
  });

  let result;
  try {
    result = await res.json();
  } catch (_) {
    throw new Error(`Error del servidor (${res.status})`);
  }
  if (!res.ok) {
    if (res.status === 401) { clearTokenForCurrentPage(); doLogout(true); }
    throw new Error(result.error || 'Error en la solicitud');
  }
  return result.data;
}

async function apiGuardarAdjuntosDemanda(id, archivos) {
  return apiPostAdjuntosDemanda(id, archivos, false);
}

async function apiGuardarAdjuntosDemandaJefe(id, archivos, consultaGlobal = false) {
  return apiPostAdjuntosDemanda(id, archivos, true, consultaGlobal);
}

async function apiPostAdjuntosDemanda(id, archivos, esAdjuntoExistente, consultaGlobal = false) {
  const endpoint = consultaGlobal
    ? '/demandas/consulta/global/' + id + '/adjuntos'
    : '/demandas/' + id + '/adjuntos';
  const fd = new FormData();
  let hasFiles = false;
  (archivos || []).forEach(item => {
    if (item && item.file instanceof File) {
      fd.append('archivo', item.file, item.name || item.file.name);
      hasFiles = true;
    }
  });

  if (!hasFiles) {
    const res = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({ archivos }),
      headers: esAdjuntoExistente ? { 'X-Adjunto-Existente': 'true' } : {},
    });
    return res.data;
  }

  const currentToken = sessionStorage.getItem(getSessionStorageKey()) || _token;
  const res = await fetch(API_BASE + endpoint, {
    method: 'POST',
    headers: {
      ...(currentToken ? { 'Authorization': 'Bearer ' + currentToken } : {}),
      ...(esAdjuntoExistente ? { 'X-Adjunto-Existente': 'true' } : {}),
    },
    body: fd,
  });

  let data;
  try {
    data = await res.json();
  } catch (_) {
    throw new Error(`Error del servidor (${res.status})`);
  }
  if (!res.ok) {
    if (res.status === 401) { clearTokenForCurrentPage(); doLogout(true); }
    throw new Error(data.error || 'Error en la solicitud');
  }
  if (data.error) showToast(data.error, 'error');
  return data.data;
}

async function apiEditarDemanda(id, data) {
  const res = await apiFetch('/demandas/' + id, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return res.data;
}

async function apiEditarDemandaConsultaGlobal(id, data) {
  const res = await apiFetch('/demandas/' + id, {
    method: 'PUT',
    body: JSON.stringify(data),
    headers: { 'X-Consulta-Global': 'true' },
  });
  return res.data;
}

async function apiEliminarDemanda(id) {
  await apiFetch('/demandas/' + id, { method: 'DELETE' });
}

async function apiEliminarAdjuntoDemanda(demandaId, adjuntoId) {
  await apiFetch('/demandas/' + encodeURIComponent(demandaId) + '/adjuntos/' + encodeURIComponent(adjuntoId), {
    method: 'DELETE',
  });
}

async function apiReemplazarArchivoHistorial(demandaId, historialId, file) {
  const endpoint = '/demandas/' + encodeURIComponent(demandaId)
    + '/historial-estados/' + encodeURIComponent(historialId) + '/archivo';
  const fd = new FormData();
  fd.append('archivo', file, file.name);
  const currentToken = sessionStorage.getItem(getSessionStorageKey()) || _token;
  const res = await fetch(API_BASE + endpoint, {
    method: 'PUT',
    headers: currentToken ? { Authorization: 'Bearer ' + currentToken } : {},
    body: fd,
  });
  let data;
  try {
    data = await res.json();
  } catch (_) {
    throw new Error(`Error del servidor (${res.status})`);
  }
  if (!res.ok) {
    if (res.status === 401) { clearTokenForCurrentPage(); doLogout(true); }
    throw new Error(data.error || 'Error al reemplazar el documento');
  }
  return data;
}

async function apiRetirarArchivoHistorial(demandaId, historialId) {
  return apiFetch(
    '/demandas/' + encodeURIComponent(demandaId)
      + '/historial-estados/' + encodeURIComponent(historialId) + '/archivo',
    { method: 'DELETE' }
  );
}

async function apiTransferirDemanda(id, area_destino_id, comentario) {
  await apiFetch('/demandas/' + id + '/transferir', {
    method: 'POST',
    body: JSON.stringify({ area_destino_id, comentario }),
  });
}

async function apiAsignarDemandaAreas(id, area_ids, consultaGlobal = false) {
  const res = await apiFetch('/demandas/' + id + '/asignar-areas', {
    method: 'POST',
    body: JSON.stringify({ area_ids, consulta_global: consultaGlobal }),
  });
  return res.data;
}

async function apiGetAreasAsignables() {
  const res = await apiFetch('/demandas/areas-asignables');
  return res.data;
}

async function apiEnviarSubarea(id, subarea_ids) {
  const res = await apiFetch('/demandas/' + id + '/enviar-subarea', {
    method: 'POST',
    body: JSON.stringify({ subarea_ids }),
  });
  return res.data;
}

async function apiReportarProblema(id, nota) {
  await apiFetch('/demandas/' + id + '/reportar', {
    method: 'POST',
    body: JSON.stringify({ nota }),
  });
}

async function apiResolverReporte(reporteId, nota) {
  await apiFetch('/demandas/reportes/' + reporteId + '/resolver', {
    method: 'PUT',
    body: JSON.stringify({ nota }),
  });
}

async function apiGetReportes() {
  const res = await apiFetch('/demandas/reportes/lista');
  return res.data;
}

// Configuración / Logos

async function apiGetLogos() {
  const res  = await fetch(API_BASE + '/config/logos');
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Error al obtener los logos');
  return data.data;
}

async function apiSubirLogo(key, file) {
  const fd = new FormData();
  fd.append('logo', file);

  const res = await fetch(API_BASE + '/config/logos/' + key, {
    method:  'POST',
    headers: { 'Authorization': 'Bearer ' + getToken() },
    body:    fd,
  });
  let data;
  try {
    data = await res.json();
  } catch (_) {
    throw new Error(`Error del servidor (${res.status})`);
  }
  if (!res.ok) {
    if (res.status === 401) { clearTokenForCurrentPage(); doLogout(true); }
    throw new Error(data.error || 'Error al subir el logo');
  }
  return data.data;
}

async function apiCambiarEstado(id, estado, archivo, comentario) {
  const fd = new FormData();
  fd.append('estado', estado);
  fd.append('archivo', archivo);
  if (comentario) fd.append('comentario', comentario);

  const res = await fetch(API_BASE + '/demandas/' + id + '/cambiar-estado', {
    method:  'POST',
    headers: { 'Authorization': 'Bearer ' + getToken() },
    body:    fd,
  });
  let data;
  try {
    data = await res.json();
  } catch (_) {
    throw new Error(`Error del servidor (${res.status})`);
  }
  if (!res.ok) {
    if (res.status === 401) { clearTokenForCurrentPage(); doLogout(true); }
    throw new Error(data.error || 'Error en la solicitud');
  }
  return data.data;
}
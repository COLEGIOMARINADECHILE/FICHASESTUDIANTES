// =====================================================================
// FIRMANTES POR FUNCIÓN (director/a, UTP, inspector/a general, coordinaciones, convivencia)
// Se asigna una sola vez en Administración → «Firmas y funciones». Desde ahí se completan solos:
// las cartas de compromiso, el reforzamiento y los demás documentos con firmas.
// Si no se asignó, se busca al funcionario cuyo cargo corresponde (según los funcionarios ya ingresados).
// =====================================================================
const FIRMA_FUNCIONES = [
  { k: 'DIRECTORA', t: 'Director(a) del establecimiento', re: /direct(or|ora)\b/i, def: (typeof FIRMANTES !== 'undefined' && FIRMANTES['DIRECTORA']) || '' },
  { k: 'UTP', t: 'Jefe(a) de la Unidad Técnico-Pedagógica (UTP)', re: /\butp\b|t[eé]cnic/i, def: '' },
  { k: 'INSPECTOR', t: 'Inspector(a) general', re: /inspector/i, def: '' },
  { k: 'CONVIVENCIA', t: 'Encargado(a) de convivencia escolar', re: /convivencia/i, def: (typeof FIRMANTES !== 'undefined' && FIRMANTES['ENCARGADA DE CONVIVENCIA ESCOLAR']) || '' },
  { k: 'COORD_CICLO1', t: 'Coordinación primer ciclo (Pre-kínder a 4° básico)', re: /coordinaci[oó]n.*(primer|1)/i, def: '' },
  { k: 'COORD_CICLO2', t: 'Coordinación segundo ciclo (5° a 8° básico)', re: /coordinaci[oó]n.*(segundo|2)/i, def: '' },
  { k: 'COORD_MEDIA', t: 'Coordinación enseñanza media (1° a 4° medio)', re: /coordinaci[oó]n.*medi/i, def: '' }
];
Object.assign(app, {
  firmaPuedeEditar() { return hasAccess('acceso_total') || hasAccess('configurar_sistema') || hasAccess('gestionar_usuarios'); },
  firmaUsuarios() { return (State.users || []).filter(u => !u.eliminado && u.active !== false); },
  /** Persona asignada a una función; si no hay asignación, el funcionario cuyo cargo coincide. */
  firmaPersona(k) {
    const a = ((State.variables || {}).funcionesFirma || {})[k] || {};
    if (a.userId) { const u = this.firmaUsuarios().find(x => sameId(x.id, a.userId)); if (u) return { nombre: u.name, email: u.email || '', origen: 'asignado' }; }
    if (a.nombre) return { nombre: a.nombre, email: a.email || '', origen: 'asignado' };
    const f = FIRMA_FUNCIONES.find(x => x.k === k); if (!f) return { nombre: '', email: '', origen: '' };
    const u = this.firmaUsuarios().find(x => f.re.test(`${x.customRole || ''} ${x.role || ''}`));
    if (u) return { nombre: u.name, email: u.email || '', origen: 'detectado' };
    return { nombre: f.def || '', email: '', origen: f.def ? 'predeterminado' : '' };
  },
  firmaNombre(k) { return String(this.firmaPersona(k).nombre || '').toUpperCase(); },
  /** Ciclo del curso: primer ciclo (hasta 4° básico), segundo ciclo (5° a 8°) o enseñanza media. */
  firmaCiclo(curso) {
    const c = String(curso || '').toLowerCase();
    if (/medio/.test(c)) return 'MEDIA';
    if (/k[ií]nder|pre|transici|nt\d/.test(c) && !/b[aá]sico/.test(c)) return 'CICLO1';
    const n = parseInt((c.match(/(\d+)/) || [])[1], 10);
    return n >= 5 ? 'CICLO2' : 'CICLO1';
  },
  // ---------------- Administración → Firmas y funciones ----------------
  admin_firmas() {
    const edit = this.firmaPuedeEditar(), us = this.firmaUsuarios().slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'es'));
    const filas = FIRMA_FUNCIONES.map(f => { const a = ((State.variables || {}).funcionesFirma || {})[f.k] || {}, p = this.firmaPersona(f.k);
      return `<tr><td><strong>${esc(f.t)}</strong></td>
        <td><select class="input" id="ff-u-${f.k}" ${edit ? '' : 'disabled'}><option value="">Elegir funcionario(a)…</option>${us.map(u => `<option value="${esc(String(u.id))}" ${sameId(u.id, a.userId) ? 'selected' : ''}>${esc(u.name)}${u.customRole ? ' · ' + esc(u.customRole) : ''}</option>`).join('')}</select></td>
        <td><input class="input" id="ff-n-${f.k}" value="${esc(a.nombre || '')}" placeholder="O escriba el nombre" ${edit ? '' : 'disabled'}></td>
        <td class="small">${p.nombre ? `<strong>${esc(p.nombre)}</strong><span class="cell-sub">${esc(p.email || 'sin correo')} · ${p.origen === 'asignado' ? 'asignado' : p.origen === 'detectado' ? 'detectado por su cargo' : 'predeterminado'}</span>` : '<span class="muted">Sin asignar</span>'}</td></tr>`; }).join('');
    return `<section class="panel"><div class="panel__head"><h2>${ico('signature')}Firmas y funciones</h2></div>
      <p class="muted">Asigne una sola vez quién ocupa cada función. Con eso se completan solos los nombres de las <strong>firmas</strong> en las cartas de compromiso, el reforzamiento y los documentos que se descargan: la persona solo firma, no hay que volver a escribir su nombre. Si deja una función vacía, se usa al funcionario cuyo cargo coincide.</p>
      <p class="note">${ico('info')}<span>Los funcionarios y sus correos son los que ya están ingresados en «Funcionarios». El profesor jefe de cada curso se asigna en «Profesores jefes y PIE».</span></p>
      <div class="table-wrap"><table class="table table--dense"><thead><tr><th>Función</th><th>Funcionario(a)</th><th>O nombre escrito</th><th>Se usará</th></tr></thead><tbody>${filas}</tbody></table></div>
      ${edit ? `<div class="row-actions"><button type="button" class="btn btn--primary" onclick="app.firmaGuardar()">${ico('save')}Guardar firmantes</button></div>` : '<p class="muted small">Solo la administración puede cambiar las asignaciones.</p>'}</section>`;
  },
  async firmaGuardar() {
    const map = {}; FIRMA_FUNCIONES.forEach(f => { const u = (el('ff-u-' + f.k) || {}).value || '', n = ((el('ff-n-' + f.k) || {}).value || '').trim(); if (u || n) map[f.k] = { userId: u, nombre: n }; });
    try { await DB.saveVars({ funcionesFirma: map }); toast('Firmantes guardados'); this.render(); } catch (e) { toast(e.message, 'error'); }
  }
});
(() => {
  // Los documentos con firmas usan a las personas asignadas
  const cd0 = app.cfDatos;
  if (cd0) app.cfDatos = function () {
    const D = cd0.apply(this, arguments), ciclo = this.firmaCiclo(D.CURSO), cord = this.firmaPersona('COORD_' + ciclo);
    const etiqueta = { CICLO1: 'Coordinación primer ciclo', CICLO2: 'Coordinación segundo ciclo', MEDIA: 'Coordinación enseñanza media' }[ciclo];
    Object.assign(D, { FIRMA_ESTUDIANTE: D.ESTUDIANTE, FIRMA_APODERADO: D.APODERADO, FIRMA_UTP: this.firmaNombre('UTP'), FIRMA_INSPECTOR: this.firmaNombre('INSPECTOR'), FIRMA_DIRECCION: this.firmaNombre('DIRECTORA'), FIRMA_CONVIVENCIA: this.firmaNombre('CONVIVENCIA'),
      FIRMA_COORDINACION: String(cord.nombre || '').toUpperCase(), PROFESIONAL_GESTIONA: etiqueta + (cord.nombre ? ' · ' + String(cord.nombre).toUpperCase() : '') });
    return D;
  };
  // Pestaña «Firmas» en Administración
  const r0 = app.renderAdmin;
  app.renderAdmin = function () {
    r0.apply(this, arguments);
    const tabs = el('admin-tabs'); if (!tabs) return;
    tabs.insertAdjacentHTML('beforeend', `<button type="button" role="tab" class="tab" aria-selected="${State.adminTab === 'firmas'}" onclick="app.setAdminTab('firmas')">${ico('signature')}Firmas y funciones</button>`);
    icons();
  };
})();

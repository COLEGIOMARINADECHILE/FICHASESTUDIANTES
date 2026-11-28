// =====================================================================
// CORREOS DE ENTREVISTAS: textos, vista previa y edición
// - En Administración → «Correos» se ve cómo queda cada correo (apoderado y docente) y se puede corregir su texto.
// - Quien envía un correo puede verlo y corregirlo antes de enviarlo.
// Los textos usan marcadores entre llaves, por ejemplo {ESTUDIANTE}, que se completan con los datos reales.
// =====================================================================
const CORREO_DEF = {
  apoderadoNoAsistio: {
    t: 'Al apoderado: entrevista no realizada', para: 'apoderado',
    d: 'Se envía cuando se registra que el apoderado no asistió a la entrevista.',
    texto: `**Registro de entrevista no realizada**

Estimado(a) {APODERADO}:

Le informamos que la entrevista agendada para el {FECHA} a las {HORA} horas, en relación con {ESTUDIANTE}, no se realizó por la inasistencia del apoderado(a){MOTIVO}. Esta situación queda registrada en la ficha del estudiante.

{REAGENDA}

Su participación es fundamental para acompañar el proceso de {ESTUDIANTE}. Quedamos atentos a su respuesta.

Atentamente,
**{FUNCIONARIO}**
Colegio Marina de Chile`
  },
  apoderadoReagenda: {
    t: 'Al apoderado: bloque cuando se reagenda', para: 'apoderado',
    d: 'Se inserta en el correo anterior en {REAGENDA} cuando hay nueva fecha y hora.',
    texto: `**Nueva fecha y hora**

La entrevista ha sido reagendada para el {NUEVA_FECHA} a las {NUEVA_HORA} horas. Le solicitamos confirmar su asistencia respondiendo este correo o comunicándose con el colegio.`
  },
  apoderadoSinReagenda: {
    t: 'Al apoderado: bloque cuando no se reagenda', para: 'apoderado',
    d: 'Se inserta en {REAGENDA} cuando todavía no hay nueva fecha.',
    texto: 'Le solicitamos comunicarse con el colegio para reagendar la entrevista a la brevedad.'
  },
  docenteVispera: {
    t: 'Al docente: aviso del día anterior (17:00)', para: 'docente',
    d: 'Para quien tiene una entrevista a las 8:00 de la mañana siguiente, para que pueda organizarse.',
    texto: `**Entrevista mañana a primera hora**

Estimado(a) {FUNCIONARIO}:

Mañana, {FECHA}, tiene una entrevista a las {HORA} horas con el apoderado(a) de {ESTUDIANTE} ({CURSO}). Le avisamos hoy para que pueda organizarse.

Atentamente,
Trayectoria Escolar · Colegio Marina de Chile`
  },
  docenteDia: {
    t: 'Al docente: recordatorio del mismo día (8:00)', para: 'docente',
    d: 'Recordatorio a las 8:00 de la mañana del día de la entrevista.',
    texto: `**Recordatorio de entrevista**

Buenos días, {FUNCIONARIO}:

Le recordamos que hoy, {FECHA}, tiene una entrevista agendada a las {HORA} horas con el apoderado(a) de {ESTUDIANTE} ({CURSO}).

Que tenga una excelente jornada.

Atentamente,
Trayectoria Escolar · Colegio Marina de Chile`
  }
};
const CORREO_MUESTRA = { APODERADO: 'María Soto', ESTUDIANTE: 'Juan Pérez González', CURSO: '6° Básico A', FECHA: '15/12/2026', HORA: '08:00', MOTIVO: ', según el motivo informado: problemas de salud', REAGENDA: '', FUNCIONARIO: 'Nombre del funcionario', NUEVA_FECHA: '22/12/2026', NUEVA_HORA: '09:30' };

Object.assign(app, {
  correoPuedeEditar() { return hasAccess('acceso_total') || hasAccess('configurar_sistema'); },
  correoTexto(clave) { const o = (State.variables && State.variables.correoPlantillas) || {}; return o[clave] != null && o[clave] !== '' ? o[clave] : CORREO_DEF[clave].texto; },
  correoRellenar(texto, datos) { return String(texto || '').replace(/\{([A-Z_]+)\}/g, (m, k) => (datos[k] != null ? datos[k] : m)); },
  /** Datos de muestra para la vista previa (el bloque {REAGENDA} usa el texto correspondiente). */
  correoMuestra(clave) {
    const d = { ...CORREO_MUESTRA };
    d.REAGENDA = this.correoRellenar(this.correoTexto('apoderadoReagenda'), d);
    return this.correoRellenar(this.correoTexto(clave), d);
  },
  /** Aspecto del correo tal como lo recibe la persona: insignia, encabezado azul, texto y pie. */
  correoPreviewHtml(texto) {
    const NAVY = '#172f57', GOLD = '#e3b341', INK = '#1d2a44';
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, `<strong style="background:#fff3cf;color:${INK};padding:1px 6px;border-radius:4px">$1</strong>`);
    const bloques = String(texto || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => {
      const lineas = b.split('\n').filter(l => l.trim() !== ''); if (!lineas.length) return '';
      const titulo = lineas[0].match(/^\*\*(.+)\*\*$/), resto = titulo ? lineas.slice(1) : lineas;
      return `<div style="margin:0 0 14px">${titulo ? `<h3 style="margin:0 0 8px;font-size:16px;color:${NAVY}">${esc(titulo[1])}</h3>` : ''}${resto.map(l => `<p style="margin:0 0 8px;font-size:14px;line-height:1.55;color:${INK}">${inline(l)}</p>`).join('')}</div>`;
    }).join('');
    return `<div class="correo-prev" style="max-width:560px;margin:0 auto;background:#e9edf3;padding:14px;border-radius:12px;font-family:Arial,Helvetica,sans-serif">
      <div style="background:#fff;border-radius:14px;overflow:hidden">
        <div style="background:${NAVY};padding:18px 22px;display:flex;align-items:center;gap:14px"><img src="img/logo-colegio.png" alt="Insignia del colegio" width="60" height="60" style="width:60px;height:60px;border-radius:30px;background:#fff;border:3px solid ${GOLD};object-fit:contain"><div><div style="color:#fff;font-size:18px;font-weight:bold">Trayectoria Escolar</div><div style="color:#cdd6e6;font-size:13px">Colegio Marina de Chile</div></div></div>
        <div style="padding:20px 24px">${bloques}</div>
        <div style="background:#f6f3ec;padding:12px 24px;font-size:11px;color:#5b6478">Este mensaje fue enviado por el colegio. Si tiene dudas, responda este correo.</div>
      </div></div>`;
  },
  /** Administración → Correos: ver cómo queda cada correo y corregir su texto. */
  admin_correos() {
    const edit = this.correoPuedeEditar();
    return `<section class="panel"><div class="panel__head"><h2>${ico('mail')}Correos de entrevistas</h2></div>
      <p class="muted">Así se ven los correos que envía la plataforma, con la insignia del colegio. ${edit ? 'Si algo está mal escrito, pinche «Corregir el texto»: el cambio vale para todos los correos que se envíen desde ahora.' : 'Solo la administración puede cambiar los textos; si ve algo que corregir, avísele.'} Quien envía un correo también puede verlo y corregirlo antes de enviarlo.</p>
      <p class="note">${ico('info')}<span>Marcadores como <code>{ESTUDIANTE}</code>, <code>{FECHA}</code> o <code>{HORA}</code> se reemplazan por los datos reales. Los recordatorios al docente se envían automáticamente cuando esté activado el disparador programado.</span></p></section>
      ${Object.keys(CORREO_DEF).map(k => { const c = CORREO_DEF[k], propio = !!((State.variables.correoPlantillas || {})[k]);
        return `<section class="panel"><div class="panel__head"><h2>${ico(c.para === 'docente' ? 'user-round' : 'users')}${esc(c.t)}</h2>${propio ? chip('Texto corregido', 'warn', 'pencil') : chip('Texto original', 'neutral')}</div>
          <p class="muted small">${esc(c.d)}</p>
          <div class="correo-prev-wrap">${this.correoPreviewHtml(this.correoMuestra(k))}</div>
          ${edit ? `<div class="row-actions"><button type="button" class="btn btn--primary btn--sm" onclick="app.correoEditar(${jsq(k)})">${ico('pencil')}Corregir el texto</button>${propio ? `<button type="button" class="btn btn--sm" onclick="app.correoRestaurar(${jsq(k)})">${ico('rotate-ccw')}Volver al original</button>` : ''}</div>` : ''}</section>`; }).join('')}`;
  },
  correoEditar(clave) {
    const c = CORREO_DEF[clave];
    ui.modal({ title: c.t, icon: 'pencil', tone: 'warn', size: 'xl', okText: 'Guardar el texto',
      body: `<div class="stack"><div class="grid-2"><div>${fieldHtml('Texto del correo', `<textarea id="cp-txt" class="input" rows="16" oninput="app.correoVistaEditando(${jsq(clave)})">${esc(this.correoTexto(clave))}</textarea>`)}<p class="muted small">Use <code>**texto**</code> para destacar. Una línea en blanco separa los párrafos. Marcadores: ${(c.texto.match(/\{[A-Z_]+\}/g) || []).filter((x, i, a) => a.indexOf(x) === i).map(x => `<code>${x}</code>`).join(' ')}</p></div>
        <div><span class="cell__label">Así se verá</span><div id="cp-prev"></div></div></div></div>`,
      onOk: async () => {
        const txt = el('cp-txt').value.trim(); if (!txt) { toast('El texto no puede quedar vacío', 'error'); return false; }
        const m = { ...((State.variables && State.variables.correoPlantillas) || {}), [clave]: txt };
        await DB.saveVars({ correoPlantillas: m }); toast('Texto guardado'); this.render();
      } });
    this.correoVistaEditando(clave);
  },
  correoVistaEditando(clave) {
    const d = { ...CORREO_MUESTRA }; d.REAGENDA = this.correoRellenar(this.correoTexto('apoderadoReagenda'), d);
    const p = el('cp-prev'); if (p) p.innerHTML = this.correoPreviewHtml(this.correoRellenar(el('cp-txt').value, d));
  },
  async correoRestaurar(clave) {
    const m = { ...((State.variables && State.variables.correoPlantillas) || {}) }; delete m[clave];
    try { await DB.saveVars({ correoPlantillas: m }); toast('Texto original restaurado'); this.render(); } catch (e) { toast(e.message, 'error'); }
  }
});
(() => {
  // Pestaña «Correos» en Administración
  const r0 = app.renderAdmin;
  app.renderAdmin = function () {
    r0.apply(this, arguments);
    const tabs = el('admin-tabs'); if (!tabs) return;
    tabs.insertAdjacentHTML('beforeend', `<button type="button" role="tab" class="tab" aria-selected="${State.adminTab === 'correos'}" onclick="app.setAdminTab('correos')">${ico('mail')}Correos</button>`);
    icons();
  };
})();

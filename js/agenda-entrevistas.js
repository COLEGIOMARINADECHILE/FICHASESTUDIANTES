// =====================================================================
// ENTREVISTAS AGENDADAS (fase A)
// - Agendar una entrevista para un estudiante (fecha, hora, tema).
// - Abrir una entrevista agendada y registrar que el apoderado NO asistió (motivo opcional).
// - Si la entrevista se reagenda, queda agendada la nueva fecha y hora.
// - Correo formal al apoderado con la insignia del colegio.
// - La entrevista sin asistencia cuenta como entrevista realizada por el funcionario.
// =====================================================================
const AGENDA_TIPO = 'Entrevista Apoderado';
Object.assign(app, {
  agendaPendientes(studentId) {
    return (State.rawInterventions || []).filter(h => sameId(h.studentId, studentId) && h.agenda && h.agenda.estado === 'agendada')
      .sort((a, b) => String(a.agenda.fecha || '').localeCompare(String(b.agenda.fecha || '')));
  },
  agendaApoderado(s) { const c = s.contacto || {}; return { nombre: c.apoderado || '', email: c.email || '' }; },
  agendaRegistro(studentId, studentName, fecha, hora, tema, apoderado) {
    const id = String(Date.now() + Math.floor(Math.random() * 1000));
    return { id, studentId: String(studentId), studentName, date: fecha, type: AGENDA_TIPO, professional: State.currentUser.name, professionalId: State.currentUser.id,
      background: `Entrevista agendada para el ${fmtDate(fecha)} a las ${hora}.${tema ? ' Tema: ' + tema : ''}`,
      isPrivate: false, sharedWith: [], agreements: [], entrevista: { hora, lugar: '', motivo: tema || '', citado: 'si', apoyo: [], participantes: [], desarrollo: '' },
      agenda: { estado: 'agendada', fecha, hora, apoderado: apoderado || '' } };
  },
  /** Agendar una entrevista (fecha, hora, apoderado y tema). */
  agendarEntrevista(studentId, base = {}) {
    const s = State.rawStudents.find(x => sameId(x.id, studentId)); if (!s) return;
    const ap = this.agendaApoderado(s);
    ui.modal({ title: 'Agendar entrevista', icon: 'calendar-plus', tone: 'conv', size: 'md', okText: 'Agendar',
      body: `<div class="stack">
        <p class="modal__msg"><strong>${esc(this.formatStudentName(this.clean(s.name)))}</strong> · ${esc(s.curso || this.courseNameOf(s))}</p>
        <div class="grid-2">${fieldHtml('Fecha', `<input id="ag-fecha" type="date" class="input" min="${today()}" value="${esc(base.fecha || '')}">`)}${fieldHtml('Hora', `<input id="ag-hora" type="time" class="input" value="${esc(base.hora || '08:00')}">`)}</div>
        ${fieldHtml('Apoderado(a)', `<input id="ag-apo" class="input" value="${esc(ap.nombre)}">`)}
        ${fieldHtml('Motivo o tema', `<textarea id="ag-motivo" class="input" rows="3">${esc(base.motivo || '')}</textarea>`)}
        <p class="note">${ico('info')}<span>Queda como entrevista agendada. Cuando el apoderado asista, se registra la entrevista desde ese mismo aviso.</span></p></div>`,
      onOk: async () => {
        const fecha = el('ag-fecha').value, hora = el('ag-hora').value, tema = el('ag-motivo').value.trim();
        if (!fecha || !hora) { toast('Indique la fecha y la hora', 'error'); return false; }
        await DB.save('interventions', this.agendaRegistro(s.id, s.name, fecha, hora, tema, el('ag-apo').value.trim()));
        toast('Entrevista agendada'); this.render();
      } });
  },
  /** Abre una entrevista agendada: asistió, no asistió o ver. */
  agendaAbrir(id) {
    const h = (State.rawInterventions || []).find(x => sameId(x.id, id)); if (!h || !h.agenda) return;
    const s = State.rawStudents.find(x => sameId(x.id, h.studentId)); if (!s) return;
    const a = h.agenda;
    ui.modal({ title: 'Entrevista agendada', icon: 'calendar-check', tone: 'conv', size: 'md', hideOk: true, cancelText: 'Cerrar',
      body: `<div class="stack">
        <p class="modal__msg"><strong>${esc(this.formatStudentName(this.clean(s.name)))}</strong> · ${esc(s.curso || this.courseNameOf(s))}</p>
        <div class="agenda-ficha"><div><span>Fecha</span><strong>${fmtDate(a.fecha)}</strong></div><div><span>Hora</span><strong>${esc(a.hora || '-')}</strong></div><div><span>Apoderado(a)</span><strong>${esc(a.apoderado || 'sin registrar')}</strong></div></div>
        ${h.entrevista && h.entrevista.motivo ? `<p class="small"><strong>Tema:</strong> ${esc(h.entrevista.motivo)}</p>` : ''}
        <div class="row-actions"><button class="btn btn--primary" onclick="app.agendaAsistio(${jsq(h.id)})">${ico('check')}El apoderado asistió: registrar la entrevista</button><button class="btn" onclick="app.agendaNoAsistio(${jsq(h.id)})">${ico('x')}El apoderado no asistió</button></div>
      </div>` });
    icons();
  },
  async agendaAsistio(id) {
    const h = (State.rawInterventions || []).find(x => sameId(x.id, id)); if (!h) return;
    ui.close();
    await DB.patch('interventions', h.id, { agenda: { ...h.agenda, estado: 'asistio', realizadaEl: today() } });
    await DB.load().catch(() => {});
    this.openInterviewForm(h.studentId, {});
  },
  agendaNoAsistio(id) {
    const h = (State.rawInterventions || []).find(x => sameId(x.id, id)); if (!h) return;
    const s = State.rawStudents.find(x => sameId(x.id, h.studentId)); if (!s) return;
    const a = h.agenda, ap = this.agendaApoderado(s);
    ui.modal({ title: 'El apoderado no asistió', icon: 'user-x', tone: 'warn', size: 'md', okText: 'Registrar',
      body: `<div class="stack">
        <p class="modal__msg">Entrevista de <strong>${esc(this.formatStudentName(this.clean(s.name)))}</strong> del ${fmtDate(a.fecha)} a las ${esc(a.hora || '-')}.</p>
        ${fieldHtml('Motivo que informó el apoderado (si lo hay)', '<textarea id="na-motivo" class="input" rows="2" placeholder="Opcional"></textarea>')}
        <label class="check"><input type="checkbox" id="na-reag" onchange="el('na-reag-box').hidden=!this.checked"><span><strong>Se reagendó la entrevista</strong></span></label>
        <div id="na-reag-box" class="grid-2" hidden>${fieldHtml('Nueva fecha', `<input id="na-fecha" type="date" class="input" min="${today()}">`)}${fieldHtml('Nueva hora', '<input id="na-hora" type="time" class="input" value="08:00">')}</div>
        <label class="check"><input type="checkbox" id="na-mail" ${ap.email ? 'checked' : 'disabled'}><span>Enviar correo al apoderado${ap.email ? ` (${esc(ap.email)})` : ' · no hay correo registrado en la ficha'}</span></label>
        <p class="note">${ico('info')}<span>Esta entrevista queda contada como realizada por usted, aunque el apoderado no haya asistido.</span></p></div>`,
      onOk: async () => {
        const motivo = el('na-motivo').value.trim(), reag = el('na-reag').checked, nf = el('na-fecha').value, nh = el('na-hora').value;
        if (reag && (!nf || !nh)) { toast('Indique la nueva fecha y hora', 'error'); return false; }
        await DB.patch('interventions', h.id, {
          agenda: { ...a, estado: 'no_asistio', motivo, registradaEl: today(), reagendadaA: reag ? { fecha: nf, hora: nh } : null },
          background: `Entrevista no realizada: el apoderado(a) no asistió.${motivo ? ' Motivo informado: ' + motivo + '.' : ''}${reag ? ` Reagendada para el ${fmtDate(nf)} a las ${nh}.` : ''}`
        });
        if (reag) await DB.save('interventions', this.agendaRegistro(s.id, s.name, nf, nh, (h.entrevista && h.entrevista.motivo) || '', ap.nombre));
        let correo = false;
        if (el('na-mail').checked && ap.email) {
          try { await this.agendaEnviarCorreo(s, { fecha: a.fecha, hora: a.hora, motivo, reag, nf, nh }, ap); correo = true; }
          catch (e) { notice({ type: 'warn', title: 'Registro guardado, correo no enviado', msg: e.message }); }
        }
        if (correo) toast('Registrado y correo enviado al apoderado');
        else if (!el('na-mail').checked || !ap.email) toast('No asistencia registrada');
        this.render();
      } });
    icons();
  },
  agendaTextoCorreo(s, ev, ap) {
    const nombre = this.formatStudentName(this.clean(s.name));
    const reag = ev.reag
      ? `**Nueva fecha y hora**\n\nLa entrevista ha sido reagendada para el ${fmtDate(ev.nf)} a las ${ev.nh} horas. Le solicitamos confirmar su asistencia respondiendo este correo o comunicándose con el colegio.`
      : 'Le solicitamos comunicarse con el colegio para reagendar la entrevista a la brevedad.';
    return [
      '**Registro de entrevista no realizada**',
      `Estimado(a) ${ap.nombre || 'apoderado(a)'}:`,
      `Le informamos que la entrevista agendada para el ${fmtDate(ev.fecha)} a las ${ev.hora || '-'} horas, en relación con ${nombre}, no se realizó por la inasistencia del apoderado(a)${ev.motivo ? `, según el motivo informado: ${ev.motivo}` : ''}. Esta situación queda registrada en la ficha del estudiante.`,
      reag,
      `Su participación es fundamental para acompañar el proceso de ${nombre}. Quedamos atentos a su respuesta.`,
      `Atentamente,\n**${State.currentUser.name}**\nColegio Marina de Chile`
    ].join('\n\n');
  },
  async agendaEnviarCorreo(s, ev, ap) {
    if (API.demo) throw new Error('En modo demostración el correo no se envía.');
    const texto = this.agendaTextoCorreo(s, ev, ap);
    const asunto = ev.reag ? 'Entrevista no realizada y reagendada' : 'Entrevista no realizada: registro del colegio';
    const logoUrl = new URL('img/logo-colegio.png', location.href).href;
    return API.call('enviarEntrevistaCorreo', { to: ap.email, nombre: ap.nombre, asunto, texto, logoUrl, pageUrl: '', studentId: s.id });
  },
  /** Recuadro «Entrevistas agendadas» del resumen lateral, con el uso del tiempo del funcionario. */
  agendaPanelHtml(s) {
    const lista = this.agendaPendientes(s.id);
    return `<details class="iv-sec" open><summary>${ico('calendar-check')}<span>Entrevistas agendadas</span>${lista.length ? `<span class="iv-count">${lista.length}</span>` : ''}</summary>
      <div class="iv-body">${lista.length ? `<ul class="iv-list">${lista.map(h => `<li><strong>${fmtDate(h.agenda.fecha)} · ${esc(h.agenda.hora || '')}</strong><span>${esc((h.entrevista && h.entrevista.motivo) || 'Entrevista con apoderado')}</span><button type="button" class="btn btn--sm" onclick="app.agendaAbrir(${jsq(h.id)})">${ico('calendar-check')}Abrir</button></li>`).join('')}</ul>` : '<p class="muted small">No hay entrevistas agendadas.</p>'}
      <button type="button" class="btn btn--sm btn--primary" onclick="app.agendarEntrevista(${jsq(s.id)})">${ico('calendar-plus')}Agendar entrevista</button>
      ${(() => { const st = this.agendaNoAsistenciaStats(State.currentUser.id); return `<p class="small muted">Sus entrevistas: <strong>${st.total}</strong> · apoderado no asistió: <strong>${st.no}</strong> (${st.pct} %)</p>`; })()}</div></details>`;
  },
  /** Porcentaje de entrevistas en que el apoderado no asistió (del funcionario indicado). */
  agendaNoAsistenciaStats(profId) {
    const mias = (State.rawInterventions || []).filter(h => sameId(h.professionalId, profId) && this.esEntrevista(h));
    const no = mias.filter(h => h.agenda && h.agenda.estado === 'no_asistio').length;
    return { total: mias.length, no, pct: mias.length ? Math.round((no / mias.length) * 100) : 0 };
  }
});
(() => {
  const r0 = app.renderInterviewPanel;
  app.renderInterviewPanel = function () {
    r0.apply(this, arguments);
    const p = el('interview-panel'); if (!p || p.hidden) return;
    const s = this.getStudent(p.dataset.student), sc = p.querySelector('.iv-scroll');
    if (s && sc && !sc.querySelector('[data-agenda]')) { sc.insertAdjacentHTML('afterbegin', `<div data-agenda>${this.agendaPanelHtml(s)}</div>`); icons(); }
  };
})();

// =====================================================================
// ACUERDOS: AVISO EMERGENTE AL INGRESAR + CORREOS A RESPONSABLES Y APODERADOS
// - Al ingresar, una ventana emergente muestra los acuerdos que la persona debe cumplir
//   (vencidos primero), con «Ir», «Ya lo hice» y «No avisar más». Si son muchos, se ven
//   ordenados por urgencia y la lista se desplaza dentro de la ventana, sin amontonarse.
// - Cuando un acuerdo se cumple (o se marca «No avisar más») no vuelve a aparecer.
// - Al guardar una entrevista se avisa por correo a cada responsable (funcionarios y apoderado(a));
//   los recordatorios posteriores los envía el servidor (Apps Script) cada mañana.
// =====================================================================
const ACU_MAX_VISIBLES = 6;
const acuNorm = s => String(s || '').trim().toLowerCase();

Object.assign(app, {
  // ---------------- QUÉ ACUERDOS LE CORRESPONDEN A LA PERSONA ----------------
  acuVistosKey() { return 'cm_acu_vistos_' + (State.currentUser ? State.currentUser.id : ''); },
  acuVistos() { try { return new Set(JSON.parse(localStorage.getItem(this.acuVistosKey()) || '[]')); } catch (e) { return new Set(); } },
  acuGuardarVisto(key) { try { const s = this.acuVistos(); s.add(key); localStorage.setItem(this.acuVistosKey(), JSON.stringify([...s].slice(-500))); } catch (e) { /* sin almacenamiento: solo se verá otra vez al ingresar */ } },
  acuClave(h, i) { return `${h.id}:${i}`; },
  /** Acuerdos abiertos de los que la persona es responsable (no familia), con su urgencia. */
  acuPendientes({ conVistos = false } = {}) {
    const me = State.currentUser; if (!me) return [];
    const yo = String(me.id), nombre = acuNorm(me.name), vistos = conVistos ? new Set() : this.acuVistos(), hoy = today(), out = [];
    const dias = (x, y) => Math.round((new Date(x + 'T12:00') - new Date(y + 'T12:00')) / 86400000);
    (State.rawInterventions || []).forEach(h => {
      (h.agreements || []).forEach((a, i) => {
        if (!a || !a.text || a.familia || !this.agreementOpen(a)) return;
        if (!(String(a.responsableId) === yo || acuNorm(a.responsable) === nombre)) return;
        const key = this.acuClave(h, i); if (vistos.has(key)) return;
        const lim = this.agreementDeadline(a), d = lim ? dias(lim, hoy) : null; // días que faltan (negativo = vencido)
        const s = State.rawStudents.find(x => sameId(x.id, h.studentId));
        out.push({ h, a, i, key, lim, d, nivel: d == null ? 3 : d < 0 ? 0 : d <= 7 ? 1 : 2, estudiante: s ? this.formatStudentName(this.clean(s.name)) : (h.studentName || ''), curso: s ? (s.curso || this.courseNameOf(s)) : '' });
      });
    });
    return out.sort((x, y) => (x.nivel - y.nivel) || ((x.d ?? 9999) - (y.d ?? 9999)));
  },

  // ---------------- VENTANA EMERGENTE ----------------
  acuChipPlazo(it) {
    if (it.d == null) return '<span class="acu-chip acu-chip--sin">Sin plazo</span>';
    if (it.d < 0) return `<span class="acu-chip acu-chip--late">Vencido hace ${-it.d} día${it.d === -1 ? '' : 's'}</span>`;
    if (it.d === 0) return '<span class="acu-chip acu-chip--hoy">Vence hoy</span>';
    return `<span class="acu-chip ${it.d <= 7 ? 'acu-chip--pronto' : 'acu-chip--ok'}">${it.d === 1 ? 'Vence mañana' : `Vence en ${it.d} días`}</span>`;
  },
  acuTarjeta(it) {
    return `<article class="acu-item acu-item--n${it.nivel}" data-acu="${esc(it.key)}">
      <div class="acu-item__top">${this.acuChipPlazo(it)}<span class="acu-item__who">${ico('user')}${esc(it.estudiante)}${it.curso ? ` · ${esc(it.curso)}` : ''}</span></div>
      <p class="acu-item__txt">${esc(it.a.text)}</p>
      <div class="acu-item__btns">
        <button type="button" class="btn btn--sm btn--primary" onclick="app.acuIr(${jsq(it.key)})">${ico('arrow-right')}Ir</button>
        <button type="button" class="btn btn--sm" onclick="app.acuCumplido(${jsq(it.key)})">${ico('check')}Ya lo hice</button>
        <button type="button" class="btn btn--sm btn--ghost" onclick="app.acuNoAvisar(${jsq(it.key)})" title="No volver a mostrarme este aviso">${ico('bell-off')}No avisar más</button>
      </div></article>`;
  },
  acuCuerpo(lista) {
    const venc = lista.filter(x => x.nivel === 0).length, sem = lista.filter(x => x.nivel === 1).length, otros = lista.length - venc - sem;
    const vis = lista.slice(0, ACU_MAX_VISIBLES), resto = lista.slice(ACU_MAX_VISIBLES);
    return `<div class="acu">
      <div class="acu__resumen">${venc ? `<span class="acu-chip acu-chip--late">${venc} vencido${venc === 1 ? '' : 's'}</span>` : ''}${sem ? `<span class="acu-chip acu-chip--pronto">${sem} esta semana</span>` : ''}${otros ? `<span class="acu-chip acu-chip--ok">${otros} más adelante o sin plazo</span>` : ''}</div>
      <div class="acu__lista">${vis.map(x => this.acuTarjeta(x)).join('')}
        ${resto.length ? `<details class="acu__mas"><summary>Ver ${resto.length} más</summary><div class="acu__lista">${resto.map(x => this.acuTarjeta(x)).join('')}</div></details>` : ''}</div>
      <p class="acu__pie">${ico('info')}<span>«Ya lo hice» marca el acuerdo como realizado. «No avisar más» lo oculta de este aviso (sigue en «Mis acciones»). «Cerrar» solo cierra por ahora.</span></p></div>`;
  },
  acuMostrar(forzar = false) {
    const lista = this.acuPendientes({ conVistos: forzar });
    if (!lista.length) { if (forzar) toast('No tiene acuerdos pendientes. ¡Todo al día!'); return; }
    ui.modal({ title: `Tiene ${lista.length} acuerdo${lista.length === 1 ? '' : 's'} por cumplir`, icon: 'list-checks', tone: 'warn', size: 'md', hideOk: true, cancelText: 'Cerrar por ahora', body: '<div id="acu-wrap"></div>' });
    this.acuRender(forzar);
  },
  acuRender(forzar = false) {
    const wrap = el('acu-wrap'); if (!wrap) return;
    const lista = this.acuPendientes({ conVistos: forzar });
    if (!lista.length) { wrap.innerHTML = `<div class="acu__listo">${ico('party-popper')}<strong>¡Todo al día!</strong><span>No le quedan acuerdos pendientes por avisar.</span><button type="button" class="btn btn--primary" onclick="ui.close()">Cerrar</button></div>`; icons(); return; }
    wrap.innerHTML = this.acuCuerpo(lista); State.acuForzado = forzar; icons();
    const t = document.querySelector('#modal .modal__title, #modal h2'); if (t) t.textContent = `Tiene ${lista.length} acuerdo${lista.length === 1 ? '' : 's'} por cumplir`;
  },
  acuItem(key) { return this.acuPendientes({ conVistos: true }).find(x => x.key === key); },
  /** «Ir»: lleva a la entrevista del estudiante donde está el acuerdo y lo resalta. */
  acuIr(key) {
    const it = this.acuItem(key); if (!it) return;
    ui.close(); State.detailTab = 'entrevistas'; this.openStudent(it.h.studentId);
    setTimeout(() => { const n = document.querySelector(`[data-agr="${CSS.escape(String(it.h.id) + ':' + it.i)}"]`); if (n) { n.scrollIntoView({ block: 'center', behavior: 'smooth' }); n.classList.add('acu-resalta'); setTimeout(() => n.classList.remove('acu-resalta'), 4000); } }, 700);
  },
  async acuCumplido(key) {
    const it = this.acuItem(key); if (!it) return;
    const card = document.querySelector(`[data-acu="${CSS.escape(key)}"]`); if (card) card.classList.add('is-saving');
    try {
      await this.markAgreement(it.h.id, it.i, 'Logrado');
      const ok = this.agreementState((this.findIntervention(it.h.id).agreements || [])[it.i]) === 'si';
      if (ok) { this.acuGuardarVisto(key); toast('Acuerdo marcado como realizado'); this.acuQuitar(key); }
      else { if (card) card.classList.remove('is-saving'); toast('No se pudo marcar el acuerdo. Intente de nuevo.', 'error'); }
    } catch (e) { if (card) card.classList.remove('is-saving'); toast('No se pudo marcar: ' + e.message, 'error'); }
  },
  acuNoAvisar(key) { this.acuGuardarVisto(key); this.acuQuitar(key); },
  acuQuitar(key) {
    const card = document.querySelector(`[data-acu="${CSS.escape(key)}"]`);
    if (card) { card.classList.add('is-out'); setTimeout(() => this.acuRender(State.acuForzado), 220); } else this.acuRender(State.acuForzado);
  },

  // ---------------- CORREOS A RESPONSABLES Y APODERADOS ----------------
  /** Línea de un acuerdo para el correo: texto + plazo (+ estudiante cuando se envía a un funcionario). */
  acuLinea(n, h, a, conEstudiante) {
    const lim = this.agreementDeadline(a), plazo = lim ? `plazo: ${this.correoFechaLarga(lim)}` : 'sin plazo definido';
    return `${n}. ${String(a.text).replace(/\s+/g, ' ').trim()} · ${plazo}${conEstudiante ? ` · estudiante: ${this.formatStudentName(this.clean(h.studentName || ''))}` : ''}`;
  },
  async acuEnviar(to, nombre, asunto, texto, studentId) {
    const logoUrl = new URL('img/logo-colegio.png', location.href).href;
    return API.call('enviarEntrevistaCorreo', { to, nombre, asunto, texto, logoUrl, pageUrl: '', studentId });
  },
  /** Al guardar una entrevista: un correo por responsable con sus acuerdos nuevos (funcionarios y apoderado(a)). */
  async acuAvisarNuevos(iv) {
    if (API.demo || !iv || !(iv.agreements || []).length) return;
    const me = State.currentUser, s = State.rawStudents.find(x => sameId(x.id, iv.studentId)); if (!s) return;
    const h = State.rawInterventions.find(x => sameId(x.id, iv.id)) || iv, grupos = {};
    (h.agreements || []).forEach((a, i) => {
      if (!a || !a.text || a.avisado || !this.agreementOpen(a)) return;
      if (a.familia) { const c = (s.contacto || {}), correo = a.correo || c.email; if (correo) { const k = 'A:' + correo; (grupos[k] = grupos[k] || { tipo: 'apo', correo, nombre: c.apoderado || 'apoderado(a)', idx: [] }).idx.push(i); } return; }
      const u = (State.users || []).find(x => (a.responsableId && sameId(x.id, a.responsableId)) || (!a.responsableId && acuNorm(x.name) === acuNorm(a.responsable)));
      if (!u || !u.email || sameId(u.id, me.id)) return; // a uno mismo no se le envía el aviso de lo que acaba de escribir
      const k = 'F:' + u.id; (grupos[k] = grupos[k] || { tipo: 'fun', correo: u.email, nombre: u.name, idx: [] }).idx.push(i);
    });
    const claves = Object.keys(grupos); if (!claves.length) return;
    const enviados = [], fallos = [], marcados = new Set();
    for (const k of claves) {
      const g = grupos[k], lista = g.idx.map((i, n) => this.acuLinea(n + 1, h, h.agreements[i], false)).join('\n');
      const d = { FUNCIONARIO: g.tipo === 'fun' ? g.nombre : me.name, APODERADO: g.nombre, ESTUDIANTE: this.formatStudentName(this.clean(s.name)), CURSO: s.curso || this.courseNameOf(s), FECHA: fmtDate(h.date), LISTA_ACUERDOS: lista };
      const texto = this.correoRellenar(this.correoTexto(g.tipo === 'apo' ? 'acuerdoApoderadoNuevo' : 'acuerdoFuncionarioNuevo'), d);
      try { await this.acuEnviar(g.correo, g.nombre, g.tipo === 'apo' ? `Acuerdos de la entrevista de ${d.ESTUDIANTE}` : `Tiene un acuerdo por cumplir (${d.ESTUDIANTE})`, texto, s.id); enviados.push(g.nombre); g.idx.forEach(i => marcados.add(i)); }
      catch (e) { fallos.push(`${g.nombre}: ${e.message}`); }
    }
    if (marcados.size) { try { await DB.patch('interventions', h.id, { agreements: h.agreements.map((a, i) => marcados.has(i) ? { ...a, avisado: today() } : a) }); } catch (e) { console.warn(e); } }
    if (enviados.length) toast(`Correo enviado a: ${enviados.join(', ')}`);
    if (fallos.length) notice({ type: 'warn', title: 'Algunos avisos no se enviaron', items: fallos });
  }
});

(() => {
  // Al ingresar: aviso emergente una vez por sesión (espera a que no haya otra ventana abierta)
  const n0 = app.renderNav;
  app.renderNav = function () {
    const r = n0.apply(this, arguments);
    if (!State.acuAvisado && State.currentUser) {
      State.acuAvisado = true;
      const intentar = (n) => { const m = el('modal'); if (!State.currentUser) return; if (m && !m.hidden) { if (n < 6) setTimeout(() => intentar(n + 1), 4000); return; } app.acuMostrar(); };
      setTimeout(() => intentar(0), 3500);
    }
    return r;
  };
  const lo = app.logout; app.logout = function () { State.acuAvisado = false; return lo.apply(this, arguments); };
})();

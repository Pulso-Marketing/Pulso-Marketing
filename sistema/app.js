{
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const TIPOS = { reel: 'Reel', historia: 'Historia', post: 'Post', carrusel: 'Carrusel', pauta: 'Creativo de pauta' };
  const ESTADOS = { borrador: 'Borrador', pendiente: 'Para aprobar', cambios: 'Pidió cambios', aprobado: 'Aprobado' };
  const GRUPOS = [['videos', 'Videos', ['reel', 'pauta']], ['posts', 'Posts y carruseles', ['post', 'carrusel']], ['historias', 'Historias', ['historia']]];

  const dos = n => String(n).padStart(2, '0');
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };
  const fecha = s => { const [a, m, d] = String(s).split('-').map(Number); return new Date(a, m - 1, d); };
  const diaLargo = p => { const d = fecha(p.fecha); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}${p.hora ? ', ' + p.hora + ' h' : ''}`; };
  const diaCorto = p => { const d = fecha(p.fecha); return `${DIAS[d.getDay()].slice(0, 3)} ${d.getDate()}${p.hora ? ' · ' + p.hora : ''}`; };

  const leer = (k, v) => { try { return localStorage.getItem(k) ?? v; } catch { return v; } };
  const anotar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin memoria local */ } };

  // Lo que está en pantalla
  const v = { cliente: false, previa: false, invita: null, marca: null, mes: null, modo: 'mes', fechas: false, tipo: '', estado: '' };
  let abierta = null, claveVisor = '', editando = null, archivos = [], portadaEd = null, marcaEd = null, perfilEd = null, feedEd = [], verPortada = false, subiendo = 0;

  const E = Datos.estado;
  const marcas = () => Object.values(E.marcas).sort((a, b) => (a.orden ?? 1e15) - (b.orden ?? 1e15));
  const deMarca = id => Object.values(E.piezas)
    .filter(p => p.marca === id && (!v.cliente || p.estado !== 'borrador'))
    .sort((a, b) => (a.fecha + (a.hora || '99')).localeCompare(b.fecha + (b.hora || '99')));
  const msjs = id => Object.values(E.mensajes).filter(m => m.pieza === id).sort((a, b) => a.cuando - b.cuando);
  const delMes = () => deMarca(v.marca).filter(p => p.fecha.startsWith(v.mes));
  // Lo que va al perfil: Reels, posts y carruseles, del más nuevo al más viejo
  const delPerfil = () => deMarca(v.marca).filter(p => ['reel', 'post', 'carrusel'].includes(p.tipo)).reverse();
  const visibles = () => v.modo === 'instagram' ? delPerfil() : delMes().filter(p => (!v.tipo || GRUPOS.find(g => g[0] === v.tipo)[2].includes(p.tipo)) && (!v.estado || p.estado === v.estado));
  const quien = () => v.cliente ? $('firma').value.trim() || 'Cliente' : Datos.yo()?.nombre || 'Pulso';
  const chip = p => `<span class="chip e-${esc(p.estado)}">${p.estado === 'aprobado' ? '✓ ' : ''}${v.cliente && p.estado === 'cambios' ? 'Pediste cambios' : esc(ESTADOS[p.estado])}</span>`;

  // ---------- Navegación: #marca-ID (equipo), #vista-ID (el equipo mira como cliente),
  // #c-CODIGO (link privado de un cliente) e #invitacion-CODIGO (alta de alguien del equipo) ----------
  function ruta() {
    const m = /^#(marca|vista|c|invitacion)-([\w-]+)$/.exec(location.hash), que = m?.[1];
    v.previa = que === 'vista'; v.cliente = v.previa || que === 'c';
    Datos.usarLink(que === 'c' ? m[2] : null);
    if (que === 'invitacion' && v.invita !== m[2]) {
      invitada = null; invErr = '';
      Datos.invitacion({ accion: 'ver', token: m[2] }).then(d => { invitada = d.nombre; }, x => { invErr = x.message; }).then(pintar);
    }
    v.invita = que === 'invitacion' ? m[2] : null;
    const id = que === 'c' ? Datos.marcaLink : que === 'invitacion' ? null : m?.[2] || null;
    if (id !== v.marca) { v.mes = null; v.tipo = v.estado = ''; }
    v.marca = id;
    $('firma').value = leer('pulso-firma-cliente', '');
    $('firma').parentElement.hidden = !v.cliente || v.previa;
    pintar();
  }
  const ir = h => { if (location.hash === h) ruta(); else location.hash = h; scrollTo(0, 0); };

  const mesInicial = () => hoy().slice(0, 7);
  const nombreMes = m => `${MESES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;

  // ---------- Pantallas ----------
  let ultimo = '';
  function pintar() {
    const poner = html => { if (html !== ultimo) { ultimo = html; $('main').innerHTML = html; } };
    $('aviso').hidden = Datos.modo !== 'error';
    $('espia').hidden = !v.previa; $('lati').hidden = true;
    if (v.invita) { $('soy').hidden = true; return poner(invitacion()); }
    if (Datos.modo === 'link') return poner(linkCaido());
    if (Datos.modo === 'cargando' || (Datos.modo === 'error' && !Object.keys(E.marcas).length)) return;
    if (v.cliente && !v.previa) v.marca = Datos.marcaLink;
    const persona = Datos.yo();
    $('lati').hidden = v.cliente || !persona;
    if ($('lati-d').open) pintarPedidos();
    $('soy').hidden = v.cliente || !persona;
    if (persona) $('soy').textContent = persona.nombre + ' · Salir';
    if (Datos.modo === 'entrada') return poner(entrada());
    if (Datos.modo === 'sinacceso') return poner(sinAcceso());
    poner(v.marca ? (E.marcas[v.marca] ? vistaMarca(E.marcas[v.marca]) : noEsta()) : inicio());
    if (abierta) pintarPieza();
  }

  // ---------- Entrada del equipo ----------
  const panel = (titulo, bajada, cuerpo) => `<section class="entrada luces"><img class="iso" src="img/iso.png" alt=""><div class="ancho"><h1>${titulo}</h1><p>${bajada}</p>${cuerpo}</div></section>`;
  const campos = (id, boton, clave) => `<form class="ingreso" id="${id}"><label for="i-mail"><span>Mail</span><input class="c" id="i-mail" type="email" autocomplete="username" required></label><label for="i-clave"><span>${clave ? 'Elegí una contraseña' : 'Contraseña'}</span><input class="c" id="i-clave" type="password" autocomplete="${clave ? 'new-password' : 'current-password'}" ${clave ? 'minlength="8" maxlength="72"' : ''} required></label><p class="err" id="i-err" role="alert"></p><button class="b mant">${boton}</button></form>`;
  const entrada = () => panel('Sistema <span>Pulso</span>', 'Entrá con tu cuenta del equipo.', campos('entrar', 'Entrar') + '<p class="ayuda">¿No te acordás la contraseña? Pediles a Jime o a Fede un link nuevo. Si sos cliente, entrá desde el link que te mandamos.</p>');
  const sinAcceso = () => panel('Sin <span>acceso</span>', 'Tu cuenta no está activa en el equipo. Hablá con Jime o con Fede.', '<button class="b mant" data-hacer="salir">Salir</button>');
  const linkCaido = () => panel('Este link ya <span>no funciona</span>', 'Pedinos el nuevo por WhatsApp y seguís desde ahí.', '');
  let invitada = null, invErr = '';
  const invitacion = () => invErr ? panel('Link <span>vencido</span>', esc(invErr), '<button class="b mant" data-ir="#inicio">Ir a la entrada</button>')
    : invitada ? panel(`Hola, <span>${esc(invitada)}</span>`, 'Con este mail y esta contraseña vas a entrar siempre. Mínimo 8 caracteres.', campos('canjear', 'Crear mi cuenta', true)) : panel('Un <span>segundo…</span>', '', '');

  const noEsta = () => '<section class="hero luces"><div class="ancho"><h1>Este calendario no está</h1><p style="margin-top:14px">Puede que la marca se haya eliminado.</p></div></section>';

  function inicio() {
    // Lo que espera respuesta de Pulso: cambios pedidos o último mensaje del cliente
    const esperan = Object.values(E.piezas).map(p => ({ p, u: msjs(p.id).at(-1) }))
      .filter(({ p, u }) => E.marcas[p.marca] && !E.marcas[p.marca].pausada && (p.estado === 'cambios' || (u && u.lado === 'cliente' && u.clase === 'texto')))
      .sort((a, b) => (b.u?.cuando || 0) - (a.u?.cuando || 0));
    const tarjeta = m => {
      const ps = deMarca(m.id).filter(p => p.fecha >= hoy().slice(0, 7)), n = e => ps.filter(p => p.estado === e).length;
      return `<button class="marca c${Number(m.color) || 0} ${m.pausada ? 'pausada' : ''}" data-ir="#marca-${esc(m.id)}"><span class="bz">${esc(m.nombre)}</span><small>${m.pausada ? '<span class="dato">En pausa</span>' : ''}${n('cambios') ? `<span class="dato rojo">${n('cambios')} con cambios</span>` : ''}${n('pendiente') ? `<span class="dato">${n('pendiente')} para aprobar</span>` : ''}${n('aprobado') ? `<span class="dato verde">${n('aprobado')} ${n('aprobado') === 1 ? 'aprobada' : 'aprobadas'}</span>` : ''}${ps.length || m.pausada ? '' : 'Sin contenido cargado'}</small></button>`;
    };
    const ms = marcas();
    return `<section class="hero luces"><img class="iso" src="img/iso.png" alt=""><div class="ancho"><div class="arriba"><h1 style="margin-right:auto">Hola, <span>${esc(quien())}</span></h1><button class="b" data-hacer="gente">Equipo</button></div>
      <div class="espera"><h2>${esperan.length ? 'Clientes que esperan respuesta' : 'Estás al día: ningún cliente espera respuesta.'}</h2>${esperan.slice(0, 6).map(({ p, u }) => `<button data-pieza="${esc(p.id)}" data-de="${esc(p.marca)}"><b>${esc(E.marcas[p.marca].nombre)} · ${esc(p.titulo)}</b><i>${esc(u?.texto || 'Pidió cambios')}</i></button>`).join('')}</div>
      </div></section><div class="ancho marcas">${ms.filter(m => !m.pausada).map(tarjeta).join('')}<button class="marca nueva" data-hacer="marca-nueva"><span class="bz">Agregar marca</span><small>Crea un calendario nuevo</small></button>${ms.filter(m => m.pausada).map(tarjeta).join('')}</div>`;
  }

  function vistaMarca(m) {
    v.mes ||= mesInicial();
    const [a, me] = v.mes.split('-').map(Number), todas = delMes(), cuentan = todas.filter(p => p.estado !== 'borrador');
    const n = e => todas.filter(p => p.estado === e).length, pct = e => cuentan.length ? n(e) / cuentan.length * 100 : 0;
    const ps = visibles();
    const filtro = (id, op, val, et) => `<select id="${id}" aria-label="${et}"><option value="">${et}</option>${op.map(([k, t]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const estados = Object.entries(ESTADOS).filter(([k]) => !v.cliente || k !== 'borrador').map(([k, t]) => [k, v.cliente && k === 'cambios' ? 'Con cambios pedidos' : t]);
    return `<section class="hero luces"><img class="iso" src="img/iso.png" alt=""><div class="ancho">
      ${v.cliente ? '' : `<div class="arriba"><button class="volver" data-ir="#inicio">‹ Todas las marcas</button><button class="b" data-hacer="marca-editar">Editar marca</button><button class="b" data-ir="#vista-${esc(m.id)}">Ver como cliente</button><button class="b mant" data-hacer="link-cliente">Link del cliente</button></div>`}
      <div class="cab"><h1>${esc(m.nombre)}</h1><div class="mes"><button data-mes="-1" aria-label="Mes anterior">‹</button><span>${MESES[me - 1]} ${a}</span><button data-mes="1" aria-label="Mes siguiente">›</button>${v.mes === mesInicial() ? '' : `<button class="ahora" data-salto="${mesInicial()}">Hoy</button>`}</div></div>
      ${cuentan.length ? `<div class="avance"><p>${n('aprobado')} de ${cuentan.length} ${cuentan.length === 1 ? 'pieza aprobada' : 'piezas aprobadas'}${n('pendiente') ? ` · ${n('pendiente')} para revisar` : ''}${n('cambios') ? ` · ${n('cambios')} con cambios pedidos` : ''}</p><div class="barra" aria-hidden="true"><i style="width:${pct('aprobado')}%;background:#5fbf87"></i><i style="width:${pct('cambios')}%;background:#e9795f"></i><i style="width:${pct('pendiente')}%;background:var(--manteca)"></i></div></div>` : ''}
      </div></section>
      <div class="util"><div class="ancho"><div class="grupo"><button data-modo="mes" aria-pressed="${v.modo === 'mes'}">Mes</button><button data-modo="semanas" aria-pressed="${v.modo === 'semanas'}">Semanas</button><button data-modo="instagram" aria-pressed="${v.modo === 'instagram'}">Instagram</button></div>
      ${v.modo === 'instagram' ? '' : filtro('filtro-tipo', GRUPOS.map(g => [g[0], g[1]]), v.tipo, 'Todo el contenido') + filtro('filtro-estado', estados, v.estado, 'Todos los estados')}
      ${v.cliente ? '' : `<div class="der"><button class="b mant" data-hacer="pieza-nueva">Agregar contenido</button></div>`}</div></div>
      <div class="ancho">${v.modo === 'instagram' ? perfil(m) : aviso(todas.length, ps.length) + (v.modo === 'mes' ? grilla(a, me, ps) : semanas(a, me, ps))}</div>`;
  }

  // Una línea arriba del calendario cuando el mes no tiene nada para mostrar
  function aviso(hay, seVen) {
    if (seVen) return '';
    if (hay) return '<p class="linea">Nada con ese filtro. <button class="mini" data-hacer="limpiar">Ver todo</button></p>';
    const otro = deMarca(v.marca).find(p => p.fecha.slice(0, 7) > v.mes);
    return `<p class="linea">${v.cliente ? 'Todavía no hay contenido este mes.' : 'Este mes todavía no tiene contenido.' + (v.modo === 'mes' ? ' Tocá un día para agregar.' : '')}${otro ? ` <button class="mini" data-salto="${esc(otro.fecha.slice(0, 7))}">Ir a ${nombreMes(otro.fecha)}</button>` : ''}</p>`;
  }

  const tapaDe = p => { const id = Datos.idDrive(p.enlace); return p.portada || p.archivos?.[0] || (id ? { drive: id, tipo: 'video' } : null); };
  function portada(p) {
    const f = tapaDe(p), u = f && Datos.urlDe(f), video = p.archivos?.[0]?.tipo === 'video' || p.enlace;
    return `<span class="foto">${u ? (f.tipo === 'video' && !f.drive ? `<video src="${esc(u)}#t=0.1" preload="metadata" muted playsinline></video>` : `<img src="${esc(u)}" alt="" loading="lazy">`) : `<span class="bz sin">${esc(p.titulo)}</span>`}${video ? '<span class="play"></span>' : ''}</span>`;
  }
  const ICONO = {
    reel: '<svg class="marca-tipo" viewBox="0 0 18 18" aria-hidden="true"><path d="M5 3l10 6-10 6z" fill="#fff"/></svg>',
    carrusel: '<svg class="marca-tipo" viewBox="0 0 18 18" aria-hidden="true"><path d="M6 1h11v11h-3V4H6z" fill="#fff"/><rect x="1" y="6" width="11" height="11" rx="1" fill="#fff"/></svg>', post: '' };
  function perfil(m) {
    const plan = delPerfil(), feed = m.feed || [], cara = m.perfil && Datos.urlDe(m.perfil);
    const mini = p => {
      const f = tapaDe(p), u = f && Datos.urlDe(f), alt = esc(`${TIPOS[p.tipo]}: ${p.titulo}`);
      return `<button data-pieza="${esc(p.id)}" aria-label="${alt}">${u ? (f.tipo === 'video' && !f.drive ? `<video src="${esc(u)}#t=0.1" preload="metadata" muted playsinline></video>` : `<img src="${esc(u)}" alt="" loading="lazy">`) : `<span class="bz">${esc(p.titulo)}</span>`}${ICONO[p.tipo]}${v.fechas ? `<span class="chip e-${esc(p.estado)}">${+p.fecha.slice(8)}/${+p.fecha.slice(5, 7)}</span>` : ''}</button>`;
    };
    return `<div class="ig"><div class="lado"><h2>Así quedaría el perfil</h2><p>${plan.length ? 'Lo planificado aparece arriba, en el orden en que se va a publicar.' : 'Cuando haya Reels, posts o carruseles cargados, aparecen acá.'}${feed.length ? ' Abajo sigue lo que ya está publicado.' : ''}</p>
      <label class="tilde"><input type="checkbox" id="ver-fechas" ${v.fechas ? 'checked' : ''}>Mostrar fecha y estado</label>
      ${v.cliente || (m.ig && feed.length) ? '' : '<button class="b" data-hacer="marca-editar">Completar el perfil</button>'}</div>
      <div class="perfil"><header><span class="cara bz">${cara ? `<img src="${esc(cara)}" alt="">` : esc(m.nombre.slice(0, 1))}</span><div><b>${esc(m.ig || m.nombre)}</b>${m.ig ? `<span>${esc(m.nombre)}</span><br><a href="https://www.instagram.com/${esc(m.ig)}/" target="_blank" rel="noopener">Abrir en Instagram</a>` : ''}</div></header>
      <div class="mosaico">${plan.map(mini).join('')}${feed.map((f, i) => `<div><img src="${esc(Datos.urlDe(f))}" alt="Publicación actual ${i + 1}" loading="lazy"></div>`).join('')}</div></div></div>`;
  }
  function tarjetaPieza(p) {
    const n = msjs(p.id).filter(m => m.clase !== 'aprobo').length;
    return `<button class="pieza ${esc(p.estado)}" data-pieza="${esc(p.id)}">${portada(p)}<time>${esc(diaCorto(p))}</time><strong>${esc(p.titulo)}</strong><span class="pie">${chip(p)}${n ? `<span class="chip" style="background:var(--celeste)">${n} ${n === 1 ? 'mensaje' : 'mensajes'}</span>` : ''}</span></button>`;
  }
  // Los días de la semana en chiquito, con hoy marcado
  const tira = (d, h) => { let s = ''; for (let x = d; x <= h; x++) { const f = `${v.mes}-${dos(x)}`; s += `<span class="${f === hoy() ? 'hoy' : ''}"><small>${'DLMMJVS'[fecha(f).getDay()]}</small>${x}</span>`; } return `<div class="tira">${s}</div>`; };
  function semanas(a, me, ps) {
    const fin = new Date(a, me, 0).getDate(), tramos = [];
    for (let d = 1; d <= fin;) { const w = new Date(a, me - 1, d).getDay(), h = Math.min(fin, d + (7 - w) % 7); tramos.push([d, h]); d = h + 1; }
    return tramos.map(([d, h], i) => {
      const s = ps.filter(p => { const x = +p.fecha.slice(8); return x >= d && x <= h; });
      return `<section class="semana" id="sem-${d}"><header><h2>Semana ${i + 1}</h2><p>${d === h ? d : `${d} al ${h}`} de ${MESES[me - 1]}</p>${tira(d, h)}</header><div>${s.length ? '' : '<p class="nada">Sin contenido esta semana</p>'}${GRUPOS.map(([k, t, tipos]) => { const g = s.filter(p => tipos.includes(p.tipo)); return g.length ? `<section class="tipo ${k}"><h3>${t}</h3><div class="piezas">${g.map(tarjetaPieza).join('')}</div></section>` : ''; }).join('')}</div></section>`;
    }).join('');
  }
  function grilla(a, me, ps) {
    const fin = new Date(a, me, 0).getDate(), antes = (new Date(a, me - 1, 1).getDay() + 6) % 7, h = hoy();
    let s = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map(d => `<b><span>${d.slice(0, 3)}</span>${d.slice(3)}</b>`).join('') + '<i></i>'.repeat(antes);
    for (let d = 1; d <= fin; d++) {
      const f = `${v.mes}-${dos(d)}`;
      const del = ps.filter(p => p.fecha === f);
      s += `<div class="dia ${f === h ? 'hoy' : ''} ${f < h ? 'paso' : ''}">${v.cliente && !del.length ? `<span class="num">${d}</span>` : `<button class="num" data-dia="${f}" aria-label="${d} de ${MESES[me - 1]}${del.length ? ', ver contenido' : ', agregar contenido'}">${d}</button>`}${f === h ? '<em>Hoy</em>' : ''}${del.map(p => `<button class="ficha e-${esc(p.estado)}" data-pieza="${esc(p.id)}" title="${esc(TIPOS[p.tipo] + ': ' + p.titulo)}">${esc(p.titulo)}</button>`).join('')}</div>`;
    }
    return `<div class="grilla">${s}</div>`;
  }

  // ---------- Pieza abierta ----------
  function abrir(id) {
    if (abierta !== id) { $('v-texto').value = ''; $('v-err').textContent = ''; }
    if (abierta !== id) verPortada = false;
    abierta = id; claveVisor = '';
    pintarPieza();
    if (!$('ver').open) $('ver').showModal();
    document.querySelector('.rueda').scrollTop = 0; $('ver').scrollTop = 0;
  }
  function pintarPieza() {
    const p = E.piezas[abierta];
    if (!p) { $('ver').close(); return; }
    const suelto = Datos.idDrive(p.enlace), fs = [...(p.archivos || []), ...(suelto ? [{ drive: suelto, tipo: 'video' }] : [])], clave = JSON.stringify([p.id, fs, p.enlace, p.portada, verPortada]), tapa = p.portada && Datos.urlDe(p.portada);
    if (clave !== claveVisor) {
      claveVisor = clave;
      const link = /^https:\/\//.test(p.enlace || '') ? `<a class="${suelto ? 'enlace' : 'b mant'}" href="${esc(p.enlace)}" target="_blank" rel="noopener">${suelto ? 'Abrir en Drive' : 'Ver el video'}</a>` : '';
      const imgTapa = tapa ? `<div class="rollo"><img src="${esc(tapa)}" alt="Portada de ${esc(p.titulo)}"></div>` : '';
      $('v-visor').innerHTML = (tapa && fs.length ? `<div class="caras"><button data-cara="" aria-pressed="${!verPortada}">Video</button><button data-cara="1" aria-pressed="${verPortada}">Portada</button></div>` : '') + (tapa && (verPortada || !fs.length) ? imgTapa : fs.length ? `<div class="rollo" id="v-rollo">${fs.map((f, i) => f.tipo === 'video' && f.drive ? `<iframe src="https://drive.google.com/file/d/${esc(f.drive)}/preview" allow="autoplay; fullscreen" allowfullscreen title="Video de ${esc(p.titulo)}"></iframe>` : f.tipo === 'video' ? `<video src="${esc(Datos.urlDe(f))}" controls playsinline preload="metadata" ${tapa ? `poster="${esc(tapa)}"` : ''}></video>` : `<img src="${esc(Datos.urlDe(f))}" alt="Imagen ${i + 1} de ${esc(p.titulo)}">`).join('')}</div>` : `<p class="bz sin">${esc(p.titulo)}</p>${link ? '' : '<p>Todavía no tiene archivo</p>'}`)
        + (fs.length > 1 ? `<div class="pasos"><button data-paso="-1" aria-label="Anterior">‹</button><span>${fs.length} placas</span><button data-paso="1" aria-label="Siguiente">›</button></div>` : '') + link;
    }
    const lista = visibles(), i = lista.findIndex(x => x.id === p.id);
    $('v-cuenta').textContent = i < 0 ? '' : `${i + 1} de ${lista.length}`;
    $('v-ant').disabled = i < 1; $('v-sig').disabled = i < 0 || i === lista.length - 1;
    $('v-datos').innerHTML = `${chip(p)}<h2 id="v-titulo">${esc(p.titulo)}</h2><p class="cuando">${esc(TIPOS[p.tipo])} · ${esc(diaLargo(p))}</p>${p.copy ? `<p class="copy">${esc(p.copy)}</p><button class="mini" data-hacer="copiar">Copiar texto</button>` : ''}${p.nota && !v.cliente ? `<p class="interna"><b>Nota interna</b>\n${esc(p.nota)}</p>` : ''}`;
    const lado = v.cliente ? 'cliente' : 'pulso', ms = msjs(p.id);
    $('v-msjs').innerHTML = ms.length ? ms.map(m => { const d = new Date(m.cuando); return `<div class="msj ${m.lado === lado ? 'mio' : ''} ${esc(m.clase)}"><small>${esc(m.nombre)}${{ cambio: ' pidió cambios', aprobo: ' aprobó', version: ' subió una versión nueva' }[m.clase] || ''} · ${d.getDate()}/${d.getMonth() + 1} ${dos(d.getHours())}:${dos(d.getMinutes())}</small>${esc(m.texto)}</div>`; }).join('') : `<p style="color:var(--suave);margin-top:8px">${v.cliente ? '¿Dudas o ideas? Escribinos acá abajo.' : 'Todavía no hay mensajes.'}</p>`;
    $('v-texto').placeholder = v.cliente ? 'Escribí tu consulta, sugerencia o qué cambiarías' : 'Respondele al cliente';
    const b = (h, t, c = '') => `<button type="button" class="b ${c}" data-hacer="${h}">${t}</button>`;
    $('v-texto').hidden = v.previa;
    $('v-accs').innerHTML = v.previa ? '<p style="color:var(--suave)">Acá el cliente aprueba, pide cambios o comenta. En esta vista previa no se puede responder por él.</p>' : v.cliente
      ? (p.estado === 'aprobado' ? '' : b('aprobar', 'Aprobar', 'ok')) + b('pedir', 'Pedir cambios', 'mal') + b('comentar', 'Solo comentar')
      : b('comentar', 'Responder', 'lleno') + b('pieza-editar', p.estado === 'cambios' ? 'Subir versión nueva' : 'Editar') + (p.estado === 'borrador' ? b('mandar', 'Enviar a aprobar') : '');
  }
  const decir = (p, clase, texto) => Datos.crear('mensajes', Datos.nuevoId(), { pieza: p.id, marca: p.marca, lado: 'pulso', clase, texto });

  let ocupada = false;
  async function accion(cual) {
    const p = E.piezas[abierta], t = $('v-texto').value.trim();
    if (!p || ocupada) return;
    if (!t && (cual === 'pedir' || cual === 'comentar')) {
      $('v-err').textContent = cual === 'pedir' ? 'Contanos qué cambiarías, así lo corregimos.' : 'Escribí el mensaje primero.';
      $('v-texto').focus(); return;
    }
    ocupada = true; $('v-err').textContent = '';
    try {
      if (v.cliente) await Datos.responder(p, cual, quien(), t);
      else if (cual === 'comentar') await decir(p, 'texto', t);
      else if (cual === 'mandar') await Datos.cambiar('piezas', p.id, { estado: 'pendiente' });
      if (cual !== 'mandar') $('v-texto').value = '';
      const r = document.querySelector('.rueda'); if (cual !== 'mandar') r.scrollTop = r.scrollHeight;
    } catch (x) { $('v-err').textContent = (v.cliente && x?.message) || 'No se pudo guardar. Probá de nuevo.'; }
    ocupada = false;
  }

  // ---------- Cargar y editar piezas ----------
  function abrirForm(p) {
    editando = p ? p.id : null;
    archivos = [...(p?.archivos || [])]; portadaEd = p?.portada || null;
    const f = { tipo: 'reel', fecha: v.mes === hoy().slice(0, 7) ? hoy() : v.mes + '-01', hora: '', titulo: '', copy: '', enlace: '', nota: '', ...p };
    for (const k of ['tipo', 'fecha', 'hora', 'titulo', 'copy', 'enlace', 'nota']) $('f-' + k).value = f[k] || '';
    mostrarForm();
  }
  function mostrarForm() {
    const p = E.piezas[editando], nueva = !p || p.estado === 'borrador';
    $('f-titular').textContent = !editando ? 'Agregar contenido' : p?.estado === 'cambios' ? 'Subir versión nueva' : 'Editar contenido';
    $('f-borrar').hidden = !editando; $('f-borrador').hidden = !nueva;
    $('f-enviar').textContent = nueva || p.estado === 'cambios' ? 'Enviar a aprobar' : 'Guardar';
    $('f-err').textContent = ''; $('f-archivos').value = ''; $('f-archivos').disabled = !Datos.puedeSubir();
    pintarSubidos(); if (!$('editar').open) $('editar').showModal();
  }
  const minis = l => l.map((a, i) => `<div>${a.tipo === 'video' && !a.drive ? `<video src="${esc(Datos.urlDe(a))}#t=0.1" preload="metadata" muted></video>` : `<img src="${esc(Datos.urlDe(a))}" alt="Archivo ${i + 1}">`}<button type="button" data-quitar="${i}" aria-label="Quitar archivo ${i + 1}">×</button></div>`).join('');
  function pintarSubidos() {
    $('f-subidos').innerHTML = minis(archivos); $('f-portada-ver').innerHTML = minis(portadaEd ? [portadaEd] : []);
    $('f-bloque-portada').hidden = !['reel', 'pauta'].includes($('f-tipo').value);
  }
  $('f-tipo').onchange = pintarSubidos;
  $('f-portada-ver').onclick = e => { if (e.target.closest('button')) { portadaEd = null; pintarSubidos(); } };
  // Sube una o varias imágenes y las entrega de a una; frena el botón de guardar mientras tanto
  async function subirFotos(campo, info, frenar, listo) {
    const fallos = [], lista = [...campo.files]; frenar.forEach(b => { b.disabled = true; }); subiendo++;
    for (const [i, a] of lista.entries()) {
      info.textContent = `Subiendo ${i + 1} de ${lista.length}…`;
      try { listo(await Datos.subir(a, campo.id === 'f-portada' ? v.marca : marcaEd)); } catch (x) { fallos.push(`${a.name}: ${x?.message || 'no se pudo subir'}`); }
    }
    subiendo--; if (!subiendo) frenar.forEach(b => { b.disabled = false; });
    campo.value = ''; info.textContent = fallos.join(' ') || 'Listo, subido.';
  }
  $('f-portada').onchange = e => { const para = editando; subirFotos(e.target, $('f-portada-info'), [$('f-enviar'), $('f-borrador')], r => { if (para === editando && $('editar').open) { portadaEd = r; pintarSubidos(); } }); };
  $('f-archivos').onchange = async e => {
    const lista = [...e.target.files], para = editando, info = $('f-subida');
    subiendo++; $('f-enviar').disabled = $('f-borrador').disabled = true;
    const fallos = [];
    for (const [i, a] of lista.entries()) {
      info.textContent = `Subiendo ${i + 1} de ${lista.length}…`;
      if (a.size > 50 * 1048576) { fallos.push(`${a.name} pesa más de 50 MB: pegá el link de Drive.`); continue; }
      try { const r = await Datos.subir(a, v.marca); if (para === editando && $('editar').open) { archivos.push(r); pintarSubidos(); } }
      catch (x) { fallos.push(`${a.name}: ${x?.message || 'no se pudo subir'}`); }
    }
    subiendo--; if (!subiendo) $('f-enviar').disabled = $('f-borrador').disabled = false;
    info.textContent = fallos.join(' ') || 'Listo, archivos subidos.'; $('f-archivos').value = '';
  };
  $('f-sumar').onclick = () => {
    const id = Datos.idDrive($('f-placa').value.trim());
    if (!id) { $('f-subida').textContent = 'Ese link no es de un archivo de Drive. Copialo con "Copiar vínculo".'; return; }
    archivos.push({ drive: id, tipo: 'imagen' }); $('f-placa').value = ''; $('f-subida').textContent = 'Placa sumada. Si no se ve, revisá que en Drive esté como "Cualquier persona con el enlace".'; pintarSubidos();
  };
  async function guardar(borrador) {
    if (!$('f').reportValidity()) return;
    const d = { archivos };
    for (const k of ['tipo', 'fecha', 'hora', 'titulo', 'copy', 'enlace', 'nota']) d[k] = $('f-' + k).value.trim();
    d.portada = ['reel', 'pauta'].includes(d.tipo) ? portadaEd : null;
    if (d.enlace && !d.enlace.startsWith('https://')) { $('f-err').textContent = 'El link tiene que empezar con https://'; return; }
    const p = E.piezas[editando];
    $('f-enviar').disabled = $('f-borrador').disabled = true;
    try {
      if (!p) await Datos.crear('piezas', Datos.nuevoId(), { ...d, marca: v.marca, estado: borrador ? 'borrador' : 'pendiente', creada: Date.now() });
      else {
        // Si cambia lo que el cliente ya vio, vuelve a quedar para aprobar. Mover la fecha no.
        const otro = ['tipo', 'titulo', 'copy', 'enlace'].some(k => (p[k] || '') !== d[k]) || JSON.stringify([p.archivos || [], p.portada || null]) !== JSON.stringify([archivos, d.portada]);
        const estado = borrador ? 'borrador' : p.estado === 'borrador' || p.estado === 'cambios' || otro ? 'pendiente' : p.estado;
        await Datos.cambiar('piezas', p.id, { ...d, estado });
        if (estado === 'pendiente' && (p.estado === 'cambios' || p.estado === 'aprobado')) await decir(p, 'version', '');
      }
      v.mes = d.fecha.slice(0, 7); $('editar').close(); pintar();
    } catch { $('f-err').textContent = 'No se pudo guardar. Probá de nuevo.'; }
    $('f-enviar').disabled = $('f-borrador').disabled = false;
  }
  $('f').onsubmit = e => { e.preventDefault(); guardar(false); };
  $('f-borrador').onclick = () => guardar(true);
  $('f-cancelar').onclick = () => $('editar').close();
  $('f-subidos').onclick = e => { const b = e.target.closest('[data-quitar]'); if (b) { archivos.splice(+b.dataset.quitar, 1); pintarSubidos(); } };
  $('f-borrar').onclick = () => { $('s-err').textContent = ''; $('seguro').showModal(); };
  $('s-no').onclick = () => $('seguro').close();
  $('s-si').onclick = async () => {
    const id = editando, p = E.piezas[id];
    try {
      await Datos.borrar('piezas', id);
      Datos.borrarArchivos([...(p.archivos || []), p.portada]).catch(() => {});
      $('seguro').close(); $('editar').close(); if ($('ver').open) $('ver').close();
    } catch { $('s-err').textContent = 'No se pudo eliminar. Probá de nuevo.'; }
  };

  // ---------- Marcas ----------
  $('m-colores').innerHTML = ['Vino', 'Manteca', 'Celeste', 'Blanco', 'Marrón'].map((c, i) => `<label class="c${i}" title="${c}"><input type="radio" name="color" value="${i}" aria-label="${c}"></label>`).join('');
  function abrirMarca(id) {
    marcaEd = id; const m = E.marcas[id];
    $('m-titular').textContent = m ? 'Editar marca' : 'Agregar marca';
    $('m-nombre').value = m?.nombre || ''; $('m-ig').value = m?.ig ? '@' + m.ig : ''; $('m-err').textContent = '';
    perfilEd = m?.perfil || null; feedEd = [...(m?.feed || [])]; pintarFotosMarca();
    $('m').elements.color.value = String(m?.color ?? marcas().length % 5);
    $('m-borrar').hidden = !m || !Datos.yo()?.admin; $('m-pausar').hidden = !m; $('m-pausar').textContent = m?.pausada ? 'Reactivar' : 'Pausar';
    $('marca-d').showModal();
  }
  function pintarFotosMarca() { $('m-perfil-ver').innerHTML = minis(perfilEd ? [perfilEd] : []); $('m-feed-ver').innerHTML = minis(feedEd); }
  $('m-perfil-ver').onclick = e => { if (e.target.closest('button')) { perfilEd = null; pintarFotosMarca(); } };
  $('m-feed-ver').onclick = e => { const b = e.target.closest('button'); if (b) { feedEd.splice(+b.dataset.quitar, 1); pintarFotosMarca(); } };
  const frenoMarca = () => [$('m-guardar'), $('m-pausar')];
  $('m-perfil').onchange = e => { const para = marcaEd; subirFotos(e.target, $('m-info'), frenoMarca(), r => { if (para === marcaEd && $('marca-d').open) { perfilEd = r; pintarFotosMarca(); } }); };
  $('m-feed').onchange = e => { const para = marcaEd; subirFotos(e.target, $('m-info'), frenoMarca(), r => { if (para === marcaEd && $('marca-d').open) { feedEd.push(r); pintarFotosMarca(); } }); };
  const guardarMarca = async extra => {
    const nombre = $('m-nombre').value.trim(); if (!nombre) return;
    const ig = $('m-ig').value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
    if (ig && !/^[\w.]{1,30}$/.test(ig)) { $('m-err').textContent = 'Revisá el usuario de Instagram: va sin espacios, como @lamarca.'; return; }
    const d = { nombre, ig, perfil: perfilEd, feed: feedEd, color: +$('m').elements.color.value, ...extra };
    try {
      if (marcaEd) await Datos.cambiar('marcas', marcaEd, d);
      else await Datos.crear('marcas', Datos.nuevoId(), { ...d, orden: Date.now(), pausada: false });
      $('marca-d').close();
    } catch { $('m-err').textContent = 'No se pudo guardar. Probá de nuevo.'; }
  };
  $('m').onsubmit = e => { e.preventDefault(); guardarMarca({}); };
  $('m-pausar').onclick = () => guardarMarca({ pausada: !E.marcas[marcaEd].pausada });
  $('m-cancelar').onclick = () => $('marca-d').close();
  $('m-borrar').onclick = () => {
    const n = Object.values(E.piezas).filter(p => p.marca === marcaEd).length;
    $('b-t').textContent = `¿Eliminar ${E.marcas[marcaEd].nombre}?`;
    $('b-texto').textContent = `${n ? `Se ${n === 1 ? 'borra 1 pieza' : `borran sus ${n} piezas`} con las conversaciones` : 'No tiene contenido cargado. Se borra su calendario'} y el link del cliente deja de funcionar. No se puede recuperar. Lo que está en Drive no se toca.${n ? ' Si es por un tiempo, mejor pausala.' : ''}`;
    $('b-err').textContent = ''; $('borrar-d').showModal();
  };
  $('b-no').onclick = () => $('borrar-d').close();
  $('b-si').onclick = async () => {
    const m = E.marcas[marcaEd], fs = [m.perfil, ...(m.feed || []), ...Object.values(E.piezas).filter(p => p.marca === m.id).flatMap(p => [...(p.archivos || []), p.portada])];
    $('b-si').disabled = true;
    try { await Datos.borrar('marcas', m.id); Datos.borrarArchivos(fs).catch(() => {}); $('borrar-d').close(); $('marca-d').close(); ir('#inicio'); }
    catch { $('b-err').textContent = 'No se pudo eliminar. Probá de nuevo.'; }
    $('b-si').disabled = false;
  };

  // ---------- Equipo ----------
  $('soy').onclick = () => Datos.salir();
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'entrar' && e.target.id !== 'canjear') return;
    e.preventDefault();
    const b = e.target.querySelector('button'), email = $('i-mail').value.trim(), password = $('i-clave').value;
    b.disabled = true; $('i-err').textContent = '';
    try {
      if (e.target.id === 'canjear') { await Datos.invitacion({ token: v.invita, email, password }); await Datos.entrar(email, password); ir('#inicio'); }
      else await Datos.entrar(email, password);
    } catch (x) { if ($('i-err')) $('i-err').textContent = x.message; }
    b.disabled = false;
  });
  // Muestra un link para copiar y mandar
  const base = () => location.origin + location.pathname;
  function mostrarLink(titulo, texto, url, renovar) {
    $('l-t').textContent = titulo; $('l-texto').textContent = texto; $('l-url').value = url; $('l-err').textContent = '';
    $('l-copiar').textContent = 'Copiar link'; $('l-renovar').hidden = !renovar; $('l-renovar').textContent = 'Anular y crear otro'; $('l-renovar').dataset.paso2 = '';
    if (!$('link-d').open) $('link-d').showModal();
  }
  $('l-copiar').onclick = () => navigator.clipboard.writeText($('l-url').value).then(() => { $('l-copiar').textContent = 'Copiado'; }, () => { $('l-url').select(); $('l-err').textContent = 'Copialo a mano: ya quedó seleccionado.'; });
  $('l-cerrar').onclick = () => $('link-d').close();
  const linkCliente = async () => {
    const m = E.marcas[v.marca];
    try { mostrarLink('Link de ' + m.nombre, 'Mandáselo por WhatsApp. Ve solo su calendario, sin usuario ni contraseña. Cualquiera que tenga el link puede entrar.', base() + '#c-' + await Datos.accesoDe(m.id), true); }
    catch { $('aviso').hidden = false; }
  };
  $('l-renovar').onclick = async () => {
    if (!$('l-renovar').dataset.paso2) { $('l-renovar').dataset.paso2 = '1'; $('l-renovar').textContent = 'Sí, anular'; $('l-err').textContent = 'El link que ya mandaste deja de funcionar.'; return; }
    try { await Datos.renovarAcceso(v.marca); await linkCliente(); } catch { $('l-err').textContent = 'No se pudo anular. Probá de nuevo.'; }
  };
  function pintarGente() {
    const jefa = Datos.yo()?.admin;
    $('g-lista').innerHTML = Object.values(E.equipo).sort((a, b) => a.orden - b.orden).map(g => `<li class="${g.activo ? '' : 'baja'}"><div><b>${esc(g.nombre)}</b><small>${esc(g.rol)}${g.activo ? (g.user_id ? '' : ' · Todavía no entró') : ' · De baja'}</small></div>${jefa ? `${g.activo ? `<button type="button" class="mini" data-invitar="${esc(g.id)}">${g.user_id ? 'Link para nueva contraseña' : 'Link de invitación'}</button>` : ''}${g.id === Datos.yo().id ? '' : `<button type="button" class="mini" data-activo="${esc(g.id)}">${g.activo ? 'Dar de baja' : 'Reactivar'}</button>`}` : ''}</li>`).join('');
    $('g-sumar').hidden = !jefa; $('g-guardar').hidden = !jefa;
  }
  $('g-lista').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    $('g-err').textContent = ''; b.disabled = true;
    try {
      if (b.dataset.invitar) mostrarLink('Link para ' + E.equipo[b.dataset.invitar].nombre, 'Sirve una sola vez y vence en 7 días. Con él elige su mail y contraseña.', base() + '#invitacion-' + await Datos.crearInvitacion(b.dataset.invitar), false);
      else { await Datos.cambiar('equipo', b.dataset.activo, { activo: !E.equipo[b.dataset.activo].activo }); pintarGente(); }
    } catch (x) { $('g-err').textContent = /administradora/.test(x?.message) ? x.message : 'No se pudo hacer. Probá de nuevo.'; }
    b.disabled = false;
  };
  $('g-cancelar').onclick = () => $('gente-d').close();
  $('g').onsubmit = async e => {
    e.preventDefault();
    try { await Datos.crear('equipo', Datos.nuevoId(), { nombre: $('g-nombre').value.trim(), rol: $('g-rol').value.trim(), orden: Date.now() }); $('g').reset(); pintarGente(); }
    catch { $('g-err').textContent = 'No se pudo guardar. Probá de nuevo.'; }
  };

  // ---------- Lati ----------
  const ESPERA = 'Lati lo carga en su próxima pasada.';
  function pintarPedidos() {
    const l = Object.values(E.pedidos).sort((a, b) => b.creado.localeCompare(a.creado)).slice(0, 8);
    const cartel = { pendiente: ['pendiente', 'En espera'], trabajando: ['pendiente', 'Lo está cargando'], listo: ['aprobado', 'Listo para controlar'], error: ['cambios', 'No pudo'], deshecho: ['borrador', 'Deshecho'] };
    const html = l.map(p => `<li><b>${esc(E.marcas[p.marca]?.nombre)} · ${nombreMes(p.mes)}</b><span class="chip e-${cartel[p.estado][0]}">${cartel[p.estado][1]}</span><small>Lo pidió ${esc(p.pidio)}${p.estado === 'pendiente' ? '. ' + ESPERA : ''}</small>${p.resumen ? `<p>${esc(p.resumen)}</p>` : ''}${p.avisos.length ? `<ul>${p.avisos.map(a => `<li style="border:0;padding:2px 0">${esc(a)}</li>`).join('')}</ul>` : ''}${p.estado === 'listo' ? `<button type="button" class="mini" data-ver="${esc(p.id)}">Ver en el calendario</button><button type="button" class="mini" data-deshacer="${esc(p.id)}">Deshacer carga</button>` : ''}${p.estado === 'pendiente' || p.estado === 'error' ? `<button type="button" class="mini" data-cancelar="${esc(p.id)}">${p.estado === 'error' ? 'Quitar' : 'Cancelar pedido'}</button>` : ''}</li>`).join('') || '<li>Todavía no hay pedidos.</li>';
    if (html !== $('la-lista').antes) { $('la-lista').antes = html; $('la-lista').innerHTML = html; }
  }
  $('lati').onclick = () => {
    const h = fecha(mesInicial() + '-01'), pre = v.marca && v.mes ? v.mes : null;
    $('la-marca').innerHTML = marcas().filter(m => !m.pausada).map(m => `<option value="${esc(m.id)}" ${m.id === v.marca ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('');
    const ms = [0, 1, 2, 3].map(n => { const d = new Date(h.getFullYear(), h.getMonth() + n, 1); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}`; });
    $('la-mes').innerHTML = ms.map(m => `<option value="${m}" ${m === (pre && ms.includes(pre) && pre !== ms[0] ? pre : ms[1]) ? 'selected' : ''}>${nombreMes(m)}</option>`).join('');
    $('la-err').textContent = ''; pintarPedidos(); $('lati-d').showModal();
  };
  $('la-cerrar').onclick = () => $('lati-d').close();
  $('la').onsubmit = async e => {
    e.preventDefault();
    const carpeta = $('la-carpeta').value.trim();
    if (!/^https:\/\/drive\.google\.com\/.*(folders\/|[?&]id=)[\w-]{15,}/.test(carpeta)) { $('la-err').textContent = 'Ese link no es de una carpeta de Drive. Abrí la carpeta y copiá la dirección.'; return; }
    const marca = $('la-marca').value, mes = $('la-mes').value;
    if (Object.values(E.pedidos).some(p => p.marca === marca && p.mes === mes && ['pendiente', 'trabajando'].includes(p.estado))) { $('la-err').textContent = 'Ya hay un pedido en espera para esa marca y ese mes.'; return; }
    $('la-pedir').disabled = true; $('la-err').textContent = '';
    try { await Datos.crear('pedidos', null, { marca, mes, carpeta, plani: $('la-plani').value.trim() }); $('la-carpeta').value = $('la-plani').value = ''; pintarPedidos(); }
    catch { $('la-err').textContent = 'No se pudo guardar el pedido. Probá de nuevo.'; }
    $('la-pedir').disabled = false;
  };
  $('la-lista').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.ver) { const p = E.pedidos[d.ver]; $('lati-d').close(); ir('#marca-' + p.marca); setTimeout(() => { v.mes = p.mes; v.modo = 'semanas'; pintar(); }, 50); return; }
    if (d.deshacer && !d.seguro) { d.seguro = '1'; b.textContent = 'Sí, borrar los borradores que cargó'; return; }
    b.disabled = true;
    try { if (d.deshacer) await Datos.deshacer(d.deshacer); else await Datos.borrar('pedidos', d.cancelar); pintarPedidos(); }
    catch { $('la-err').textContent = 'No se pudo hacer. Probá de nuevo.'; b.disabled = false; }
  };

  // ---------- Eventos ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.ir) ir(d.ir);
    else if (d.pieza) {
      if (d.de) { const id = d.pieza; v.mes = null; ir('#marca-' + d.de); addEventListener('hashchange', () => { v.mes = E.piezas[id].fecha.slice(0, 7); pintar(); abrir(id); }, { once: true }); }
      else abrir(d.pieza);
    }
    else if (d.mes) { const [a, m] = v.mes.split('-').map(Number), x = new Date(a, m - 1 + +d.mes, 1); v.mes = `${x.getFullYear()}-${dos(x.getMonth() + 1)}`; pintar(); }
    else if (d.salto) { v.mes = d.salto; pintar(); }
    else if (d.dia) {
      const hay = visibles().some(p => p.fecha === d.dia);
      if (hay && (innerWidth <= 760 || v.cliente)) { v.modo = 'semanas'; pintar(); let x = +d.dia.slice(8); while (x > 0 && !$('sem-' + x)) x--; $('sem-' + x)?.scrollIntoView(); }
      else if (!v.cliente) { abrirForm(null); $('f-fecha').value = d.dia; }
    }
    else if ('cara' in d) { verPortada = !!d.cara; pintarPieza(); }
    else if (d.modo) { v.modo = d.modo; pintar(); }
    else if (d.paso) { const r = $('v-rollo'); r.scrollBy({ left: +d.paso * r.clientWidth, behavior: 'smooth' }); }
    else if (d.hacer) ({
      gente: () => { $('g').reset(); $('g-err').textContent = ''; pintarGente(); $('gente-d').showModal(); },
      'link-cliente': linkCliente, salir: () => Datos.salir(),
      'marca-nueva': () => abrirMarca(null), 'marca-editar': () => abrirMarca(v.marca),
      'pieza-nueva': () => abrirForm(null), 'pieza-editar': () => abrirForm(E.piezas[abierta]),
      limpiar: () => { v.tipo = v.estado = ''; pintar(); },
      copiar: () => navigator.clipboard.writeText(E.piezas[abierta].copy).then(() => { b.textContent = 'Copiado'; }, () => { b.textContent = 'No se pudo copiar'; }),
    }[d.hacer] || (() => accion(d.hacer)))();
  });
  $('main').addEventListener('change', e => {
    if (e.target.id === 'ver-fechas') v.fechas = e.target.checked; else if (e.target.id === 'filtro-tipo') v.tipo = e.target.value; else if (e.target.id === 'filtro-estado') v.estado = e.target.value; else return;
    const id = e.target.id; pintar(); $(id)?.focus();
  });
  const saltar = n => { const l = visibles(), x = l[l.findIndex(p => p.id === abierta) + n]; if (x) abrir(x.id); };
  $('v-ant').onclick = () => saltar(-1); $('v-sig').onclick = () => saltar(1);
  $('v-cerrar').onclick = () => $('ver').close();
  $('ver').addEventListener('close', () => { if ($('ver').open) return; abierta = null; claveVisor = ''; $('v-visor').innerHTML = ''; });
  $('ver').addEventListener('click', e => { if (e.target === $('ver')) $('ver').close(); });
  $('v-form').onsubmit = e => e.preventDefault();
  $('ir-inicio').onclick = () => { if (!v.cliente) ir('#inicio'); };
  $('volver-pulso').onclick = () => ir('#marca-' + v.marca);
  $('firma').oninput = e => anotar('pulso-firma-cliente', e.target.value);
  addEventListener('hashchange', () => { if ($('ver').open) $('ver').close(); ruta(); });

  new ResizeObserver(() => document.documentElement.style.setProperty('--tope', document.querySelector('.tope').offsetHeight + 'px')).observe(document.querySelector('.tope'));

  // Con la página abierta de un día para el otro, la marca de hoy se corre sola
  setInterval(pintar, 60000);

  ruta();
  Datos.iniciar(pintar);
}

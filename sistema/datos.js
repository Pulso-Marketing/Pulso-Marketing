// Capa de datos del Sistema Pulso: todo lo que se lee o se guarda pasa por acá (Supabase).
// La clave de abajo es pública por diseño: los permisos los controla la base.
{
  const URL_BASE = 'https://tbzvsfjtzppamgsvrbpd.supabase.co';
  const CLAVE = 'sb_publishable_sEVKadetMW3-K65QVXlnjQ_p2d1-pbO';
  const sb = window.supabase.createClient(URL_BASE, CLAVE, { auth: { detectSessionInUrl: false, storageKey: 'pulso-sesion' } });
  const estado = { marcas: {}, piezas: {}, mensajes: {}, equipo: {}, pedidos: {} };
  const porId = l => Object.fromEntries((l || []).map(x => [x.id, x]));
  const vaciar = () => { for (const k in estado) estado[k] = {}; };
  let avisar = () => {}, token = null, usuario = null, turno = 0;

  // Las consultas traen de a 1000 filas: se piden todas las páginas
  async function todo(tabla) {
    const filas = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await sb.from(tabla).select('*').order('id').range(i, i + 999);
      if (error) throw error;
      filas.push(...data);
      if (data.length < 1000) return filas;
    }
  }
  const listo = ({ data, error }) => { if (error) throw error; return data; };

  async function cargar() {
    const mio = ++turno;
    try {
      if (token) {
        const d = listo(await sb.rpc('cliente_ver', { p_token: token }));
        if (mio !== turno) return;
        if (!d) { vaciar(); Datos.modo = 'link'; return avisar(); }
        estado.marcas = { [d.marca.id]: d.marca }; estado.piezas = porId(d.piezas); estado.mensajes = porId(d.mensajes); estado.equipo = {};
        Datos.marcaLink = d.marca.id; Datos.modo = 'guardado';
      } else if (!usuario) { vaciar(); Datos.modo = 'entrada'; }
      else {
        const equipo = await todo('equipo');
        const [marcas, piezas, mensajes, pedidos] = await Promise.all(['marcas', 'piezas', 'mensajes', 'pedidos'].map(todo));
        if (mio !== turno) return;
        estado.equipo = porId(equipo); estado.marcas = porId(marcas); estado.piezas = porId(piezas); estado.mensajes = porId(mensajes); estado.pedidos = porId(pedidos);
        Datos.modo = Datos.yo() ? 'guardado' : 'sinacceso';
      }
    } catch { if (mio !== turno) return; Datos.modo = 'error'; }
    avisar();
  }

  // Achica las fotos antes de subirlas, para no llenar el espacio gratis
  async function achicar(archivo) {
    if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) return archivo;
    const img = await createImageBitmap(archivo), escala = Math.min(1, 1080 / img.width);
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
    return b && b.size < archivo.size ? b : archivo;
  }

  window.Datos = {
    estado, modo: 'cargando', marcaLink: null,
    yo: () => Object.values(estado.equipo).find(p => p.user_id && p.user_id === usuario?.id && p.activo),

    async iniciar(alCambiar) {
      avisar = alCambiar;
      const { data } = await sb.auth.getSession();
      usuario = data.session?.user || null;
      sb.auth.onAuthStateChange((_, s) => {
        const antes = usuario?.id; usuario = s?.user || null;
        if (antes !== usuario?.id && !token) setTimeout(cargar, 0);
      });
      await cargar();
      const refrescar = () => { if (!document.hidden && (token || usuario)) cargar(); };
      setInterval(refrescar, 25000);
      document.addEventListener('visibilitychange', refrescar);
    },
    // Cambia entre la vista del equipo (null) y la de un cliente (el código de su link)
    usarLink(t) {
      if (t === token) return;
      token = t; this.modo = 'cargando'; this.marcaLink = null; vaciar(); turno++; cargar();
    },

    async entrar(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.code === 'invalid_credentials' ? 'El mail o la contraseña no coinciden.' : 'No se pudo entrar. Probá de nuevo en un rato.');
    },
    salir: () => sb.auth.signOut({ scope: 'local' }),
    async invitacion(cuerpo) {
      const r = await fetch(URL_BASE + '/functions/v1/invitacion', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CLAVE }, body: JSON.stringify(cuerpo) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'No se pudo usar el link.');
      return d;
    },
    crearInvitacion: async id => listo(await sb.rpc('crear_invitacion', { p_equipo: id })),
    accesoDe: async marca => listo(await sb.from('accesos').select('token').eq('marca', marca).single()).token,
    renovarAcceso: async marca => listo(await sb.rpc('renovar_acceso', { p_marca: marca })),

    nuevoId: () => crypto.randomUUID(),
    async deshacer(id) { const n = listo(await sb.rpc('deshacer_pedido', { p_pedido: id })); await cargar(); return n; },
    async crear(col, id, datos) { listo(await sb.from(col).insert(col === 'equipo' || col === 'pedidos' ? datos : { ...datos, id })); await cargar(); },
    async cambiar(col, id, datos) {
      if (!listo(await sb.from(col).update(datos).eq('id', id).select('id')).length) throw new Error('No se guardó');
      await cargar();
    },
    async borrar(col, id) { if (!listo(await sb.from(col).delete().eq('id', id).select('id')).length) throw new Error('No se borró'); await cargar(); },
    async responder(p, accion, nombre, texto) {
      const { error } = await sb.rpc('cliente_responder', { p_token: token, p_pieza: p.id, p_version: p.version, p_accion: accion, p_nombre: nombre, p_texto: texto });
      await cargar();
      if (error) throw new Error(/version_nueva|pieza_no_disponible/.test(error.message) ? 'Pulso acaba de actualizar esta pieza. Miralo de nuevo antes de responder.' : 'No se pudo guardar. Probá de nuevo.');
    },

    puedeSubir: () => !token && !!usuario,
    async subir(archivo, marca) {
      const b = await achicar(archivo), ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' }[b.type];
      if (!ext) throw new Error('ese formato no se puede subir');
      const ruta = `${marca || 'marcas'}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from('contenido').upload(ruta, b, { contentType: b.type, cacheControl: '31536000' });
      if (error) throw new Error('no se pudo subir');
      return { ruta, tipo: b.type.startsWith('video') ? 'video' : 'imagen' };
    },
    async borrarArchivos(l) { const r = l.filter(a => a?.ruta).map(a => a.ruta); if (r.length) await sb.storage.from('contenido').remove(r); },
    idDrive: t => /^https:\/\/(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]{20,})/.exec(t || '')?.[1] || null,
    urlDe(a) {
      if (/^[\w-]{20,}$/.test(a.drive || '')) return `https://drive.google.com/thumbnail?id=${a.drive}&sz=w1080`;
      return a.ruta ? `${URL_BASE}/storage/v1/object/public/contenido/${a.ruta.split('/').map(encodeURIComponent).join('/')}` : '';
    },
  };
}

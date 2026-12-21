/**
 * Joy Eslava Virtual — cliente de sincronización multijugador (Supabase).
 *
 * - Reconexión automática con backoff exponencial + jitter.
 * - Movimiento optimista con rollback si el servidor rechaza.
 * - Buscador por @ con autocompletado (local primero, RPC después).
 * - Fallback elegante: sin red/servidor, multitud semilla local y la
 *   escena sigue viva; al volver la conexión se resincroniza sola.
 *
 * Configuración (claves públicas, nunca service_role en el navegador):
 *   new MultiplayerSync({
 *     supabaseUrl: 'https://TU-PROYECTO.supabase.co',
 *     supabaseAnonKey: 'TU_ANON_KEY_PUBLICA',
 *     sessionSlug: 'bellaqueo',
 *   })
 *
 * Eventos (CustomEvent en la instancia): 'presence', 'status', 'me', 'error'.
 * Joy Eslava, nunca nombre prohibido. Cero precios. Sin horarios ni edades inventados.
 */
import { generateSeedCrowd } from '../../scripts/seedCrowd.js';

export const HANDLE_REGEX = /^[a-z0-9_]([a-z0-9._]{0,28}[a-z0-9_])?$/;
const ZONES = ['pista', 'reservado', 'palco'];
const HEARTBEAT_MS = 30000;
const POLL_MS = 5000;
const SEARCH_DEBOUNCE_MS = 180;

/**
 * Normaliza y valida un @handle de Instagram en cliente.
 * @param {string} raw Handle con o sin @.
 * @returns {string} Handle normalizado sin @.
 * @throws {Error} Con código handle_invalid si no cumple el formato.
 */
export function normalizeHandle(raw) {
  const handle = String(raw || '').trim().replace(/^@+/, '').toLowerCase();
  if (!HANDLE_REGEX.test(handle) || handle.includes('..')) {
    const error = new Error('handle_invalid');
    error.code = 'handle_invalid';
    throw error;
  }
  return handle;
}

/**
 * Espera con promesa (para backoff y debounce).
 * @param {number} ms Milisegundos.
 * @returns {Promise<void>} Resuelve tras la espera.
 * @throws {Error} Si ms no es finito.
 */
export function sleep(ms) {
  if (!Number.isFinite(ms) || ms < 0) {
    return Promise.reject(new Error('sleep: ms no válido'));
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Cliente de presencia en tiempo real para una sesión de Joy Eslava Virtual. */
export class MultiplayerSync extends EventTarget {
  /**
   * @param {object} config Configuración.
   * @param {string} [config.supabaseUrl] URL pública del proyecto Supabase.
   * @param {string} [config.supabaseAnonKey] Clave anon/public (no service_role).
   * @param {string} [config.sessionSlug='bellaqueo'] Sesión de la sala.
   * @param {string} [config.supabaseModuleUrl] URL del módulo supabase-js.
   * @throws {Error} Si la sesión no es una de las conocidas.
   */
  constructor(config = {}) {
    super();
    const {
      supabaseUrl = '',
      supabaseAnonKey = '',
      sessionSlug = 'bellaqueo',
      supabaseModuleUrl = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm',
    } = config || {};
    if (!['cocoteo', 'bellaqueo', 'latido', 'beata'].includes(sessionSlug)) {
      throw new Error(`multiplayerSync: sesión desconocida "${sessionSlug}"`);
    }
    this.supabaseUrl = supabaseUrl.replace(/\/$/, '');
    this.supabaseAnonKey = supabaseAnonKey;
    this.sessionSlug = sessionSlug;
    this.supabaseModuleUrl = supabaseModuleUrl;
    this.client = null;
    this.channel = null;
    this.me = null;              // {avatarId, handle, clientToken, zone, spotId, x,y,z}
    this.presence = new Map();   // avatarId -> fila pública
    this.status = 'idle';        // idle|connecting|live|polling|fallback|closed
    this.reconnectAttempt = 0;
    this.heartbeatTimer = null;
    this.pollTimer = null;
    this.searchTimer = null;
    this.searchCache = new Map();
    this.closed = false;
  }

  /**
   * Emite un evento tipado a los oyentes.
   * @param {string} type Nombre del evento.
   * @param {*} detail Carga del evento.
   * @returns {void}
   * @throws {Error} Si el tipo no es texto.
   */
  emit(type, detail) {
    if (typeof type !== 'string' || !type) throw new Error('emit: tipo no válido');
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /**
   * Cambia el estado y avisa a la UI.
   * @param {string} status Nuevo estado.
   * @returns {void}
   * @throws {Error} Si el estado no es conocido.
   */
  setStatus(status) {
    const known = ['idle', 'connecting', 'live', 'polling', 'fallback', 'closed'];
    if (!known.includes(status)) throw new Error(`setStatus: estado desconocido "${status}"`);
    this.status = status;
    this.emit('status', { status, sessionSlug: this.sessionSlug });
  }

  /**
   * ¿Hay configuración de servidor utilizable?
   * @returns {boolean} True si URL y anon key están presentes.
   */
  get configured() {
    return Boolean(this.supabaseUrl && this.supabaseAnonKey);
  }

  /**
   * Carga supabase-js bajo demanda (no bloquea el primer render 3D).
   * @returns {Promise<object>} Cliente Supabase.
   * @throws {Error} Si falta configuración o el módulo no carga.
   */
  async loadClient() {
    if (this.client) return this.client;
    if (!this.configured) throw new Error('multiplayerSync: falta configuración Supabase');
    try {
      const mod = await import(/* @vite-ignore */ this.supabaseModuleUrl);
      this.client = mod.createClient(this.supabaseUrl, this.supabaseAnonKey, {
        realtime: { params: { eventsPerSecond: 20 } },
      });
      return this.client;
    } catch (cause) {
      const error = new Error('multiplayerSync: no se pudo cargar supabase-js');
      error.cause = cause;
      throw error;
    }
  }

  /**
   * Activa el fallback local: multitud semilla + tu avatar si ya entraste.
   * @param {string} [reason] Motivo para telemetría/UI.
   * @returns {Array<object>} Presencia local resultante.
   * @throws {Error} Si la semilla no se puede generar.
   */
  activateFallback(reason = 'offline') {
    try {
      const crowd = generateSeedCrowd({ count: 80, sessionSlug: this.sessionSlug });
      this.presence.clear();
      for (const avatar of crowd) {
        this.presence.set(`seed:${avatar.handle}`, {
          avatar_id: `seed:${avatar.handle}`,
          handle: avatar.handle,
          session_slug: this.sessionSlug,
          spot_id: avatar.spotId,
          zone: avatar.zone,
          x: avatar.x, y: avatar.y, z: avatar.z,
          appearance: avatar.appearance,
          dance: avatar.dance,
          is_seed: true,
        });
      }
      if (this.me) this.presence.set(this.me.avatarId, this.meRow());
      this.setStatus('fallback');
      this.emit('presence', { rows: this.rows(), fallback: true, reason });
      return this.rows();
    } catch (cause) {
      const error = new Error('multiplayerSync: fallback no disponible');
      error.cause = cause;
      throw error;
    }
  }

  /**
   * Fila pública de mi avatar para la presencia local.
   * @returns {object} Fila compatible con public_presence.
   * @throws {Error} Si aún no he entrado en la sala.
   */
  meRow() {
    if (!this.me) throw new Error('multiplayerSync: aún no has entrado');
    return {
      avatar_id: this.me.avatarId,
      handle: this.me.handle,
      session_slug: this.sessionSlug,
      spot_id: this.me.spotId,
      zone: this.me.zone,
      x: this.me.x, y: this.me.y, z: this.me.z,
      appearance: this.me.appearance || {},
      dance: this.me.dance || 0,
      is_seed: false,
      is_me: true,
    };
  }

  /**
   * Presencia actual como array (para renderizar avatares).
   * @returns {Array<object>} Filas públicas ordenadas por handle.
   */
  rows() {
    return [...this.presence.values()]
      .sort((a, b) => a.handle.localeCompare(b.handle));
  }

  /**
   * Descarga la presencia de la sesión vía REST (también sirve de polling).
   * @returns {Promise<Array<object>>} Filas vivas de la sesión.
   * @throws {Error} Si el servidor no responde.
   */
  async fetchPresence() {
    const client = await this.loadClient();
    const { data, error } = await client
      .from('public_presence')
      .select('*')
      .eq('session_slug', this.sessionSlug)
      .gt('expires_at', new Date().toISOString())
      .limit(300);
    if (error) throw new Error(`multiplayerSync: presencia ${error.message}`);
    this.presence.clear();
    for (const row of data || []) this.presence.set(row.avatar_id, row);
    if (this.me && !this.presence.has(this.me.avatarId)) {
      this.presence.set(this.me.avatarId, this.meRow());
    }
    this.emit('presence', { rows: this.rows(), fallback: false });
    return this.rows();
  }

  /**
   * Suscribe el canal Realtime de la sesión con reconexión automática.
   * @returns {Promise<void>} Resuelve al quedar suscrito o en polling.
   * @throws {Error} Solo si la instancia ya está cerrada.
   */
  async subscribe() {
    if (this.closed) throw new Error('multiplayerSync: instancia cerrada');
    if (!this.configured) { this.activateFallback('sin-configuracion'); return; }
    this.setStatus('connecting');
    try {
      const client = await this.loadClient();
      await this.fetchPresence();
      if (this.channel) await client.removeChannel(this.channel);
      this.channel = client
        .channel(`joy-room:${this.sessionSlug}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'public_presence',
          filter: `session_slug=eq.${this.sessionSlug}`,
        }, (payload) => this.applyChange(payload))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            this.reconnectAttempt = 0;
            this.stopPolling();
            this.setStatus('live');
          } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
            this.scheduleReconnect(status);
          }
        });
    } catch (error) {
      this.emit('error', { error, phase: 'subscribe' });
      this.scheduleReconnect('subscribe-failed');
    }
  }

  /**
   * Aplica un cambio Realtime a la presencia local.
   * @param {object} payload Payload de postgres_changes.
   * @returns {void}
   * @throws {Error} Si el payload no tiene forma conocida.
   */
  applyChange(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('applyChange: payload no válido');
    }
    const { eventType, new: next, old: prev } = payload;
    if (eventType === 'DELETE' && prev?.avatar_id) {
      this.presence.delete(prev.avatar_id);
    } else if (next?.avatar_id) {
      if (new Date(next.expires_at).getTime() <= Date.now()) {
        this.presence.delete(next.avatar_id);
      } else {
        this.presence.set(next.avatar_id, next);
      }
    } else {
      return;
    }
    this.emit('presence', { rows: this.rows(), fallback: false });
  }

  /**
   * Programa reconexión con backoff y, mientras tanto, polling o fallback.
   * @param {string} reason Motivo de la caída.
   * @returns {void}
   * @throws {Error} Si el motivo no es texto.
   */
  scheduleReconnect(reason) {
    if (typeof reason !== 'string') throw new Error('scheduleReconnect: motivo no válido');
    if (this.closed) return;
    this.reconnectAttempt += 1;
    const base = Math.min(30000, 1000 * 2 ** Math.min(5, this.reconnectAttempt));
    const delay = base + Math.random() * 750;
    this.startPolling();
    sleep(delay)
      .then(() => { if (!this.closed) return this.subscribe(); return undefined; })
      .catch((error) => this.emit('error', { error, phase: 'reconnect' }));
  }

  /**
   * Polling REST de respaldo mientras Realtime no está disponible.
   * @returns {void}
   * @throws {Error} Si la instancia está cerrada.
   */
  startPolling() {
    if (this.closed) throw new Error('startPolling: instancia cerrada');
    if (this.pollTimer || !this.configured) {
      if (!this.configured) this.activateFallback('sin-configuracion');
      return;
    }
    this.setStatus('polling');
    const tick = async () => {
      if (document.hidden) return;
      try {
        await this.fetchPresence();
      } catch (error) {
        this.emit('error', { error, phase: 'polling' });
        if (this.status !== 'fallback') this.activateFallback('polling-failed');
      }
    };
    tick();
    this.pollTimer = setInterval(tick, POLL_MS);
  }

  /**
   * Detiene el polling de respaldo.
   * @returns {void}
   */
  stopPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  /**
   * Entra en la sala con tu @, zona y apariencia.
   * @param {object} input {handle, zone, appearance, dance}.
   * @returns {Promise<object>} Mi avatar asignado por el servidor.
   * @throws {Error} handle_invalid | handle_taken | zone_full | rate_limited.
   */
  async join(input = {}) {
    const handle = normalizeHandle(input.handle);
    const zone = ZONES.includes(input.zone) ? input.zone : 'pista';
    if (!this.configured) {
      // Fallback elegante: entras en local, la sala se ve llena igual.
      this.me = {
        avatarId: `local:${handle}`, handle, clientToken: null,
        zone, spotId: `${zone}-local`, x: 0, y: zone === 'palco' ? 3.38 : 0,
        z: zone === 'pista' ? -2 : 4,
        appearance: input.appearance || {}, dance: input.dance || 0,
      };
      this.activateFallback('sin-configuracion');
      this.emit('me', { me: this.me, fallback: true });
      return this.me;
    }
    const client = await this.loadClient();
    const { data, error } = await client.rpc('join_room', {
      p_handle: handle,
      p_session_slug: this.sessionSlug,
      p_zone: zone,
      p_appearance: input.appearance || {},
      p_dance: input.dance || 0,
    });
    if (error) {
      const wrapped = new Error(error.message);
      wrapped.code = error.message;
      throw wrapped;
    }
    this.me = {
      avatarId: data.avatar_id,
      handle: data.handle,
      clientToken: data.client_token,
      zone: data.zone,
      spotId: data.spot_id,
      x: data.x, y: data.y, z: data.z,
      appearance: data.appearance,
      dance: data.dance,
    };
    this.presence.set(this.me.avatarId, this.meRow());
    this.startHeartbeat();
    this.emit('me', { me: this.me, fallback: false });
    this.emit('presence', { rows: this.rows(), fallback: false });
    return this.me;
  }

  /**
   * Mueve mi avatar de zona con actualización optimista y rollback.
   * @param {string} zone pista|reservado|palco.
   * @param {object} [optimistic] Posición provisional {x,y,z,spotId}.
   * @returns {Promise<object>} Mi avatar tras confirmar el servidor.
   * @throws {Error} Si no he entrado, la zona no existe o el servidor rechaza.
   */
  async move(zone, optimistic = null) {
    if (!this.me) throw new Error('multiplayerSync: entra antes de moverte');
    if (!ZONES.includes(zone)) throw new Error(`multiplayerSync: zona desconocida "${zone}"`);
    const previous = { ...this.me };
    if (optimistic) {
      Object.assign(this.me, optimistic, { zone });
      this.presence.set(this.me.avatarId, this.meRow());
      this.emit('presence', { rows: this.rows(), optimistic: true });
    }
    if (!this.configured || !this.me.clientToken) {
      this.me.zone = zone;
      this.presence.set(this.me.avatarId, this.meRow());
      this.emit('presence', { rows: this.rows(), fallback: true });
      return this.me;
    }
    try {
      const client = await this.loadClient();
      const { data, error } = await client.rpc('move_avatar', {
        p_avatar_id: this.me.avatarId,
        p_client_token: this.me.clientToken,
        p_zone: zone,
        p_spot_id: optimistic?.spotId && !String(optimistic.spotId).endsWith('-local')
          ? optimistic.spotId : null,
      });
      if (error) throw new Error(error.message);
      Object.assign(this.me, {
        zone: data.zone, spotId: data.spot_id,
        x: data.x, y: data.y, z: data.z,
      });
      this.presence.set(this.me.avatarId, this.meRow());
      this.emit('presence', { rows: this.rows(), fallback: false });
      return this.me;
    } catch (error) {
      this.me = previous; // rollback optimista
      this.presence.set(this.me.avatarId, this.meRow());
      this.emit('presence', { rows: this.rows(), rollback: true });
      this.emit('error', { error, phase: 'move' });
      throw error;
    }
  }

  /**
   * Buscador por @ con autocompletado: local instantáneo + RPC con debounce.
   * @param {string} query Texto buscado, con o sin @.
   * @returns {Promise<Array<object>>} Coincidencias ordenadas.
   * @throws {Error} Si la consulta no es texto.
   */
  async search(query) {
    if (typeof query !== 'string') throw new Error('search: consulta no válida');
    const q = query.trim().replace(/^@+/, '').toLowerCase();
    if (!q) return [];
    const local = this.rows()
      .filter((row) => row.handle.includes(q))
      .sort((a, b) => Number(b.handle.startsWith(q)) - Number(a.handle.startsWith(q)))
      .slice(0, 8);
    if (!this.configured) return local;
    if (this.searchCache.has(q)) return this.searchCache.get(q);
    clearTimeout(this.searchTimer);
    return new Promise((resolve) => {
      this.searchTimer = setTimeout(async () => {
        try {
          const client = await this.loadClient();
          const { data, error } = await client.rpc('search_handles', {
            p_query: q, p_session_slug: this.sessionSlug, p_limit: 8,
          });
          if (error) throw new Error(error.message);
          const merged = [...(data || [])];
          for (const row of local) {
            if (!merged.some((r) => r.handle === row.handle)) merged.push(row);
          }
          const result = merged.slice(0, 8);
          this.searchCache.set(q, result);
          resolve(result);
        } catch (error) {
          this.emit('error', { error, phase: 'search' });
          resolve(local); // fallback: lo local sigue sirviendo
        }
      }, SEARCH_DEBOUNCE_MS);
    });
  }

  /**
   * Heartbeat de presencia cada 30 s (expiración servidor: 90 s).
   * @returns {void}
   * @throws {Error} Si no he entrado con token de servidor.
   */
  startHeartbeat() {
    if (!this.me?.clientToken) return;
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(async () => {
      try {
        const client = await this.loadClient();
        const { error } = await client.rpc('heartbeat_avatar', {
          p_avatar_id: this.me.avatarId,
          p_client_token: this.me.clientToken,
        });
        if (error) throw new Error(error.message);
      } catch (error) {
        this.emit('error', { error, phase: 'heartbeat' });
        this.scheduleReconnect('heartbeat-failed');
      }
    }, HEARTBEAT_MS);
  }

  /**
   * Detiene el heartbeat.
   * @returns {void}
   */
  stopHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  /**
   * Cambia de sesión: sale de la actual y resuscribe la nueva.
   * @param {string} sessionSlug Nueva sesión.
   * @returns {Promise<void>}
   * @throws {Error} Si la sesión no es conocida.
   */
  async setSession(sessionSlug) {
    if (!['cocoteo', 'bellaqueo', 'latido', 'beata'].includes(sessionSlug)) {
      throw new Error(`multiplayerSync: sesión desconocida "${sessionSlug}"`);
    }
    await this.leave().catch(() => undefined);
    this.sessionSlug = sessionSlug;
    this.searchCache.clear();
    await this.subscribe();
  }

  /**
   * Sale de la sala liberando el sitio al instante.
   * @returns {Promise<boolean>} True si el servidor confirmó la salida.
   * @throws {Error} Si el servidor rechaza por token no válido.
   */
  async leave() {
    this.stopHeartbeat();
    if (!this.me) return false;
    const me = this.me;
    this.me = null;
    this.presence.delete(me.avatarId);
    this.emit('presence', { rows: this.rows() });
    if (!this.configured || !me.clientToken) return true;
    const client = await this.loadClient();
    const { data, error } = await client.rpc('leave_room', {
      p_avatar_id: me.avatarId,
      p_client_token: me.clientToken,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  }

  /**
   * Cierra cliente, canal y temporizadores (salida de página).
   * @returns {Promise<void>}
   * @throws {Error} Si el canal no se puede retirar.
   */
  async close() {
    this.closed = true;
    this.stopHeartbeat();
    this.stopPolling();
    clearTimeout(this.searchTimer);
    try {
      await this.leave().catch(() => undefined);
      if (this.client && this.channel) {
        await this.client.removeChannel(this.channel);
      }
    } catch (cause) {
      const error = new Error('multiplayerSync: error al cerrar');
      error.cause = cause;
      throw error;
    } finally {
      this.channel = null;
      this.setStatus('closed');
    }
  }
}

export default MultiplayerSync;

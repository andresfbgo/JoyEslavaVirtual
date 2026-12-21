/**
 * RadioJoyPlayer.js — Radio Joy 00:00–06:00, reproductor plegable inferior.
 * Embeds finos oficiales de Spotify por sesión. JS puro, sin precios.
 */
export const RADIO_JOY_TRACKS = Object.freeze({
  'Cocoteo FM': [
    { title: 'Todo de Ti', artist: 'Rauw Alejandro', spotifyId: '3rdAz1fbUfZxYgaCviYhRo' },
  ],
  'BellaqueoLab': [
    { title: 'Siente el Boom', artist: 'Tito El Bambino ft. Randy', spotifyId: '4BW9qfC4Gf81ph5BTJt062' },
    { title: "Pa' que retozen", artist: 'Tego Calderón', spotifyId: '5YJ4BVvTFmVCxUyhKejHfR' },
    { title: 'Como Antes', artist: 'Yandel ft. Wisin', spotifyId: '5YzA563GXTuwQaRq24z1k5' },
  ],
  'Latido Latino': [
    { title: 'BbY WOW', artist: 'KAROL G, Judeline, rusowsky', spotifyId: '11vsbIlxLB1ojx2sNqhU0Q' },
    { title: 'La Mudanza (Tech House)', artist: 'Tom Gasco', spotifyId: '5ZJhKQIP77l8bMWgKcXPET' },
  ],
  'La Beata': [
    { title: 'Masud', artist: 'Aaar, Dj Jean Paredes', spotifyId: '0NHmcKIeA1Pr29WY8cNIW5' },
    { title: 'Taka Ta', artist: 'GOLDBAUM', spotifyId: '5ExpFaq7M55O2ZtPrh6TWD' },
    { title: 'Mirror', artist: 'PaulWetz', spotifyId: '4bH6TFMxBh38mBJ1RLqGVf' },
    { title: 'AYE AYA', artist: 'Travmkind', spotifyId: '4fqJYkizds1duJzvqLdJs4' },
  ],
});

export class RadioJoyPlayer {
  /**
   * @param {HTMLElement} container
   * @param {{session?: string, tracks?: object}} [options]
   */
  constructor(container, options = {}) {
    if (!container) throw new Error('RadioJoyPlayer: falta contenedor');
    this.container = container;
    this.tracks = options.tracks || RADIO_JOY_TRACKS;
    this.session = options.session || 'BellaqueoLab';
    this.open = false; this._abort = new AbortController();
    this._render();
  }

  /** @returns {void} */
  _render() {
    try {
      this.container.innerHTML = '';
      this.root = document.createElement('section');
      this.root.className = 'joy-radio is-collapsed';
      this.root.setAttribute('aria-label', 'Radio Joy, de 00:00 a 06:00');
      this.toggle = document.createElement('button');
      this.toggle.type = 'button'; this.toggle.className = 'joy-radio__toggle';
      this.toggle.setAttribute('aria-expanded', 'false');
      this.body = document.createElement('div'); this.body.className = 'joy-radio__body';
      this.list = document.createElement('div'); this.list.className = 'joy-radio__list';
      this.frameWrap = document.createElement('div'); this.frameWrap.className = 'joy-radio__frame';
      this.body.append(this.list, this.frameWrap);
      this.root.append(this.toggle, this.body);
      this.container.appendChild(this.root);
      this.toggle.addEventListener('click', () => this.setOpen(!this.open), { signal: this._abort.signal });
      this.setSession(this.session);
    } catch (error) { console.error('[RadioJoyPlayer] render', error); throw error; }
  }

  /**
   * Abre o pliega el reproductor.
   * @param {boolean} open
   * @returns {void}
   */
  setOpen(open) {
    try {
      this.open = Boolean(open);
      this.root.classList.toggle('is-collapsed', !this.open);
      this.toggle.setAttribute('aria-expanded', String(this.open));
      this._label();
    } catch (error) { console.error('[RadioJoyPlayer] setOpen', error); }
  }

  /** @returns {void} */
  _label() {
    this.toggle.textContent = `Radio Joy · ${this.session} · 00:00–06:00 ${this.open ? '▾' : '▴'}`;
  }

  /**
   * Cambia la sesión y su lista.
   * @param {string} session
   * @returns {void}
   */
  setSession(session) {
    try {
      if (!this.tracks[session]) throw new Error('Sesión no reconocida: ' + session);
      this.session = session; this._label();
      this.list.innerHTML = '';
      for (const track of this.tracks[session]) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'joy-radio__track';
        b.textContent = `${track.title} — ${track.artist}`;
        b.addEventListener('click', () => this.play(track), { signal: this._abort.signal });
        this.list.appendChild(b);
      }
    } catch (error) { console.error('[RadioJoyPlayer] setSession', error); }
  }

  /**
   * Reproduce un tema con embed fino de Spotify.
   * @param {{title:string, artist:string, spotifyId:string}} track
   * @returns {void}
   */
  play(track) {
    try {
      if (!/^[A-Za-z0-9]{22}$/.test(track.spotifyId)) throw new Error('ID Spotify no válido');
      this.setOpen(true);
      const iframe = document.createElement('iframe');
      iframe.src = `https://open.spotify.com/embed/track/${track.spotifyId}?utm_source=generator&theme=0`;
      iframe.width = '100%'; iframe.height = '152'; iframe.loading = 'lazy';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      // iOS/IG WebView: el embed solo suena tras toque del usuario; nunca autoplay al cargar.
      iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      iframe.sandbox = 'allow-scripts allow-same-origin allow-popups'; iframe.title = `${track.title} — ${track.artist} en Spotify`;
      this.frameWrap.replaceChildren(iframe);
    } catch (error) { console.error('[RadioJoyPlayer] play', error); }
  }

  /** @returns {void} */
  destroy() {
    try { this._abort.abort(); this.frameWrap?.querySelectorAll('iframe').forEach(f => { f.src = 'about:blank'; f.remove(); }); this.container.innerHTML = ''; }
    catch (error) { console.error('[RadioJoyPlayer] destroy', error); }
  }
}
export default RadioJoyPlayer;

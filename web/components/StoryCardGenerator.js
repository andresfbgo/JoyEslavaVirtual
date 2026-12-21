/**
 * StoryCardGenerator.js — Tarjeta 1080x1920 para Instagram Stories.
 * Captura el render Three.js, compone fondo oscuro elegante, marco dorado,
 * tipografía romana, @usuario, zona, sesión y mención @joyeslavareservas.
 * Descarga PNG y Web Share API en móvil. Sin precios.
 */
export class StoryCardGenerator {
  /**
   * @param {{renderer?: object, width?: number, height?: number}} [options]
   */
  constructor(options = {}) {
    this.renderer = options.renderer || null;
    this.width = options.width || 1080;
    this.height = options.height || 1920;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) throw new Error('StoryCardGenerator: Canvas 2D no disponible');
  }

  /**
   * Captura el canvas de Three.js como imagen.
   * @returns {Promise<HTMLImageElement|null>} Imagen capturada o null.
   */
  async captureScene() {
    try {
      const src = this.renderer?.domElement;
      if (!src) return null;
      // Sin preserveDrawingBuffer hay que capturar en el mismo frame del render.
      if (this.renderer._joyScene && this.renderer._joyCamera) this.renderer.render(this.renderer._joyScene, this.renderer._joyCamera);
      let url;
      try { url = src.toDataURL('image/png'); }
      catch (e) { if (e?.name === 'SecurityError') { console.warn('[StoryCardGenerator] canvas tainted por CORS: tarjeta sin captura'); return null; } throw e; }
      return await this._loadImage(url);
    } catch (error) {
      console.error('[StoryCardGenerator] captureScene', error);
      return null;
    }
  }

  /**
   * Carga una imagen desde data URL.
   * @param {string} url
   * @returns {Promise<HTMLImageElement>}
   */
  _loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo cargar la captura'));
      img.src = url;
    });
  }

  /**
   * Dibuja la tarjeta completa.
   * @param {{username: string, zone: string, session: string, sceneImage?: HTMLImageElement|null}} data
   * @returns {HTMLCanvasElement} Canvas compuesto.
   */
  compose(data = {}) {
    try {
      const { ctx, width: W, height: H } = this;
      const username = String(data.username || 'tu.usuario').replace(/^@/, '');
      const zone = data.zone || 'Pista';
      const session = data.session || 'Joy Eslava';
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#171208'); grad.addColorStop(0.55, '#070605'); grad.addColorStop(1, '#120d06');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      if (data.sceneImage) {
        ctx.save(); ctx.globalAlpha = 0.82;
        const scale = Math.max(W / data.sceneImage.width, (H * 0.62) / data.sceneImage.height);
        const w = data.sceneImage.width * scale, h = data.sceneImage.height * scale;
        ctx.drawImage(data.sceneImage, (W - w) / 2, 250, w, h); ctx.restore();
        const fade = ctx.createLinearGradient(0, 900, 0, 1450);
        fade.addColorStop(0, 'rgba(7,6,5,0)'); fade.addColorStop(1, 'rgba(7,6,5,0.96)');
        ctx.fillStyle = fade; ctx.fillRect(0, 900, W, 550);
      }
      ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 4; ctx.strokeRect(42, 42, W - 84, H - 84);
      ctx.strokeStyle = 'rgba(201,164,92,.45)'; ctx.lineWidth = 1.5; ctx.strokeRect(60, 60, W - 120, H - 120);
      ctx.textAlign = 'center'; ctx.fillStyle = '#e8cf9a';
      ctx.font = '600 54px Cinzel, "Times New Roman", serif';
      ctx.fillText('JOY ESLAVA', W / 2, 165);
      ctx.font = '400 30px Cinzel, "Times New Roman", serif'; ctx.fillStyle = '#b9a071';
      ctx.fillText('T E A T R O   E S L A V A', W / 2, 218);
      ctx.fillStyle = '#f4e7c8'; ctx.font = '700 76px system-ui, sans-serif';
      ctx.fillText('@' + username, W / 2, 1435);
      ctx.font = '500 44px system-ui, sans-serif'; ctx.fillStyle = '#e8cf9a';
      ctx.fillText(zone + ' · ' + session, W / 2, 1525);
      ctx.font = '400 36px system-ui, sans-serif'; ctx.fillStyle = '#cfc4ab';
      ctx.fillText('Joy Eslava · C/ Arenal 11', W / 2, 1625);
      ctx.fillText('@joyeslavareservas', W / 2, 1695);
      ctx.font = 'italic 400 32px Georgia, serif'; ctx.fillStyle = '#9d8d68';
      ctx.fillText('¿Estás tú en la pista?', W / 2, 1795);
      return this.canvas;
    } catch (error) {
      console.error('[StoryCardGenerator] compose', error);
      throw error;
    }
  }

  /**
   * Genera el PNG como Blob.
   * @param {object} data Datos de compose().
   * @returns {Promise<Blob>}
   */
  async toBlob(data) {
    try {
      if (!data.sceneImage) data.sceneImage = await this.captureScene();
      this.compose(data);
      return await new Promise((resolve, reject) =>
        this.canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNG vacío')), 'image/png'));
    } catch (error) { console.error('[StoryCardGenerator] toBlob', error); throw error; }
  }

  /**
   * Descarga la tarjeta.
   * @param {object} data
   * @returns {Promise<void>}
   */
  async download(data) {
    try {
      const blob = await this.toBlob(data);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'joy-eslava-virtual-story.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (error) { console.error('[StoryCardGenerator] download', error); throw error; }
  }

  /**
   * Comparte con Web Share API; si no existe, descarga.
   * @param {object} data
   * @returns {Promise<'shared'|'downloaded'>}
   */
  async share(data) {
    try {
      const blob = await this.toBlob(data);
      const file = new File([blob], 'joy-eslava-virtual-story.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Joy Eslava Virtual', text: '@joyeslavareservas' });
        return 'shared';
      }
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000); return 'downloaded';
    } catch (error) {
      if (error?.name === 'AbortError') return 'downloaded';
      console.error('[StoryCardGenerator] share', error); throw error;
    }
  }

  /**
   * Crea botones de descarga/compartir enlazados.
   * @param {HTMLElement} container
   * @param {() => object} getData
   * @returns {HTMLElement}
   */
  mountButtons(container, getData) {
    try {
      const wrap = document.createElement('div'); wrap.className = 'joy-story-actions';
      const dl = document.createElement('button'); dl.type = 'button'; dl.textContent = 'Descargar story';
      const sh = document.createElement('button'); sh.type = 'button'; sh.textContent = 'Compartir';
      dl.addEventListener('click', () => this.download(getData()).catch(() => {}));
      sh.addEventListener('click', () => this.share(getData()).catch(() => {}));
      wrap.append(dl, sh); container.appendChild(wrap); return wrap;
    } catch (error) { console.error('[StoryCardGenerator] mountButtons', error); throw error; }
  }
}
export default StoryCardGenerator;

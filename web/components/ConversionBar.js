/**
 * ConversionBar.js — Entradas anticipadas Fourvenues + mesas por WhatsApp.
 * Enlaces configurables por sesión. Cero precios.
 */
export const FOURVENUES_BASE = 'https://site.fourvenues.com/es/andresfbgo/events/';
export const DEFAULT_TICKET_LINKS = Object.freeze({
  'Cocoteo FM': FOURVENUES_BASE + 'L33L',
  'BellaqueoLab': FOURVENUES_BASE + 'O5OS',
  'Latido Latino': FOURVENUES_BASE + 'RJ9M',
  'La Beata': FOURVENUES_BASE + 'AQ4E',
});
export const WHATSAPP_NUMBER = '34658275490';
import { withAttribution, attributionRef } from '../services/attribution.js';

export class ConversionBar {
  /**
   * @param {HTMLElement} container
   * @param {{ticketLinks?: object, whatsapp?: string, session?: string, zone?: string}} [options]
   */
  constructor(container, options = {}) {
    if (!container) throw new Error('ConversionBar: falta contenedor');
    this.container = container;
    this.ticketLinks = { ...DEFAULT_TICKET_LINKS, ...(options.ticketLinks || {}) };
    this.whatsapp = String(options.whatsapp || WHATSAPP_NUMBER).replace(/\D/g, '');
    this.session = options.session || 'BellaqueoLab';
    this.zone = options.zone || 'Pista';
    this.attribution = options.attribution || {};
    this._render();
  }

  /** @returns {void} */
  _render() {
    try {
      this.container.innerHTML = '';
      this.root = document.createElement('nav');
      this.root.className = 'joy-conversion';
      this.root.setAttribute('aria-label', 'Entradas y mesas Joy Eslava');
      this.tickets = document.createElement('a');
      this.tickets.className = 'joy-conversion__btn joy-conversion__btn--gold';
      this.tickets.textContent = 'Entradas anticipadas';
      this.tickets.target = '_blank'; this.tickets.rel = 'noopener noreferrer';
      this.tables = document.createElement('button');
      this.tables.type = 'button'; this.tables.className = 'joy-conversion__btn';
      this.tables.textContent = 'Mesas por WhatsApp';
      this.tables.addEventListener('click', () => this.openModal());
      this.root.append(this.tickets, this.tables);
      this.container.appendChild(this.root);
      this._buildModal();
      this.update({});
    } catch (error) { console.error('[ConversionBar] render', error); throw error; }
  }

  /** @returns {void} */
  _buildModal() {
    try {
      this.modal = document.createElement('div');
      this.modal.className = 'joy-modal'; this.modal.hidden = true;
      this.modal.setAttribute('role', 'dialog'); this.modal.setAttribute('aria-modal', 'true');
      this.modal.innerHTML = `
        <div class="joy-modal__card">
          <h2 class="joy-modal__title">JOY ESLAVA</h2>
          <p class="joy-modal__text"></p>
          <a class="joy-conversion__btn joy-conversion__btn--gold joy-modal__wa" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
          <button type="button" class="joy-conversion__btn joy-modal__close">Cerrar</button>
        </div>`;
      this.modal.querySelector('.joy-modal__close')
        .addEventListener('click', () => this.closeModal());
      this.modal.addEventListener('click', e => { if (e.target === this.modal) this.closeModal(); });
      document.body.appendChild(this.modal);
    } catch (error) { console.error('[ConversionBar] modal', error); throw error; }
  }

  /**
   * Actualiza sesión/zona miradas y enlaces.
   * @param {{session?: string, zone?: string}} state
   * @returns {void}
   */
  update(state = {}) {
    try {
      if (state.session) this.session = state.session;
      if (state.zone) this.zone = state.zone;
      if (state.attribution) this.attribution = state.attribution;
      const raw = this.ticketLinks[this.session] || FOURVENUES_BASE;
      this.tickets.href = /^https:\/\/site\.fourvenues\.com\//.test(raw) ? raw : FOURVENUES_BASE;
      this.tickets.setAttribute('aria-label', `Entradas anticipadas ${this.session} en Fourvenues`);
    } catch (error) { console.error('[ConversionBar] update', error); }
  }

  /**
   * URL de WhatsApp con mensaje pre-rellenado.
   * @returns {string}
   */
  whatsappUrl() {
    try {
      const text = `Hola, quiero información de mesas en Joy Eslava para ${this.session}. Estaba mirando la zona: ${this.zone}. Ref: ${attributionRef(this.attribution)}.`;
      return `https://wa.me/${this.whatsapp}?text=${encodeURIComponent(text)}`;
    } catch (error) { console.error('[ConversionBar] whatsappUrl', error); return `https://wa.me/${this.whatsapp}`; }
  }

  /** @returns {void} */
  openModal() {
    try {
      this.modal.querySelector('.joy-modal__text').textContent =
        `${this.session} · ${this.zone}. Te atendemos por WhatsApp para mesas y reservados.`;
      this.modal.querySelector('.joy-modal__wa').href = this.whatsappUrl();
      this.modal.hidden = false; document.body.style.overflow = 'hidden'; this._esc = e => { if (e.key === 'Escape') this.closeModal(); }; addEventListener('keydown', this._esc);
      this.modal.querySelector('.joy-modal__wa').focus();
    } catch (error) { console.error('[ConversionBar] openModal', error); }
  }

  /** @returns {void} */
  closeModal() {
    try { this.modal.hidden = true; document.body.style.overflow = ''; removeEventListener('keydown', this._esc); this.tables.focus(); }
    catch (error) { console.error('[ConversionBar] closeModal', error); }
  }

  /** @returns {void} */
  destroy() {
    try { document.body.style.overflow = ''; removeEventListener('keydown', this._esc); this.modal.remove(); this.container.innerHTML = ''; }
    catch (error) { console.error('[ConversionBar] destroy', error); }
  }
}
export default ConversionBar;

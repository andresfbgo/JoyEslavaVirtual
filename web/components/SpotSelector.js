/**
 * SpotSelector.js — Selector Pista/Reservado/Palco.
 */
export const ZONES = ['pista', 'reservado', 'palco'];
export class SpotSelector {
  /** @param {Document|HTMLElement} root Raíz con radios name=zone. */
  constructor(root = document) { this.root = root; }
  /** @returns {string} Zona elegida validada. */
  zone() { const z = this.root.querySelector('input[name="zone"]:checked')?.value;
    if (!ZONES.includes(z)) throw new Error('SpotSelector: zona no válida'); return z; }
  /** @param {string} z Zona. @returns {string} Etiqueta visible. */
  label(z = this.zone()) { return z[0].toUpperCase() + z.slice(1); }
}
export default SpotSelector;

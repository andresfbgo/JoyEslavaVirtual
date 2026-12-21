/**
 * OnboardingModal.js — Entrada rápida con @ de Instagram sobre la sala viva.
 */
import { normalizeHandle } from '../services/multiplayerSync.js';
export class OnboardingModal {
  /** @param {HTMLElement} input Campo del @. @param {(handle:string)=>void} onSubmit Callback. */
  constructor(input, onSubmit) {
    if (!input || typeof onSubmit !== 'function') throw new Error('OnboardingModal: input/callback requeridos');
    this.input = input; this.onSubmit = onSubmit;
  }
  /** @returns {string} Handle sanitizado. @throws {Error} Si no es válido. */
  handle() { return normalizeHandle(this.input.value); }
  /** Valida y entrega el handle. @returns {string} */
  submit() { const h = this.handle(); this.onSubmit(h); return h; }
}
export default OnboardingModal;

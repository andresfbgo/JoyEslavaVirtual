/**
 * AvatarEditorModal.js — Editor en vivo piel/pelo/outfit/gafas.
 */
import { HAIR_TYPES, OUTFITS, GLASSES_TYPES } from '../scene/AvatarFactory.js';
export class AvatarEditorModal {
  /** @param {object} els Selects skin/hair/outfit/glasses. @param {(o:object)=>void} onChange */
  constructor(els, onChange) {
    this.els = els; this.onChange = onChange;
    const fill = (el, values, label) => values.forEach((v) => el.add(new Option(label ? label(v) : v, v)));
    fill(els.skin, [0,1,2,3,4,5], (v) => 'Tono ' + (v + 1));
    fill(els.hair, HAIR_TYPES); fill(els.outfit, OUTFITS); fill(els.glasses, GLASSES_TYPES);
    for (const el of Object.values(els)) el.addEventListener('change', () => this.onChange?.(this.options()));
  }
  /** @returns {object} Opciones AvatarFactory. */
  options() { return { skin: +this.els.skin.value, hairType: this.els.hair.value,
    outfit: this.els.outfit.value, glasses: Boolean(this.els.glasses.value),
    glassesType: this.els.glasses.value || undefined }; }
}
export default AvatarEditorModal;

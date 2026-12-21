/**
 * TopHud.js — Buscador @ con autocompletado, sesiones y compartir Story.
 */
export class TopHud {
  /** @param {object} els {search,searchBtn,results,sessionButtons,shareBtn} @param {object} cb Callbacks. */
  constructor(els, cb) { this.els = els; this.cb = cb;
    els.searchBtn.addEventListener('click', () => cb.onSearch(els.search.value));
    els.search.addEventListener('input', () => cb.onSuggest?.(els.search.value));
    els.shareBtn?.addEventListener('click', () => cb.onShare?.());
    els.sessionButtons.forEach((btn) => btn.addEventListener('click', () => cb.onSession(btn)));
  }
  /** @param {string[]} handles Sugerencias. @param {(h:string)=>void} pick */
  suggestions(handles, pick) { this.els.results.replaceChildren(...handles.map((h) => {
    const li = document.createElement('li'); const b = document.createElement('button');
    b.type = 'button'; b.textContent = '@' + h; b.addEventListener('click', () => pick(h));
    li.append(b); return li; })); }
  /** @param {string} key Sesión activa. */
  markSession(key) { this.els.sessionButtons.forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.session === key))); }
}
export default TopHud;

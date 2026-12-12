import { $, esc } from '../lib/dom'
import { createInvite, errorText, listInvites, listMembers } from '../lib/user'

export default function admin(el: HTMLElement) {
  el.innerHTML = `
  <h1>Einladungen</h1>
  <p class="sub">Jeder Key funktioniert genau einmal. Gib ihn an einen Freund weiter, damit er sich registrieren kann.</p>
  <button class="pri full" id="new">Neuen Key erzeugen</button>
  <p class="note" id="msg" role="status"></p>
  <h2>Keys</h2>
  <div id="keys" class="card"><span class="muted">Lädt …</span></div>
  <h2>Nutzer</h2>
  <div id="users" class="card"><span class="muted">Lädt …</span></div>`

  const fmt = (d: string) => new Date(d).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })
  const refresh = async () => {
    try {
      const [keys, users] = await Promise.all([listInvites(), listMembers()])
      $('#keys', el).innerHTML = keys.length
        ? `<table>${keys.map(k => `<tr><td class="t" style="font-size:17px;letter-spacing:.04em;${k.redeemed_at ? 'color:var(--muted)' : 'color:var(--go);user-select:all'}">${esc(k.key)}</td><td class="n muted">${k.redeemed_at ? esc(k.redeemed?.name ?? '?') + ' · ' + fmt(k.redeemed_at) : 'frei'}</td></tr>`).join('')}</table>`
        : '<span class="muted">Noch keine Keys</span>'
      $('#users', el).innerHTML = users.map(u => `<div class="row" style="margin:6px 0"><span>${esc(u.name)}</span>${u.is_admin ? '<span class="chip on">Admin</span>' : ''}</div>`).join('')
    } catch (e) {
      $('#keys', el).innerHTML = `<span style="color:var(--bad)">${esc(errorText(e))}</span>`
    }
  }
  $('#new', el).onclick = async () => {
    const msg = $('#msg', el)
    try {
      const k = await createInvite()
      try { await navigator.clipboard.writeText(k); msg.textContent = `${k} erzeugt und kopiert` } catch { msg.textContent = `${k} erzeugt` }
      void refresh()
    } catch (e) {
      msg.textContent = errorText(e)
    }
  }
  void refresh()
}

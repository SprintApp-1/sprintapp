import { $, esc, num } from '../lib/dom'
import { demoUsers } from '../lib/demo'
import { go } from '../lib/router'
import { logout, profile } from '../lib/user'

export default function group(el: HTMLElement) {
  el.innerHTML = `
  <h1>Dienstagsläufer</h1>
  <p class="sub">${demoUsers.length} Mitglieder · Invite-Key <b style="color:var(--go)">GRP-7QX2</b></p>
  <div class="card">
   <h2 style="margin-top:0">Mitglieder</h2>
   ${demoUsers.map(u => `<div class="row" style="margin:8px 0"><div class="av" style="background:${u.color}">${esc(u.name[0])}</div><div class="grow">${esc(u.name)}${u.admin ? ' <span class="muted">· Admin</span>' : ''}</div><span class="t">${num(u.best100)}</span></div>`).join('')}
   <p class="muted">Bestzeiten über 100 m</p>
  </div>
  <button class="pri full" data-go="session">Neue Session starten</button>
  ${profile?.is_admin ? '<button class="ghost full" style="margin-top:8px" data-go="admin">Freund per Key einladen</button>' : ''}
  <h2>Gruppen</h2>
  <div class="card row"><span>Dienstagsläufer</span><span class="chip on">aktiv</span></div>
  <div class="card row"><span>Uni Sprint AG</span><span class="chip">3 Mitglieder</span></div>
  <button class="full" style="margin-top:2px">+ Neue Gruppe</button>
  <button class="ghost full" style="margin-top:18px" id="logout">Abmelden</button>`
  $('#logout', el).onclick = async () => { await logout(); go('login') }
}

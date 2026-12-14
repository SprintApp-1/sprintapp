import { $, esc, num } from '../lib/dom'
import { avatar, myGroups, type Group, type Member } from '../lib/groups'
import { groupData, type RelayRow, type RunRow, type SessionRow } from '../lib/stats'
import { fmtM } from '../lib/forms'
import { distOrder, relayLegs } from '../lib/modes'
import { avatarFromFile, errorText, profile, setMyAvatar, setMyName } from '../lib/user'
import { allShoes, shoeBadge, type Shoe } from '../lib/shoes'
import { go } from '../lib/router'

// Ticket 23: Profil einer Person. Eigenes Profil: Name und Bild aendern.

let openId: string | null = null
/** Profil oeffnen (eigener Name oben oder Tipp auf ein Mitglied) */
export function openProfile(id: string) { openId = id; go('profile') }

type Data = { sessions: SessionRow[]; runs: RunRow[]; relays: RelayRow[] }

export default function profileView(el: HTMLElement) {
  const uid = openId ?? profile?.id
  if (!uid) { go('group'); return }
  const mine = uid === profile?.id
  el.innerHTML = '<p class="muted" style="margin-top:20px">Lädt …</p>'
  let groups: Group[] = []
  let data: Data = { sessions: [], runs: [], relays: [] }
  let shoes: Shoe[] = []
  let editName = false
  let msg = ''
  let alive = true

  const person = (): Member & { since?: string } => {
    if (mine && profile) return { user_id: profile.id, name: profile.name, avatar: profile.avatar ?? null, role: 'member', joined_at: profile.created_at ?? '' }
    for (const g of groups) { const m = g.members.find(x => x.user_id === uid); if (m) return m }
    return { user_id: uid, name: '?', role: 'member', joined_at: '' }
  }

  const render = () => {
    const p = person()
    const sess = new Map(data.sessions.map(s => [s.id, s]))
    const runs = data.runs.filter(r => r.user_id === uid)
    // Bestzeiten je Distanz (Start-Uebungen getrennt), mit Datum
    const best = new Map<number, RunRow>()
    for (const r of runs) {
      const d = sess.get(r.session_id)?.distance
      if (d == null) continue
      const b = best.get(d)
      if (!b || r.time < b.time) best.set(d, r)
    }
    const dists = [...new Set([60, 100, 200, ...best.keys()])].sort(distOrder)
    const relays = data.relays.filter(r => r.runners.includes(uid)).sort((a, b) => a.total - b.total)
    const nSess = new Set([...runs.map(r => r.session_id), ...relays.map(r => r.session_id)]).size
    const day = (t: string) => new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })
    const admins = groups.filter(g => g.members.some(m => m.user_id === uid && m.role === 'admin')).map(g => g.name)
    const since = groups.flatMap(g => g.members.filter(m => m.user_id === uid).map(m => m.joined_at)).sort()[0] ?? p.joined_at
    const recent = runs.slice().sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 10)

    el.innerHTML = `
  <button class="ghost" data-go="group" style="padding:8px 0">‹ Gruppe</button>
  <div class="phead">
   <div class="pav">${avatar(p, 96)}</div>
   <div class="grow">
    <h1 style="margin:0">${esc(p.name)}</h1>
    <p class="sub" style="margin:2px 0 0">${admins.length ? `Admin · ${esc(admins.join(', '))}<br>` : ''}${since ? 'dabei seit ' + esc(new Date(since).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })) : ''}</p>
   </div>
  </div>
  ${mine ? `<div class="card" id="pedit">
   ${editName ? `<form id="nameform"><label class="muted" for="pname">Name</label>
     <input id="pname" maxlength="24" value="${esc(p.name)}" autocomplete="off" style="font-family:var(--body);letter-spacing:0;text-transform:none;font-size:16px;margin:6px 0 10px">
     <div class="row" style="gap:8px"><button type="button" class="ghost full" id="ncancel">Abbrechen</button><button class="pri full" type="submit">Speichern</button></div></form>`
     : `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="full" id="nedit" style="flex:1 1 120px">Name ändern</button>
       <label class="btn full" style="flex:1 1 120px;text-align:center" for="pfile">${p.avatar ? 'Bild ändern' : 'Bild wählen'}</label>
       ${p.avatar ? '<button class="ghost full" id="pdel" style="flex:1 1 120px">Bild entfernen</button>' : ''}</div>
       <input type="file" id="pfile" accept="image/*" hidden>`}
   <p class="note" role="status" id="pmsg">${esc(msg)}</p>
  </div>` : ''}
  <div class="pstats"><div><b>${runs.length}</b><span>Sprints</span></div><div><b>${nSess}</b><span>Sessions</span></div><div><b>${relays.length}</b><span>Staffeln</span></div></div>
  <h2>Bestzeiten</h2>
  <div class="card">
   ${dists.map(d => { const b = best.get(d); return `<div class="row" style="margin:6px 0"><span class="grow">${fmtM(d)}</span>${b ? `<span class="muted" style="margin-right:10px">${esc(day(sess.get(b.session_id)?.created_at ?? b.created_at))}</span><span class="t">${num(b.time)}</span>` : '<span class="t muted">–</span>'}</div>` }).join('')}
  </div>
  ${relays.length ? `<h2>Beste Staffel</h2><div class="card">${(() => {
    const r = relays[0], legs = relayLegs(r.total, r.exchanges), i = r.runners.indexOf(uid)
    return `<div class="row"><span class="grow">Läufer ${i + 1}${legs ? ` · Teilzeit ${num(legs[i])} s` : ''}</span><span class="t">${num(r.total)}</span></div><div class="muted" style="margin-top:4px">${esc(day(sess.get(r.session_id)?.created_at ?? r.created_at))}</div>`
  })()}</div>` : ''}
  <h2>Letzte Zeiten</h2>
  ${recent.length ? `<div class="card tbl"><table><tr><th>Datum</th><th>Länge</th><th class="n">Zeit</th></tr>${recent.map(r => `<tr><td>${esc(day(r.created_at))}${r.shoe_kind ? '<br>' + shoeBadge({ kind: r.shoe_kind, id: r.shoe_id ?? null }, shoes) : ''}</td><td>${fmtM(sess.get(r.session_id)?.distance ?? 0)}</td><td class="n"><b>${num(r.time)}</b></td></tr>`).join('')}</table></div>` : '<div class="card muted">Noch keine Zeiten.</div>'}
  <p class="muted">Gezählt werden alle Gruppen, in denen du mit ${mine ? 'anderen' : esc(p.name)} bist.</p>`

    if (!mine) return
    const on = (id: string, f: () => void) => { const b = el.querySelector<HTMLElement>('#' + id); if (b) b.onclick = f }
    on('nedit', () => { editName = true; msg = ''; render(); el.querySelector<HTMLInputElement>('#pname')?.select() })
    on('ncancel', () => { editName = false; render() })
    on('pdel', () => void act(() => setMyAvatar(null), 'Bild entfernt.'))
    const f = el.querySelector<HTMLFormElement>('#nameform')
    if (f) f.onsubmit = e => {
      e.preventDefault()
      const v = $<HTMLInputElement>('#pname', el).value
      void act(async () => { await setMyName(v); editName = false }, 'Name geändert.')
    }
    const file = el.querySelector<HTMLInputElement>('#pfile')
    if (file) file.onchange = () => {
      const fl = file.files?.[0]
      if (!fl) return
      $('#pmsg', el).textContent = 'Bild wird verkleinert …'
      void act(async () => setMyAvatar(await avatarFromFile(fl)), 'Bild gespeichert.')
    }
  }

  const act = async (f: () => Promise<void>, ok: string) => {
    try { await f(); msg = ok } catch (e) { msg = errorText(e) }
    // Gruppen neu laden, damit Name und Bild auch in der Mitgliederliste stimmen
    try { groups = await myGroups() } catch { /* egal */ }
    if (alive) render()
  }

  void (async () => {
    try {
      groups = await myGroups()
      shoes = await allShoes().catch(() => [])
      // Alle Gruppen, die man mit der Person teilt
      const shared = groups.filter(g => g.members.some(m => m.user_id === uid))
      const all = await Promise.all(shared.map(g => groupData(g.id).catch(() => null)))
      const seen = new Set<string>()
      for (const d of all) {
        if (!d) continue
        for (const s of d.sessions) if (!seen.has(s.id)) { seen.add(s.id); data.sessions.push(s) }
        data.runs.push(...d.runs); data.relays.push(...d.relays)
      }
      if (alive) render()
    } catch (e) { if (alive) el.innerHTML = `<h1>Profil</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` }
  })()
  return () => { alive = false }
}

import { $, esc, num } from '../lib/dom'
import { bests, distances, groupData } from '../lib/stats'
import { fmtM } from '../lib/forms'
import { go } from '../lib/router'
import { errorText, logout, profile } from '../lib/user'
import { distOrder } from '../lib/modes'
import { addShoe, allShoes, KINDS, kindName, updateShoe, SHOE_SVG, type Shoe, type ShoeKind } from '../lib/shoes'
import { bySession, pending } from '../lib/offline'
import { drafts } from '../lib/drafts'
import { openProfile } from './profile'
import { relayLegs } from '../lib/modes'
import type { RelayRow } from '../lib/stats'
import { activeGroupId, addGuest, avatar, createGroup, joinGroup, leaveGroup, myGroups, renameGroup, setActiveGroup, type Group } from '../lib/groups'

const nameStyle = 'font-family:var(--body);letter-spacing:0;text-transform:none;font-size:16px;font-weight:500'

export default function group(el: HTMLElement) {
  let groups: Group[] = []
  let panel: 'none' | 'new' | 'join' | 'rename' | 'guest' = 'none'
  let msg = ''
  // Bestzeiten je Distanz, zum Wischen: 60, 100, 200 m und weitere gelaufene Distanzen
  let bestBy = new Map<number, Map<string, number>>()
  let dists = [60, 100, 200]
  let slide = 1
  let relays: RelayRow[] = []
  let shoes: Shoe[] = []
  let shoeMsg = ''

  const render = () => {
    const g = groups.find(x => x.id === activeGroupId)
    const me = g?.members.find(m => m.user_id === profile?.id)
    el.innerHTML = (g ? `
  <div class="row"><h1>${esc(g.name)}</h1>${me?.role === 'admin' ? '<button class="ghost" id="rename" style="padding:8px">Umbenennen</button>' : ''}</div>
  <p class="sub">${(() => { const n = g.members.length, k = g.members.filter(m => m.guest).length; return `${n} ${n === 1 ? 'Mitglied' : 'Mitglieder'}${k ? `, ${k} ohne Account` : ''}` })()} · Gruppen-Code <b style="color:var(--go);user-select:all">${esc(g.join_code)}</b></p>
  ${panel === 'rename' ? form('Neuer Name', g.name, 'Speichern') : ''}
  <div class="card" style="padding:14px 0">
   <h2 style="margin:0 14px">Mitglieder</h2>
   <div class="slides" id="slides">${dists.map(dist => {
     const best = bestBy.get(dist) ?? new Map<string, number>()
     const order = [...g.members].sort((a, b) => (best.get(a.user_id) ?? 1e9) - (best.get(b.user_id) ?? 1e9))
     return `<section class="slide" aria-label="Bestzeiten ${fmtM(dist)}">
      ${order.map(m => `<button class="row member" data-p="${esc(m.user_id)}" aria-label="Profil von ${esc(m.name)}">${avatar(m)}<div class="grow">${esc(m.name)}${m.role === 'admin' ? ' <span class="muted">· Admin</span>' : ''}${m.guest ? ' <span class="muted">· ohne Account</span>' : ''}</div><span class="t${best.has(m.user_id) ? '' : ' muted'}">${best.has(m.user_id) ? num(best.get(m.user_id)!) : '–'}</span></button>`).join('')}
      <p class="muted">Bestzeiten über ${fmtM(dist)} · Tippe auf eine Person für ihr Profil</p></section>`
   }).join('')}${relays.length ? `<section class="slide" aria-label="Staffel">
      ${relays.slice(0, 3).map((r, i) => { const legs = relayLegs(r.total, r.exchanges); return `<div style="margin:8px 0"><div class="row"><b>${i + 1}.</b><span class="grow"></span><span class="t">${num(r.total)}</span></div><div class="legs">${r.runners.map((u, j) => `<span>${esc(g.members.find(m => m.user_id === u)?.name ?? '?')}${legs ? `<b>${num(legs[j])}</b>` : ''}</span>`).join('')}</div></div>` }).join('')}
      <p class="muted">Beste Staffeln 4 × 100 m</p></section>` : ''}</div>
   <div class="dots" id="dots">${dists.map((dist, i) => `<button data-i="${i}" class="${i === slide ? 'on' : ''}" aria-label="Bestzeiten ${fmtM(dist)}">${fmtM(dist)}</button>`).join('')}${relays.length ? `<button data-i="${dists.length}" class="${slide === dists.length ? 'on' : ''}" aria-label="Staffel">Staffel</button>` : ''}</div>
  </div>
  ${panel === 'guest' ? form('Name der Person ohne Account', '', 'Hinzufügen', '', 'Ihre Zeiten pflegt ihr in der Gruppe. Später kann sie mit ihrem Personen-Code (im Profil) einen eigenen Account bekommen und alles übernehmen.', msg) : me?.role === 'admin' ? '<button class="ghost full" id="p-guest" style="margin:-4px 0 10px">+ Person ohne Account</button>' : ''}
  <button class="pri full" data-go="session">Neue Session starten</button>
  <button class="ghost full" style="margin-top:6px" data-go="arena">Arenen und Strecken der Gruppe ›</button>` : `
  <h1>Hallo ${esc(profile?.name ?? '')}!</h1>
  <p class="sub">Du bist noch in keiner Gruppe. Leg eine an oder tritt mit dem Gruppen-Code eines Freundes bei.</p>`) + `
  ${profile?.is_admin ? '<button class="ghost full" style="margin-top:8px" data-go="admin">Freund per Key einladen</button>' : ''}
  <h2>Meine Schuhe</h2>
  <div class="card" id="myshoes">
   ${(() => { const mine = shoes.filter(s => s.owner === profile?.id); return mine.length ? mine.map(s => `<div class="row" style="margin:6px 0;${s.retired ? 'opacity:.5' : ''}"><span class="shoebadge">${SHOE_SVG}${esc(kindName(s.kind))}</span><div class="grow">${esc(s.model ?? 'ohne Modell')}${s.retired ? ' <span class="muted">· ausgemustert</span>' : ''}</div><button class="ghost" data-retire="${s.id}" style="padding:8px">${s.retired ? 'Wieder nutzen' : 'Ausmustern'}</button></div>`).join('') : '<p class="muted" style="margin:0 0 4px">Optional: speichere deine Schuhe, dann kannst du sie bei jeder Zeit auswählen.</p>' })()}
   <form class="addrow" id="shoeform" style="flex-wrap:wrap">
    <select id="shoekind" class="shoe" style="flex:1 1 120px" aria-label="Art">${KINDS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
    <input id="shoemodel" maxlength="60" placeholder="Modell (optional)" style="flex:2 1 150px;${nameStyle}">
    <button class="pri" type="submit">Speichern</button>
   </form>
   <p class="note" style="color:var(--bad)">${esc(shoeMsg)}</p>
  </div>
  <h2>Gruppen</h2>
  ${groups.map(x => `<button class="card row full" data-group="${x.id}" style="text-align:left;font-weight:500;padding:14px"><span>${esc(x.name)}</span><span class="chip${x.id === activeGroupId ? ' on' : ''}">${x.id === activeGroupId ? 'aktiv' : x.members.length + ' Mitglieder'}</span></button>`).join('')}
  ${panel === 'new' ? form('Name der Gruppe', '', 'Gruppe anlegen') : panel === 'join' ? form('Gruppen-Code', '', 'Beitreten', 'GRP-XXXX-XXXX') : `
  <div class="row" style="gap:8px"><button class="full" id="p-new">+ Neue Gruppe</button><button class="full" id="p-join">Beitreten</button></div>`}
  <p class="note" id="msg" role="status" style="color:var(--bad)">${panel === 'guest' ? '' : esc(msg)}</p>
  ${g ? '<button class="ghost full" style="margin-top:10px" id="leave">Gruppe verlassen</button>' : ''}
  <button class="ghost full" style="margin-top:4px" id="logout">Abmelden</button>`

    const on = (id: string, f: () => void) => { const b = el.querySelector<HTMLElement>('#' + id); if (b) b.onclick = f }
    on('p-new', () => { panel = 'new'; msg = ''; render() })
    on('p-join', () => { panel = 'join'; msg = ''; render() })
    on('p-guest', () => { panel = 'guest'; msg = ''; render() })
    on('rename', () => { panel = panel === 'rename' ? 'none' : 'rename'; msg = ''; render() })
    on('cancel', () => { panel = 'none'; msg = ''; render() })
    on('logout', async () => {
      // Ticket 27: warnen, wenn auf dem Handy noch Zeiten liegen
      const b = $('#logout', el), n = bySession(await pending(profile?.id)).length + (await drafts(profile?.id)).length
      if (n && !b.dataset.sure) {
        b.dataset.sure = '1'; b.style.color = 'var(--bad)'
        b.textContent = `${n === 1 ? '1 Session oder Lauf ist' : `${n} Sessions oder Läufe sind`} noch nicht hochgeladen. Trotzdem abmelden?`
        return
      }
      await logout(); go('login')
    })
    on('leave', () => {
      if (!g) return
      const b = $('#leave', el)
      if (b.dataset.sure) void run(() => leaveGroup(g.id))
      else { b.dataset.sure = '1'; b.textContent = `Wirklich „${g.name}“ verlassen?`; b.style.color = 'var(--bad)' }
    })
    // Wischen zwischen den Distanzen; Punkte darunter zeigen und waehlen die Seite
    const slides = el.querySelector<HTMLElement>('#slides')
    if (slides) {
      slides.scrollLeft = slide * slides.clientWidth
      const mark = () => el.querySelectorAll<HTMLElement>('#dots button').forEach((b, i) => b.classList.toggle('on', i === slide))
      slides.onscroll = () => {
        const i = Math.round(slides.scrollLeft / Math.max(1, slides.clientWidth))
        if (i !== slide) { slide = i; mark() }
      }
      $('#dots', el).onclick = e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-i]')
        if (!b) return
        slide = +b.dataset.i!; mark()
        slides.scrollTo({ left: slide * slides.clientWidth, behavior: 'smooth' })
      }
    }
    const sf = el.querySelector<HTMLFormElement>('#shoeform')
    if (sf) sf.onsubmit = async e => {
      e.preventDefault()
      try { await addShoe($<HTMLSelectElement>('#shoekind', el).value as ShoeKind, $<HTMLInputElement>('#shoemodel', el).value); shoeMsg = ''; shoes = await allShoes() } catch (err) { shoeMsg = errorText(err) }
      render()
    }
    el.querySelectorAll<HTMLElement>('[data-retire]').forEach(b => { b.onclick = async () => {
      const s = shoes.find(x => x.id === b.dataset.retire)
      if (!s) return
      try { await updateShoe(s.id, { retired: !s.retired }); shoes = await allShoes() } catch (err) { shoeMsg = errorText(err) }
      render()
    } })
    el.querySelectorAll<HTMLElement>('[data-p]').forEach(b => { b.onclick = () => openProfile(b.dataset.p!) })
    el.querySelectorAll<HTMLElement>('[data-group]').forEach(b => { b.onclick = () => { setActiveGroup(b.dataset.group!); render() } })
    const f = el.querySelector<HTMLFormElement>('#pf')
    if (f) {
      const input = $<HTMLInputElement>('#pf-in', el)
      input.focus()
      f.onsubmit = e => {
        e.preventDefault()
        const v = input.value
        void run(() => panel === 'new' ? createGroup(v) : panel === 'join' ? joinGroup(v) : panel === 'guest' ? addGuest(g!.id, v) : renameGroup(g!.id, v))
      }
    }
  }

  const run = async (action: () => Promise<void>) => {
    try { await action(); panel = 'none'; msg = '' } catch (e) { msg = errorText(e) }
    await refresh()
  }
  const refresh = async () => {
    try { groups = await myGroups() } catch (e) { msg = errorText(e) }
    try { shoes = await allShoes() } catch { /* Schuhe sind optional, vor Migration 0007 gibt es sie nicht */ }
    render()
    // Bestzeiten der aktiven Gruppe ueber die meistgelaufene Distanz (100 m bevorzugt)
    if (activeGroupId) {
      try {
        const d = await groupData(activeGroupId)
        const ds = distances(d.runs, d.sessions)
        dists = [60, 100, 200, ...ds.filter(x => ![60, 100, 200].includes(x))].sort(distOrder)
        bestBy = new Map(dists.map(x => [x, new Map(bests(d.runs, d.sessions, x).map(b => [b.user_id, b.time]))]))
        relays = d.relays.slice().sort((a, b) => a.total - b.total)
        render()
      } catch { /* Bestzeiten sind optional */ }
    }
  }

  el.innerHTML = '<p class="muted" style="margin-top:20px">Lädt …</p>'
  void refresh()
}

function form(label: string, value: string, submit: string, placeholder = '', hint = '', err = '') {
  return `<form class="card" id="pf">
   <label class="muted" for="pf-in">${label}</label>
   <input id="pf-in" value="${esc(value)}" placeholder="${placeholder}" autocomplete="off" required${hint ? ' maxlength="24"' : ''} style="${placeholder ? '' : nameStyle}">
   ${hint ? `<p class="note" style="margin:8px 0 0">${hint}</p>` : ''}${err ? `<p class="note" role="status" style="color:var(--bad);margin:6px 0 0">${esc(err)}</p>` : ''}
   <div class="row" style="gap:8px;margin-top:10px"><button type="button" class="ghost full" id="cancel">Abbrechen</button><button class="pri full" type="submit">${submit}</button></div>
  </form>`
}

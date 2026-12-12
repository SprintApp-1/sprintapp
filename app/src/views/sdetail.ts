import { $, esc, num } from '../lib/dom'
import { myGroups, type Member } from '../lib/groups'
import { addRun, deleteRun, deleteSession, openSessionId, sessionDetail, updateRun, type EditRun } from '../lib/stats'
import { errorText, profile } from '../lib/user'
import { fmtM } from '../lib/forms'
import { weatherText } from '../lib/weather'
import { go } from '../lib/router'
import { allShoes, decodeShoe, lastShoes, NONE, shoeBadge, shoeSelect, type Shoe } from '../lib/shoes'

const parseTime = (s: string) => {
  const v = parseFloat(s.replace(',', '.').replace(/[^0-9.]/g, ''))
  return isNaN(v) || v <= 0 || v >= 1000 ? null : Math.round(v * 100) / 100
}

/** Details einer Session: Zeiten ansehen und, wer darf, aendern, loeschen, nachtragen */
export default function sdetail(el: HTMLElement) {
  const sid = openSessionId
  if (!sid) { go('hist'); return }
  el.innerHTML = '<h1>Session</h1><p class="muted">Lädt …</p>'
  let members: Member[] = []
  let shoes: Shoe[] = []
  let last = new Map<string, { kind: Shoe['kind'] | null; id: string | null }>()
  let editing: string | null = null
  let msg = ''

  const load = () => Promise.all([myGroups(), sessionDetail(sid), allShoes().catch(() => [] as Shoe[])]).then(async ([gs, d, sh]) => {
    members = gs.find(g => g.id === d.session.group_id)?.members ?? []
    shoes = sh
    last = await lastShoes(members.map(m => m.user_id)).catch(() => new Map())
    render(d.session, d.runs)
  }).catch(e => { el.innerHTML = `<button class="ghost" data-go="hist" style="padding:8px 0">‹ Sessions</button><h1>Session</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` })

  const nameOf = (u: string) => members.find(m => m.user_id === u)?.name ?? 'Unbekannt'
  const picker = (id: string, sel: string | null) =>
    `<div class="assign" id="${id}">${members.map(m => `<button type="button" data-u="${esc(m.user_id)}" class="${m.user_id === sel ? 'on' : ''}">${esc(m.name)}</button>`).join('')}</div>`

  function render(s: Awaited<ReturnType<typeof sessionDetail>>['session'], runs: EditRun[]) {
    const me = profile?.id
    const owner = s.created_by === me || !!profile?.is_admin
    const canEdit = (r: EditRun) => owner || r.recorded_by === me
    const canAdd = owner || runs.some(r => r.recorded_by === me)
    const date = new Date(s.created_at).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
      ' · ' + new Date(s.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

    el.innerHTML = `
  <button class="ghost" data-go="hist" style="padding:8px 0">‹ Sessions</button>
  <h1>${fmtM(s.distance)}</h1>
  <p class="sub">${esc(date)}<br>${esc(s.place ?? 'ohne Ort')} · ${esc(weatherText(s.weather))}</p>
  <p class="note" id="dmsg" role="status">${esc(msg)}</p>
  ${runs.length ? '' : '<div class="card muted">Keine Zeiten in dieser Session.</div>'}
  ${runs.map((r, i) => editing === r.id ? `
   <div class="card" data-r="${r.id}">
    <div class="row"><b>${i + 1}.</b><div class="field" style="position:relative;width:140px"><input id="etime" inputmode="decimal" value="${num(r.time)}" style="text-align:right;padding-right:30px"><span class="unit" style="position:absolute;right:12px;top:50%;transform:translateY(-50%);color:var(--muted)">s</span></div></div>
    ${picker('epick', r.user_id)}
    <div style="margin-top:10px">${shoeSelect('id="eshoe"', r.user_id, { kind: r.shoe_kind ?? null, id: r.shoe_id ?? null }, shoes)}</div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="pri" data-act="save" style="flex:2">Speichern</button><button data-act="cancel" style="flex:1">Abbrechen</button></div>
    <button class="ghost full" data-act="del" style="margin-top:6px;color:var(--bad)">Zeit löschen</button>
   </div>` : `
   <div class="card row" data-r="${r.id}">
    <div class="grow"><b>${i + 1}. ${esc(nameOf(r.user_id))}</b>${r.edited_at ? ' <span class="muted">· bearbeitet</span>' : ''}<div>${shoeBadge({ kind: r.shoe_kind ?? null, id: r.shoe_id ?? null }, shoes)}</div></div>
    <span class="t">${num(r.time)}</span>
    ${canEdit(r) ? `<button class="ghost" data-act="edit" style="padding:6px 8px">Ändern</button>` : ''}
   </div>`).join('')}
  ${canAdd ? `<h2>Zeit nachtragen</h2>
  <div class="card">
   <div class="addrow" style="margin-top:0"><div class="field"><input id="ntime" inputmode="decimal" placeholder="z. B. 7,85"><span class="unit">s</span></div><button class="pri" id="nadd">Nachtragen</button></div>
   ${picker('npick', null)}
   <div style="margin-top:10px" id="nshoebox">${shoeSelect('id="nshoe"', null, NONE, shoes)}</div>
  </div>
  ${!runs.length && owner ? '<button class="ghost full" id="sdel" style="color:var(--bad)">Leere Session löschen</button>' : ''}` : '<p class="muted">Ändern darf, wer die Zeit gespeichert oder die Session angelegt hat, und Admins.</p>'}`

    const setMsg = (t: string, bad = false) => { const m = $('#dmsg', el); m.textContent = t; m.style.color = bad ? 'var(--bad)' : '' }
    const run = async (f: () => Promise<void>, ok: string) => {
      setMsg('Speichert …')
      try { await f(); msg = ok; editing = null; await load() } catch (e) { setMsg(errorText(e), true) }
    }
    const pickOf = (id: string) => $(`#${id}`, el)?.querySelector<HTMLElement>('button.on')?.dataset.u ?? null
    el.querySelectorAll<HTMLElement>('.assign').forEach(a => {
      a.onclick = e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-u]')
        if (!b) return
        a.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b))
        // Schuh-Auswahl an die Person anpassen; beim Nachtragen ihre letzten Schuhe vorschlagen
        const sel = el.querySelector<HTMLSelectElement>(a.id === 'epick' ? '#eshoe' : '#nshoe')
        if (sel) {
          const keep = decodeShoe(sel.value, shoes)
          const pick = a.id === 'npick' && !keep.kind ? (last.get(b.dataset.u!) ?? NONE) : keep
          const ok = !pick.id || shoes.some(s => s.id === pick.id && s.owner === b.dataset.u)
          sel.outerHTML = shoeSelect(`id="${sel.id}"`, b.dataset.u!, ok ? pick : { kind: pick.kind, id: null }, shoes)
        }
      }
    })
    el.querySelectorAll<HTMLElement>('[data-r]').forEach(card => {
      const rid = card.dataset.r!
      card.onclick = e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-act]')
        if (!b) return
        const act = b.dataset.act
        if (act === 'edit') { editing = rid; msg = ''; render(s, runs) }
        else if (act === 'cancel') { editing = null; render(s, runs) }
        else if (act === 'save') {
          const t = parseTime($<HTMLInputElement>('#etime', el).value), u = pickOf('epick')
          if (t === null) { setMsg('Bitte eine Zeit in Sekunden eingeben.', true); return }
          if (!u) { setMsg('Bitte eine Person wählen.', true); return }
          const shoe = decodeShoe($<HTMLSelectElement>('#eshoe', el).value, shoes)
          void run(() => updateRun(rid, t, u, shoe), 'Zeit geändert.')
        } else if (act === 'del') {
          if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Wirklich löschen?'; return }
          void run(() => deleteRun(rid), 'Zeit gelöscht.')
        }
      }
    })
    if (canAdd) {
      $('#nadd', el).onclick = () => {
        const t = parseTime($<HTMLInputElement>('#ntime', el).value), u = pickOf('npick')
        if (t === null) { setMsg('Bitte eine Zeit in Sekunden eingeben.', true); return }
        if (!u) { setMsg('Bitte eine Person wählen.', true); return }
        const shoe = decodeShoe($<HTMLSelectElement>('#nshoe', el).value, shoes)
        void run(() => addRun(sid!, t, u, shoe), 'Zeit nachgetragen.')
      }
    }
    const sdel = el.querySelector<HTMLButtonElement>('#sdel')
    if (sdel) sdel.onclick = async () => {
      if (!sdel.dataset.sure) { sdel.dataset.sure = '1'; sdel.textContent = 'Wirklich löschen?'; return }
      try { await deleteSession(sid!); go('hist') } catch (e) { setMsg(errorText(e), true) }
    }
    const et = el.querySelector<HTMLInputElement>('#etime')
    if (et) et.focus()
  }

  void load()
}

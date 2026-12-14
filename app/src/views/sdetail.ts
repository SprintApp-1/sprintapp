import { $, esc, num } from '../lib/dom'
import { myGroups, type Member } from '../lib/groups'
import { addRun, deleteRelay, deleteRun, deleteSession, openSessionId, saveRelay, sessionDetail, sessionRelays, setConditions, updateRelay, updateRun, type EditRun, type RelayRow } from '../lib/stats'
import { relayLegs } from '../lib/modes'
import { sessionLabel } from '../lib/forms'
import { errorText, profile } from '../lib/user'
import { fmtM } from '../lib/forms'
import { weatherAtTime, type Weather } from '../lib/weather'
import { condTiles, groundChips, pickGround } from '../lib/condui'
import { stillAirTime, windText, type Ground } from '../lib/wind'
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
  let adjOn = false
  let wxEdit: { weather: Weather | null; ground: Ground | null } | null = null
  let relays: RelayRow[] = []
  let relayEdit: string | null = null   // id oder 'new'

  const load = () => Promise.all([myGroups(), sessionDetail(sid), allShoes().catch(() => [] as Shoe[])]).then(async ([gs, d, sh]) => {
    members = gs.find(g => g.id === d.session.group_id)?.members ?? []
    shoes = sh
    last = await lastShoes(members.map(m => m.user_id)).catch(() => new Map())
    relays = d.session.kind === 'relay' ? await sessionRelays(sid) : []
    render(d.session, d.runs)
  }).catch(e => { el.innerHTML = `<button class="ghost" data-go="hist" style="padding:8px 0">‹ Sessions</button><h1>Session</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` })

  const nameOf = (u: string) => members.find(m => m.user_id === u)?.name ?? 'Unbekannt'
  const picker = (id: string, sel: string | null) =>
    `<div class="assign" id="${id}">${members.map(m => `<button type="button" data-u="${esc(m.user_id)}" class="${m.user_id === sel ? 'on' : ''}">${esc(m.name)}</button>`).join('')}</div>`

  function relayHtml(owner: boolean) {
    const me = profile?.id
    const sel = (i: number, v: string | null) => `<select class="shoe" data-rr="${i}" aria-label="Läufer ${i + 1}"><option value="">Läufer ${i + 1}</option>${members.map(m => `<option value="${esc(m.user_id)}"${m.user_id === v ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>`
    const form = (r: RelayRow | null) => `<div class="card relay" data-rl="${r?.id ?? 'new'}">
      <div class="row"><b>${r ? 'Staffel ändern' : 'Staffel nachtragen'}</b><div class="field" style="width:120px"><input data-rt inputmode="decimal" value="${r ? num(r.total) : ''}" placeholder="Gesamt"><span class="unit">s</span></div></div>
      ${[0, 1, 2, 3].map(i => `<div class="leg">${sel(i, r?.runners[i] ?? null)}${i < 3 ? `<div class="field"><input data-rx="${i}" inputmode="decimal" value="${r?.exchanges ? num(r.exchanges[i]) : ''}" placeholder="Wechsel ${i + 1}"><span class="unit">s</span></div>` : '<span></span>'}<span></span></div>`).join('')}
      <p class="muted" style="margin:4px 0 0">Wechsel = Zeit seit dem Schuss, optional.</p>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="pri" data-ract="save" style="flex:2">Speichern</button><button data-ract="cancel" style="flex:1">Abbrechen</button></div>
      ${r ? '<button class="ghost full" data-ract="del" style="margin-top:6px;color:var(--bad)">Staffel löschen</button>' : ''}
    </div>`
    const card = (r: RelayRow, i: number) => {
      const legs = relayLegs(r.total, r.exchanges)
      const may = owner || r.recorded_by === me
      return `<div class="card" data-rl="${r.id}">
        <div class="row"><b>${i + 1}. Staffel</b>${r.edited_at ? ' <span class="muted">· bearbeitet</span>' : ''}<span class="grow"></span><span class="t">${num(r.total)}</span>${may ? '<button class="ghost" data-ract="edit" style="padding:6px 8px">Ändern</button>' : ''}</div>
        ${r.runners.map((u, j) => `<div class="row" style="margin:4px 0"><span class="muted" style="width:22px">${j + 1}.</span><span class="grow">${esc(nameOf(u))}</span><span class="muted">${legs ? num(legs[j]) + ' s' : ''}</span></div>`).join('')}
      </div>`
    }
    return `${relays.length ? relays.map((r, i) => relayEdit === r.id ? form(r) : card(r, i)).join('') : '<div class="card muted">Noch keine Staffel in dieser Session.</div>'}
      ${relayEdit === 'new' ? form(null) : owner || relays.some(r => r.recorded_by === me) ? '<button class="full" id="radd" style="margin-bottom:10px">+ Staffel nachtragen</button>' : ''}`
  }

  function render(s: Awaited<ReturnType<typeof sessionDetail>>['session'], runs: EditRun[]) {
    const me = profile?.id
    const owner = s.created_by === me || !!profile?.is_admin
    const canEdit = (r: EditRun) => owner || r.recorded_by === me
    const canAdd = owner || runs.some(r => r.recorded_by === me)
    const wa = s.wind_along ?? null
    const date = new Date(s.created_at).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
      ' · ' + new Date(s.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

    el.innerHTML = `
  <button class="ghost" data-go="hist" style="padding:8px 0">‹ Sessions</button>
  <h1>${s.kind && s.kind !== 'sprint' ? sessionLabel(s) : fmtM(s.distance)}</h1>
  <p class="sub">${esc(date)}<br>${esc(s.tracks ? `${s.tracks.arenas?.name ?? s.place ?? ''} · Strecke „${s.tracks.name}“` : s.place ?? 'ohne Ort')}</p>
  ${condTiles(s)}
  ${wa != null && runs.length ? `<div class="card swrow"><div class="grow"><b>Windbereinigt anzeigen</b><div class="muted">Geschätzte Zeit bei Windstille, wird nicht gespeichert</div></div><button type="button" class="switch${adjOn ? ' on' : ''}" id="adjsw" role="switch" aria-checked="${adjOn}" aria-label="Windbereinigt anzeigen"><span></span></button></div>` : ''}
  <p class="note" id="dmsg" role="status">${esc(msg)}</p>
  ${s.kind === 'relay' ? relayHtml(owner) : ''}
  ${s.kind === 'relay' && !runs.length ? '' : runs.length ? '' : '<div class="card muted">Keine Zeiten in dieser Session.</div>'}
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
    <div style="text-align:right"><span class="t">${num(r.time)}</span>${adjOn && wa != null ? `<div class="adj">≈ ${num(stillAirTime(r.time, wa, s.distance))} ohne Wind</div>` : ''}</div>
    ${canEdit(r) ? `<button class="ghost" data-act="edit" style="padding:6px 8px">Ändern</button>` : ''}
   </div>`).join('')}
  ${adjOn && wa != null ? `<p class="muted" style="margin-bottom:10px">Schätzung aus Zeit, Distanz und Wind längs der Bahn (${esc(windText(wa))}). So ungenau wie der Wind aus dem Wettermodell.</p>` : ''}
  ${wa != null && wa > 2 ? `<div class="chk warn" style="margin-bottom:10px">Rückenwind über +2,0 m/s: im Wettkampf wäre das nicht bestenlistenfähig.</div>` : ''}
  ${owner ? (wxEdit ? wxForm(wxEdit, s.lat != null && s.lon != null) : '<button class="full" id="wxbtn" style="margin-bottom:10px">Wetter oder Boden ändern</button>') : ''}
  ${canAdd && s.kind !== 'relay' ? `<h2>Zeit nachtragen</h2>
  <div class="card">
   <div class="addrow" style="margin-top:0"><div class="field"><input id="ntime" inputmode="decimal" placeholder="z. B. 7,85"><span class="unit">s</span></div><button class="pri" id="nadd">Nachtragen</button></div>
   ${picker('npick', null)}
   <div style="margin-top:10px" id="nshoebox">${shoeSelect('id="nshoe"', null, NONE, shoes)}</div>
  </div>
  ` : s.kind === 'relay' ? '' : '<p class="muted">Ändern darf, wer die Zeit gespeichert oder die Session angelegt hat, und Admins.</p>'}
  ${!runs.length && !relays.length && owner ? '<button class="ghost full" id="sdel" style="color:var(--bad)">Leere Session löschen</button>' : ''}`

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
    // Staffeln (Ticket 21)
    el.querySelectorAll<HTMLElement>('[data-rl]').forEach(card => {
      const rid = card.dataset.rl!
      card.onclick = e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-ract]')
        if (!b) return
        const act = b.dataset.ract
        if (act === 'edit') { relayEdit = rid; msg = ''; render(s, runs) }
        else if (act === 'cancel') { relayEdit = null; render(s, runs) }
        else if (act === 'save') {
          const rs = [0, 1, 2, 3].map(i => card.querySelector<HTMLSelectElement>(`[data-rr="${i}"]`)!.value)
          const tot = parseTime(card.querySelector<HTMLInputElement>('[data-rt]')!.value)
          const exRaw = [0, 1, 2].map(i => card.querySelector<HTMLInputElement>(`[data-rx="${i}"]`)!.value.trim())
          const ex = exRaw.every(x => x === '') ? null : exRaw.map(parseTime)
          if (rs.some(x => !x) || new Set(rs).size !== 4) { setMsg('Bitte vier verschiedene Läufer wählen.', true); return }
          if (tot === null) { setMsg('Bitte die Gesamtzeit eingeben.', true); return }
          if (ex && (ex.some(x => x === null) || !relayLegs(tot, ex as number[]))) { setMsg('Die Wechsel müssen aufsteigen und unter der Gesamtzeit liegen, oder alle leer sein.', true); return }
          const exs = ex as number[] | null
          void run(async () => { if (rid === 'new') await saveRelay(sid!, rs, tot, exs); else await updateRelay(rid, rs, tot, exs); relayEdit = null }, rid === 'new' ? 'Staffel nachgetragen.' : 'Staffel geändert.')
        } else if (act === 'del') {
          if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Wirklich löschen?'; return }
          void run(() => deleteRelay(rid), 'Staffel gelöscht.')
        }
      }
    })

    if (canAdd && s.kind !== 'relay') {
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
    const radd = el.querySelector<HTMLElement>('#radd')
    if (radd) radd.onclick = () => { relayEdit = 'new'; msg = ''; render(s, runs) }
    const et = el.querySelector<HTMLInputElement>('#etime')
    if (et) et.focus()

    // Windbereinigt (Ticket 15)
    const sw = el.querySelector<HTMLElement>('#adjsw')
    if (sw) sw.onclick = () => { adjOn = !adjOn; render(s, runs) }

    // Wetter und Boden von Hand (Ticket 14)
    const wxb = el.querySelector<HTMLElement>('#wxbtn')
    if (wxb) wxb.onclick = () => { wxEdit = { weather: s.weather, ground: s.ground ?? null }; msg = ''; render(s, runs) }
    const wf = el.querySelector<HTMLFormElement>('#wxform')
    if (wf && wxEdit) {
      const ed = wxEdit
      $('#wgbox', el).onclick = e => {
        const g = pickGround(e, ed.ground)
        if (g !== undefined) { ed.ground = g; $('#wgbox', el).innerHTML = groundChips('wg', g, null) }
      }
      $('#wxcancel', el).onclick = () => { wxEdit = null; render(s, runs) }
      const arch = el.querySelector<HTMLButtonElement>('#wxarch')
      if (arch) arch.onclick = async () => {
        arch.disabled = true; setMsg('Wetter wird aus dem Archiv geholt …')
        try { ed.weather = await weatherAtTime(s.lat!, s.lon!, new Date(s.created_at)); msg = 'Wetter aus dem Archiv geladen. Speichern nicht vergessen.'; render(s, runs) }
        catch (e) { setMsg(errorText(e), true); arch.disabled = false }
      }
      wf.onsubmit = e => {
        e.preventDefault()
        const w = readWx(wf, ed.weather)
        if (w === 'bad') { setMsg('Bitte Zahlen eingeben (Temperatur, Regen, Wind).', true); return }
        void run(async () => {
          await setConditions(sid!, { place: s.place, lat: s.lat ?? null, lon: s.lon ?? null, weather: w, ground: ed.ground })
          wxEdit = null
        }, 'Wetter und Boden gespeichert.')
      }
    }
  }

  void load()
}

const DIRS: [number, string][] = [[0, 'Nord'], [45, 'Nordost'], [90, 'Ost'], [135, 'Südost'], [180, 'Süd'], [225, 'Südwest'], [270, 'West'], [315, 'Nordwest']]
const nearestDir = (d: number) => DIRS.reduce((b, x) => Math.abs(((d - x[0] + 540) % 360) - 180) < Math.abs(((d - b[0] + 540) % 360) - 180) ? x : b)[0]

/** Formular: Wetter und Boden von Hand */
function wxForm(ed: { weather: Weather | null; ground: Ground | null }, canArchive: boolean) {
  const w = ed.weather
  const v = (n: number | undefined | null, d = 1) => n == null ? '' : num(n, d)
  return `<form class="card" id="wxform">
   <b>Wetter und Boden</b>
   <div class="wxedit">
    <div><label for="wtemp">Temperatur (°C)</label><input id="wtemp" inputmode="decimal" value="${v(w?.temp, 0)}"></div>
    <div><label for="wrain">Regen (mm)</label><input id="wrain" inputmode="decimal" value="${v(w ? w.rain3h ?? w.precip : null)}"></div>
    <div><label for="wwind">Wind (m/s)</label><input id="wwind" inputmode="decimal" value="${v(w ? w.wind / 3.6 : null)}"></div>
    <div><label for="wdir">Wind aus</label><select class="shoe" id="wdir" style="margin-top:4px">${DIRS.map(([d, n]) => `<option value="${d}"${w && nearestDir(w.windDir) === d ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
   </div>
   <div class="muted" style="margin-bottom:6px">Boden (optional)</div>
   <div id="wgbox">${groundChips('wg', ed.ground, null)}</div>
   ${canArchive ? '<button type="button" class="full" id="wxarch" style="margin:6px 0">Wetter aus dem Archiv laden</button>' : ''}
   <div style="display:flex;gap:8px;margin-top:6px"><button class="pri" type="submit" style="flex:2">Speichern</button><button type="button" id="wxcancel" style="flex:1">Abbrechen</button></div>
   <p class="muted" style="margin-top:8px">Den Wind längs der Bahn rechnet die App aus Wind und Laufrichtung der Strecke.</p>
  </form>`
}

/** Eingaben lesen; leer = kein Wetter, 'bad' = keine Zahl */
function readWx(f: HTMLFormElement, old: Weather | null): Weather | null | 'bad' {
  const val = (id: string) => (f.querySelector<HTMLInputElement>('#' + id)!.value).trim().replace(',', '.')
  const raw = [val('wtemp'), val('wrain'), val('wwind')]
  if (raw.every(x => x === '')) return null
  const [t, r, w] = raw.map(x => x === '' ? 0 : Number(x))
  if (![t, r, w].every(isFinite) || r < 0 || w < 0 || w > 60 || t < -40 || t > 50) return 'bad'
  const dir = Number(f.querySelector<HTMLSelectElement>('#wdir')!.value)
  // Richtung behalten, wenn sie zur gewaehlten Himmelsrichtung passt (genauer als 45°-Schritte)
  const windDir = old && nearestDir(old.windDir) === dir ? old.windDir : dir
  const changed = !old || Math.round(old.temp) !== Math.round(t) || Math.abs((old.rain3h ?? old.precip) - r) > 0.05 || Math.abs(old.wind / 3.6 - w) > 0.05 || windDir !== old.windDir
  if (!changed) return old
  return {
    temp: t, precip: r, rain3h: r, wind: Math.round(w * 3.6 * 10) / 10, windDir,
    code: old && Math.abs((old.rain3h ?? old.precip) - r) <= 0.05 ? old.code : r > 0 ? 61 : old && old.code < 51 ? old.code : 3, src: 'hand'
  }
}

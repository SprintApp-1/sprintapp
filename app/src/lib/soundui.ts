import { clearOwn, hasOwnVoice, playOwn, recordOwn, testSound, type Cmd } from './audio'

// Ticket 22: Karte „Ton“ am Startgeraet und im Allein-Modus: Ton testen, eigene Stimme aufnehmen
const NAMES: [Cmd, string][] = [['marks', 'On your marks'], ['set', 'Set']]

export function soundCard() {
  return `<div class="card" id="soundcard">
   <div class="row"><div class="grow"><b>Ton</b><div class="muted">Lautstärke am Handy ganz hoch. Bei weiter Strecke hilft ein Bluetooth-Lautsprecher.</div></div><button type="button" id="sndtest">Ton testen</button></div>
   <details style="margin-top:8px"><summary class="muted" style="cursor:pointer">Eigene Stimme für die Kommandos</summary><div id="ownvoice"></div></details>
  </div>`
}

export function bindSoundCard(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>('#ownvoice')
  const test = root.querySelector<HTMLButtonElement>('#sndtest')
  if (!box || !test) return () => {}
  let stop = () => {}
  test.onclick = () => { stop(); stop = testSound() }
  let msg = ''
  const render = () => {
    box.innerHTML = NAMES.map(([c, n]) => `<div class="row" style="margin:8px 0;gap:6px"><span class="grow">${n}${hasOwnVoice(c) ? ' <span class="muted">· eigene</span>' : ''}</span>
      <button type="button" data-rec="${c}" style="padding:8px 10px">${hasOwnVoice(c) ? 'Neu' : 'Aufnehmen'}</button>
      ${hasOwnVoice(c) ? `<button type="button" data-play="${c}" style="padding:8px 10px" aria-label="${n} anhören">▶</button><button type="button" class="ghost" data-del="${c}" style="padding:8px 10px">Löschen</button>` : ''}</div>`).join('') +
      `<p class="muted" style="margin:0">Nach dem Tippen auf „Aufnehmen“ hast du 2,5 Sekunden. Laut und deutlich sprechen. Ohne eigene Aufnahme spricht eine englische Stimme aus der App.</p>
       <p class="note" role="status">${msg}</p>`
  }
  box.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!b) return
    const c = (b.dataset.rec || b.dataset.play || b.dataset.del) as Cmd
    if (b.dataset.play) { playOwn(c); return }
    if (b.dataset.del) { await clearOwn(c); msg = ''; render(); return }
    if (b.dataset.rec) {
      box.querySelectorAll('button').forEach(x => { x.disabled = true })
      b.textContent = '● Sprich jetzt …'
      try { msg = await recordOwn(c) ? 'Aufgenommen ✓' : 'Dieses Handy kann im Browser nicht aufnehmen.' }
      catch { msg = 'Kein Zugriff aufs Mikrofon.' }
      render()
      if (hasOwnVoice(c)) playOwn(c)
    }
  }
  render()
  return () => stop()
}

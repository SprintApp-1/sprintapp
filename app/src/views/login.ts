import { $, esc } from '../lib/dom'
import { go } from '../lib/router'
import { errorText, login, register } from '../lib/user'

export default function loginView(el: HTMLElement) {
  el.innerHTML = `
  <h1>Bereit?</h1>
  <p class="sub" id="lead"></p>
  <div class="seg"><button class="on" id="m-in">Einloggen</button><button id="m-reg">Registrieren</button></div>
  <form id="f">
   <div class="card">
    <label class="muted" for="key" id="keylabel"></label>
    <input id="key" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
    <div id="regname" hidden style="margin-top:10px"><label class="muted" for="name">Dein Name <span id="nameopt" hidden>(optional, sonst der Name aus der Gruppe)</span></label><input id="name" maxlength="24" autocomplete="nickname" style="font-family:var(--body);letter-spacing:0;text-transform:none;font-size:16px;font-weight:500"></div>
   </div>
   <button class="pri full" id="go-login" type="submit"></button>
  </form>
  <p class="note" id="msg" role="status"></p>`

  let reg = false
  const key = $<HTMLInputElement>('#key', el), name = $<HTMLInputElement>('#name', el), btn = $<HTMLButtonElement>('#go-login', el)
  const msg = (t: string, bad = true) => { const m = $('#msg', el); m.textContent = t; m.style.color = bad ? 'var(--bad)' : '' }
  const mode = (r: boolean) => {
    reg = r
    $('#m-in', el).classList.toggle('on', !r)
    $('#m-reg', el).classList.toggle('on', r)
    $('#regname', el).hidden = !r
    $('#lead', el).textContent = r
      ? 'Mit dem Einladungs-Key von Louis legst du dein Konto an. Hat deine Gruppe dich schon ohne Account eingetragen, nimm den Personen-Code, dann gehören dir alle deine Zeiten.'
      : 'Melde dich mit deinem persönlichen Key an.'
    $('#keylabel', el).textContent = r ? 'Einladungs-Key oder Personen-Code' : 'Dein Key'
    key.placeholder = r ? 'INV-XXXX-XXXX oder PER-XXXX-XXXX' : 'SPR-XXXXX-XXXXX-XXXXX'
    guestCode()
    btn.textContent = r ? 'Mit Key registrieren' : 'Einloggen'
    msg('')
  }
  // Ticket 25: mit Personen-Code ist der Name optional
  const guestCode = () => {
    const g = reg && /^\s*p\s*e\s*r/i.test(key.value)
    name.required = reg && !g
    $('#nameopt', el).hidden = !g
  }
  key.oninput = guestCode
  $('#m-in', el).onclick = () => mode(false)
  $('#m-reg', el).onclick = () => mode(true)
  mode(false)

  $<HTMLFormElement>('#f', el).onsubmit = async e => {
    e.preventDefault()
    btn.disabled = true
    msg('Einen Moment …', false)
    try {
      if (!reg) { await login(key.value); go('group'); return }
      const loginKey = await register(key.value, name.value)
      showKey(el, loginKey)
    } catch (err) {
      msg(errorText(err))
    } finally {
      btn.disabled = false
    }
  }
}

/** Nach der Registrierung: persoenlichen Key einmalig zeigen */
function showKey(el: HTMLElement, loginKey: string) {
  el.innerHTML = `
  <h1>Willkommen!</h1>
  <p class="sub">Das ist dein persönlicher Key. Damit meldest du dich auf jedem Handy an. Speicher ihn gut, er wird nur jetzt angezeigt.</p>
  <div class="card" style="text-align:center"><div class="t" style="font-size:26px;letter-spacing:.06em;color:var(--go);user-select:all">${esc(loginKey)}</div></div>
  <button class="full" id="copy">Key kopieren</button>
  <label class="row" style="margin:16px 0;gap:12px;justify-content:flex-start"><input type="checkbox" id="ok" style="width:22px;height:22px;flex:none"> <span>Ich habe meinen Key gespeichert</span></label>
  <button class="pri full" id="next" disabled>Weiter</button>`
  $('#copy', el).onclick = async () => {
    try { await navigator.clipboard.writeText(loginKey); $('#copy', el).textContent = 'Kopiert ✓' } catch { $('#copy', el).textContent = 'Bitte von Hand abschreiben' }
  }
  $<HTMLInputElement>('#ok', el).onchange = e => { $<HTMLButtonElement>('#next', el).disabled = !(e.target as HTMLInputElement).checked }
  $('#next', el).onclick = () => go('group')
}

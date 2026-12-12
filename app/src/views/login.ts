import { $ } from '../lib/dom'
import { go } from '../lib/router'
import { setUser } from '../lib/user'

export default function login(el: HTMLElement) {
  el.innerHTML = `
  <h1>Bereit?</h1>
  <p class="sub">Anmelden und Registrieren funktionieren nur mit einem persönlichen Key. Den bekommst du von Louis.</p>
  <div class="seg"><button class="on" id="m-in">Einloggen</button><button id="m-reg">Registrieren</button></div>
  <div class="card">
   <label class="muted" for="key">Dein Key</label>
   <input id="key" autocomplete="off" placeholder="SPR-XXXX-XXXX">
   <div id="regname" hidden style="margin-top:10px"><label class="muted" for="name">Anzeigename</label><input id="name" style="font-family:var(--body);letter-spacing:0;text-transform:none;font-size:16px;font-weight:500"></div>
  </div>
  <button class="pri full" id="go-login">Einloggen</button>
  <p class="note">Vorschau: Jeder Key wird angenommen.</p>`

  let reg = false
  const mode = (r: boolean) => {
    reg = r
    $('#m-in', el).classList.toggle('on', !r)
    $('#m-reg', el).classList.toggle('on', r)
    $('#regname', el).hidden = !r
    $('#go-login', el).textContent = r ? 'Mit Key registrieren' : 'Einloggen'
  }
  $('#m-in', el).onclick = () => mode(false)
  $('#m-reg', el).onclick = () => mode(true)
  $('#go-login', el).onclick = () => {
    const name = reg ? $<HTMLInputElement>('#name', el).value.trim() : ''
    setUser(name || 'Louis')
    go('group')
  }
}

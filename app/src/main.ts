import './style.css'
import { registerSW } from 'virtual:pwa-register'
import { $ } from './lib/dom'
import { current as screen, go, route, setGuard, startRouter } from './lib/router'
import { profile, restore, showUser } from './lib/user'
import { supabase } from './lib/supabase'
import { bySession, flush, onQueue, pending } from './lib/offline'
import { drafts } from './lib/drafts'
import login from './views/login'
import group from './views/group'
import session from './views/session'
import start from './views/start'
import goal from './views/goal'
import assign from './views/assign'
import stats from './views/stats'
import hist from './views/hist'
import sdetail from './views/sdetail'
import admin from './views/admin'
import arena from './views/arena'
import profileView, { openProfile } from './views/profile'

route('login', login, null)
route('group', group, 'group')
route('session', session, 'session')
route('start', start, 'session')
route('goal', goal, 'session')
route('assign', assign, 'session')
route('stats', stats, 'stats')
route('hist', hist, 'hist')
route('sdetail', sdetail, 'hist')
route('admin', admin, 'group')
route('arena', arena, 'session')
route('profile', profileView, 'group')

// Ohne Konto nur der Login, mit Konto kein Login. Admin-Bereich nur fuer Admins.
setGuard(name => {
  if (!profile) return name === 'login' ? name : 'login'
  if (name === 'login') return 'group'
  if (name === 'admin' && !profile.is_admin) return 'group'
  return name
})

// Ticket 23: eigener Name oben rechts oeffnet das eigene Profil
$('#who').onclick = () => { if (profile) openProfile(profile.id) }

const banner = $('#banner')
banner.hidden = !!supabase
banner.textContent = 'Keine Verbindung zum Server eingerichtet'

// Ticket 26: eine neue Version der App laedt nie waehrend einer Session die Seite neu
const BUSY = ['start', 'goal', 'assign']
let needUpdate = false
const applyUpdate = registerSW({
  immediate: true,
  onNeedRefresh: () => {
    needUpdate = true
    // Gleich nach dem Oeffnen stoert das Neuladen niemanden, sonst beim naechsten Wechsel der Ansicht
    if (performance.now() < 8000 && !BUSY.includes(screen())) void applyUpdate(true)
    void showStatus()
  },
  onNeedReload: () => { if (!BUSY.includes(screen())) location.reload() }
})

// Ticket 16: Hinweis oben „Offline · 2 Sessions warten auf Upload“
async function showStatus() {
  if (!supabase) return
  const waiting = profile ? bySession(await pending(profile.id)).length : 0
  // Ticket 26: angefangene Laeufe; das Zielgeraet und „Neue Session“ zeigen sie selbst
  const open = ['goal', 'session'].includes(screen()) ? 0 : (await drafts(profile?.id)).length
  const off = !navigator.onLine
  const s = waiting === 1 ? '1 Session wartet' : `${waiting} Sessions warten`
  const net = off ? (waiting ? `Offline · ${s} auf Upload` : 'Offline') : waiting ? `${s} auf Upload …` : ''
  const text = [
    needUpdate ? (BUSY.includes(screen()) ? 'Neue Version, wird nach der Session geladen' : 'Neue Version · Tippen zum Laden') : '',
    open ? `${open === 1 ? '1 Lauf' : `${open} Läufe`} noch nicht gespeichert · Ansehen ›` : '', net
  ].filter(Boolean)
  banner.innerHTML = ''
  for (const t of text) banner.append(Object.assign(document.createElement('div'), { textContent: t }))
  banner.style.cursor = needUpdate || open ? 'pointer' : ''
  banner.onclick = () => { if (needUpdate && !BUSY.includes(screen())) void applyUpdate(true); else if (open) go('session') }
  banner.hidden = !text.length
}
const upload = () => { if (navigator.onLine && profile) void flush(profile.id).catch(() => {}) }
onQueue(() => void showStatus())
window.addEventListener('online', () => { void showStatus(); upload() })
window.addEventListener('offline', () => void showStatus())
window.addEventListener('hashchange', () => { if (needUpdate && !BUSY.includes(screen())) void applyUpdate(true); void showStatus() })
// Bei wackligem Netz meldet das Handy kein „online“: solange etwas wartet, regelmaessig versuchen
setInterval(() => { if (document.visibilityState === 'visible') upload() }, 30000)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') upload() })

restore().finally(() => {
  showUser()
  startRouter()
  void showStatus()
  upload()
})

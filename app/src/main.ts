import './style.css'
import { registerSW } from 'virtual:pwa-register'
import { $ } from './lib/dom'
import { route, setGuard, startRouter } from './lib/router'
import { profile, restore, showUser } from './lib/user'
import { supabase } from './lib/supabase'
import { bySession, flush, onQueue, pending } from './lib/offline'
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

// Ticket 16: Hinweis oben „Offline · 2 Sessions warten auf Upload“
async function showStatus() {
  if (!supabase) return
  const waiting = profile ? bySession(await pending(profile.id)).length : 0
  const off = !navigator.onLine
  const s = waiting === 1 ? '1 Session wartet' : `${waiting} Sessions warten`
  banner.textContent = off ? (waiting ? `Offline · ${s} auf Upload` : 'Offline') : waiting ? `${s} auf Upload …` : ''
  banner.hidden = !off && !waiting
}
const upload = () => { if (navigator.onLine && profile) void flush(profile.id).catch(() => {}) }
onQueue(() => void showStatus())
window.addEventListener('online', () => { void showStatus(); upload() })
window.addEventListener('offline', () => void showStatus())
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') upload() })

restore().finally(() => {
  showUser()
  startRouter()
  void showStatus()
  upload()
})
registerSW({ immediate: true })

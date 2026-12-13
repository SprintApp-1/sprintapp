import './style.css'
import { registerSW } from 'virtual:pwa-register'
import { $ } from './lib/dom'
import { route, setGuard, startRouter } from './lib/router'
import { profile, restore, showUser } from './lib/user'
import { supabase } from './lib/supabase'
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

// Ohne Konto nur der Login, mit Konto kein Login. Admin-Bereich nur fuer Admins.
setGuard(name => {
  if (!profile) return name === 'login' ? name : 'login'
  if (name === 'login') return 'group'
  if (name === 'admin' && !profile.is_admin) return 'group'
  return name
})

const banner = $('#banner')
banner.hidden = !!supabase
banner.textContent = 'Keine Verbindung zum Server eingerichtet'

restore().finally(() => {
  showUser()
  startRouter()
})
registerSW({ immediate: true })

import './style.css'
import { registerSW } from 'virtual:pwa-register'
import { $ } from './lib/dom'
import { route, startRouter } from './lib/router'
import { showUser, userName } from './lib/user'
import { supabase } from './lib/supabase'
import login from './views/login'
import group from './views/group'
import session from './views/session'
import start from './views/start'
import goal from './views/goal'
import assign from './views/assign'
import stats from './views/stats'
import hist from './views/hist'

route('login', login, null)
route('group', group, 'group')
route('session', session, 'session')
route('start', start, 'session')
route('goal', goal, 'session')
route('assign', assign, 'session')
route('stats', stats, 'stats')
route('hist', hist, 'hist')

const banner = $('#banner')
banner.hidden = false
banner.textContent = supabase
  ? 'Vorschau: Daten sind noch Platzhalter'
  : 'Vorschau ohne Server: Daten sind Platzhalter'

showUser()
if (userName && !location.hash) location.hash = '#/group'
startRouter()
registerSW({ immediate: true })

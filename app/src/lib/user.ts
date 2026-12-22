import { $ } from './dom'
import { supabase } from './supabase'
import { clearCache, isNetError, readCache, writeCache } from './cache'

export type Profile = { id: string; name: string; is_admin: boolean; avatar?: string | null; created_at?: string }

// Login-Key ist das Passwort. Die E-Mail wird nur intern aus dem Key abgeleitet, es geht nie Post raus.
const EMAIL_DOMAIN = 'login.sprintapp.app'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export let profile: Profile | null = null

const ERRORS: Record<string, string> = {
  invite_invalid: 'Dieser Key oder Personen-Code ist ungültig oder schon benutzt.',
  name_invalid: 'Der Name muss 2 bis 24 Zeichen lang sein.',
  name_taken: 'Diesen Namen gibt es schon.',
  already_registered: 'Dieses Konto ist schon registriert.',
  not_admin: 'Nur der Admin kann Keys erzeugen.',
  not_registered: 'Dein Konto ist nicht fertig registriert.',
  group_name_invalid: 'Der Gruppenname muss 2 bis 40 Zeichen lang sein.',
  group_code_invalid: 'Diesen Gruppen-Code gibt es nicht.',
  not_group_admin: 'Das darf nur der Admin der Gruppe.',
  not_group_member: 'Du bist nicht in dieser Gruppe.',
  distance_invalid: 'Diese Distanz geht nicht.',
  no_free_code: 'Gerade ist kein Sync-Code frei. Bitte gleich nochmal.',
  runner_not_in_group: 'Eine Person ist nicht in der Gruppe dieser Session.',
  runs_invalid: 'Diese Zeiten sind ungültig.',
  date_invalid: 'Dieses Datum geht nicht.',
  not_allowed: 'Diese Zeit darf nur ändern, wer sie gespeichert oder die Session angelegt hat, oder ein Admin.',
  sync_code_invalid: 'Zu diesem Code gibt es keine offene Session in deinen Gruppen.',
  track_name_invalid: 'Der Name der Strecke muss 1 bis 40 Zeichen lang sein.',
  track_points_invalid: 'Start und Ziel der Strecke fehlen oder liegen aufeinander.',
  track_not_allowed: 'Diese Strecke dürfen nur ändern, wer sie angelegt hat, und Gruppen-Admins.',
  arena_invalid: 'Diese Arena gibt es nicht.',
  too_many_tracks: 'Deine Gruppe hat schon 200 Strecken.',
  track_invalid: 'Diese Strecke gehört nicht zu deiner Gruppe.',
  ground_invalid: 'Diese Bodenangabe geht nicht.',
  weather_invalid: 'Diese Wetterangaben gehen nicht.',
  place_invalid: 'Diese Ortsangabe geht nicht.',
  batch_invalid: 'Diese Zeiten wurden schon in einer anderen Session gespeichert.',
  offline_invalid: 'Diese Offline-Session lässt sich nicht hochladen.',
  view_invalid: 'Dieser Kartenausschnitt geht nicht.',
  kind_invalid: 'Diese Art von Session geht hier nicht.',
  relay_runners_invalid: 'Bitte vier verschiedene Läufer wählen.',
  relay_splits_invalid: 'Die Wechsel müssen aufsteigen und vor der Gesamtzeit liegen.',
  avatar_invalid: 'Dieses Bild geht nicht. Bitte ein anderes Foto wählen.',
  guest_invalid: 'Diese Person ohne Account gibt es nicht mehr.',
  guest_in_relay: 'Die Person läuft in einer gespeicherten Staffel mit. Bitte die Staffel zuerst ändern.',
  guest_code_invalid: 'Diesen Personen-Code gibt es nicht oder er wurde schon benutzt.',
  claim_conflict: 'Du und die Person seid in derselben Staffel. Bitte die Staffel zuerst ändern.',
  too_many_guests: 'Deine Gruppe hat schon 100 Personen ohne Account.',
  'Invalid login credentials': 'Dieser Key ist unbekannt.'
}
export function errorText(e: unknown) {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)
  if (ERRORS[msg]) return ERRORS[msg]
  return isNetError(e) ? 'Keine Verbindung zum Server. Bitte nochmal versuchen.' : msg
}

function need() {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  return supabase
}

export const normKey = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, '')

async function emailFor(loginKey: string) {
  const data = new TextEncoder().encode('sprintapp:' + normKey(loginKey))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return [...hash.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('') + '@' + EMAIL_DOMAIN
}

/** Persoenlicher Login-Key wie SPR-7K2M-QX9P-4HDA (16 Zeichen, gut 75 Bit Zufall) */
export function newLoginKey() {
  const b = crypto.getRandomValues(new Uint8Array(15))
  let s = ''
  for (let i = 0; i < 15; i++) s += ALPHABET[b[i] % 32]
  return 'SPR-' + s.slice(0, 5) + '-' + s.slice(5, 10) + '-' + s.slice(10)
}

async function loadProfile() {
  const sb = need()
  const { data: u, error: ue } = await sb.auth.getUser()
  if (ue && isNetError(ue)) throw ue
  if (!u.user) { profile = null; return null }
  // Profilbild gibt es ab Migration 0010
  let { data, error } = await sb.from('profiles').select('id,name,is_admin,avatar,created_at').eq('id', u.user.id).maybeSingle<Profile>()
  if (error && !isNetError(error)) ({ data, error } = await sb.from('profiles').select('id,name,is_admin,created_at').eq('id', u.user.id).maybeSingle<Profile>())
  if (error) throw error
  profile = data
  if (data) writeCache('profile', data)
  return profile
}

/** Beim Start: bestehende Sitzung wiederherstellen */
export async function restore() {
  if (!supabase) return null
  // Offline (Ticket 16): mit dem zuletzt angemeldeten Konto weiter, Daten aus dem Speicher des Handys
  const saved = readCache<Profile>('profile')
  const offline = () => { profile = saved; return profile }
  let session = null
  try { session = (await supabase.auth.getSession()).data.session } catch { /* ohne Netz */ }
  if (!session) return saved && !navigator.onLine ? offline() : null
  if (!navigator.onLine && saved?.id === session.user.id) return offline()
  try { return await loadProfile() } catch { return saved && saved.id === session.user.id ? offline() : null }
}

export async function login(loginKey: string) {
  const sb = need()
  const { error } = await sb.auth.signInWithPassword({ email: await emailFor(loginKey), password: normKey(loginKey) })
  if (error) throw error
  const p = await loadProfile()
  if (!p) { await sb.auth.signOut(); throw new Error('Zu diesem Key gibt es kein fertiges Konto. Bitte neu registrieren.') }
  showUser()
  return p
}

/** Registrierung: Einladungs-Key pruefen, Konto anlegen, Key einloesen. Gibt den neuen Login-Key zurueck. */
export async function register(invite: string, name: string) {
  const sb = need()
  const { data: check, error: e1 } = await sb.rpc('check_registration', { invite, wanted_name: name })
  if (e1) throw e1
  if (check !== 'ok') throw new Error(check as string)
  const loginKey = newLoginKey()
  const { data, error: e2 } = await sb.auth.signUp({ email: await emailFor(loginKey), password: normKey(loginKey) })
  if (e2) throw e2
  if (!data.session) throw new Error('Der Server verlangt eine E-Mail-Bestätigung. In Supabase unter Authentication → Sign In / Providers → Email „Confirm email“ ausschalten.')
  const { error: e3 } = await sb.rpc('redeem_invite', { invite, wanted_name: name })
  if (e3) { await sb.auth.signOut(); throw e3 }
  await loadProfile()
  showUser()
  return loginKey
}

export async function logout() {
  if (supabase) await supabase.auth.signOut()
  profile = null
  clearCache()
  showUser()
}

export async function createInvite() {
  const { data, error } = await need().rpc('create_invite')
  if (error) throw error
  return data as string
}

export async function listInvites() {
  const { data, error } = await need()
    .from('invite_keys')
    .select('key,created_at,redeemed_at,redeemed:profiles!invite_keys_redeemed_by_fkey(name)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as unknown as { key: string; created_at: string; redeemed_at: string | null; redeemed: { name: string } | null }[]
}

export async function listMembers() {
  // Personen ohne Account (Ticket 25) gehoeren nicht in die Nutzerliste
  let { data, error } = await need().from('profiles').select('id,name,is_admin').is('guest_of', null).order('name')
  if (error) ({ data, error } = await need().from('profiles').select('id,name,is_admin').order('name'))
  if (error) throw error
  return data as Profile[]
}

export function showUser() {
  const who = $('#who')
  who.innerHTML = profile?.avatar && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(profile.avatar) ? `<img src="${profile.avatar}" alt="">` : ''
  who.append(profile?.name || 'nicht angemeldet')
  who.classList.toggle('on', !!profile)
  who.setAttribute('role', profile ? 'button' : '')
  who.title = profile ? 'Mein Profil' : ''
}

// ---------- Profil (Ticket 23) ----------
export async function setMyName(name: string) {
  const { error } = await need().rpc('set_my_name', { new_name: name })
  if (error) throw error
  if (profile) { profile = { ...profile, name: name.trim() }; writeCache('profile', profile) }
  showUser()
}
export async function setMyAvatar(img: string | null) {
  const { error } = await need().rpc('set_my_avatar', { img })
  if (error) throw error
  if (profile) { profile = { ...profile, avatar: img }; writeCache('profile', profile) }
  showUser()
}

/** Foto quadratisch zuschneiden (Mitte) und auf 256 x 256 JPEG verkleinern, unter 58 000 Zeichen */
export async function avatarFromFile(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256)
  bmp.close()
  for (const q of [0.85, 0.75, 0.6, 0.45, 0.3]) {
    const url = c.toDataURL('image/jpeg', q)
    if (url.length <= 58000) return url
  }
  throw new Error('avatar_invalid')
}

import { $, load, save } from './dom'

// Vorlaeufig nur lokal. Echte Anmeldung per Key kommt mit Ticket 02.
const KEY = 'sprintapp.user'
export let userName: string | null = load<string | null>(KEY, null)

export function setUser(name: string | null) {
  userName = name
  save(KEY, name)
  showUser()
}

export function showUser() {
  const who = $('#who')
  who.textContent = userName || 'nicht angemeldet'
  who.classList.toggle('on', !!userName)
}

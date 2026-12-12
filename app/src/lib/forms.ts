import { load, save } from './dom'

// Sprintformen: Liste bleibt auf dem Geraet
const KEY = 'sprintapp.forms'
const DEFAULT = [60, 100, 200]

const stored = load<{ list?: unknown; cur?: unknown }>(KEY, {})
export let forms: number[] = Array.isArray(stored.list)
  ? stored.list.filter((n): n is number => typeof n === 'number' && isFinite(n) && n > 0)
  : []
if (!forms.length) forms = [...DEFAULT]
export let curForm: number = forms.includes(stored.cur as number) ? (stored.cur as number) : forms[0]

export const fmtM = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',') + ' m'

function persist() { save(KEY, { list: forms, cur: curForm }) }

export function selectForm(n: number) { curForm = n; persist() }
export function addForm(n: number) { forms.push(n); forms.sort((a, b) => a - b); persist() }
export function removeForm(n: number) {
  forms = forms.filter(x => x !== n)
  if (!forms.includes(curForm)) curForm = forms[0]
  persist()
}

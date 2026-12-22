// Kleine Ablage auf dem Handy (IndexedDB): wartende Zeiten (Ticket 16, 27) und angefangene Laeufe (Ticket 26)
export type Store = 'queue' | 'drafts'

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open('sprintapp', 2)
    r.onupgradeneeded = () => {
      const d = r.result
      if (!d.objectStoreNames.contains('queue')) d.createObjectStore('queue', { keyPath: 'bid' })
      if (!d.objectStoreNames.contains('drafts')) d.createObjectStore('drafts', { keyPath: 'id' })
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })
}

/** Alles in f gelingt zusammen oder gar nicht */
export async function write(f: (s: (n: Store) => IDBObjectStore) => void): Promise<void> {
  const d = await open()
  try {
    await new Promise<void>((ok, fail) => {
      const t = d.transaction(['queue', 'drafts'], 'readwrite')
      t.oncomplete = () => ok()
      t.onerror = t.onabort = () => fail(t.error ?? new Error('Speicher auf dem Handy nicht verfügbar'))
      f(n => t.objectStore(n))
    })
  } finally { d.close() }
}

export async function all<T>(n: Store): Promise<T[]> {
  const d = await open()
  try {
    return await new Promise<T[]>((ok, fail) => {
      const r = d.transaction(n).objectStore(n).getAll() as IDBRequest<T[]>
      r.onsuccess = () => ok(r.result)
      r.onerror = () => fail(r.error)
    })
  } finally { d.close() }
}

let asked = false
/** Den Browser bitten, die Ablage nicht von selbst zu leeren */
export function keepStorage() {
  if (asked) return
  asked = true
  void navigator.storage?.persist?.().catch(() => {})
}

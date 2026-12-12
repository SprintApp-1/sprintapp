import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

/** Supabase-Client. Accounts, Gruppen und Sync kommen in Ticket 02 bis 04 dazu. */
export const supabase = url && key ? createClient(url, key) : null

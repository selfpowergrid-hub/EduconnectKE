import { createClient } from '@supabase/supabase-js'
import { forgetIfClosed } from '../signin/device'
import { everyRow } from './everyRow'
import { AT_SCHOOL } from './place'

// A school computer answers at the address of the pages, whichever that is, and its key is the same at
// every school (school-computer/web/Caddyfile).
const supabaseUrl = AT_SCHOOL ? window.location.origin : import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = AT_SCHOOL ? 'sb_publishable_school_computer' : import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase URL or Anon Key is missing. Check your .env file.')
}

// Before the client looks for a saved sign-in: some people want theirs gone by now.
forgetIfClosed()

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,   // Save session to localStorage
    autoRefreshToken: true, // Enable silent token refresh
    detectSessionInUrl: true, // Handle email confirmation links
  },
  // Supabase sends at most 1,000 rows for one request. This gets the rest.
  global: { fetch: everyRow((...request) => fetch(...request)) },
})

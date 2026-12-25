import { createClient } from '@supabase/supabase-js'
import { forgetIfClosed } from '../signin/device'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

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
})

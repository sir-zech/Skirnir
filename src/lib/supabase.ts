import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase credentials missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env'
  )
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder'
)

export async function createTransferSession(data: {
  code: string
  peerId: string
  fileName: string
  fileSize: number
  fileType: string
}) {
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

  const { data: session, error } = await supabase
    .from('transfer_sessions')
    .insert({
      code: data.code,
      peer_id: data.peerId,
      file_name: data.fileName,
      file_size: data.fileSize,
      file_type: data.fileType,
      expires_at: expiresAt,
      status: 'waiting',
    })
    .select()
    .single()

  if (error) throw error
  return session
}

export async function getTransferSession(code: string) {
  const { data: session, error } = await supabase
    .from('transfer_sessions')
    .select('*')
    .eq('code', code)
    .in('status', ['waiting', 'broadcasting'])
    .gt('expires_at', new Date().toISOString())
    .single()

  if (error) throw error
  return session
}

export interface BroadcastSession {
  code: string
  peer_id: string
  file_name: string
  file_size: number
  file_type: string
  created_at: string
}

/**
 * List active broadcast sessions a receiver can join. A sender enters
 * this list by flipping status to 'broadcasting' (see markBroadcasting).
 */
export async function listBroadcastSessions(): Promise<BroadcastSession[]> {
  const { data, error } = await supabase
    .from('transfer_sessions')
    .select('code, peer_id, file_name, file_size, file_type, created_at')
    .eq('status', 'broadcasting')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) throw error
  return (data ?? []) as BroadcastSession[]
}

/**
 * Flip a session in/out of the public broadcast list.
 */
export async function markBroadcasting(code: string, on: boolean) {
  const { error } = await supabase
    .from('transfer_sessions')
    .update({ status: on ? 'broadcasting' : 'waiting' })
    .eq('code', code)

  if (error) throw error
}

export async function updateTransferStatus(
  code: string,
  status: string
) {
  const { error } = await supabase
    .from('transfer_sessions')
    .update({ status })
    .eq('code', code)

  if (error) throw error
}

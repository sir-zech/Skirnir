import Peer, { type DataConnection } from 'peerjs'

const CHUNK_SIZE = 64 * 1024
const BUFFER_HIGH_WATER = 16 * 1024 * 1024

export interface FileMeta {
  name: string
  size: number
  type: string
  lastModified: number
}

export interface BatchMeta {
  fileCount: number
  totalBytes: number
  files: FileMeta[]
}

export type HostEvent =
  | { type: 'receiver-connected'; id: string }
  | { type: 'receiver-progress'; id: string; sent: number; total: number }
  | { type: 'receiver-completed'; id: string }
  | { type: 'receiver-disconnected'; id: string }
  | { type: 'receiver-error'; id: string; message: string }

export interface Host {
  peerId: string
  destroy: () => void
  on: (cb: (ev: HostEvent) => void) => () => void
  getActiveCount: () => number
  setBroadcastMode: (enabled: boolean) => void
}

interface ConnSession {
  conn: DataConnection
  bytesSent: number
}

function createPeer(id?: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id
      ? new Peer(id, { debug: import.meta.env.DEV ? 1 : 0 })
      : new Peer({ debug: import.meta.env.DEV ? 1 : 0 })
    peer.on('open', () => resolve(peer))
    peer.on('error', (err) => reject(err))
  })
}

async function waitForBuffer(conn: DataConnection): Promise<void> {
  const dc = (conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel
  if (!dc) return
  while (dc.bufferedAmount > BUFFER_HIGH_WATER) {
    await new Promise((r) => setTimeout(r, 16))
  }
}

export async function hostFiles(files: File[]): Promise<Host> {
  const peer = await createPeer()
  const listeners = new Set<(ev: HostEvent) => void>()
  const sessions = new Map<string, ConnSession>()
  let broadcast = false

  const emit = (ev: HostEvent) => {
    listeners.forEach((cb) => cb(ev))
  }

  const batchMeta: BatchMeta = {
    fileCount: files.length,
    totalBytes: files.reduce((a, f) => a + f.size, 0),
    files: files.map((f) => ({
      name: f.name,
      size: f.size,
      type: f.type,
      lastModified: f.lastModified,
    })),
  }

  const buffers = await Promise.all(files.map((f) => f.arrayBuffer()))

  peer.on('connection', (conn) => {
    const id = conn.peer
    sessions.set(id, { conn, bytesSent: 0 })

    conn.on('open', async () => {
      emit({ type: 'receiver-connected', id })
      try {
        conn.send({ type: 'batch-meta', payload: batchMeta })

        let runningSent = 0
        for (let i = 0; i < files.length; i++) {
          const file = files[i]
          const buffer = buffers[i]

          conn.send({
            type: 'file-meta',
            payload: {
              name: file.name,
              size: file.size,
              type: file.type,
              lastModified: file.lastModified,
            } satisfies FileMeta,
          })

          let offset = 0
          while (offset < buffer.byteLength) {
            await waitForBuffer(conn)
            const end = Math.min(offset + CHUNK_SIZE, buffer.byteLength)
            const chunk = buffer.slice(offset, end)
            conn.send({ type: 'file-chunk', payload: { chunk } })
            const delta = end - offset
            offset = end
            runningSent += delta
            const session = sessions.get(id)
            if (session) session.bytesSent = runningSent
            emit({
              type: 'receiver-progress',
              id,
              sent: runningSent,
              total: batchMeta.totalBytes,
            })
            if (offset % (CHUNK_SIZE * 16) === 0) {
              await new Promise((r) => setTimeout(r, 0))
            }
          }
          conn.send({ type: 'file-complete', payload: { name: file.name } })
        }
        conn.send({ type: 'batch-complete', payload: null })
        emit({ type: 'receiver-completed', id })

        if (!broadcast) {
          setTimeout(() => conn.close(), 500)
        }
      } catch (err) {
        emit({
          type: 'receiver-error',
          id,
          message: err instanceof Error ? err.message : String(err),
        })
      }
    })

    conn.on('close', () => {
      sessions.delete(id)
      emit({ type: 'receiver-disconnected', id })
    })

    conn.on('error', (err) => {
      emit({
        type: 'receiver-error',
        id,
        message: err.message ?? String(err),
      })
    })
  })

  return {
    peerId: peer.id,
    destroy: () => {
      sessions.forEach((s) => s.conn.close())
      sessions.clear()
      peer.destroy()
    },
    on: (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    getActiveCount: () => sessions.size,
    setBroadcastMode: (enabled) => {
      broadcast = enabled
    },
  }
}

export interface ClientEvents {
  onBatchMeta: (meta: BatchMeta) => void
  onFileMeta: (meta: FileMeta) => void
  onProgress: (received: number, total: number) => void
  onFileComplete: (blob: Blob, meta: FileMeta) => void
  onBatchComplete: () => void
  onError: (msg: string) => void
}

export interface Client {
  destroy: () => void
}

export async function fetchFromHost(
  remoteId: string,
  events: ClientEvents
): Promise<Client> {
  const peer = await createPeer()
  const conn = peer.connect(remoteId, { reliable: true })

  await new Promise<void>((resolve, reject) => {
    let settled = false
    const t = setTimeout(() => {
      if (settled) return
      settled = true
      reject(new Error('Connection timed out'))
    }, 30000)
    conn.on('open', () => {
      if (settled) return
      settled = true
      clearTimeout(t)
      resolve()
    })
    conn.on('error', (err) => {
      if (settled) return
      settled = true
      clearTimeout(t)
      reject(err)
    })
  })

  let batchMeta: BatchMeta | null = null
  let currentMeta: FileMeta | null = null
  let chunks: ArrayBuffer[] = []
  let receivedBytes = 0

  conn.on('data', (data: unknown) => {
    const msg = data as { type: string; payload: { [k: string]: unknown } }
    switch (msg.type) {
      case 'batch-meta':
        batchMeta = msg.payload as unknown as BatchMeta
        events.onBatchMeta(batchMeta)
        break
      case 'file-meta':
        currentMeta = msg.payload as unknown as FileMeta
        chunks = []
        events.onFileMeta(currentMeta)
        break
      case 'file-chunk': {
        const chunk = (msg.payload as { chunk: ArrayBuffer }).chunk
        chunks.push(chunk)
        receivedBytes += chunk.byteLength
        events.onProgress(receivedBytes, batchMeta?.totalBytes ?? 0)
        break
      }
      case 'file-complete': {
        if (currentMeta) {
          const blob = new Blob(chunks, { type: currentMeta.type })
          events.onFileComplete(blob, currentMeta)
          chunks = []
          currentMeta = null
        }
        break
      }
      case 'batch-complete':
        events.onBatchComplete()
        break
      case 'error':
        events.onError(String(msg.payload))
        break
    }
  })

  conn.on('close', () => {
    if (!batchMeta || receivedBytes < batchMeta.totalBytes) {
      events.onError('Connection closed before transfer completed')
    }
  })

  conn.on('error', (err) => {
    events.onError(err.message ?? String(err))
  })

  return {
    destroy: () => {
      conn.close()
      peer.destroy()
    },
  }
}

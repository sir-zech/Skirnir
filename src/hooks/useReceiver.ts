import { useCallback, useEffect, useRef } from 'react'
import { fetchFromHost, type Client } from '@/lib/peer'
import { getTransferSession, updateTransferStatus } from '@/lib/supabase'
import { downloadBlob } from '@/lib/format'
import { SpeedAverager, calculateETA } from '@/lib/eta'
import { useReceiverStore } from '@/store/receiver-store'
import { useSettingsStore } from '@/store/settings-store'

export function useReceiver() {
  const clientRef = useRef<Client | null>(null)
  const averagerRef = useRef(new SpeedAverager())
  const store = useReceiverStore()

  const start = useCallback(
    async (code: string) => {
      const trimmed = code.trim().toUpperCase()
      if (!trimmed) return
      try {
        store.setCode(trimmed)
        store.setView('connecting')
        averagerRef.current.reset()

        let peerId: string | null = null
        try {
          const session = await getTransferSession(trimmed)
          peerId = session.peer_id
        } catch {
          peerId = trimmed
        }
        if (!peerId) throw new Error('No active session for that code')

        const client = await fetchFromHost(peerId, {
          onBatchMeta: (meta) => {
            useReceiverStore.getState().setPreview({
              fileCount: meta.fileCount,
              totalBytes: meta.totalBytes,
              files: meta.files,
            })
            useReceiverStore.getState().setView('receiving')
            useReceiverStore.getState().setProgress({
              bytesTransferred: 0,
              totalBytes: meta.totalBytes,
              speed: 0,
              percentage: 0,
              etaSeconds: 0,
            })
          },
          onFileMeta: (meta) => {
            useReceiverStore.getState().setCurrentFileName(meta.name)
          },
          onProgress: (received, total) => {
            const speed = averagerRef.current.push(received)
            const eta = calculateETA(total - received, speed)
            useReceiverStore.getState().setProgress({
              bytesTransferred: received,
              totalBytes: total,
              speed,
              percentage: total > 0 ? Math.floor((received / total) * 100) : 0,
              etaSeconds: eta,
            })
          },
          onFileComplete: (blob, meta) => {
            useReceiverStore.getState().addReceivedFile({
              blob,
              name: meta.name,
              size: meta.size,
              type: meta.type,
            })
            if (useSettingsStore.getState().autoDownload) {
              downloadBlob(blob, meta.name)
            }
          },
          onBatchComplete: () => {
            useReceiverStore.getState().setView('success')
            updateTransferStatus(trimmed, 'completed').catch(() => {})
          },
          onError: (msg) => {
            useReceiverStore.getState().setError(msg)
            useReceiverStore.getState().setView('error')
          },
        })
        clientRef.current = client
      } catch (err) {
        store.setError(err instanceof Error ? err.message : 'Connection failed')
        store.setView('error')
      }
    },
    [store]
  )

  const cancel = useCallback(() => {
    clientRef.current?.destroy()
    clientRef.current = null
    averagerRef.current.reset()
    store.reset()
  }, [store])

  const downloadAll = useCallback(() => {
    store.receivedFiles.forEach((f) => downloadBlob(f.blob, f.name))
  }, [store.receivedFiles])

  useEffect(() => {
    return () => {
      clientRef.current?.destroy()
      clientRef.current = null
    }
  }, [])

  return {
    view: store.view,
    code: store.code,
    preview: store.preview,
    progress: store.progress,
    receivedFiles: store.receivedFiles,
    currentFileName: store.currentFileName,
    error: store.error,
    start,
    cancel,
    downloadAll,
  }
}

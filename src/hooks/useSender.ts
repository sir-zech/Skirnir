import { useCallback, useEffect, useRef } from 'react'
import { hostFiles, type Host } from '@/lib/peer'
import { createTransferSession, updateTransferStatus, markBroadcasting } from '@/lib/supabase'
import { generateShareCode } from '@/lib/format'
import { SpeedAverager, calculateETA } from '@/lib/eta'
import { useSenderStore } from '@/store/sender-store'

export function useSender() {
  const hostRef = useRef<Host | null>(null)
  const averagerRef = useRef(new SpeedAverager())

  const store = useSenderStore()

  const start = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      try {
        store.setFiles(files)
        store.setView('sharing')
        averagerRef.current.reset()

        const host = await hostFiles(files)
        hostRef.current = host
        host.setBroadcastMode(useSenderStore.getState().broadcastMode)
        store.setPeerId(host.peerId)

        const code = generateShareCode()
        store.setShareCode(code)

        const totalBytes = files.reduce((a, f) => a + f.size, 0)
        const fileMeta = files[0]
        try {
          await createTransferSession({
            code,
            peerId: host.peerId,
            fileName:
              files.length > 1 ? `${files.length} files` : fileMeta.name,
            fileSize: totalBytes,
            fileType: files.length > 1 ? 'multi' : fileMeta.type || 'unknown',
          })
        } catch {
          console.warn('[skirnir] supabase unavailable, using peer id as code')
        }

        const offHost = host.on((ev) => {
          const s = useSenderStore.getState()
          switch (ev.type) {
            case 'receiver-connected':
              s.upsertReceiver({
                id: ev.id,
                bytesSent: 0,
                status: 'transferring',
              })
              if (!s.broadcastMode) s.setView('transferring')
              break
            case 'receiver-progress': {
              s.upsertReceiver({
                id: ev.id,
                bytesSent: ev.sent,
                status: 'transferring',
              })
              if (!s.broadcastMode) {
                const speed = averagerRef.current.push(ev.sent)
                const eta = calculateETA(ev.total - ev.sent, speed)
                s.setProgress({
                  bytesTransferred: ev.sent,
                  totalBytes: ev.total,
                  speed,
                  percentage:
                    ev.total > 0 ? Math.floor((ev.sent / ev.total) * 100) : 0,
                  etaSeconds: eta,
                })
              }
              break
            }
            case 'receiver-completed':
              s.upsertReceiver({
                id: ev.id,
                bytesSent: totalBytes,
                status: 'completed',
              })
              if (!s.broadcastMode) {
                s.setView('success')
                updateTransferStatus(code, 'completed').catch(() => {})
              }
              break
            case 'receiver-disconnected':
              s.removeReceiver(ev.id)
              break
            case 'receiver-error':
              s.upsertReceiver({
                id: ev.id,
                bytesSent: 0,
                status: 'error',
              })
              s.setError(ev.message)
              break
          }
        })
        return offHost
      } catch (err) {
        store.setError(err instanceof Error ? err.message : 'Failed to start sharing')
        store.setView('idle')
      }
    },
    [store]
  )

  const stop = useCallback(() => {
    hostRef.current?.destroy()
    hostRef.current = null
    averagerRef.current.reset()
    store.reset()
  }, [store])

  const setBroadcastMode = useCallback(
    (enabled: boolean) => {
      store.setBroadcastMode(enabled)
      hostRef.current?.setBroadcastMode(enabled)
      const code = useSenderStore.getState().shareCode
      if (code) {
        markBroadcasting(code, enabled).catch(() => {
          /* discovery is best-effort; ignore signaling failures */
        })
      }
    },
    [store]
  )

  useEffect(() => {
    return () => {
      hostRef.current?.destroy()
      hostRef.current = null
    }
  }, [])

  return {
    view: store.view,
    files: store.files,
    shareCode: store.shareCode,
    peerId: store.peerId,
    progress: store.progress,
    receivers: store.receivers,
    broadcastMode: store.broadcastMode,
    error: store.error,
    start,
    stop,
    setBroadcastMode,
    addFiles: store.addFiles,
    removeFile: store.removeFile,
  }
}

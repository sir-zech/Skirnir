import { create } from 'zustand'
import type { SenderView, TransferProgress, ConnectedReceiver } from '@/types'

const defaultProgress: TransferProgress = {
  bytesTransferred: 0,
  totalBytes: 0,
  speed: 0,
  percentage: 0,
  etaSeconds: 0,
}

interface SenderState {
  view: SenderView
  files: File[]
  shareCode: string | null
  peerId: string | null
  progress: TransferProgress
  receivers: Map<string, ConnectedReceiver>
  broadcastMode: boolean
  error: string | null

  setView: (v: SenderView) => void
  setFiles: (f: File[]) => void
  addFiles: (f: File[]) => void
  removeFile: (index: number) => void
  setShareCode: (c: string) => void
  setPeerId: (id: string) => void
  setProgress: (p: Partial<TransferProgress>) => void
  upsertReceiver: (r: ConnectedReceiver) => void
  removeReceiver: (id: string) => void
  setBroadcastMode: (b: boolean) => void
  setError: (e: string | null) => void
  reset: () => void
}

export const useSenderStore = create<SenderState>((set) => ({
  view: 'idle',
  files: [],
  shareCode: null,
  peerId: null,
  progress: { ...defaultProgress },
  receivers: new Map(),
  broadcastMode: false,
  error: null,

  setView: (v) => set({ view: v }),
  setFiles: (f) => set({ files: f }),
  addFiles: (f) => set((s) => ({ files: [...s.files, ...f] })),
  removeFile: (index) =>
    set((s) => ({ files: s.files.filter((_, i) => i !== index) })),
  setShareCode: (c) => set({ shareCode: c }),
  setPeerId: (id) => set({ peerId: id }),
  setProgress: (p) =>
    set((s) => ({ progress: { ...s.progress, ...p } })),
  upsertReceiver: (r) =>
    set((s) => {
      const next = new Map(s.receivers)
      next.set(r.id, r)
      return { receivers: next }
    }),
  removeReceiver: (id) =>
    set((s) => {
      const next = new Map(s.receivers)
      next.delete(id)
      return { receivers: next }
    }),
  setBroadcastMode: (b) => set({ broadcastMode: b }),
  setError: (e) => set({ error: e }),
  reset: () =>
    set({
      view: 'idle',
      files: [],
      shareCode: null,
      peerId: null,
      progress: { ...defaultProgress },
      receivers: new Map(),
      error: null,
    }),
}))

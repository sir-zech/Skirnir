import { create } from 'zustand'
import type { ReceiverView, TransferProgress, BatchPreview, ReceivedFile } from '@/types'

const defaultProgress: TransferProgress = {
  bytesTransferred: 0,
  totalBytes: 0,
  speed: 0,
  percentage: 0,
  etaSeconds: 0,
}

interface ReceiverState {
  view: ReceiverView
  code: string
  preview: BatchPreview | null
  progress: TransferProgress
  receivedFiles: ReceivedFile[]
  currentFileName: string | null
  error: string | null

  setView: (v: ReceiverView) => void
  setCode: (c: string) => void
  setPreview: (p: BatchPreview | null) => void
  setProgress: (p: Partial<TransferProgress>) => void
  addReceivedFile: (f: ReceivedFile) => void
  setCurrentFileName: (n: string | null) => void
  setError: (e: string | null) => void
  reset: () => void
}

export const useReceiverStore = create<ReceiverState>((set) => ({
  view: 'idle',
  code: '',
  preview: null,
  progress: { ...defaultProgress },
  receivedFiles: [],
  currentFileName: null,
  error: null,

  setView: (v) => set({ view: v }),
  setCode: (c) => set({ code: c }),
  setPreview: (p) => set({ preview: p }),
  setProgress: (p) =>
    set((s) => ({ progress: { ...s.progress, ...p } })),
  addReceivedFile: (f) =>
    set((s) => ({ receivedFiles: [...s.receivedFiles, f] })),
  setCurrentFileName: (n) => set({ currentFileName: n }),
  setError: (e) => set({ error: e }),
  reset: () =>
    set({
      view: 'idle',
      code: '',
      preview: null,
      progress: { ...defaultProgress },
      receivedFiles: [],
      currentFileName: null,
      error: null,
    }),
}))

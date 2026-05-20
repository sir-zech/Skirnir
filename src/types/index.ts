export type SenderView = 'idle' | 'sharing' | 'transferring' | 'success'
export type ReceiverView = 'idle' | 'connecting' | 'previewing' | 'receiving' | 'success' | 'error'

export interface TransferProgress {
  bytesTransferred: number
  totalBytes: number
  speed: number
  percentage: number
  etaSeconds: number
}

export interface ReceivedFile {
  blob: Blob
  name: string
  size: number
  type: string
}

export interface FilePreview {
  name: string
  size: number
  type: string
  lastModified: number
}

export interface BatchPreview {
  fileCount: number
  totalBytes: number
  files: FilePreview[]
}

export interface ConnectedReceiver {
  id: string
  bytesSent: number
  status: 'connecting' | 'transferring' | 'completed' | 'error'
}

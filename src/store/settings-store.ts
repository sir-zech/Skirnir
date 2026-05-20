import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemeMode = 'light' | 'dark' | 'system'
export type LanguageCode =
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'ja'
  | 'zh-CN'
  | 'pt-BR'
  | 'ar'

interface SettingsState {
  theme: ThemeMode
  language: LanguageCode
  autoDownload: boolean
  enableNotifications: boolean
  setTheme: (t: ThemeMode) => void
  setLanguage: (l: LanguageCode) => void
  setAutoDownload: (v: boolean) => void
  setEnableNotifications: (v: boolean) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      language: 'en',
      autoDownload: true,
      enableNotifications: false,
      setTheme: (t) => set({ theme: t }),
      setLanguage: (l) => set({ language: l }),
      setAutoDownload: (v) => set({ autoDownload: v }),
      setEnableNotifications: (v) => set({ enableNotifications: v }),
    }),
    { name: 'skirnir.settings' }
  )
)

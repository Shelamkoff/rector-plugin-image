import enLocale from './en.js'

declare module '@shelamkoff/rector-model/core/types.js' {
  interface I18nMessages extends Record<keyof typeof enLocale, string> {}
}

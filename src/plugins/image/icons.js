// Tabler icons used by the Image plugin.
// Extracted from index.js to keep the main module focused on behavior.

/** Toolbox icon — photo-plus, 16×16. */
export const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-photo">\n' +
    '\t<path stroke="none" d="M0 0h24v24H0z" fill="none" />\n' +
    '\t<path d="M15 8h.01" />\n' +
    '\t<path d="M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12" />\n' +
    '\t<path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5" />\n' +
    '\t<path d="M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3" />\n' +
    '</svg>'

/** Dropzone large icon, 48×48. */
export const ICON_SELECT = '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 8h.01"/><path d="M12.5 21h-6.5a3 3 0 0 1 -3 -3v-12a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v6.5"/><path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l4 4"/><path d="M14 14l1 -1c.67 -.644 1.45 -.824 2.182 -.54"/><path d="M16 19h6"/><path d="M19 16v6"/></svg>'

// Action bar icons (14×14, stroke-based)
export const ICON_REPLACE = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4.05 11a8 8 0 1 1 .5 4m-.5 5v-5h5"/></svg>'

export {
  MEDIA_ICON_UPLOAD as ICON_UPLOAD,
  MEDIA_ICON_URL as ICON_URL,
  MEDIA_ICON_BACK as ICON_BACK,
  MEDIA_ICON_CHEVRON_RIGHT as ICON_CHEVRON_RIGHT,
  MEDIA_ICON_SETTINGS as ICON_SETTINGS,
  MEDIA_ICON_TRASH as ICON_TRASH,
} from '@shelamkoff/rector-model/plugins/shared/mediaActionIcons.js'

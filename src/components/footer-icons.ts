// The icons of the footer's page links: the SVG paths of a 24 px grid, drawn with currentColor (rendered with set:html).
// The changelog icon (a sheet with lines and a corner) is below, with the support and download icons.
import type { PageKey } from "@/config/site";

export const FOOT_ICONS: Record<PageKey, string> = {
  inicio: '<path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z"/>',
  listas:
    '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="2.6"/>',
  subasta: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  skins:
    '<path d="M12 3a9 9 0 100 18c1.4 0 2-.9 2-1.9 0-1.4-1-1.7-1-2.9 0-1 .8-1.7 1.9-1.7H17a4 4 0 004-4c0-4.2-4-7.5-9-7.5z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.5h.01" stroke-width="2.6"/>',
  precios:
    '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 19h14"/>',
  cuenta:
    '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0114 0"/>',
  privacidad:
    '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/>',
  report:
    '<path d="M8 9.5a4 4 0 018 0"/><path d="M7 9.5h10V14a5 5 0 01-10 0z"/><path d="M12 9.5V19M9.2 6.1L7.3 3.6M14.8 6.1l1.9-2.5M7 11.5L3.5 9.5M7 14H3M7.8 16.6l-3.3 2.4M17 11.5l3.5-2M17 14h4M16.2 16.6l3.3 2.4"/>',
};

// The optional support link icon (a simple coffee cup with steam), drawn with the same 24 px stroke style.
export const SUPPORT_ICON =
  '<path d="M4 9h12v6a5 5 0 01-5 5H9a5 5 0 01-5-5V9z"/><path d="M16 11h2a2.5 2.5 0 010 5h-2"/><path d="M7.5 4.5v2M10.5 3.5v3M13.5 4.5v2"/>';

// The changelog link icon: a sheet of notes with a folded corner, the same 24 px stroke style.
export const CHANGELOG_ICON =
  '<path d="M6 3.5h9.5L20 8v12.5H6z"/><path d="M15.5 3.5V8H20"/><path d="M9.5 12.5h7M9.5 16h7M9.5 19.5h4"/>';

// The download link icon (a generic tray with an arrow pointing into it, not a brand logo), same 24 px stroke style.
export const DOWNLOAD_ICON =
  '<path d="M4 14v4.5a1.5 1.5 0 001.5 1.5h13a1.5 1.5 0 001.5-1.5V14"/><path d="M12 4v10.5M7.5 10.5L12 15l4.5-4.5"/>';

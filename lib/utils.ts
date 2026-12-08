import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// worldstreet token names, so p-4 and p-card-sm conflict and text-14 is a size, not a color.
// kept inline because this file ships in the registry; npm run tokens:check fails if they drift from tokens/*.json
const SPACING_ROLES = ["control-x-sm", "control-x", "control-x-lg", "icon-gap", "stack-xs", "stack-sm", "stack-grid", "stack-md", "stack-lg", "stack-xl", "card-sm", "card", "section", "gutter"];
const TEXT_SIZES = ["12", "14", "16", "20", "24", "32", "40", "48", "60", "76"];
const RADIUS_ROLES = ["control", "panel", "card", "dialog", "pill"];
const SHADOW_ROLES = ["raised", "overlay", "modal"];
const OPACITY_ROLES = ["disabled", "dim"];
const DURATION_ROLES = ["fast", "standard", "slow", "considered", "spin", "pulse"];
const EASE_ROLES = ["standard", "exit", "in-out"];
const Z_ROLES = ["header", "floating", "overlay", "popover", "toast", "tooltip", "skip"];
const SIZE_NAMES = {"size":["control-xs","control-sm","control-md","control-lg","control-xl","icon-sm","icon-md","icon-lg","icon-xl","icon-2xl","glyph-xs","glyph-sm","avatar-xs","avatar-sm","avatar-md","avatar-lg","avatar-xl","avatar-2xl","indicator-xs","indicator-sm"],"h":["control-xs","control-sm","control-md","control-lg","control-xl","target","header"],"w":["sidebar","rail"],"min-w":["target"],"max-w":["sheet"]};

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: SPACING_ROLES,
      text: TEXT_SIZES,
      container: ["shell", "page", "reading", ...SIZE_NAMES["max-w"]],
      radius: RADIUS_ROLES,
      shadow: SHADOW_ROLES,
      ease: EASE_ROLES,
    },
    classGroups: {
      z: [{ z: Z_ROLES }],
      duration: [{ duration: DURATION_ROLES }],
      opacity: [{ opacity: OPACITY_ROLES }],
      size: [{ size: SIZE_NAMES.size }],
      h: [{ h: SIZE_NAMES.h }],
      "min-h": [{ "min-h": SIZE_NAMES.h }],
      w: [{ w: SIZE_NAMES.w }],
      "min-w": [{ "min-w": SIZE_NAMES["min-w"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number) {
  return value.toLocaleString("en-US");
}

// Vision's own helpers (kept when the design system foundation replaced cn above).

export function avatarUrl(avatar: string | null | undefined, seed: string | null | undefined): string {
  if (avatar && avatar.trim() !== "") return avatar
  const safeSeed = encodeURIComponent((seed ?? "user").trim() || "user")
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${safeSeed}&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "0:00"
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }
  return `${minutes}:${secs.toString().padStart(2, "0")}`
}

/**
 * Compact duration labels: `45s`, `2m 55s`, `1h 12m`, `2h 5m 3s`.
 */
export function formatDurationCompact(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "—"
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours}h`)
  if (mins > 0) parts.push(`${mins}m`)
  if (secs > 0) parts.push(`${secs}s`)
  if (parts.length === 0) return `0s`
  return parts.join(" ")
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96)
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export function relativeTime(input: Date | string | number): string {
  const date = typeof input === "object" ? input : new Date(input)
  const diff = (date.getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
  if (abs < 60) return rtf.format(Math.round(diff), "second")
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute")
  if (abs < 86_400) return rtf.format(Math.round(diff / 3600), "hour")
  if (abs < 604_800) return rtf.format(Math.round(diff / 86_400), "day")
  if (abs < 2_592_000) return rtf.format(Math.round(diff / 604_800), "week")
  if (abs < 31_536_000) return rtf.format(Math.round(diff / 2_592_000), "month")
  return rtf.format(Math.round(diff / 31_536_000), "year")
}

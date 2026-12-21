"use client"

import * as React from "react"
import { Select } from "@base-ui/react/select"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import {
  AE, AU, CA, CI, CM, DE, EG, ET, FR, GB, GH, IE, IN, KE, MA, NG, RW, SN, TZ, UG, US, ZA,
} from "country-flag-icons/react/3x2"

import { COUNTRIES } from "@/components/marketplace/form"
import { cn } from "@/lib/utils"

/**
 * Flag artwork ships with the app (country-flag-icons, MIT) rather than as
 * emoji: Windows doesn't draw flag emoji, and a flag CDN would see every visitor.
 * Only the countries Vision offers are imported, to keep the bundle small.
 */
const FLAGS: Record<string, typeof NG> = {
  AE, AU, CA, CI, CM, DE, EG, ET, FR, GB, GH, IE, IN, KE, MA, NG, RW, SN, TZ, UG, US, ZA,
}

/** A small rectangular flag; decorative, since the country name sits beside it. */
export function CountryFlag({ code, className }: { code: string; className?: string }) {
  const Flag = FLAGS[code.toUpperCase()]
  if (!Flag) return <span aria-hidden className={cn("inline-block h-3.5 w-5 rounded-[3px] bg-muted", className)} />
  return <Flag aria-hidden className={cn("inline-block h-3.5 w-5 shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgb(0_0_0/0.15)]", className)} />
}

const items = COUNTRIES.map((c) => ({ value: c.code, label: c.name }))

/**
 * Country picker with a flag beside every country, for forms that used a
 * native <select> (which can't show images).
 */
export function CountrySelect({
  id,
  value,
  onValueChange,
  placeholder = "Choose a country",
  className,
}: {
  id?: string
  value: string
  onValueChange: (code: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <Select.Root
      items={items}
      value={value || null}
      onValueChange={(next) => onValueChange((next as string | null) ?? "")}
    >
      <Select.Trigger
        id={id}
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none transition-[color,box-shadow]",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-popup-open:border-ring dark:bg-input/30",
          className,
        )}
      >
        {value ? <CountryFlag code={value} /> : null}
        <Select.Value
          placeholder={placeholder}
          className="min-w-0 flex-1 truncate data-placeholder:text-muted-foreground"
        />
        <Select.Icon className="text-muted-foreground">
          <HugeiconsIcon icon={ArrowDown01Icon} className="size-4" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner sideOffset={6} alignItemWithTrigger={false} className="isolate z-50 outline-none">
          <Select.Popup
            className={cn(
              "max-h-[min(22rem,var(--available-height))] w-(--anchor-width) min-w-56 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-sm text-popover-foreground shadow-2xl shadow-black/30 outline-none dark:border-transparent",
              "origin-(--transform-origin) duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95",
            )}
          >
            <Select.List>
              {items.map((c) => (
                <Select.Item
                  key={c.value}
                  value={c.value}
                  className="flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none select-none data-highlighted:bg-accent"
                >
                  <CountryFlag code={c.value} />
                  <Select.ItemText className="flex-1">{c.label}</Select.ItemText>
                  <Select.ItemIndicator className="text-primary">
                    <HugeiconsIcon icon={Tick02Icon} className="size-4" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}

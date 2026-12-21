"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import { cn } from "@/lib/utils"

export interface EditorTab {
  id: string
  label: string
  /** Short state shown under the label, e.g. "Ready" or "Poster missing". */
  status?: string
  /** Draws the status in the warning colour. */
  needsAttention?: boolean
  content: React.ReactNode
}

/**
 * Splits the Studio film editor into tabs so it isn't one long scroll. The
 * active tab is mirrored in `?tab=`, so a refresh keeps it. Every panel stays
 * mounted and only the active one shows, so unsaved edits survive a switch.
 */
export function TitleEditorTabs({ tabs, defaultTab }: { tabs: EditorTab[]; defaultTab: string }) {
  const searchParams = useSearchParams()
  const requested = searchParams.get("tab")
  const [active, setActive] = React.useState(() =>
    tabs.some((t) => t.id === requested) ? requested! : defaultTab,
  )
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({})

  // Switch in place; history.replaceState keeps ?tab= in the URL without a
  // server round trip (a router navigation would re-render the whole page).
  const select = (id: string) => {
    setActive(id)
    const url = new URL(window.location.href)
    url.searchParams.set("tab", id)
    window.history.replaceState(window.history.state, "", url)
  }

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = tabs[(index + step + tabs.length) % tabs.length]
    select(next.id)
    tabRefs.current[next.id]?.focus()
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label="Film settings"
        className="sticky top-14 z-10 -mx-1 grid grid-cols-3 gap-1 rounded-xl border border-border/60 bg-card/95 p-1 backdrop-blur md:top-0"
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === active
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node
              }}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "flex min-w-0 flex-col items-center rounded-lg px-2 py-2 text-center transition-colors",
                selected ? "bg-foreground text-background" : "text-foreground/80 hover:bg-accent",
              )}
            >
              <span className="text-sm font-medium">{tab.label}</span>
              {tab.status ? (
                <span
                  className={cn(
                    "mt-0.5 max-w-full truncate text-[11px]",
                    selected ? "text-background/70" : tab.needsAttention ? "text-amber-400" : "text-muted-foreground",
                  )}
                >
                  {tab.status}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab.id}`}
          hidden={tab.id !== active}
        >
          {tab.content}
        </div>
      ))}
    </div>
  )
}

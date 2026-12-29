"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MAX_CAST, parseCastMember, type CastMember } from "@/lib/catalog/cast"

/** One row per actor. Pasting a list (commas or new lines) fills a row for each name. */
export function CastEditor({ value, onChange }: { value: CastMember[]; onChange: (next: CastMember[]) => void }) {
  const listRef = React.useRef<HTMLDivElement>(null)
  const rows = value.length > 0 ? value : [{ name: "", role: "" }]
  const update = (index: number, patch: Partial<CastMember>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))

  const addRow = () => {
    onChange([...rows, { name: "", role: "" }])
    requestAnimationFrame(() => {
      const inputs = listRef.current?.querySelectorAll<HTMLInputElement>("[data-cast-name]")
      inputs?.[inputs.length - 1]?.focus()
    })
  }

  const onPaste = (event: React.ClipboardEvent, index: number) => {
    const people = event.clipboardData
      .getData("text")
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(parseCastMember)
    if (people.length < 2) return
    event.preventDefault()
    const before = rows.slice(0, index).concat(rows[index].name.trim() ? [rows[index]] : [])
    onChange([...before, ...people, ...rows.slice(index + 1)].slice(0, MAX_CAST))
  }

  return (
    <div ref={listRef} className="flex flex-col gap-2" data-testid="cast-editor">
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
          <Input
            data-cast-name
            aria-label={`Actor ${i + 1} name`}
            placeholder="Actor's name"
            value={row.name}
            maxLength={100}
            onChange={(e) => update(i, { name: e.target.value })}
            onPaste={(e) => onPaste(e, i)}
          />
          <Input
            aria-label={`Actor ${i + 1} character`}
            placeholder="Character (optional)"
            value={row.role}
            maxLength={100}
            onChange={(e) => update(i, { role: e.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${row.name || `actor ${i + 1}`}`}
            onClick={() => onChange(rows.filter((_, x) => x !== i))}
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-4" />
          </Button>
        </div>
      ))}
      <div>
        <Button type="button" variant="outline" size="sm" onClick={addRow} disabled={rows.length >= MAX_CAST}>
          Add an actor
        </Button>
      </div>
    </div>
  )
}

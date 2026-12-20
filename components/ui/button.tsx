"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { type VariantProps } from "class-variance-authority"

import { buttonVariants } from "@/components/ui/button-variants"

import { cn } from "@/lib/utils"

/* House button grammar (dashboard-revamp system):
 *  · CTAs are fully-rounded pills. Primary = gold fill with STONE-950 text
 *    (never white on gold); hover steps the gold one rung brighter.
 *  · Secondary = the neutral RAISED step, no border.
 *  · Ghost hovers onto the raised step; outline keeps a hairline in light
 *    and leans on fill in dark (dark separates by fill, not outline).
 *  · Destructive/semantic buttons are tinted chips, not solid fills. */

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

export function SiteFooter() {
  return (
    <footer
      data-testid="site-footer"
      className="border-t border-border/40 bg-background px-4 pb-24 pt-8 md:px-10 md:pb-10"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-1">
        <p className="text-sm font-semibold tracking-tight">WorldStreet Vision</p>
        <p className="text-xs text-muted-foreground">
          © {new Date().getFullYear()} WorldStreet. All rights reserved.
        </p>
      </div>
    </footer>
  )
}

"use client"

import * as React from "react"

import { HorizontalOverflowHint } from "@/components/horizontal-overflow-hint"
import { useHorizontalOverflow } from "@/lib/hooks/use-horizontal-overflow"
import { cn } from "@/lib/utils"

function Table({
  className,
  horizontalOverflowHint = false,
  overflowScrollFrameClassName,
  ...props
}: React.ComponentProps<"table"> & {
  horizontalOverflowHint?: boolean
  /** Wrapper around the scrollport when `horizontalOverflowHint` is on. Default: bordered rounded frame. Pass `""` when the table already sits inside a Card (no second border). */
  overflowScrollFrameClassName?: string
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const hintId = React.useId()
  const showHint = useHorizontalOverflow(scrollRef, horizontalOverflowHint)

  const table = (
    <table
      data-slot="table"
      className={cn("w-full caption-bottom text-sm", className)}
      {...props}
    />
  )

  if (!horizontalOverflowHint) {
    return (
      <div
        data-slot="table-container"
        className="relative w-full overflow-x-auto"
      >
        {table}
      </div>
    )
  }

  const frameClass =
    overflowScrollFrameClassName !== undefined
      ? cn("min-w-0", overflowScrollFrameClassName)
      : cn("min-w-0 overflow-hidden rounded-md border")

  return (
    <div
      data-slot="table-with-overflow-affordance"
      className="flex min-w-0 w-full flex-col gap-1"
    >
      {showHint ? <HorizontalOverflowHint id={hintId} /> : null}
      <div className={frameClass}>
        <div
          ref={scrollRef}
          data-slot="table-container"
          className="relative w-full overflow-x-auto"
          role="region"
          aria-describedby={showHint ? hintId : undefined}
        >
          {table}
        </div>
      </div>
    </div>
  )
}

type TableProps = React.ComponentProps<typeof Table>

/** Same as {@link Table} with `horizontalOverflowHint` on. Use for admin grids and any table that may exceed the viewport width; plain `Table` stays default (no hint). */
function TableWithOverflowHint(props: Omit<TableProps, "horizontalOverflowHint">) {
  return <Table horizontalOverflowHint {...props} />
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("bg-background sticky top-0 z-10 [&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({
  className,
  suppressHover = false,
  ...props
}: React.ComponentProps<"tr"> & { suppressHover?: boolean }) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors data-[state=selected]:bg-muted",
        !suppressHover && "hover:bg-muted/50",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-3 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "h-13 px-3 py-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableWithOverflowHint,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}

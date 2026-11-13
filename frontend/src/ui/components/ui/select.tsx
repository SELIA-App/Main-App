"use client"

import * as React from "react"
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react"
import { Select as SelectPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { useCoarsePointer } from "@/ui/hooks/useCoarsePointer"

/*
 * On a touch screen every Select is the browser's own <select>. The custom
 * dropdown closes whenever the window resizes, and phone browsers resize it as
 * the toolbar hides, so on phones the list vanished as the finger lifted.
 * The call sites keep the same markup: the trigger becomes the <select>, its
 * options are read from the SelectItems, and the dropdown itself renders
 * nothing.
 */

type NativeOption = { value: string; label: string; disabled?: boolean }

type NativeSelectState = {
  value: string | undefined
  defaultValue: string | undefined
  onValueChange?: (value: string) => void
  disabled?: boolean
  required?: boolean
  name?: string
  options: NativeOption[]
}

const NativeSelectContext = React.createContext<NativeSelectState | null>(null)

/** The visible text of an item's children. */
function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return ""
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(textOf).join("")
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return textOf(node.props.children)
  }
  return ""
}

/** Every SelectItem written inside the Select, in order. */
function collectOptions(node: React.ReactNode, into: NativeOption[] = []) {
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return
    if (child.type === SelectItem) {
      const { value, disabled, children } =
        child.props as React.ComponentProps<typeof SelectPrimitive.Item>
      into.push({ value, label: textOf(children), disabled })
      return
    }
    collectOptions(child.props.children, into)
  })
  return into
}

/** The placeholder of the SelectValue inside the trigger. */
function findPlaceholder(node: React.ReactNode): React.ReactNode {
  let found: React.ReactNode
  React.Children.forEach(node, (child) => {
    if (found !== undefined) return
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return
    if (child.type === SelectValue) {
      found = (child.props as { placeholder?: React.ReactNode }).placeholder ?? ""
      return
    }
    found = findPlaceholder(child.props.children)
  })
  return found
}

function Select({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  const native = useCoarsePointer()
  if (native) {
    return (
      <NativeSelectContext.Provider
        value={{
          value: props.value,
          defaultValue: props.defaultValue,
          onValueChange: props.onValueChange,
          disabled: props.disabled,
          required: props.required,
          name: props.name,
          options: collectOptions(props.children),
        }}
      >
        {props.children}
      </NativeSelectContext.Provider>
    )
  }
  return <SelectPrimitive.Root data-slot="select" {...props} />
}

function SelectGroup({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  if (React.useContext(NativeSelectContext)) return null
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default"
}) {
  const native = React.useContext(NativeSelectContext)
  if (native) {
    return (
      <NativeSelectTrigger
        state={native}
        size={size}
        className={className}
        placeholder={findPlaceholder(children)}
        {...props}
      />
    )
  }
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "flex w-fit min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[placeholder]:text-muted-foreground data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:flex-1 *:data-[slot=select-value]:text-left dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon className="size-4 opacity-50" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

function NativeSelectTrigger({
  state,
  size,
  className,
  placeholder,
  disabled,
  // Only meaningful for the custom trigger.
  asChild: _asChild,
  ...props
}: Omit<React.ComponentProps<typeof SelectPrimitive.Trigger>, "children"> & {
  state: NativeSelectState
  size: "sm" | "default"
  placeholder: React.ReactNode
}) {
  const known = (v: string | undefined) =>
    v !== undefined && state.options.some((o) => o.value === v)
  const [uncontrolled, setUncontrolled] = React.useState(state.defaultValue)
  const controlled = state.value !== undefined
  const current = controlled ? state.value : uncontrolled
  // Without a matching item the hidden empty option shows, as the dropdown
  // shows its placeholder.
  const selected = known(current) ? current! : ""

  return (
    <select
      {...(props as React.ComponentProps<"select">)}
      data-slot="select-trigger"
      data-size={size}
      data-placeholder={selected === "" ? "" : undefined}
      value={selected}
      disabled={state.disabled || disabled}
      required={state.required}
      name={state.name}
      onChange={(event) => {
        if (!controlled) setUncontrolled(event.target.value)
        state.onValueChange?.(event.target.value)
      }}
      className={cn(
        "w-fit min-w-0 truncate rounded-md border border-input bg-transparent px-3 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[placeholder]:text-muted-foreground data-[size=default]:h-9 data-[size=sm]:h-8 md:text-sm dark:bg-input/30 dark:aria-invalid:ring-destructive/40",
        className,
        // Under 16px, iOS zooms the page in when the picker opens.
        "max-md:text-base"
      )}
    >
      <option value="" disabled hidden>
        {textOf(placeholder)}
      </option>
      {state.options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

function SelectContent({
  className,
  children,
  position = "item-aligned",
  align = "center",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  if (React.useContext(NativeSelectContext)) return null
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        className={cn(
          "relative z-50 max-h-(--radix-select-content-available-height) min-w-[8rem] origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          position === "popper" &&
            "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
          className
        )}
        position={position}
        align={align}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "p-1",
            position === "popper" &&
              "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)] scroll-my-1"
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("px-2 py-1.5 text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className
      )}
      {...props}
    >
      <span
        data-slot="select-item-indicator"
        className="absolute right-2 flex size-3.5 items-center justify-center"
      >
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className
      )}
      {...props}
    >
      <ChevronUpIcon className="size-4" />
    </SelectPrimitive.ScrollUpButton>
  )
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className
      )}
      {...props}
    >
      <ChevronDownIcon className="size-4" />
    </SelectPrimitive.ScrollDownButton>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}

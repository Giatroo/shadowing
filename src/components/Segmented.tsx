interface Props<T extends string> {
  label: string
  options: readonly { id: T; name: string }[]
  value: T
  title?: string
  className?: string
  onChange: (value: T) => void
}

/** A row of buttons of which one is on. */
export function Segmented<T extends string>({ label, options, value, title, className = '', onChange }: Props<T>) {
  return (
    <div className={`segmented ${className}`} role="group" aria-label={label} title={title}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  )
}

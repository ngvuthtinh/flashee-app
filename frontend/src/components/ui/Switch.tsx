interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}

// An on/off switch. While pressed the knob stretches, and it settles back round when it lands.
export default function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`group relative h-8 w-[52px] shrink-0 cursor-pointer rounded-full transition-colors duration-300 ${
        checked ? 'bg-brand' : 'bg-line'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[width,translate] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-active:w-[30px] motion-reduce:transition-none ${
          checked ? 'translate-x-5 group-active:translate-x-3.5' : ''
        }`}
      />
    </button>
  )
}

// Komponen isian Nuxt UI disamakan dengan kelas .field (gaya versi lama): latar putih, garis krem 2px,
// sudut 12px, padding lega, garis hijau kain meja saat fokus.
const field = {
  slots: { base: 'rounded-xl' },
  variants: {
    variant: { outline: 'bg-white ring-2 ring-inset ring-[#eddcc5] hover:ring-[#dcc4a3]' },
    size: { lg: { base: 'px-3.5 py-3 text-base/5' } },
  },
  compoundVariants: [{ variant: 'outline' as const, class: 'focus-visible:ring-2 focus-visible:ring-[#0f6e36] focus:ring-2 focus:ring-[#0f6e36]' }],
  defaultVariants: { size: 'lg' as const },
}

export default defineAppConfig({
  ui: {
    colors: { primary: 'green', neutral: 'stone' },
    input: field,
    inputNumber: field,
    textarea: field,
    select: field,
    selectMenu: field,
    formField: { slots: { label: 'font-semibold text-ink', help: 'text-xs', error: 'text-xs' } },
  },
})

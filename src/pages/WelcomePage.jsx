import { Boxes, FileText, Layers } from 'lucide-react'

const highlights = [
  {
    icon: Boxes,
    title: 'Inventory',
    description: 'Track stock levels, units, and product catalogs with clarity.',
  },
  {
    icon: FileText,
    title: 'Invoicing',
    description: 'Create and manage clear, organized invoices for every order.',
  },
  {
    icon: Layers,
    title: 'Unified Workspace',
    description: 'Keep operations structured as your business scales.',
  },
]

export default function WelcomePage() {
  return (
    <div className="min-h-screen bg-[#E8E3D4] text-slate-900 flex flex-col">
      <header className="border-b border-[#D1C9B6] bg-[#F6F3EA]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-semibold text-white">
              TS
            </span>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              TallyShelf
            </span>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            Workspace Ready
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-16 sm:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            TallyShelf
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl sm:leading-tight">
            Everything your business needs, organized in one place.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
            Inventory and invoice management for growing businesses.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          {highlights.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-xl border border-[#D1C9B6] bg-[#F6F3EA] p-5 shadow-xs"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-sm font-semibold text-slate-900">
                {title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {description}
              </p>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t border-[#D1C9B6] bg-[#F6F3EA]/80">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4 text-xs text-slate-500">
          <span>TallyShelf</span>
          <span>Foundation Environment</span>
        </div>
      </footer>
    </div>
  )
}

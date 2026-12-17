import { Palette } from 'lucide-react';
import { useDemo } from '../DemoContext';
import InvoiceA4Preview from '../../components/invoices/InvoiceA4Preview';
import { FONT_FAMILY_OPTIONS } from '../../utils/invoiceCalculations';

export default function DemoDesignStudioPage() {
  const {
    themes,
    activeTheme,
    business,
    settings,
    invoices,
    selectDemoTheme,
    updateDemoTheme,
  } = useDemo();

  const sampleInvoice = invoices[0];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
          Invoice Customization
        </p>
        <h2 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
          Invoice Design Studio
        </h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Switch templates, adjust colors, and customize header copy to preview your A4 invoice live.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-[14px] font-bold text-[#002848]">
              <Palette size={17} className="text-[#009898]" />
              Template Presets
            </div>
            <div className="space-y-2.5">
              {themes.map((t) => {
                const selected = t.id === activeTheme.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => selectDemoTheme(t.id)}
                    className={`w-full text-left p-3 rounded-[12px] border transition-colors ${
                      selected
                        ? 'border-[#009898] bg-[#E6F7F7]/60'
                        : 'border-[#E5E7EB] bg-[#F8FAFC] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-[#002848]">{t.name}</span>
                      <span className="flex items-center gap-1">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/10"
                          style={{ backgroundColor: t.primary_color }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/10"
                          style={{ backgroundColor: t.accent_color }}
                        />
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-1">{t.header_text}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm space-y-4">
            <h3 className="text-[14px] font-bold text-[#002848]">Customize Active Theme</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Primary Color
                </label>
                <input
                  type="color"
                  value={activeTheme.primary_color}
                  onChange={(e) =>
                    updateDemoTheme(activeTheme.id, { primary_color: e.target.value })
                  }
                  className="w-full h-[38px] rounded-[8px] border border-[#E5E7EB] cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Accent Color
                </label>
                <input
                  type="color"
                  value={activeTheme.accent_color}
                  onChange={(e) =>
                    updateDemoTheme(activeTheme.id, { accent_color: e.target.value })
                  }
                  className="w-full h-[38px] rounded-[8px] border border-[#E5E7EB] cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Document Title
              </label>
              <input
                type="text"
                value={activeTheme.header_text}
                onChange={(e) =>
                  updateDemoTheme(activeTheme.id, { header_text: e.target.value })
                }
                className="w-full h-[38px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Typography
              </label>
              <select
                value={activeTheme.font_family}
                onChange={(e) =>
                  updateDemoTheme(activeTheme.id, { font_family: e.target.value })
                }
                className="w-full h-[38px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
              >
                {FONT_FAMILY_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live A4 Preview */}
        <div className="lg:col-span-8 bg-white rounded-[18px] border border-[#E5E7EB] p-3 sm:p-5 shadow-sm">
          <InvoiceA4Preview
            invoice={{
              ...sampleInvoice,
              theme_snapshot: activeTheme,
            }}
            items={sampleInvoice.items}
            business={business}
            settings={settings}
            theme={activeTheme}
          />
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useDemo } from '../DemoContext';

function MovementBadge({ type }) {
  if (type === 'stock_in') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0] whitespace-nowrap">
        <ArrowUpRight size={12} />
        Stock In
      </span>
    );
  }
  if (type === 'invoice_sale') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2] whitespace-nowrap">
        <ArrowDownRight size={12} />
        Invoice Sale
      </span>
    );
  }
  if (type === 'invoice_cancellation') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0] whitespace-nowrap">
        <RotateCcw size={12} />
        Invoice Cancel
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA] whitespace-nowrap">
      <SlidersHorizontal size={11} />
      Adjustment
    </span>
  );
}

export default function DemoStockHistoryPage() {
  const { movements, products, settings } = useDemo();
  const [typeFilter, setTypeFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter && m.movement_type !== typeFilter) return false;
      if (productFilter && m.product_id !== productFilter) return false;
      if (!q) return true;
      return (
        m.product_name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q)
      );
    });
  }, [movements, typeFilter, productFilter, searchQuery]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
          Audit Trail
        </p>
        <h2 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
          Stock Movement History
        </h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Every stock-in, manual adjustment, and invoice issue inside this demo appends a movement here.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search product, SKU, or reason…"
            className="w-full h-[40px] pl-9 pr-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
          />
        </div>

        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          aria-label="Filter by product"
          className="h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] text-[#002848]"
        >
          <option value="">All Products</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by movement type"
          className="h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] text-[#002848]"
        >
          <option value="">All Movement Types</option>
          <option value="stock_in">Stock In</option>
          <option value="adjustment">Adjustment</option>
          <option value="invoice_sale">Invoice Sale</option>
        </select>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="py-3.5 px-4">Type</th>
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4 text-right">Delta</th>
                <th className="py-3.5 px-4 text-right">Before → After</th>
                <th className="py-3.5 px-4">Reason</th>
                <th className="py-3.5 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 px-4">
                    <MovementBadge type={m.movement_type} />
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-[#002848]">{m.product_name}</p>
                    <p className="font-mono text-[11px] text-[#64748B]">{m.sku}</p>
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-bold tabular-nums ${
                      m.quantity_delta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta} {m.stock_unit}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-[#475569]">
                    {m.quantity_before} → <strong className="text-[#002848]">{m.quantity_after}</strong>{' '}
                    {m.stock_unit}
                  </td>
                  <td className="py-3.5 px-4 text-[#475569] max-w-[320px]">{m.reason}</td>
                  <td className="py-3.5 px-4 text-[12px] text-[#64748B] whitespace-nowrap">
                    {new Date(m.created_at).toLocaleDateString(settings.currency_locale, {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[13px] text-[#64748B]">
                    No stock movements match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

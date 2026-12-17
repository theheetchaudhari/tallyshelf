import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  FileText,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useDemo } from '../DemoContext';
import { formatMoney } from '../../utils/invoiceCalculations';

export default function DemoCustomersPage() {
  const { customers, invoices, settings, addDemoCustomer } = useDemo();
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('');
  const [email, setEmail] = useState('');
  const [toast, setToast] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.company_name && c.company_name.toLowerCase().includes(q)) ||
        (c.city && c.city.toLowerCase().includes(q))
      );
    });
  }, [customers, searchQuery]);

  const handleCreate = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = addDemoCustomer({
      name,
      company_name: companyName || name,
      city: city || 'Sample City',
      state: 'Maharashtra',
      email: email || 'sample-customer@demo.invalid',
      phone: '+91 00000 55500',
    });
    setName('');
    setCompanyName('');
    setCity('');
    setEmail('');
    setModalOpen(false);
    setToast(`Added sample customer "${created.company_name || created.name}".`);
  };

  const fmt = (val) => formatMoney(val, settings.currency_code, settings.currency_locale);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
            Directory
          </p>
          <h2 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
            Customers
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[13px] font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus size={16} />
          Add Sample Customer
        </button>
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-3 bg-[#DCFCE7] border border-[#BBF7D0] rounded-[14px] px-4 py-3 text-[13px] font-semibold text-[#16A34A]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={17} />
            {toast}
          </span>
          <button type="button" onClick={() => setToast('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#002848]">
          <Users size={16} className="text-[#009898]" />
          <span>{customers.length} Sample Customers</span>
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, company, or city…"
            className="w-full sm:w-[260px] h-[38px] pl-9 pr-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
          />
        </div>
      </div>

      {/* Customer Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((c) => {
          const customerInvoices = invoices.filter((inv) => inv.customer_id === c.id);
          const totalBilled = customerInvoices
            .filter((i) => i.status === 'issued')
            .reduce((sum, i) => sum + Number(i.total_amount || 0), 0);

          return (
            <div
              key={c.id}
              className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[16px] font-bold text-[#002848]">
                      {c.company_name || c.name}
                    </h3>
                    <p className="text-[13px] text-[#475569] mt-0.5">{c.name}</p>
                  </div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0] text-[11px] font-semibold">
                    Active
                  </span>
                </div>

                <div className="mt-3.5 space-y-1.5 text-[12px] text-[#64748B]">
                  {c.email && (
                    <p className="flex items-center gap-2">
                      <Mail size={13} className="text-[#94A3B8] shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </p>
                  )}
                  {c.phone && (
                    <p className="flex items-center gap-2">
                      <Phone size={13} className="text-[#94A3B8] shrink-0" />
                      <span>{c.phone}</span>
                    </p>
                  )}
                  {(c.city || c.state) && (
                    <p className="flex items-center gap-2">
                      <MapPin size={13} className="text-[#94A3B8] shrink-0" />
                      <span>{[c.city, c.state].filter(Boolean).join(', ')}</span>
                    </p>
                  )}
                  {c.tax_id && (
                    <p className="flex items-center gap-2">
                      <Building2 size={13} className="text-[#94A3B8] shrink-0" />
                      <span className="font-mono text-[11px]">Tax ID: {c.tax_id}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#64748B]">
                  <strong className="text-[#002848]">{customerInvoices.length}</strong> linked invoice(s) •{' '}
                  <strong className="text-[#002848] tabular-nums">{fmt(totalBilled)}</strong>
                </span>
                {customerInvoices[0] && (
                  <Link
                    to={`/demo/invoices/${customerInvoices[0].id}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#009898] hover:text-[#007A7A]"
                  >
                    <FileText size={13} />
                    View Invoice
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#002848]/50 backdrop-blur-[1px]">
          <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-2xl w-full max-w-[440px] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#002848]">Add Sample Customer</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-[9px] text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3.5">
              <div>
                <label className="block text-[12px] font-semibold text-[#002848] mb-1">
                  Contact Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kiran Deshmukh"
                  className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#002848] mb-1">
                  Business / Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Deshmukh Hardware Mart"
                  className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#002848] mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#002848] mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contact@sample.invalid"
                    className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-[10px] border border-[#E5E7EB] text-[13px] font-semibold text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[10px] bg-[#009898] hover:bg-[#008080] text-white text-[13px] font-semibold"
                >
                  Add Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

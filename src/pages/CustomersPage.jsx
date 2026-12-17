import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  FilePlus2,
  Phone,
  Mail,
  Building2,
  MapPin,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import {
  fetchCustomers,
  toggleCustomerActive,
  deleteCustomer,
} from '../services/customerService';
import { formatDateIN } from '../utils/invoiceCalculations';

function getInitials(name) {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function CustomersPage() {
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness, activeRole, hasRole } = useWorkspace();

  const canManage =
    ['owner', 'admin', 'staff'].includes(activeRole) ||
    (typeof hasRole === 'function' && hasRole(['owner', 'admin', 'staff']));

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | active | inactive

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadCustomers = useCallback(async () => {
    if (!activeBusinessId) {
      setCustomers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchCustomers(activeBusinessId, { includeInactive: true });
      setCustomers(list);
    } catch (err) {
      setError(err.message || 'Failed to load customers.');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let withTaxId = 0;
    for (const c of customers) {
      if (c.is_active) active += 1;
      else inactive += 1;
      if (c.tax_id) withTaxId += 1;
    }
    return {
      total: customers.length,
      active,
      inactive,
      withTaxId,
    };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter === 'active' && !c.is_active) return false;
      if (statusFilter === 'inactive' && c.is_active) return false;
      if (!q) return true;
      return (
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.company_name && c.company_name.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.tax_id && c.tax_id.toLowerCase().includes(q))
      );
    });
  }, [customers, searchQuery, statusFilter]);

  const handleOpenCreate = () => {
    setEditingCustomer(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (customer) => {
    setEditingCustomer(customer);
    setModalOpen(true);
  };

  const handleSaved = async (saved, wasEditing) => {
    setToast(
      wasEditing
        ? `Updated customer "${saved.name}".`
        : `Added customer "${saved.name}" to directory.`
    );
    await loadCustomers();
  };

  const handleToggleActive = async (customer) => {
    if (!canManage || busyId) return;
    setBusyId(customer.id);
    setError(null);
    try {
      const nextActive = !customer.is_active;
      await toggleCustomerActive(activeBusinessId, customer.id, nextActive);
      setToast(
        nextActive
          ? `Reactivated "${customer.name}".`
          : `Marked "${customer.name}" as inactive.`
      );
      await loadCustomers();
    } catch (err) {
      setError(err.message || 'Failed to update customer status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canManage || busyId) return;
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      await deleteCustomer(activeBusinessId, deleteTarget.id);
      setToast(`Deleted customer "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadCustomers();
    } catch (err) {
      setError(err.message || 'Failed to delete customer.');
      setDeleteTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateInvoiceForCustomer = (customer) => {
    navigate('/app/invoices/new', { state: { prefillCustomer: customer } });
  };

  const hasFilters = Boolean(searchQuery.trim() || statusFilter !== 'all');

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[11px] sm:text-[12px] font-semibold uppercase tracking-widest text-[#64748B]">
            {activeBusiness?.name || 'Workspace'} • Billing Directory
          </p>
          <h1 className="text-[22px] sm:text-[26px] font-heading font-bold text-[#002848] leading-tight">
            Customers
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadCustomers}
            disabled={loading}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-white border border-[#E5E7EB] text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC] transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          {canManage && (
            <button
              id="customers-add-btn"
              type="button"
              onClick={handleOpenCreate}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] sm:text-[14px] font-semibold shadow-sm transition-colors"
            >
              <Plus size={16} />
              Add Customer
            </button>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="flex items-center justify-between gap-2 bg-[#DCFCE7] border border-[#BBF7D0] text-[#16A34A] rounded-[14px] px-4 py-3 text-[13px] font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-medium text-[#64748B]">Total Customers</p>
            <p className="text-[24px] font-bold text-[#002848] tabular-nums mt-0.5">
              {loading ? '…' : counts.total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-[12px] bg-[#EBF2F7] text-[#002848] flex items-center justify-center shrink-0">
            <Users size={19} />
          </div>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-medium text-[#64748B]">Active Contacts</p>
            <p className="text-[24px] font-bold text-[#009898] tabular-nums mt-0.5">
              {loading ? '…' : counts.active}
            </p>
          </div>
          <div className="w-10 h-10 rounded-[12px] bg-[#E6F7F7] text-[#009898] flex items-center justify-center shrink-0">
            <UserCheck size={19} />
          </div>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-medium text-[#64748B]">With Tax ID</p>
            <p className="text-[24px] font-bold text-[#002848] tabular-nums mt-0.5">
              {loading ? '…' : counts.withTaxId}
            </p>
          </div>
          <div className="w-10 h-10 rounded-[12px] bg-[#FFF4E5] text-[#F88800] flex items-center justify-center shrink-0">
            <Building2 size={19} />
          </div>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-medium text-[#64748B]">Inactive</p>
            <p className="text-[24px] font-bold text-[#64748B] tabular-nums mt-0.5">
              {loading ? '…' : counts.inactive}
            </p>
          </div>
          <div className="w-10 h-10 rounded-[12px] bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0">
            <UserX size={19} />
          </div>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-3.5 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
          />
          <input
            id="customers-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, company, phone, email, or Tax ID…"
            className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-10 pr-4 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'all', label: 'All', count: counts.total },
            { key: 'active', label: 'Active', count: counts.active },
            { key: 'inactive', label: 'Inactive', count: counts.inactive },
          ].map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#009898] text-white border-[#009898]'
                    : 'bg-[#F8FAFC] text-[#64748B] border-[#E5E7EB] hover:bg-[#F1F5F9]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 rounded-full text-[11px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-black/5'
                  }`}
                >
                  {loading ? '…' : tab.count}
                </span>
              </button>
            );
          })}

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 rounded-[10px] bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] text-[12px] font-semibold hover:bg-[#FEE2E2]"
            >
              <X size={13} />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-16 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-[#002848]" />
          <p className="text-[13px] text-[#64748B]">Loading workspace customers…</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-[16px] border border-[#FECACA] p-8 flex flex-col items-center text-center">
          <AlertTriangle size={28} className="text-[#DC2626] mb-2" />
          <p className="text-[15px] font-bold text-[#002848]">Unable to load customers</p>
          <p className="text-[13px] text-[#64748B] mt-1 mb-4">{error}</p>
          <button
            type="button"
            onClick={loadCustomers}
            className="px-4 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold hover:bg-[#002040]"
          >
            Try Again
          </button>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-16 px-4 flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-full bg-[#F1F5F9] flex items-center justify-center mb-3">
            <Users size={24} className="text-[#94A3B8]" />
          </div>
          <p className="text-[15px] font-bold text-[#002848]">
            {hasFilters ? 'No matching customers' : 'No customers saved yet'}
          </p>
          <p className="text-[13px] text-[#64748B] mt-1 mb-4 max-w-sm">
            {hasFilters
              ? 'Try adjusting your search query or status filter.'
              : 'Add recurring buyers here for instant invoice autofill, or bill walk-in buyers directly in the Invoice Editor.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="px-4 py-2 rounded-[12px] border border-[#E5E7EB] text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC]"
            >
              Reset Filters
            </button>
          ) : (
            canManage && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold"
              >
                <Plus size={15} />
                Add First Customer
              </button>
            )
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3.5 px-4">Customer</th>
                    <th className="py-3.5 px-4">Contact</th>
                    <th className="py-3.5 px-4">Address &amp; Tax ID</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Added</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                  {filteredCustomers.map((cust) => (
                    <tr key={cust.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#002848] text-white flex items-center justify-center text-[12px] font-bold shrink-0">
                            {getInitials(cust.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-[#002848] truncate max-w-[200px]">
                              {cust.name}
                            </p>
                            {cust.company_name && (
                              <p className="text-[11px] text-[#64748B] truncate max-w-[200px]">
                                {cust.company_name}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          {cust.phone ? (
                            <p className="text-[#111827] flex items-center gap-1.5">
                              <Phone size={12} className="text-[#94A3B8] shrink-0" />
                              <span>{cust.phone}</span>
                            </p>
                          ) : (
                            <p className="text-[12px] text-[#94A3B8]">No phone</p>
                          )}
                          {cust.email && (
                            <p className="text-[11px] text-[#64748B] flex items-center gap-1.5 truncate max-w-[210px]">
                              <Mail size={11} className="text-[#94A3B8] shrink-0" />
                              <span className="truncate">{cust.email}</span>
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-[260px]">
                        {cust.billing_address ? (
                          <p className="text-[12px] text-[#111827] line-clamp-2 flex items-start gap-1.5">
                            <MapPin size={12} className="text-[#94A3B8] shrink-0 mt-0.5" />
                            <span>{cust.billing_address}</span>
                          </p>
                        ) : (
                          <p className="text-[12px] text-[#94A3B8]">No address</p>
                        )}
                        {cust.tax_id && (
                          <p className="text-[11px] font-mono text-[#64748B] mt-0.5">
                            Tax ID: {cust.tax_id}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {cust.is_active ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#009898]" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#64748B]" />
                            Inactive
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-[#64748B] whitespace-nowrap text-[12px]">
                        {formatDateIN(cust.created_at)}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canManage && cust.is_active && (
                            <button
                              type="button"
                              onClick={() => handleCreateInvoiceForCustomer(cust)}
                              title="Create Invoice for Customer"
                              className="p-2 rounded-[8px] text-[#009898] hover:bg-[#E6F7F7] transition-colors"
                              aria-label={`Create invoice for ${cust.name}`}
                            >
                              <FilePlus2 size={15} />
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(cust)}
                                title="Edit Customer"
                                className="p-2 rounded-[8px] text-[#64748B] hover:text-[#002848] hover:bg-[#F1F5F9] transition-colors"
                                aria-label={`Edit ${cust.name}`}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === cust.id}
                                onClick={() => handleToggleActive(cust)}
                                title={cust.is_active ? 'Deactivate Customer' : 'Reactivate Customer'}
                                className="p-2 rounded-[8px] text-[#64748B] hover:text-[#F88800] hover:bg-[#FFF4E5] transition-colors disabled:opacity-40"
                                aria-label={
                                  cust.is_active
                                    ? `Deactivate ${cust.name}`
                                    : `Reactivate ${cust.name}`
                                }
                              >
                                {cust.is_active ? <UserX size={15} /> : <UserCheck size={15} />}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === cust.id}
                                onClick={() => setDeleteTarget(cust)}
                                title="Delete Customer"
                                className="p-2 rounded-[8px] text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors disabled:opacity-40"
                                aria-label={`Delete ${cust.name}`}
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredCustomers.map((cust) => (
              <div
                key={cust.id}
                className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#002848] text-white flex items-center justify-center text-[12px] font-bold shrink-0">
                      {getInitials(cust.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#002848] truncate">{cust.name}</p>
                      {cust.company_name && (
                        <p className="text-[11px] text-[#64748B] truncate">{cust.company_name}</p>
                      )}
                    </div>
                  </div>
                  {cust.is_active ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2] shrink-0">
                      Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] shrink-0">
                      Inactive
                    </span>
                  )}
                </div>

                <div className="text-[12px] text-[#64748B] space-y-1">
                  {cust.phone && <p>Phone: <span className="text-[#111827]">{cust.phone}</span></p>}
                  {cust.email && <p className="truncate">Email: {cust.email}</p>}
                  {cust.tax_id && <p className="font-mono">Tax ID: {cust.tax_id}</p>}
                  {cust.billing_address && <p className="line-clamp-2">{cust.billing_address}</p>}
                </div>

                {canManage && (
                  <div className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-end gap-2">
                    {cust.is_active && (
                      <button
                        type="button"
                        onClick={() => handleCreateInvoiceForCustomer(cust)}
                        className="px-3 py-1.5 rounded-[10px] bg-[#009898] text-white text-[12px] font-semibold"
                      >
                        New Invoice
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(cust)}
                      className="px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] text-[12px] font-semibold text-[#002848]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === cust.id}
                      onClick={() => setDeleteTarget(cust)}
                      className="px-3 py-1.5 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[12px] font-semibold text-[#DC2626]"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create / Edit Modal */}
      <CustomerFormModal
        open={modalOpen}
        customer={editingCustomer}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          onClick={() => !busyId && setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[24px] border border-[#E5E7EB] shadow-2xl w-full max-w-[420px] p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[12px] bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
                <AlertTriangle size={19} />
              </div>
              <div>
                <h3 className="text-[16px] font-bold text-[#002848]">Delete Customer?</h3>
                <p className="text-[13px] text-[#64748B] mt-1">
                  Are you sure you want to remove{' '}
                  <span className="font-semibold text-[#111827]">{deleteTarget.name}</span>?
                  Existing issued invoices keep their frozen customer snapshots.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setDeleteTarget(null)}
                className="h-10 px-4 rounded-[12px] border border-[#E5E7EB] bg-white text-[13px] font-semibold text-[#002848]"
              >
                Cancel
              </button>
              <button
                id="confirm-delete-customer-btn"
                type="button"
                disabled={Boolean(busyId)}
                onClick={handleConfirmDelete}
                className="h-10 px-4 rounded-[12px] bg-[#DC2626] hover:bg-[#b91c1c] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {busyId === deleteTarget.id && <Loader2 size={14} className="animate-spin" />}
                Delete Customer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

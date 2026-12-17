import { useState, useEffect, useRef } from 'react';
import { X, Loader2, AlertCircle, UserPlus, Pencil } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { createCustomer, updateCustomer } from '../../services/customerService';

const INITIAL_FORM = {
  name: '',
  company_name: '',
  phone: '',
  email: '',
  billing_address: '',
  tax_id: '',
  notes: '',
  is_active: true,
};

export default function CustomerFormModal({ open, customer = null, onClose, onSaved }) {
  const { user } = useAuth();
  const { activeBusinessId } = useWorkspace();
  const isEditing = Boolean(customer?.id);

  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    if (customer) {
      setForm({
        name: customer.name || '',
        company_name: customer.company_name || '',
        phone: customer.phone || '',
        email: customer.email || '',
        billing_address: customer.billing_address || '',
        tax_id: customer.tax_id || '',
        notes: customer.notes || '',
        is_active: customer.is_active !== false,
      });
    } else {
      setForm(INITIAL_FORM);
    }
    setError(null);
    submitLockRef.current = false;
  }, [open, customer]);

  if (!open) return null;

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current) return;

    if (!form.name.trim()) {
      setError('Customer name is required.');
      return;
    }

    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const saved = isEditing
        ? await updateCustomer(activeBusinessId, customer.id, form)
        : await createCustomer(activeBusinessId, user?.id, form);
      if (onSaved) await onSaved(saved, isEditing);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save customer.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 transition-opacity"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
      onClick={() => !submitting && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-2xl w-full max-w-[540px] max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#F1F5F9] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#E6F7F7] text-[#009898] flex items-center justify-center shrink-0">
              {isEditing ? <Pencil size={18} /> : <UserPlus size={18} />}
            </div>
            <div>
              <h3 id="customer-modal-title" className="text-[16px] font-bold text-[#002848]">
                {isEditing ? 'Edit Customer' : 'Add New Customer'}
              </h3>
              <p className="text-[12px] text-[#64748B]">
                {isEditing
                  ? 'Update billing contact details for this workspace.'
                  : 'Save a customer contact for fast invoice autofill.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-[12px] px-3.5 py-2.5 text-[12px] font-medium"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="customer-name-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Customer / Contact Name *
              </label>
              <input
                id="customer-name-input"
                type="text"
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="e.g. Rajesh Sharma"
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                required
              />
            </div>

            <div>
              <label
                htmlFor="customer-company-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Company / Shop Name
              </label>
              <input
                id="customer-company-input"
                type="text"
                value={form.company_name}
                onChange={(e) => handleChange('company_name', e.target.value)}
                placeholder="e.g. Sharma Hardware"
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
            </div>

            <div>
              <label
                htmlFor="customer-phone-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Phone Number
              </label>
              <input
                id="customer-phone-input"
                type="text"
                value={form.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                placeholder="+91 98XXX XXXXX"
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
            </div>

            <div>
              <label
                htmlFor="customer-email-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Email Address
              </label>
              <input
                id="customer-email-input"
                type="email"
                value={form.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="billing@company.com"
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
            </div>

            <div>
              <label
                htmlFor="customer-tax-id-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Tax ID / GSTIN
              </label>
              <input
                id="customer-tax-id-input"
                type="text"
                value={form.tax_id}
                onChange={(e) => handleChange('tax_id', e.target.value.toUpperCase())}
                placeholder="27XXXXX0000X1Z5"
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 font-mono text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="customer-address-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Billing Address
              </label>
              <textarea
                id="customer-address-input"
                rows={2}
                value={form.billing_address}
                onChange={(e) => handleChange('billing_address', e.target.value)}
                placeholder="Street, Area, City, State, Postal Code"
                className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="customer-notes-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Notes (Optional)
              </label>
              <textarea
                id="customer-notes-input"
                rows={2}
                value={form.notes}
                onChange={(e) => handleChange('notes', e.target.value)}
                placeholder="Payment terms, preferred delivery notes…"
                className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
            </div>
          </div>

          {isEditing && (
            <label className="flex items-center gap-2.5 pt-1 text-[13px] font-medium text-[#111827] cursor-pointer">
              <input
                id="customer-active-checkbox"
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => handleChange('is_active', e.target.checked)}
                className="w-4 h-4 rounded border-[#CBD5E1] accent-[#009898]"
              />
              Active contact (available in invoice customer autofill)
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 px-4 rounded-[12px] border border-[#E5E7EB] bg-white text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC] transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            id="customer-save-btn"
            type="submit"
            disabled={submitting}
            className="h-10 px-5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            {isEditing ? 'Save Changes' : 'Create Customer'}
          </button>
        </div>
      </form>
    </div>
  );
}

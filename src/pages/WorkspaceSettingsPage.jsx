import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import {
  listBusinessMembers,
  manageBusinessMembership,
  updateBusiness,
  updateBusinessSettings,
} from '../services/workspaceService';

const TABS = [
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'business', label: 'Business Profile', icon: Building2 },
  { id: 'settings', label: 'Billing & Tax Settings', icon: Settings },
  { id: 'members', label: 'Team Members', icon: Users },
];

function buildBusinessForm(business) {
  return {
    name: business?.name || '',
    legal_name: business?.legal_name || '',
    tagline: business?.tagline || '',
    phone: business?.phone || '',
    email: business?.email || '',
    website: business?.website || '',
    address_line1: business?.address_line1 || '',
    address_line2: business?.address_line2 || '',
    city: business?.city || '',
    state: business?.state || '',
    postal_code: business?.postal_code || '',
    country: business?.country || 'India',
    tax_id: business?.tax_id || '',
    pan: business?.pan || '',
    state_code: business?.state_code || '',
    bank_name: business?.bank_name || '',
    bank_account_name: business?.bank_account_name || '',
    bank_account_number: business?.bank_account_number || '',
    bank_routing_code: business?.bank_routing_code || '',
    upi_id: business?.upi_id || '',
  };
}

function buildSettingsForm(settings) {
  return {
    sku_prefix: settings?.sku_prefix || 'SKU-',
    invoice_prefix: settings?.invoice_prefix || 'INV',
    financial_year_type: settings?.financial_year_type || 'apr_mar',
    currency_code: settings?.currency_code || 'INR',
    currency_locale: settings?.currency_locale || 'en-IN',
    is_tax_registered: Boolean(settings?.is_tax_registered),
    tax_confirmed_with_accountant: Boolean(settings?.tax_confirmed_with_accountant),
    tax_enabled: Boolean(settings?.tax_enabled),
    tax_label: settings?.tax_label || 'GST',
    default_tax_rate: settings?.default_tax_rate ?? 0,
    default_terms: settings?.default_terms || '',
    default_footer: settings?.default_footer || '',
  };
}

export default function WorkspaceSettingsPage() {
  const { user, profile, updateProfile } = useAuth();
  const {
    activeBusiness,
    activeBusinessId,
    activeSettings,
    activeRole,
    hasRole,
    refreshWorkspaces,
  } = useWorkspace();

  const canManageBusiness = hasRole(['owner', 'admin']);
  const isOwner = hasRole('owner');

  const [activeTab, setActiveTab] = useState('profile');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // User profile form
  const [profileForm, setProfileForm] = useState({
    full_name: profile?.full_name || user?.user_metadata?.full_name || '',
    avatar_url: profile?.avatar_url || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Business profile form
  const [businessForm, setBusinessForm] = useState(() =>
    buildBusinessForm(activeBusiness)
  );
  const [savingBusiness, setSavingBusiness] = useState(false);

  // Operational & tax settings form
  const [settingsForm, setSettingsForm] = useState(() =>
    buildSettingsForm(activeSettings)
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Team members state
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [membersError, setMembersError] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('staff');
  const [memberMutatingId, setMemberMutatingId] = useState(null);
  const [invitingMember, setInvitingMember] = useState(false);

  useEffect(() => {
    setProfileForm({
      full_name: profile?.full_name || user?.user_metadata?.full_name || '',
      avatar_url: profile?.avatar_url || '',
    });
  }, [profile?.full_name, profile?.avatar_url, user?.user_metadata?.full_name]);

  useEffect(() => {
    setBusinessForm(buildBusinessForm(activeBusiness));
  }, [activeBusiness]);

  useEffect(() => {
    setSettingsForm(buildSettingsForm(activeSettings));
  }, [activeSettings]);

  const loadMembers = useCallback(async () => {
    if (!activeBusinessId || !canManageBusiness) {
      setMembers([]);
      return;
    }
    setLoadingMembers(true);
    setMembersError('');
    try {
      const list = await listBusinessMembers(activeBusinessId);
      setMembers(list);
    } catch (err) {
      setMembersError(err.message || 'Could not load workspace members.');
    } finally {
      setLoadingMembers(false);
    }
  }, [activeBusinessId, canManageBusiness]);

  useEffect(() => {
    if (activeTab === 'members') {
      loadMembers();
    }
  }, [activeTab, loadMembers]);

  const clearFeedback = () => setFeedback({ type: '', message: '' });

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!profileForm.full_name.trim()) {
      setFeedback({ type: 'error', message: 'Full name cannot be empty.' });
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({
        full_name: profileForm.full_name.trim(),
        avatar_url: profileForm.avatar_url.trim() || null,
      });
      setFeedback({ type: 'success', message: 'Your profile has been updated.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveBusiness = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!canManageBusiness) return;

    if (!businessForm.name.trim() || !businessForm.legal_name.trim()) {
      setFeedback({
        type: 'error',
        message: 'Business name and legal name are required.',
      });
      return;
    }

    if (activeSettings?.tax_enabled && !businessForm.tax_id.trim()) {
      setFeedback({
        type: 'error',
        message: 'Tax ID cannot be cleared while tax charging is enabled.',
      });
      return;
    }

    setSavingBusiness(true);
    try {
      await updateBusiness(activeBusinessId, businessForm);
      await refreshWorkspaces(activeBusinessId);
      setFeedback({
        type: 'success',
        message: 'Business profile saved.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to save business profile.',
      });
    } finally {
      setSavingBusiness(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!canManageBusiness) return;

    if (!settingsForm.sku_prefix.trim() || /\s/.test(settingsForm.sku_prefix.trim())) {
      setFeedback({
        type: 'error',
        message: 'SKU prefix is required and cannot contain whitespace.',
      });
      return;
    }
    if (
      !settingsForm.invoice_prefix.trim() ||
      /[\s/]/.test(settingsForm.invoice_prefix.trim())
    ) {
      setFeedback({
        type: 'error',
        message: 'Invoice prefix is required and cannot contain spaces or "/".',
      });
      return;
    }
    if (settingsForm.tax_enabled) {
      if (!settingsForm.is_tax_registered || !settingsForm.tax_confirmed_with_accountant) {
        setFeedback({
          type: 'error',
          message:
            'Confirm both tax registration and accountant verification before enabling tax.',
        });
        return;
      }
      if (!String(activeBusiness?.tax_id || '').trim()) {
        setFeedback({
          type: 'error',
          message:
            'Add a Tax ID in Business Profile before enabling tax charging.',
        });
        return;
      }
    }

    setSavingSettings(true);
    try {
      await updateBusinessSettings(activeBusinessId, settingsForm);
      await refreshWorkspaces(activeBusinessId);
      setFeedback({
        type: 'success',
        message: 'Operational & tax settings saved.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to update workspace settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!isOwner) return;

    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setFeedback({ type: 'error', message: 'Member email address is required.' });
      return;
    }

    setInvitingMember(true);
    try {
      await manageBusinessMembership({
        businessId: activeBusinessId,
        action: 'invite',
        email: cleanEmail,
        role: inviteRole,
      });
      setInviteEmail('');
      setInviteRole('staff');
      await loadMembers();
      setFeedback({
        type: 'success',
        message: `Added ${cleanEmail} as ${inviteRole}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not add team member.',
      });
    } finally {
      setInvitingMember(false);
    }
  };

  const handleChangeMemberRole = async (member, newRole) => {
    if (!isOwner || !member?.user_id || member.role === newRole) return;
    clearFeedback();
    setMemberMutatingId(member.user_id);
    try {
      await manageBusinessMembership({
        businessId: activeBusinessId,
        action: 'update_role',
        userId: member.user_id,
        role: newRole,
      });
      await loadMembers();
      await refreshWorkspaces(activeBusinessId);
      setFeedback({ type: 'success', message: 'Member role updated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not change member role.',
      });
    } finally {
      setMemberMutatingId(null);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!isOwner || !member?.user_id) return;
    clearFeedback();
    setMemberMutatingId(member.user_id);
    try {
      await manageBusinessMembership({
        businessId: activeBusinessId,
        action: 'remove',
        userId: member.user_id,
      });
      await loadMembers();
      await refreshWorkspaces(activeBusinessId);
      setFeedback({ type: 'success', message: 'Member removed from workspace.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not remove member.',
      });
    } finally {
      setMemberMutatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-bold text-[#002848]">
            Workspace &amp; Account Settings
          </h2>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Active workspace:{' '}
            <span className="font-semibold text-[#002848]">
              {activeBusiness?.name}
            </span>{' '}
            (<span className="capitalize">{activeRole}</span>)
          </p>
        </div>

        <Link
          to="/onboarding/workspace"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[13px] font-semibold transition-colors"
        >
          <Plus size={15} />
          New Workspace
        </Link>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                clearFeedback();
                setActiveTab(tab.id);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-[12px] text-[13px] font-semibold transition-colors ${
                isActive
                  ? 'bg-[#009898] text-white shadow-sm'
                  : 'bg-white border border-[#E5E7EB] text-[#475569] hover:text-[#002848] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {feedback.message && (
        <div
          role="alert"
          className={`rounded-[12px] border px-4 py-3 flex items-start gap-2.5 text-[13px] font-medium ${
            feedback.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
              : 'bg-[#DCFCE7] border-[#BBF7D0] text-[#16A34A]'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle size={17} className="shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* TAB 1: My Profile */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-[16px] border border-[#E5E7EB] p-6 shadow-sm max-w-[640px] space-y-5"
        >
          <div>
            <h3 className="text-[16px] font-bold text-[#002848]">Your User Profile</h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Changes apply across all workspaces you belong to.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                disabled
                value={profile?.email || user?.email || ''}
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F1F5F9] text-[14px] text-[#64748B] cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="settings-profile-name"
                className="block text-[13px] font-semibold text-[#002848] mb-1.5"
              >
                Full Name *
              </label>
              <input
                id="settings-profile-name"
                type="text"
                required
                disabled={savingProfile}
                value={profileForm.full_name}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, full_name: e.target.value }))
                }
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              />
            </div>

            <div>
              <label
                htmlFor="settings-profile-avatar"
                className="block text-[13px] font-semibold text-[#002848] mb-1.5"
              >
                Avatar URL (optional)
              </label>
              <input
                id="settings-profile-avatar"
                type="url"
                disabled={savingProfile}
                value={profileForm.avatar_url}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, avatar_url: e.target.value }))
                }
                placeholder="https://..."
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold transition-colors disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              Save Profile
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Business Profile */}
      {activeTab === 'business' && (
        <form
          onSubmit={handleSaveBusiness}
          className="bg-white rounded-[16px] border border-[#E5E7EB] p-6 shadow-sm space-y-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-[16px] font-bold text-[#002848]">
                Business Identity &amp; Banking
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Used on issued invoices and workspace headers.
              </p>
            </div>
            {!canManageBusiness && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[12px] font-semibold text-[#475569]">
                <Lock size={13} />
                Read Only ({activeRole})
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormInput
              label="Display Name *"
              value={businessForm.name}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, name: v }))}
            />
            <FormInput
              label="Legal Name *"
              value={businessForm.legal_name}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, legal_name: v }))}
            />
            <FormInput
              label="Tagline"
              value={businessForm.tagline}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, tagline: v }))}
            />
            <FormInput
              label="Phone"
              value={businessForm.phone}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, phone: v }))}
            />
            <FormInput
              label="Business Email"
              type="email"
              value={businessForm.email}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, email: v }))}
            />
            <FormInput
              label="Website"
              value={businessForm.website}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, website: v }))}
            />

            <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-[#F1F5F9]">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64748B]">
                Registered Address
              </p>
            </div>
            <FormInput
              label="Address Line 1"
              value={businessForm.address_line1}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, address_line1: v }))}
            />
            <FormInput
              label="Address Line 2"
              value={businessForm.address_line2}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, address_line2: v }))}
            />
            <FormInput
              label="City"
              value={businessForm.city}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, city: v }))}
            />
            <FormInput
              label="State"
              value={businessForm.state}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, state: v }))}
            />
            <FormInput
              label="Postal Code"
              value={businessForm.postal_code}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, postal_code: v }))}
            />
            <FormInput
              label="Country"
              value={businessForm.country}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, country: v }))}
            />

            <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-[#F1F5F9]">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64748B]">
                Tax &amp; Bank Details
              </p>
            </div>
            <FormInput
              label="Tax ID (GSTIN / VAT / EIN)"
              value={businessForm.tax_id}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, tax_id: v }))}
            />
            <FormInput
              label="PAN"
              value={businessForm.pan}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, pan: v }))}
            />
            <FormInput
              label="State Code"
              value={businessForm.state_code}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, state_code: v }))}
            />
            <FormInput
              label="Bank Name"
              value={businessForm.bank_name}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, bank_name: v }))}
            />
            <FormInput
              label="Account Holder Name"
              value={businessForm.bank_account_name}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) =>
                setBusinessForm((p) => ({ ...p, bank_account_name: v }))
              }
            />
            <FormInput
              label="Account Number"
              value={businessForm.bank_account_number}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) =>
                setBusinessForm((p) => ({ ...p, bank_account_number: v }))
              }
            />
            <FormInput
              label="Routing / IFSC Code"
              value={businessForm.bank_routing_code}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) =>
                setBusinessForm((p) => ({ ...p, bank_routing_code: v }))
              }
            />
            <FormInput
              label="UPI ID"
              value={businessForm.upi_id}
              disabled={!canManageBusiness || savingBusiness}
              onChange={(v) => setBusinessForm((p) => ({ ...p, upi_id: v }))}
            />
          </div>

          {canManageBusiness && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={savingBusiness}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold transition-colors disabled:opacity-60"
              >
                {savingBusiness ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                Save Business Profile
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 3: Operational & Tax Settings */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-[16px] border border-[#E5E7EB] p-6 shadow-sm space-y-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-[16px] font-bold text-[#002848]">
                Numbering, Currency &amp; Tax Safeguards
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Controls SKU prefixes, invoice numbering, and tax eligibility.
              </p>
            </div>
            {!canManageBusiness && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[12px] font-semibold text-[#475569]">
                <Lock size={13} />
                Read Only ({activeRole})
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormInput
              label="SKU Prefix *"
              value={settingsForm.sku_prefix}
              disabled={!canManageBusiness || savingSettings}
              onChange={(v) => setSettingsForm((p) => ({ ...p, sku_prefix: v }))}
            />
            <FormInput
              label="Invoice Prefix *"
              value={settingsForm.invoice_prefix}
              disabled={!canManageBusiness || savingSettings}
              onChange={(v) =>
                setSettingsForm((p) => ({ ...p, invoice_prefix: v }))
              }
            />
            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Financial Year
              </label>
              <select
                disabled={!canManageBusiness || savingSettings}
                value={settingsForm.financial_year_type}
                onChange={(e) =>
                  setSettingsForm((p) => ({
                    ...p,
                    financial_year_type: e.target.value,
                  }))
                }
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
              >
                <option value="apr_mar">Apr – Mar (26-27)</option>
                <option value="jan_dec">Jan – Dec (2026)</option>
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Currency Code
              </label>
              <select
                disabled={!canManageBusiness || savingSettings}
                value={settingsForm.currency_code}
                onChange={(e) =>
                  setSettingsForm((p) => ({ ...p, currency_code: e.target.value }))
                }
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
              >
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>

            <FormInput
              label="Currency Locale"
              value={settingsForm.currency_locale}
              disabled={!canManageBusiness || savingSettings}
              onChange={(v) =>
                setSettingsForm((p) => ({ ...p, currency_locale: v }))
              }
            />
          </div>

          {/* Tax Compliance Safeguard Panel */}
          <div className="rounded-[14px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={18} className="text-[#009898] shrink-0 mt-0.5" />
              <div>
                <h4 className="text-[14px] font-bold text-[#002848]">
                  Tax Configuration Safeguards
                </h4>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  Tax charging requires a non-empty Tax ID in Business Profile plus both confirmations below.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center gap-2.5 text-[13px] font-medium text-[#111827]">
                <input
                  type="checkbox"
                  disabled={!canManageBusiness || savingSettings}
                  checked={settingsForm.is_tax_registered}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSettingsForm((p) => ({
                      ...p,
                      is_tax_registered: checked,
                      tax_enabled: checked ? p.tax_enabled : false,
                    }));
                  }}
                  className="rounded border-[#CBD5E1] text-[#009898] focus:ring-[#009898]"
                />
                This business is tax registered (GST / VAT / Sales Tax)
              </label>

              <label className="flex items-center gap-2.5 text-[13px] font-medium text-[#111827]">
                <input
                  type="checkbox"
                  disabled={!canManageBusiness || savingSettings}
                  checked={settingsForm.tax_confirmed_with_accountant}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSettingsForm((p) => ({
                      ...p,
                      tax_confirmed_with_accountant: checked,
                      tax_enabled: checked ? p.tax_enabled : false,
                    }));
                  }}
                  className="rounded border-[#CBD5E1] text-[#009898] focus:ring-[#009898]"
                />
                Confirmed tax applicability and rates with an accountant
              </label>

              <label className="flex items-center gap-2.5 text-[13px] font-semibold text-[#002848]">
                <input
                  type="checkbox"
                  disabled={
                    !canManageBusiness ||
                    savingSettings ||
                    !settingsForm.is_tax_registered ||
                    !settingsForm.tax_confirmed_with_accountant
                  }
                  checked={settingsForm.tax_enabled}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, tax_enabled: e.target.checked }))
                  }
                  className="rounded border-[#CBD5E1] text-[#009898] focus:ring-[#009898]"
                />
                Enable tax calculation on invoices
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <FormInput
                label="Tax Label"
                value={settingsForm.tax_label}
                disabled={!canManageBusiness || savingSettings}
                onChange={(v) => setSettingsForm((p) => ({ ...p, tax_label: v }))}
              />
              <FormInput
                label="Default Tax Rate (%)"
                type="number"
                value={settingsForm.default_tax_rate}
                disabled={!canManageBusiness || savingSettings}
                onChange={(v) =>
                  setSettingsForm((p) => ({ ...p, default_tax_rate: v }))
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Default Terms &amp; Conditions
              </label>
              <textarea
                rows={3}
                disabled={!canManageBusiness || savingSettings}
                value={settingsForm.default_terms}
                onChange={(e) =>
                  setSettingsForm((p) => ({ ...p, default_terms: e.target.value }))
                }
                className="w-full p-3 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:bg-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Default Invoice Footer
              </label>
              <textarea
                rows={3}
                disabled={!canManageBusiness || savingSettings}
                value={settingsForm.default_footer}
                onChange={(e) =>
                  setSettingsForm((p) => ({ ...p, default_footer: e.target.value }))
                }
                className="w-full p-3 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:bg-[#F1F5F9]"
              />
            </div>
          </div>

          {canManageBusiness && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold transition-colors disabled:opacity-60"
              >
                {savingSettings ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                Save Settings
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 4: Team Members */}
      {activeTab === 'members' && (
        <div className="space-y-5">
          {!canManageBusiness ? (
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-8 text-center">
              <Lock size={24} className="text-[#94A3B8] mx-auto mb-3" />
              <h3 className="text-[16px] font-bold text-[#002848]">
                Team Directory Restricted
              </h3>
              <p className="text-[13px] text-[#64748B] mt-1">
                Only workspace owners and admins can view and manage team memberships.
              </p>
            </div>
          ) : (
            <>
              {isOwner && (
                <form
                  onSubmit={handleInviteMember}
                  className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
                >
                  <div className="flex-1">
                    <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                      Add Existing User by Email
                    </label>
                    <input
                      type="email"
                      required
                      disabled={invitingMember}
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="teammate@company.com"
                      className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                    />
                  </div>

                  <div className="sm:w-[150px]">
                    <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                      Role
                    </label>
                    <select
                      disabled={invitingMember}
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="w-full h-[44px] px-3 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827]"
                    >
                      <option value="staff">Staff</option>
                      <option value="admin">Admin</option>
                      <option value="owner">Owner</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={invitingMember}
                    className="h-[44px] px-5 rounded-[12px] bg-[#009898] hover:bg-[#008080] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {invitingMember ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <UserPlus size={16} />
                    )}
                    Add Member
                  </button>
                </form>
              )}

              <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E5E7EB] bg-[#F8FAFC] flex items-center justify-between">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#002848]">
                      Workspace Members
                    </h3>
                    <p className="text-[12px] text-[#64748B]">
                      {isOwner
                        ? 'Owners can update roles or remove teammates (last active owner is protected).'
                        : 'Admins can view members; only owners can change roles.'}
                    </p>
                  </div>
                </div>

                {loadingMembers ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-[13px] text-[#64748B]">
                    <Loader2 size={18} className="animate-spin text-[#009898]" />
                    Loading team members…
                  </div>
                ) : membersError ? (
                  <div className="p-6 text-center text-[13px] text-[#DC2626]">
                    {membersError}
                  </div>
                ) : members.length === 0 ? (
                  <div className="p-8 text-center text-[13px] text-[#64748B]">
                    No members returned for this workspace.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {members.map((member) => {
                      const isSelf = member.user_id === user?.id;
                      const isMutating = memberMutatingId === member.user_id;
                      return (
                        <div
                          key={member.id || member.user_id}
                          className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold text-[#002848] truncate">
                              {member.full_name || member.email || 'Member'}
                              {isSelf && (
                                <span className="ml-2 text-[11px] font-semibold text-[#009898]">
                                  (You)
                                </span>
                              )}
                            </p>
                            <p className="text-[12px] text-[#64748B] truncate">
                              {member.email} •{' '}
                              <span className="capitalize">{member.status || 'active'}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            {isOwner ? (
                              <>
                                <select
                                  disabled={isMutating}
                                  value={member.role}
                                  onChange={(e) =>
                                    handleChangeMemberRole(member, e.target.value)
                                  }
                                  className="h-[36px] px-2.5 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] font-medium text-[#002848]"
                                  aria-label={`Role for ${member.email || member.full_name}`}
                                >
                                  <option value="owner">Owner</option>
                                  <option value="admin">Admin</option>
                                  <option value="staff">Staff</option>
                                </select>

                                {!isSelf && (
                                  <button
                                    type="button"
                                    disabled={isMutating}
                                    onClick={() => handleRemoveMember(member)}
                                    className="p-2 rounded-[10px] border border-[#E5E7EB] text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] hover:border-[#FECACA] transition-colors disabled:opacity-50"
                                    title="Remove member"
                                    aria-label={`Remove ${member.email || member.full_name}`}
                                  >
                                    {isMutating ? (
                                      <Loader2 size={15} className="animate-spin" />
                                    ) : (
                                      <Trash2 size={15} />
                                    )}
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] text-[12px] font-semibold capitalize text-[#002848]">
                                {member.role}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function FormInput({ label, value, onChange, disabled, type = 'text' }) {
  return (
    <div>
      <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
        {label}
      </label>
      <input
        type={type}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
      />
    </div>
  );
}

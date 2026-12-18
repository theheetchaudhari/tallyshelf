import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Database,
  FileCode2,
  FileText,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { createCedarAuthorizer } from '../authorization/cedarEvaluator';
import { CEDAR_POLICY_TEXT, CEDAR_STATIC_POLICIES } from '../authorization/cedarPolicies';
import { CEDAR_ACTIONS, CEDAR_SCHEMA } from '../authorization/cedarSchema';
import { createCedarSeedEntities, ENTITY_UIDS } from '../authorization/cedarSeedEntities';

const PRESET_SCENARIOS = [
  {
    id: 'user-a-own-invoice',
    label: 'User A views Business A invoice',
    shortTitle: 'Same-Tenant Invoice',
    description: 'User A (Greenfield) requests viewInvoice on GS-INV-101',
    businessId: ENTITY_UIDS.BUSINESS_A.id,
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_A_1,
  },
  {
    id: 'user-a-cross-invoice',
    label: 'User A views Business B invoice',
    shortTitle: 'Cross-Tenant Invoice',
    description: 'User A (Greenfield) requests viewInvoice on HT-INV-201',
    businessId: ENTITY_UIDS.BUSINESS_A.id,
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_B_1,
  },
  {
    id: 'user-b-own-invoice',
    label: 'User B views Business B invoice',
    shortTitle: 'Horizon Tenant Invoice',
    description: 'User B (Horizon) requests viewInvoice on HT-INV-201',
    businessId: ENTITY_UIDS.BUSINESS_B.id,
    principal: ENTITY_UIDS.USER_B,
    action: CEDAR_ACTIONS.VIEW_INVOICE,
    resource: ENTITY_UIDS.INVOICE_B_1,
  },
  {
    id: 'user-a-cross-stock',
    label: 'User A adjusts Business B stock',
    shortTitle: 'Cross-Tenant Stock',
    description: 'User A (Greenfield) requests adjustStock on HT-001',
    businessId: ENTITY_UIDS.BUSINESS_A.id,
    principal: ENTITY_UIDS.USER_A,
    action: CEDAR_ACTIONS.ADJUST_STOCK,
    resource: ENTITY_UIDS.ITEM_B_1,
  },
];

const ACTION_OPTIONS = [
  {
    value: CEDAR_ACTIONS.VIEW_INVOICE,
    label: 'viewInvoice',
    description: 'Read invoice details (applies to Invoice)',
    resourceType: 'TallyShelf::Invoice',
    icon: FileText,
  },
  {
    value: CEDAR_ACTIONS.ADJUST_STOCK,
    label: 'adjustStock',
    description: 'Modify stock quantity (applies to InventoryItem)',
    resourceType: 'TallyShelf::InventoryItem',
    icon: Boxes,
  },
];

function formatUid(uid) {
  if (!uid) return '';
  if (typeof uid === 'string') return uid;
  return `${uid.type}::"${uid.id}"`;
}

function sameUid(a, b) {
  if (!a || !b) return false;
  return a.type === b.type && a.id === b.id;
}

function ExpandableSection({ title, badge, icon: Icon, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="bg-white rounded-[16px] border border-[#E5E7EB] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[10px] bg-[#EBF2F7] text-[#002848] flex items-center justify-center shrink-0">
            <Icon size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-[#002848] truncate">{title}</p>
          </div>
          {badge && (
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] text-[11px] font-semibold">
              {badge}
            </span>
          )}
        </div>
        <span className="text-[#64748B] shrink-0">
          {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </span>
      </button>

      {open && (
        <div className="border-t border-[#E5E7EB] bg-[#0F172A] text-[#E2E8F0] p-4 sm:p-5 overflow-x-auto">
          {children}
        </div>
      )}
    </div>
  );
}

export default function DemoAuthorizationPage() {
  const seedEntities = useMemo(() => createCedarSeedEntities(), []);

  const businesses = useMemo(
    () => seedEntities.filter((e) => e.uid.type === 'TallyShelf::Business'),
    [seedEntities]
  );
  const users = useMemo(
    () => seedEntities.filter((e) => e.uid.type === 'TallyShelf::User'),
    [seedEntities]
  );
  const invoices = useMemo(
    () => seedEntities.filter((e) => e.uid.type === 'TallyShelf::Invoice'),
    [seedEntities]
  );
  const inventoryItems = useMemo(
    () => seedEntities.filter((e) => e.uid.type === 'TallyShelf::InventoryItem'),
    [seedEntities]
  );

  const businessNameById = useMemo(() => {
    const map = {};
    for (const b of businesses) {
      map[b.uid.id] = b.attrs.name;
    }
    return map;
  }, [businesses]);

  const [selectedBusinessId, setSelectedBusinessId] = useState(ENTITY_UIDS.BUSINESS_A.id);
  const [selectedPrincipal, setSelectedPrincipal] = useState(ENTITY_UIDS.USER_A);
  const [selectedAction, setSelectedAction] = useState(CEDAR_ACTIONS.VIEW_INVOICE);
  const [selectedResource, setSelectedResource] = useState(ENTITY_UIDS.INVOICE_A_1);

  const [engineStatus, setEngineStatus] = useState('initializing'); // 'initializing' | 'ready' | 'error'
  const [initError, setInitError] = useState(null);
  const [validation, setValidation] = useState(null);

  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState(null);
  const [evalResult, setEvalResult] = useState(null);

  const authorizerRef = useRef(null);
  const requestSeqRef = useRef(0);

  const initializeEngine = useCallback(async () => {
    setEngineStatus('initializing');
    setInitError(null);
    try {
      const authorizer = await createCedarAuthorizer({
        schema: CEDAR_SCHEMA,
        policies: { staticPolicies: CEDAR_STATIC_POLICIES },
        entities: seedEntities,
      });
      authorizerRef.current = authorizer;
      setValidation(authorizer.validation);
      setEngineStatus('ready');
    } catch (err) {
      authorizerRef.current = null;
      setInitError(err?.message || 'Failed to initialize Cedar WASM authorization engine.');
      setEngineStatus('error');
    }
  }, [seedEntities]);

  useEffect(() => {
    initializeEngine();
  }, [initializeEngine]);

  const runEvaluation = useCallback(
    async (principal, action, resource) => {
      if (!authorizerRef.current) return;
      const seq = ++requestSeqRef.current;
      setEvaluating(true);
      setEvalError(null);

      try {
        const result = await authorizerRef.current.authorize({
          principal,
          action,
          resource,
        });
        if (seq !== requestSeqRef.current) return;
        setEvalResult(result);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setEvalError(err?.message || 'Cedar evaluation failed.');
        setEvalResult(null);
      } finally {
        if (seq === requestSeqRef.current) {
          setEvaluating(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (engineStatus === 'ready') {
      runEvaluation(selectedPrincipal, selectedAction, selectedResource);
    }
  }, [engineStatus, selectedPrincipal, selectedAction, selectedResource, runEvaluation]);

  const handleSelectBusiness = (businessId) => {
    setSelectedBusinessId(businessId);
    const matchingUser = users.find((u) => u.attrs.business?.__entity?.id === businessId);
    if (matchingUser) {
      setSelectedPrincipal(matchingUser.uid);
    }
  };

  const handleSelectUser = (userEntity) => {
    setSelectedPrincipal(userEntity.uid);
    const ownerBusinessId = userEntity.attrs.business?.__entity?.id;
    if (ownerBusinessId) {
      setSelectedBusinessId(ownerBusinessId);
    }
  };

  const handleSelectAction = (actionValue) => {
    setSelectedAction(actionValue);
    if (actionValue === CEDAR_ACTIONS.VIEW_INVOICE && selectedResource.type !== 'TallyShelf::Invoice') {
      setSelectedResource(ENTITY_UIDS.INVOICE_A_1);
    } else if (
      actionValue === CEDAR_ACTIONS.ADJUST_STOCK &&
      selectedResource.type !== 'TallyShelf::InventoryItem'
    ) {
      setSelectedResource(ENTITY_UIDS.ITEM_A_1);
    }
  };

  const handleSelectPreset = (preset) => {
    setSelectedBusinessId(preset.businessId);
    setSelectedPrincipal(preset.principal);
    setSelectedAction(preset.action);
    setSelectedResource(preset.resource);
  };

  const activePresetId = useMemo(() => {
    const match = PRESET_SCENARIOS.find(
      (p) =>
        sameUid(p.principal, selectedPrincipal) &&
        p.action === selectedAction &&
        sameUid(p.resource, selectedResource)
    );
    return match ? match.id : null;
  }, [selectedPrincipal, selectedAction, selectedResource]);

  const availableResources =
    selectedAction === CEDAR_ACTIONS.VIEW_INVOICE ? invoices : inventoryItems;

  const selectedPrincipalEntity = users.find((u) => sameUid(u.uid, selectedPrincipal));
  const selectedResourceEntity = seedEntities.find((e) => sameUid(e.uid, selectedResource));

  const principalBusinessId = selectedPrincipalEntity?.attrs?.business?.__entity?.id;
  const resourceBusinessId = selectedResourceEntity?.attrs?.business?.__entity?.id;
  const principalBusinessName = businessNameById[principalBusinessId] || principalBusinessId;
  const resourceBusinessName = businessNameById[resourceBusinessId] || resourceBusinessId;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="bg-[#002848] rounded-[20px] p-6 sm:p-8 text-white relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[12px] font-semibold text-[#00D4D4] mb-3">
              <Shield size={14} />
              <span>AWS Cedar WASM</span>
              <span className="text-white/40">•</span>
              <span className="text-white">Multi-Tenant Policy Engine</span>
            </div>
            <h2 className="text-[24px] sm:text-[28px] font-bold leading-tight">
              Cedar Authorization Playground
            </h2>
            <p className="text-[14px] text-[#CBD5E1] mt-1.5 max-w-[660px]">
              Evaluate live multi-tenant access control decisions with AWS Cedar policies across{' '}
              <span className="text-white font-semibold">Greenfield Supplies</span> and{' '}
              <span className="text-white font-semibold">Horizon Traders</span> simulated entities.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {engineStatus === 'initializing' && (
              <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[12px] bg-white/10 border border-white/20 text-[12px] font-semibold text-white">
                <Loader2 size={14} className="animate-spin text-[#00D4D4]" />
                Initializing Cedar WASM…
              </span>
            )}
            {engineStatus === 'ready' && (
              <>
                <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[12px] bg-[#009898]/25 border border-[#00D4D4]/40 text-[12px] font-semibold text-[#99F6E4]">
                  <CheckCircle2 size={14} />
                  Cedar {validation?.cedarVersion || 'WASM'} Ready
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-white/10 border border-white/15 text-[12px] font-semibold text-white">
                  Schema &amp; Policies: {validation?.valid ? 'Valid' : 'Invalid'}
                </span>
              </>
            )}
            {engineStatus === 'error' && (
              <button
                type="button"
                onClick={initializeEngine}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[12px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[12px] font-semibold transition-colors"
              >
                <RefreshCw size={14} />
                Retry Engine Init
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Educational Notice */}
      <div
        role="note"
        className="rounded-[14px] border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3.5 flex items-start gap-3"
      >
        <Info size={18} className="text-[#0284C7] shrink-0 mt-0.5" />
        <p className="text-[13px] text-[#0C4A6E] leading-relaxed">
          <strong className="font-semibold">Educational Playground Only:</strong> This browser-side
          Cedar WASM evaluation runs locally against simulated in-memory entities and is not
          production authorization enforcement. Production tenant isolation in Tally Shelf is
          enforced server-side by Supabase Auth and PostgreSQL Row-Level Security (RLS).
        </p>
      </div>

      {/* Initialization Error State */}
      {engineStatus === 'error' && (
        <div
          role="alert"
          className="rounded-[16px] border border-[#FECACA] bg-[#FEF2F2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={20} className="text-[#DC2626] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-[14px] font-bold text-[#991B1B]">
                Cedar Engine Initialization Failed
              </h3>
              <p className="text-[13px] text-[#B91C1C] mt-0.5">{initError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={initializeEngine}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[13px] font-semibold shrink-0 transition-colors"
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {/* Preset Scenarios */}
      <section aria-labelledby="preset-scenarios-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 id="preset-scenarios-heading" className="text-[14px] font-bold text-[#002848]">
            Preset Multi-Tenant Scenarios
          </h3>
          <span className="text-[12px] text-[#64748B]">
            Click a scenario to load &amp; evaluate via Cedar WASM
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {PRESET_SCENARIOS.map((preset, index) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                disabled={engineStatus !== 'ready'}
                className={`text-left p-4 rounded-[14px] border transition-all disabled:opacity-50 ${
                  isActive
                    ? 'bg-[#E6F7F7] border-[#009898] ring-2 ring-[#009898]/20'
                    : 'bg-white border-[#E5E7EB] hover:border-[#009898]/60 hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#009898]">
                    Scenario {index + 1}
                  </span>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    {preset.shortTitle}
                  </span>
                </div>
                <p className="text-[13px] font-bold text-[#002848]">{preset.label}</p>
                <p className="text-[12px] text-[#64748B] mt-1">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Playground Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Request Builder */}
        <section
          aria-label="Authorization request builder"
          className="xl:col-span-5 bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
            <div>
              <h3 className="text-[16px] font-bold text-[#002848]">Authorization Request</h3>
              <p className="text-[12px] text-[#64748B]">
                Configure principal, action, and target resource
              </p>
            </div>
            <button
              type="button"
              onClick={() => runEvaluation(selectedPrincipal, selectedAction, selectedResource)}
              disabled={engineStatus !== 'ready' || evaluating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#002848] hover:bg-[#0A385E] disabled:opacity-50 text-white text-[12px] font-semibold transition-colors"
            >
              {evaluating ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              Evaluate
            </button>
          </div>

          {/* Business Selection */}
          <div className="space-y-2">
            <label className="block text-[12px] font-bold uppercase tracking-wider text-[#475569]">
              1. Business Tenant Context
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {businesses.map((biz) => {
                const isSelected = selectedBusinessId === biz.uid.id;
                return (
                  <button
                    key={biz.uid.id}
                    type="button"
                    onClick={() => handleSelectBusiness(biz.uid.id)}
                    className={`p-3 rounded-[12px] border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#EBF2F7] border-[#002848] text-[#002848]'
                        : 'bg-white border-[#E5E7EB] hover:bg-[#F8FAFC] text-[#334155]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Building2 size={15} className="text-[#009898] shrink-0" />
                      <span className="text-[13px] font-bold truncate">{biz.attrs.name}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-[#64748B]">
                      <span className="font-mono truncate">{biz.uid.id}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#E6F7F7] text-[#009898] font-semibold">
                        {biz.attrs.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* User / Principal Selection */}
          <div className="space-y-2">
            <label className="block text-[12px] font-bold uppercase tracking-wider text-[#475569]">
              2. User (Principal)
            </label>
            <div className="grid grid-cols-1 gap-2">
              {users.map((user) => {
                const isSelected = sameUid(selectedPrincipal, user.uid);
                const ownerBizId = user.attrs.business?.__entity?.id;
                const ownerBizName = businessNameById[ownerBizId] || ownerBizId;
                return (
                  <button
                    key={user.uid.id}
                    type="button"
                    onClick={() => handleSelectUser(user)}
                    className={`p-3 rounded-[12px] border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#E6F7F7] border-[#009898]'
                        : 'bg-white border-[#E5E7EB] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserCheck size={15} className="text-[#009898] shrink-0" />
                        <span className="text-[13px] font-bold text-[#002848] truncate">
                          {user.attrs.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] shrink-0">
                        {user.attrs.role}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-1 font-mono truncate">
                      {formatUid(user.uid)} • {ownerBizName}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Selection */}
          <div className="space-y-2">
            <label className="block text-[12px] font-bold uppercase tracking-wider text-[#475569]">
              3. Action
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACTION_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isSelected = selectedAction === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectAction(opt.value)}
                    className={`p-3 rounded-[12px] border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#FFF4E5] border-[#F88800]'
                        : 'bg-white border-[#E5E7EB] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        size={15}
                        className={isSelected ? 'text-[#F88800]' : 'text-[#64748B]'}
                      />
                      <span className="text-[13px] font-bold font-mono text-[#002848]">
                        {opt.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-1">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resource Selection */}
          <div className="space-y-2">
            <label className="block text-[12px] font-bold uppercase tracking-wider text-[#475569]">
              4. Target Resource
            </label>
            <div className="grid grid-cols-1 gap-2">
              {availableResources.map((res) => {
                const isSelected = sameUid(selectedResource, res.uid);
                const ownerId = res.attrs.business?.__entity?.id;
                const ownerName = businessNameById[ownerId] || ownerId;
                const isInvoice = res.uid.type === 'TallyShelf::Invoice';

                return (
                  <button
                    key={res.uid.id}
                    type="button"
                    onClick={() => setSelectedResource(res.uid)}
                    className={`p-3 rounded-[12px] border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#E6F7F7] border-[#009898]'
                        : 'bg-white border-[#E5E7EB] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold text-[#002848] truncate">
                        {isInvoice
                          ? `${res.attrs.invoiceNumber} (${res.attrs.status})`
                          : `${res.attrs.sku} • ${res.attrs.name}`}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EBF2F7] text-[#002848] shrink-0">
                        {ownerName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-[#64748B]">
                      <span className="font-mono truncate">{formatUid(res.uid)}</span>
                      <span>
                        {isInvoice
                          ? `Total: ${res.attrs.total.toLocaleString()}`
                          : `Qty: ${res.attrs.quantity}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Evaluation Result & Diagnostics */}
        <section
          aria-label="Authorization decision and diagnostics"
          className="xl:col-span-7 space-y-5"
        >
          {/* Decision Card */}
          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6">
            {engineStatus === 'initializing' || (evaluating && !evalResult) ? (
              <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                <Loader2 size={28} className="animate-spin text-[#009898]" />
                <p className="text-[14px] font-semibold text-[#002848]">
                  {engineStatus === 'initializing'
                    ? 'Loading AWS Cedar WASM engine…'
                    : 'Evaluating Cedar policy decision…'}
                </p>
              </div>
            ) : evalError ? (
              <div className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-4 flex items-start gap-3">
                <AlertCircle size={18} className="text-[#DC2626] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[13px] font-bold text-[#991B1B]">Evaluation Error</p>
                  <p className="text-[12px] text-[#B91C1C] mt-0.5">{evalError}</p>
                </div>
              </div>
            ) : evalResult ? (
              <div className="space-y-5">
                <div
                  className={`rounded-[14px] p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    evalResult.allowed
                      ? 'bg-[#E6F7F7] border-[#99F6E4]'
                      : 'bg-[#FEF2F2] border-[#FECACA]'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 ${
                        evalResult.allowed
                          ? 'bg-[#009898] text-white'
                          : 'bg-[#DC2626] text-white'
                      }`}
                    >
                      {evalResult.allowed ? <ShieldCheck size={24} /> : <ShieldAlert size={24} />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                          Cedar Decision
                        </span>
                        {evaluating && (
                          <Loader2 size={12} className="animate-spin text-[#009898]" />
                        )}
                      </div>
                      <p
                        data-testid="cedar-decision"
                        className={`text-[26px] font-extrabold tracking-tight leading-none mt-1 ${
                          evalResult.allowed ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {evalResult.decision}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Determining Policies
                    </p>
                    <p className="text-[13px] font-mono font-semibold text-[#002848] mt-1">
                      {evalResult.reason.length > 0
                        ? evalResult.reason.join(', ')
                        : 'None (default deny)'}
                    </p>
                  </div>
                </div>

                {/* Evaluated Tuple Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Principal
                    </p>
                    <p className="text-[12px] font-mono font-semibold text-[#002848] mt-1 break-all">
                      {formatUid(evalResult.request?.principal)}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{principalBusinessName}</p>
                  </div>

                  <div className="rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Action
                    </p>
                    <p className="text-[12px] font-mono font-semibold text-[#002848] mt-1 break-all">
                      {formatUid(evalResult.request?.action)}
                    </p>
                  </div>

                  <div className="rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Resource
                    </p>
                    <p className="text-[12px] font-mono font-semibold text-[#002848] mt-1 break-all">
                      {formatUid(evalResult.request?.resource)}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{resourceBusinessName}</p>
                  </div>
                </div>

                {/* Policy Explanation */}
                <div className="rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] p-4 space-y-2">
                  <h4 className="text-[13px] font-bold text-[#002848]">Policy Explanation</h4>
                  {evalResult.allowed ? (
                    <p className="text-[13px] text-[#334155] leading-relaxed">
                      Cedar returned <strong className="text-[#0F766E]">ALLOW</strong> because policy{' '}
                      <code className="px-1.5 py-0.5 rounded bg-[#E6F7F7] text-[#002848] font-mono text-[12px]">
                        {evalResult.reason.join(', ')}
                      </code>{' '}
                      matched: <span className="font-semibold">{principalBusinessName}</span> matches the
                      resource&apos;s owning business (<span className="font-semibold">{resourceBusinessName}</span>),
                      and <code className="font-mono text-[12px]">resource.business.isActive</code> is{' '}
                      <code className="font-mono text-[12px]">true</code>.
                    </p>
                  ) : (
                    <p className="text-[13px] text-[#334155] leading-relaxed">
                      Cedar returned <strong className="text-[#B91C1C]">DENY</strong> via default-deny
                      semantics. No <code className="font-mono text-[12px]">permit</code> policy matched
                      because the principal belongs to{' '}
                      <span className="font-semibold">{principalBusinessName}</span> while the target
                      resource belongs to{' '}
                      <span className="font-semibold">{resourceBusinessName}</span>.
                    </p>
                  )}
                </div>

                {/* Evaluation Diagnostics */}
                <div className="space-y-3">
                  <h4 className="text-[13px] font-bold text-[#002848]">Evaluation Diagnostics</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-[10px] border border-[#E5E7EB] px-3 py-2">
                      <p className="text-[11px] text-[#64748B]">Engine</p>
                      <p className="text-[13px] font-mono font-bold text-[#002848]">
                        {evalResult.cedarVersion || 'WASM'}
                      </p>
                    </div>
                    <div className="rounded-[10px] border border-[#E5E7EB] px-3 py-2">
                      <p className="text-[11px] text-[#64748B]">Raw Decision</p>
                      <p className="text-[13px] font-mono font-bold text-[#002848]">
                        {evalResult.rawDecision ?? 'null'}
                      </p>
                    </div>
                    <div className="rounded-[10px] border border-[#E5E7EB] px-3 py-2">
                      <p className="text-[11px] text-[#64748B]">Errors</p>
                      <p className="text-[13px] font-mono font-bold text-[#002848]">
                        {evalResult.errors?.length ?? 0}
                      </p>
                    </div>
                    <div className="rounded-[10px] border border-[#E5E7EB] px-3 py-2">
                      <p className="text-[11px] text-[#64748B]">Warnings</p>
                      <p className="text-[13px] font-mono font-bold text-[#002848]">
                        {evalResult.warnings?.length ?? 0}
                      </p>
                    </div>
                  </div>

                  {evalResult.errors?.length > 0 && (
                    <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-3 space-y-1">
                      <p className="text-[12px] font-bold text-[#991B1B]">Cedar Errors</p>
                      {evalResult.errors.map((err, idx) => (
                        <p key={idx} className="text-[12px] font-mono text-[#B91C1C]">
                          [{err.stage}] {err.message}
                        </p>
                      ))}
                    </div>
                  )}

                  {evalResult.warnings?.length > 0 && (
                    <div className="rounded-[10px] border border-[#FED7AA] bg-[#FFF4E5] p-3 space-y-1">
                      <p className="text-[12px] font-bold text-[#C26700]">Cedar Warnings</p>
                      {evalResult.warnings.map((warn, idx) => (
                        <p key={idx} className="text-[12px] font-mono text-[#9A3412]">
                          [{warn.stage}] {warn.message}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-[13px] text-[#64748B]">
                Select a scenario or configure a request to evaluate.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Expandable Policy, Entity & Schema Inspectors */}
      <section aria-label="Cedar configuration inspectors" className="space-y-3">
        <ExpandableSection
          title="Cedar Policies (CEDAR_POLICY_TEXT)"
          badge={`${Object.keys(CEDAR_STATIC_POLICIES).length} static policies`}
          icon={FileCode2}
        >
          <pre className="text-[12px] leading-relaxed font-mono whitespace-pre-wrap">
            {CEDAR_POLICY_TEXT}
          </pre>
        </ExpandableSection>

        <ExpandableSection
          title="Simulated Entities (Greenfield Supplies & Horizon Traders)"
          badge={`${seedEntities.length} entities`}
          icon={Database}
        >
          <pre className="text-[12px] leading-relaxed font-mono whitespace-pre">
            {JSON.stringify(seedEntities, null, 2)}
          </pre>
        </ExpandableSection>

        <ExpandableSection
          title="Cedar Schema & Latest Evaluation Payload"
          badge="JSON"
          icon={Code2}
        >
          <pre className="text-[12px] leading-relaxed font-mono whitespace-pre">
            {JSON.stringify(
              {
                schema: CEDAR_SCHEMA,
                latestResult: evalResult,
              },
              null,
              2
            )}
          </pre>
        </ExpandableSection>
      </section>
    </div>
  );
}

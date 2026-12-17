import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';

// Mock `src/lib/supabase.js` before importing workspaceService so Node tests
// run cleanly without Vite `import.meta.env` or live network credentials.
const mockCalls = [];
let mockQueryResult = { data: [], error: null };
let mockRpcResult = { data: null, error: null };

function createQueryChain() {
  const filters = [];
  const chain = {
    select() {
      return chain;
    },
    eq(column, value) {
      filters.push({ op: 'eq', column, value });
      return chain;
    },
    order() {
      return chain;
    },
    then(resolve, reject) {
      mockCalls.push({ type: 'query', filters });
      return Promise.resolve(mockQueryResult).then(resolve, reject);
    },
  };
  return chain;
}

globalThis.__TALLYSHELF_MOCK_SUPABASE__ = {
  from(table) {
    mockCalls.push({ type: 'from', table });
    return createQueryChain();
  },
  async rpc(fnName, args) {
    mockCalls.push({ type: 'rpc', fnName, args });
    return mockRpcResult;
  },
};

const protectedRoutePath = fileURLToPath(
  new URL('../src/components/auth/ProtectedRoute.jsx', import.meta.url)
);
const protectedRouteTransformed = await transformWithOxc(
  readFileSync(protectedRoutePath, 'utf8'),
  protectedRoutePath,
  { lang: 'jsx', jsx: { runtime: 'automatic' } }
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/lib/supabase') || specifier.endsWith('/lib/supabase.js')) {
      return { shortCircuit: true, url: 'tallyshelf-mock://supabase' };
    }
    if (specifier === 'react-router-dom' || specifier === 'lucide-react' || specifier === 'react/jsx-runtime') {
      return { shortCircuit: true, url: `tallyshelf-mock://${specifier}` };
    }
    if (specifier.endsWith('/contexts/AuthContext') || specifier.endsWith('/contexts/AuthContext.jsx')) {
      return { shortCircuit: true, url: 'tallyshelf-mock://AuthContext' };
    }
    if (specifier.endsWith('/contexts/WorkspaceContext') || specifier.endsWith('/contexts/WorkspaceContext.jsx')) {
      return { shortCircuit: true, url: 'tallyshelf-mock://WorkspaceContext' };
    }
    if (specifier.endsWith('/services/workspaceService')) {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'tallyshelf-mock://supabase') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          export const supabase = globalThis.__TALLYSHELF_MOCK_SUPABASE__;
          export default supabase;
        `,
      };
    }
    if (url === 'tallyshelf-mock://react-router-dom') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          export const Navigate = () => null;
          export const useLocation = () => ({ pathname: '/app' });
        `,
      };
    }
    if (url === 'tallyshelf-mock://lucide-react') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          const Icon = () => null;
          export { Icon as AlertTriangle, Icon as Loader2, Icon as LogOut, Icon as RefreshCw, Icon as ShieldAlert };
        `,
      };
    }
    if (url === 'tallyshelf-mock://react/jsx-runtime') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          export const jsx = () => null;
          export const jsxs = () => null;
          export const Fragment = () => null;
        `,
      };
    }
    if (url === 'tallyshelf-mock://AuthContext') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `export const useAuth = () => ({});`,
      };
    }
    if (url === 'tallyshelf-mock://WorkspaceContext') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `export const useWorkspace = () => ({});`,
      };
    }
    if (url.endsWith('/ProtectedRoute.jsx')) {
      return {
        shortCircuit: true,
        format: 'module',
        source: protectedRouteTransformed.code,
      };
    }
    return nextLoad(url, context);
  },
});

const {
  ACTIVE_WORKSPACE_STORAGE_KEY,
  checkWorkspaceRole,
  cleanBusinessPayload,
  cleanBusinessSettingsPayload,
  createBusinessWorkspace,
  extractCreatedBusinessId,
  fetchUserWorkspaces,
  listBusinessMembers,
  manageBusinessMembership,
  mapWorkspaceError,
  normalizeWorkspaceRow,
  resolveActiveWorkspace,
  setDefaultBusiness,
  slugifyBusinessName,
  updateBusiness,
  updateBusinessSettings,
} = await import('../src/services/workspaceService.js');

test('slugifyBusinessName generates valid lowercase hyphenated slugs', () => {
  assert.equal(slugifyBusinessName('Acme Industrial Supplies!'), 'acme-industrial-supplies');
  assert.equal(slugifyBusinessName('  ---Shivaay & Co.---  '), 'shivaay-co');
  assert.equal(slugifyBusinessName(''), 'workspace');
});

test('extractCreatedBusinessId handles string, object, and array RPC shapes', () => {
  assert.equal(extractCreatedBusinessId('biz-123'), 'biz-123');
  assert.equal(extractCreatedBusinessId({ business_id: 'biz-456' }), 'biz-456');
  assert.equal(extractCreatedBusinessId({ id: 'biz-789' }), 'biz-789');
  assert.equal(extractCreatedBusinessId([{ business_id: 'biz-arr' }]), 'biz-arr');
  assert.equal(extractCreatedBusinessId(null), null);
});

test('normalizeWorkspaceRow normalizes PostgREST business & business_settings joins', () => {
  const row = {
    id: 'mem-1',
    business_id: 'biz-1',
    user_id: 'user-1',
    role: 'owner',
    status: 'active',
    businesses: {
      id: 'biz-1',
      name: 'Alpha Trade',
      slug: 'alpha-trade',
      business_settings: [
        {
          id: 'set-1',
          business_id: 'biz-1',
          currency_code: 'INR',
          invoice_prefix: 'ALP',
        },
      ],
    },
  };

  const normalized = normalizeWorkspaceRow(row);
  assert.equal(normalized.businessId, 'biz-1');
  assert.equal(normalized.role, 'owner');
  assert.equal(normalized.business.name, 'Alpha Trade');
  assert.equal('business_settings' in normalized.business, false);
  assert.equal(normalized.settings.invoice_prefix, 'ALP');
});

test('resolveActiveWorkspace respects preference priority and falls back safely', () => {
  const workspaces = [
    { businessId: 'biz-1', role: 'owner' },
    { businessId: 'biz-2', role: 'staff' },
  ];

  assert.equal(
    resolveActiveWorkspace(workspaces, ['biz-2', 'biz-1']).businessId,
    'biz-2'
  );
  assert.equal(
    resolveActiveWorkspace(workspaces, ['unknown-id', 'biz-2']).businessId,
    'biz-2'
  );
  assert.equal(
    resolveActiveWorkspace(workspaces, ['unknown-1', 'unknown-2']).businessId,
    'biz-1'
  );
  assert.equal(resolveActiveWorkspace([], ['biz-1']), null);
  assert.equal(ACTIVE_WORKSPACE_STORAGE_KEY, 'tallyshelf_active_business_id');
});

test('checkWorkspaceRole validates single and array roles case-insensitively', () => {
  assert.equal(checkWorkspaceRole('owner', 'owner'), true);
  assert.equal(checkWorkspaceRole('Admin', ['owner', 'admin']), true);
  assert.equal(checkWorkspaceRole('staff', ['owner', 'admin']), false);
  assert.equal(checkWorkspaceRole(null, ['owner']), false);
});

test('cleanBusinessPayload and cleanBusinessSettingsPayload strip immutable keys', () => {
  const biz = cleanBusinessPayload({
    id: 'bad-id',
    slug: 'bad-slug',
    is_active: false,
    name: '  Beta Corp  ',
    tax_id: ' 27ABCDE1234F1Z5 ',
  });
  assert.deepEqual(biz, {
    name: 'Beta Corp',
    tax_id: '27ABCDE1234F1Z5',
  });

  const settings = cleanBusinessSettingsPayload({
    business_id: 'bad-biz',
    sku_prefix: ' BETA- ',
    default_tax_rate: '18',
    tax_enabled: true,
  });
  assert.deepEqual(settings, {
    sku_prefix: 'BETA-',
    default_tax_rate: 18,
    tax_enabled: true,
  });
});

test('mapWorkspaceError returns clear user-friendly messages', () => {
  assert.match(
    mapWorkspaceError({ code: '23505', message: 'duplicate key value violates unique constraint businesses_slug_key' }),
    /slug already exists/i
  );
  assert.match(
    mapWorkspaceError({ message: 'Cannot remove last active owner of business' }),
    /at least one active owner/i
  );
  assert.match(
    mapWorkspaceError({ message: 'violates check constraint tax_confirmed_with_accountant' }),
    /accountant confirmation/i
  );
  assert.match(
    mapWorkspaceError({ code: '42501', message: 'permission denied' }),
    /do not have permission/i
  );
});

test('workspaceService RPC wrappers send expected parameters and filter by userId', async () => {
  mockCalls.length = 0;
  mockQueryResult = {
    data: [
      {
        id: 'mem-9',
        business_id: 'biz-9',
        user_id: 'usr-9',
        role: 'admin',
        status: 'active',
        businesses: {
          id: 'biz-9',
          name: 'Nine Logistics',
          business_settings: { currency_code: 'USD' },
        },
      },
    ],
    error: null,
  };

  const list = await fetchUserWorkspaces('usr-9');
  assert.equal(list.length, 1);
  assert.equal(list[0].businessId, 'biz-9');
  const queryCall = mockCalls.find((c) => c.type === 'query');
  assert.ok(
    queryCall.filters.some((f) => f.column === 'user_id' && f.value === 'usr-9')
  );

  mockCalls.length = 0;
  mockRpcResult = { data: { business_id: 'biz-new' }, error: null };
  await createBusinessWorkspace({ name: 'Delta Foods' });
  assert.equal(mockCalls[0].fnName, 'create_business_workspace');
  assert.equal(mockCalls[0].args.p_slug, 'delta-foods');
  assert.equal(mockCalls[0].args.p_legal_name, 'Delta Foods');

  mockCalls.length = 0;
  await setDefaultBusiness('biz-new');
  assert.deepEqual(mockCalls[0], {
    type: 'rpc',
    fnName: 'set_default_business',
    args: { p_business_id: 'biz-new' },
  });

  mockCalls.length = 0;
  await updateBusiness('biz-new', { name: 'Delta Foods Pvt Ltd', id: 'ignored' });
  assert.deepEqual(mockCalls[0], {
    type: 'rpc',
    fnName: 'update_business',
    args: {
      p_business_id: 'biz-new',
      p_payload: { name: 'Delta Foods Pvt Ltd' },
    },
  });

  mockCalls.length = 0;
  await updateBusinessSettings('biz-new', { invoice_prefix: 'DLT', business_id: 'ignored' });
  assert.deepEqual(mockCalls[0], {
    type: 'rpc',
    fnName: 'update_business_settings',
    args: {
      p_business_id: 'biz-new',
      p_payload: { invoice_prefix: 'DLT' },
    },
  });

  mockCalls.length = 0;
  mockRpcResult = { data: [{ user_id: 'u1', role: 'owner' }], error: null };
  const members = await listBusinessMembers('biz-new');
  assert.equal(members.length, 1);
  assert.deepEqual(mockCalls[0], {
    type: 'rpc',
    fnName: 'list_business_members',
    args: { p_business_id: 'biz-new' },
  });

  mockCalls.length = 0;
  await manageBusinessMembership({
    businessId: 'biz-new',
    action: 'invite',
    email: 'Staff@Example.com',
    role: 'staff',
  });
  assert.deepEqual(mockCalls[0], {
    type: 'rpc',
    fnName: 'manage_business_membership',
    args: {
      p_business_id: 'biz-new',
      p_action: 'add_by_email',
      p_target_email: 'staff@example.com',
      p_role: 'staff',
    },
  });
});

const { evaluateRouteAccess } = await import('../src/components/auth/ProtectedRoute.jsx');

test('evaluateRouteAccess enforces auth, onboarding, workspace error, and RBAC gates', () => {
  assert.deepEqual(
    evaluateRouteAccess({
      authLoading: true,
      workspaceLoading: false,
      isAuthenticated: false,
      workspaceCount: 0,
    }),
    { status: 'loading' }
  );

  assert.deepEqual(
    evaluateRouteAccess({
      authLoading: false,
      workspaceLoading: false,
      isAuthenticated: false,
      workspaceCount: 0,
    }),
    { status: 'redirect_login' }
  );

  assert.deepEqual(
    evaluateRouteAccess({
      authLoading: false,
      workspaceLoading: false,
      isAuthenticated: true,
      workspaceCount: 0,
      workspaceError: 'Network error',
      requireWorkspace: true,
    }),
    { status: 'workspace_error' }
  );

  assert.deepEqual(
    evaluateRouteAccess({
      authLoading: false,
      workspaceLoading: false,
      isAuthenticated: true,
      workspaceCount: 0,
      requireWorkspace: true,
    }),
    { status: 'redirect_onboarding' }
  );

  assert.deepEqual(
    evaluateRouteAccess({
      authLoading: false,
      workspaceLoading: true,
      isAuthenticated: true,
      workspaceCount: 0,
      requireWorkspace: false,
    }),
    { status: 'allow' }
  );

  assert.deepEqual(
    evaluateRouteAccess({
      authLoading: false,
      workspaceLoading: false,
      isAuthenticated: true,
      workspaceCount: 1,
      requireWorkspace: true,
      allowedRoles: ['owner', 'admin'],
      activeRole: 'staff',
    }),
    { status: 'forbidden' }
  );

  assert.deepEqual(
    evaluateRouteAccess({
      authLoading: false,
      workspaceLoading: false,
      isAuthenticated: true,
      workspaceCount: 1,
      requireWorkspace: true,
      allowedRoles: ['owner', 'admin'],
      activeRole: 'owner',
    }),
    { status: 'allow' }
  );
});

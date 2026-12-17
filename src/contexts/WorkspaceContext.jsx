import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
  ACTIVE_WORKSPACE_STORAGE_KEY,
  checkWorkspaceRole,
  createBusinessWorkspace,
  extractCreatedBusinessId,
  fetchUserWorkspaces,
  resolveActiveWorkspace,
  setDefaultBusiness,
} from '../services/workspaceService';

const WorkspaceContext = createContext(null);

function readStoredWorkspaceId() {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredWorkspaceId(businessId) {
  try {
    if (typeof window === 'undefined') return;
    if (businessId) {
      window.localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, businessId);
    } else {
      window.localStorage.removeItem(ACTIVE_WORKSPACE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function WorkspaceProvider({ children }) {
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const [workspaces, setWorkspaces] = useState([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState(() => readStoredWorkspaceId());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const selectedIdRef = useRef(selectedBusinessId);
  const defaultBusinessIdRef = useRef(profile?.default_business_id ?? null);

  useEffect(() => {
    selectedIdRef.current = selectedBusinessId;
  }, [selectedBusinessId]);

  useEffect(() => {
    defaultBusinessIdRef.current = profile?.default_business_id ?? null;
  }, [profile?.default_business_id]);

  const refreshWorkspaces = useCallback(
    async (preferredBusinessId = null) => {
      if (!user?.id) {
        setWorkspaces([]);
        setSelectedBusinessId(null);
        setError(null);
        setLoading(false);
        return [];
      }

      setLoading(true);
      setError(null);

      try {
        const list = await fetchUserWorkspaces(user.id);
        setWorkspaces(list);

        const resolved = resolveActiveWorkspace(list, [
          preferredBusinessId,
          selectedIdRef.current,
          defaultBusinessIdRef.current,
          readStoredWorkspaceId(),
        ]);

        const nextId = resolved?.businessId ?? null;
        setSelectedBusinessId(nextId);
        if (nextId) {
          writeStoredWorkspaceId(nextId);
        }

        return list;
      } catch (err) {
        setError(err.message || 'Unable to load workspaces.');
        setWorkspaces([]);
        return [];
      } finally {
        setLoading(false);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    if (authLoading) {
      setLoading(true);
      return;
    }

    if (!user?.id) {
      setWorkspaces([]);
      setSelectedBusinessId(null);
      writeStoredWorkspaceId(null);
      setError(null);
      setLoading(false);
      return;
    }

    refreshWorkspaces();
  }, [authLoading, user?.id, refreshWorkspaces]);

  // Respect late-arriving profile.default_business_id if no explicit choice has been made
  useEffect(() => {
    if (!profile?.default_business_id || workspaces.length === 0) return;
    if (selectedIdRef.current && workspaces.some((w) => w.businessId === selectedIdRef.current)) {
      return;
    }
    const preferred = resolveActiveWorkspace(workspaces, [
      profile.default_business_id,
      readStoredWorkspaceId(),
    ]);
    if (preferred && preferred.businessId !== selectedIdRef.current) {
      setSelectedBusinessId(preferred.businessId);
      writeStoredWorkspaceId(preferred.businessId);
    }
  }, [profile?.default_business_id, workspaces]);

  const selectWorkspace = useCallback(
    async (businessId) => {
      if (!businessId) return null;

      setSelectedBusinessId(businessId);
      writeStoredWorkspaceId(businessId);
      setError(null);

      try {
        await setDefaultBusiness(businessId);
        if (refreshProfile) {
          await refreshProfile();
        }
      } catch (err) {
        // Keep local selection active while surfacing any persistence issue cleanly
        console.warn('Could not persist default business to user profile:', err);
      }

      return businessId;
    },
    [refreshProfile]
  );

  const createWorkspace = useCallback(
    async (payload) => {
      setError(null);
      const rpcResult = await createBusinessWorkspace(payload);
      const createdId = extractCreatedBusinessId(rpcResult);

      await refreshWorkspaces(createdId);

      if (createdId) {
        await selectWorkspace(createdId);
      }

      return {
        businessId: createdId,
        data: rpcResult,
      };
    },
    [refreshWorkspaces, selectWorkspace]
  );

  const activeWorkspace = useMemo(
    () =>
      resolveActiveWorkspace(workspaces, [
        selectedBusinessId,
        profile?.default_business_id,
        readStoredWorkspaceId(),
      ]),
    [workspaces, selectedBusinessId, profile?.default_business_id]
  );

  const activeBusiness = activeWorkspace?.business ?? null;
  const activeBusinessId = activeBusiness?.id ?? null;
  const activeSettings = activeWorkspace?.settings ?? null;
  const activeRole = activeWorkspace?.role ?? null;

  const memberships = useMemo(
    () =>
      workspaces.map((ws) => ({
        ...ws.membership,
        business: ws.business,
        settings: ws.settings,
      })),
    [workspaces]
  );

  const hasRole = useCallback(
    (roles) => checkWorkspaceRole(activeRole, roles),
    [activeRole]
  );

  const value = useMemo(
    () => ({
      workspaces,
      activeWorkspace,
      activeBusiness,
      activeBusinessId,
      activeSettings,
      activeRole,
      memberships,
      loading,
      error,
      selectWorkspace,
      createWorkspace,
      refreshWorkspaces,
      hasRole,
    }),
    [
      workspaces,
      activeWorkspace,
      activeBusiness,
      activeBusinessId,
      activeSettings,
      activeRole,
      memberships,
      loading,
      error,
      selectWorkspace,
      createWorkspace,
      refreshWorkspaces,
      hasRole,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return ctx;
}

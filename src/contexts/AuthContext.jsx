import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { supabase } from '../lib/supabase';
import { getUserErrorMessage } from '../utils/formatters';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  const fetchProfileForUser = useCallback(async (targetUserId) => {
    if (!targetUserId) {
      if (mountedRef.current) setProfile(null);
      return null;
    }

    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', targetUserId)
      .maybeSingle();

    if (error) {
      console.error('Failed to fetch user profile:', error);
      return null;
    }

    if (mountedRef.current) {
      setProfile(data || null);
    }
    return data || null;
  }, []);

  const refreshProfile = useCallback(
    async (explicitUserId) => {
      const targetId = explicitUserId ?? user?.id ?? session?.user?.id;
      return fetchProfileForUser(targetId);
    },
    [fetchProfileForUser, session?.user?.id, user?.id]
  );

  useEffect(() => {
    mountedRef.current = true;
    let initialResolved = false;

    const initSession = async () => {
      try {
        const {
          data: { session: initialSession },
          error,
        } = await supabase.auth.getSession();

        if (error) {
          console.error('Error reading initial session:', error);
        }

        if (!mountedRef.current) return;

        setSession(initialSession ?? null);
        setUser(initialSession?.user ?? null);

        if (initialSession?.user?.id) {
          await fetchProfileForUser(initialSession.user.id);
        } else {
          setProfile(null);
        }
      } catch (err) {
        console.error('Unexpected auth initialization error:', err);
      } finally {
        initialResolved = true;
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mountedRef.current) return;

      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);

      if (!nextSession?.user?.id) {
        setProfile(null);
        if (initialResolved) setLoading(false);
        return;
      }

      // Defer DB query outside the auth callback lock.
      setTimeout(() => {
        if (!mountedRef.current) return;
        fetchProfileForUser(nextSession.user.id).finally(() => {
          if (mountedRef.current && initialResolved) {
            setLoading(false);
          }
        });
      }, 0);
    });

    return () => {
      mountedRef.current = false;
      subscription?.unsubscribe();
    };
  }, [fetchProfileForUser]);

  const signIn = useCallback(
    async ({ email, password }) => {
      const cleanEmail = String(email || '').trim();
      if (!cleanEmail || !password) {
        throw new Error('Email and password are required.');
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        throw new Error(getUserErrorMessage(error, 'Invalid email or password.'));
      }

      setSession(data.session ?? null);
      setUser(data.user ?? null);
      if (data.user?.id) {
        await fetchProfileForUser(data.user.id);
      }

      return data;
    },
    [fetchProfileForUser]
  );

  const signUp = useCallback(
    async ({ email, password, fullName }) => {
      const cleanEmail = String(email || '').trim();
      const cleanName = String(fullName || '').trim();

      if (!cleanName) {
        throw new Error('Full name is required.');
      }
      if (!cleanEmail || !password) {
        throw new Error('Email and password are required.');
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
          },
        },
      });

      if (error) {
        throw new Error(getUserErrorMessage(error, 'Could not create your account.'));
      }

      setSession(data.session ?? null);
      setUser(data.user ?? null);

      if (data.session?.user?.id) {
        await fetchProfileForUser(data.session.user.id);
      }

      return {
        ...data,
        needsEmailConfirmation: Boolean(data.user && !data.session),
      };
    },
    [fetchProfileForUser]
  );

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(getUserErrorMessage(error, 'Failed to sign out.'));
    }
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  const updateProfile = useCallback(
    async ({ full_name, avatar_url }) => {
      const currentUserId = user?.id;
      if (!currentUserId) {
        throw new Error('You must be signed in to update your profile.');
      }

      const updates = {};
      if (full_name !== undefined) {
        const trimmedName = String(full_name).trim();
        if (!trimmedName) {
          throw new Error('Full name cannot be empty.');
        }
        updates.full_name = trimmedName;
      }
      if (avatar_url !== undefined) {
        updates.avatar_url = avatar_url ? String(avatar_url).trim() : null;
      }

      const { data, error } = await supabase
        .from('user_profiles')
        .update(updates)
        .eq('id', currentUserId)
        .select('*')
        .single();

      if (error) {
        throw new Error(getUserErrorMessage(error, 'Failed to update profile.'));
      }

      if (mountedRef.current) {
        setProfile(data);
      }
      return data;
    },
    [user?.id]
  );

  const value = useMemo(
    () => ({
      user,
      session,
      profile,
      loading,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      updateProfile,
    }),
    [user, session, profile, loading, signIn, signUp, signOut, refreshProfile, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

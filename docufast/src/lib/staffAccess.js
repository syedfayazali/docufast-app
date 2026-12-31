import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';

// What the signed-in person may do in the admin: { role, name, perms: {section: level}, limits }.
// Admins (profiles.role = 'admin') are Owners. Staff get theirs from public.my_staff_access()
// (migration 033). The database enforces the same rules with Row Level Security; this only decides
// what the screens show.
const LEVEL = { none: 0, see: 1, act: 2, manage: 3 };
const OWNER = { role: 'owner', name: 'Owner', perms: { '*': 'manage' }, limits: {} };

let cache = { uid: null, access: undefined, at: 0 };
const listeners = new Set();

export function canDo(access, section, level = 'see') {
  if (!access) return false;
  const p = access.perms || {};
  const have = p[section] ?? p['*'] ?? 'none';
  return (LEVEL[have] ?? 0) >= (LEVEL[level] ?? 1);
}

async function load(uid) {
  try {
    const { data, error } = await supabase.rpc('my_staff_access');
    if (error) throw error;
    return data || null;
  } catch {
    return null;  // migration not applied yet, or offline: only admins get in
  }
}

export function useStaffAccess() {
  const { user } = useAuth();
  const uid = user?.id || null;
  const isOwner = user?.role === 'admin';
  const [access, setAccess] = useState(() => (isOwner ? OWNER : cache.uid === uid ? cache.access : undefined));

  useEffect(() => {
    if (!uid) { setAccess(null); return; }
    if (isOwner) { setAccess(OWNER); return; }
    if (cache.uid === uid && cache.access !== undefined && Date.now() - cache.at < 5 * 60_000) { setAccess(cache.access); return; }
    let live = true;
    load(uid).then((a) => {
      cache = { uid, access: a, at: Date.now() };
      listeners.forEach((fn) => fn(a));
      if (live) setAccess(a);
    });
    return () => { live = false; };
  }, [uid, isOwner]);

  useEffect(() => { const fn = (a) => setAccess(a); listeners.add(fn); return () => listeners.delete(fn); }, []);

  return {
    loading: access === undefined,
    access: access || null,
    isOwner: access?.role === 'owner',
    isStaff: !!access,
    can: (section, level = 'see') => canDo(access, section, level),
  };
}

export function forgetStaffAccess() { cache = { uid: null, access: undefined, at: 0 }; }

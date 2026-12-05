import { useEffect, useMemo, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import { useSyncManager } from '../sync/SyncProvider';

// The account-scoped manager outlives individual screens, so pending saves survive navigation.
export function useStoredState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const manager = useSyncManager();
  const document = useMemo(() => manager.get(key, initial), [manager, key]);
  const snapshot = useSyncExternalStore(document.subscribe, document.getSnapshot);
  useEffect(() => { void document.refresh(); }, [document]);
  const update = useMemo<Dispatch<SetStateAction<T>>>(() => next => document.update(next), [document]);
  return [snapshot.value as T, update];
}

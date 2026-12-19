import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { updateCurrentUser } from '../api';
import { useAuth } from './AuthContext';

const GUEST_SAVED_KEY = 'pano_guest_saved_events_v1';

interface SavedContextValue {
  savedEventIds: string[];
  isEventSaved: (eventId: string) => boolean;
  toggleSavedEvent: (eventId: string) => Promise<boolean>;
  savedCount: number;
}

const SavedContext = createContext<SavedContextValue | null>(null);

function readGuestSavedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeGuestSavedIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_SAVED_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

export const SavedProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, setCurrentUser } = useAuth();
  const [guestIds, setGuestIds] = useState<string[]>(() => readGuestSavedIds());
  const [optimisticUserIds, setOptimisticUserIds] = useState<string[] | null>(null);

  // When a user signs in, sync any guest-saved events into their account seamlessly
  useEffect(() => {
    if (!currentUser) {
      setOptimisticUserIds(null);
      return;
    }

    const existing = currentUser.savedEventIds ?? [];
    setOptimisticUserIds(existing);

    const localGuest = readGuestSavedIds();
    if (localGuest.length > 0) {
      const merged = Array.from(new Set([...existing, ...localGuest]));
      writeGuestSavedIds([]);
      setGuestIds([]);
      if (merged.length !== existing.length) {
        setOptimisticUserIds(merged);
        updateCurrentUser({ savedEventIds: merged })
          .then((updated) => setCurrentUser(updated))
          .catch(() => {});
      }
    }
  }, [currentUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedEventIds = useMemo(() => {
    if (currentUser) {
      return optimisticUserIds ?? currentUser.savedEventIds ?? [];
    }
    return guestIds;
  }, [currentUser, optimisticUserIds, guestIds]);

  const savedSet = useMemo(() => new Set(savedEventIds), [savedEventIds]);

  const isEventSaved = useCallback((eventId: string) => savedSet.has(eventId), [savedSet]);

  const toggleSavedEvent = useCallback(
    async (eventId: string): Promise<boolean> => {
      const currentlySaved = savedSet.has(eventId);
      const nextIds = currentlySaved
        ? savedEventIds.filter((id) => id !== eventId)
        : [eventId, ...savedEventIds];

      if (!currentUser) {
        setGuestIds(nextIds);
        writeGuestSavedIds(nextIds);
        return !currentlySaved;
      }

      setOptimisticUserIds(nextIds);
      try {
        const updated = await updateCurrentUser({ savedEventIds: nextIds });
        setCurrentUser(updated);
        setOptimisticUserIds(updated.savedEventIds);
      } catch {
        // Revert on error
        setOptimisticUserIds(currentUser.savedEventIds ?? []);
      }
      return !currentlySaved;
    },
    [currentUser, savedEventIds, savedSet, setCurrentUser],
  );

  return (
    <SavedContext.Provider
      value={{
        savedEventIds,
        isEventSaved,
        toggleSavedEvent,
        savedCount: savedEventIds.length,
      }}
    >
      {children}
    </SavedContext.Provider>
  );
};

export function useSaved(): SavedContextValue {
  const ctx = useContext(SavedContext);
  if (!ctx) throw new Error('useSaved must be used inside SavedProvider');
  return ctx;
}

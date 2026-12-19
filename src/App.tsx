import React, { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Skeleton } from './components/ui/Skeleton';
import { AppearanceSettingsPage } from './pages/AppearanceSettingsPage';
import { AuthPage } from './pages/AuthPage';
import { BlockedUsersSettingsPage } from './pages/BlockedUsersSettingsPage';
import { CreateEventPage } from './pages/CreateEventPage';
import { EditEventPage } from './pages/EditEventPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { ExplorePage } from './pages/ExplorePage';
import { OfflineSettingsPage } from './pages/OfflineSettingsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SavedPage } from './pages/SavedPage';
import { SettingsPage } from './pages/SettingsPage';
import { UserProfilePage } from './pages/UserProfilePage';
import { AppearanceProvider } from './state/AppearanceContext';
import { AuthProvider } from './state/AuthContext';
import { ExploreProvider } from './state/ExploreContext';
import { SavedProvider } from './state/SavedContext';

const AdminPage = lazy(() => import('./pages/AdminPage'));

const AdminFallback: React.FC = () => (
  <div className="flex h-dvh w-full flex-col bg-[var(--color-bg-canvas)] p-6">
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppearanceProvider>
        <AuthProvider>
          <SavedProvider>
            <ExploreProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<ExplorePage />} />
                  <Route path="/saved" element={<SavedPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/events/new" element={<CreateEventPage />} />
                  <Route path="/events/:eventId" element={<EventDetailPage />} />
                  <Route path="/events/:eventId/edit" element={<EditEventPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/users/:userId" element={<UserProfilePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/settings/appearance" element={<AppearanceSettingsPage />} />
                  <Route path="/settings/offline" element={<OfflineSettingsPage />} />
                  <Route path="/settings/blocked" element={<BlockedUsersSettingsPage />} />
                  <Route
                    path="/admin"
                    element={
                      <Suspense fallback={<AdminFallback />}>
                        <AdminPage />
                      </Suspense>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </ExploreProvider>
          </SavedProvider>
        </AuthProvider>
      </AppearanceProvider>
    </QueryClientProvider>
  );
}

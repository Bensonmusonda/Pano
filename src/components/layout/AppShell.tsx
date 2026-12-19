import React from 'react';
import { NavLink } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { PANO_ICONS } from '../../lib/icons';
import { OfflineBanner } from '../ui/OfflineBanner';
import { SquircleBackdrop } from '../ui/SquircleBackdrop';

interface AppShellProps {
  children: React.ReactNode;
  hideMobileNav?: boolean;
}

const MOBILE_TABS = [
  {
    to: '/',
    label: 'Explore',
    iconOutline: PANO_ICONS.exploreOutline,
    iconSolid: PANO_ICONS.exploreSolid,
    end: true,
  },
  {
    to: '/saved',
    label: 'Saved',
    iconOutline: PANO_ICONS.bookmarkOutline,
    iconSolid: PANO_ICONS.bookmarkSolid,
    end: false,
  },
  {
    to: '/events/new',
    label: 'Create',
    iconOutline: PANO_ICONS.createOutline,
    iconSolid: PANO_ICONS.createSolid,
    end: false,
  },
  {
    to: '/profile',
    label: 'Profile',
    iconOutline: PANO_ICONS.profileOutline,
    iconSolid: PANO_ICONS.profileSolid,
    end: false,
  },
];

export const AppShell: React.FC<AppShellProps> = ({ children, hideMobileNav = false }) => {
  return (
    <div className="pano-shell">
      <OfflineBanner />
      {children}

      {!hideMobileNav && (
        <nav
          aria-label="Primary mobile navigation"
          className="pano-mobile-nav fixed bottom-0 left-0 right-0 z-[var(--z-nav)] h-[var(--nav-bottom-height)] grid-cols-4 items-center border-t border-[var(--color-border-divider)] bg-[var(--color-bg-surface)] px-2"
        >
          {MOBILE_TABS.map(({ to, label, iconOutline, iconSolid, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `group flex h-full items-center justify-center no-underline transition-colors ${
                  isActive
                    ? 'text-[var(--color-primary-text)]'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                }`
              }
            >
              {({ isActive }) => (
                <span className="relative flex h-[54px] w-[66px] flex-col items-center justify-center gap-0.5">
                  <SquircleBackdrop active={isActive} />
                  <Icon
                    icon={isActive ? iconSolid : iconOutline}
                    width={22}
                    height={22}
                    aria-hidden="true"
                    className="relative z-10 shrink-0"
                  />
                  <span
                    className={`relative z-10 text-[11px] leading-none tracking-[-0.01em] whitespace-nowrap ${
                      isActive ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {label}
                  </span>
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
};

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface BoundingBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

export type DatePreset = 'upcoming' | 'today' | 'this_weekend' | 'custom';
export type ThemePreference = 'system' | 'light' | 'dark';
export type EventStatus = 'published' | 'cancelled' | 'removed';
export type EventSource = 'user' | 'admin_seeded';
export type PosterTone = 'eucalyptus' | 'chalk' | 'sand' | 'slate' | 'clay';
export type UserRole = 'member' | 'admin';

export interface Tag {
  id: string;
  nicheSlug: string;
  name: string;
  slug: string;
  isActive: boolean;
}

export interface NicheDefaultFilters {
  datePreset: DatePreset;
  radiusKm: number;
  defaultTagSlugs: string[];
}

export interface NicheConfig {
  id: string;
  slug: string;
  name: string;
  cityName: string;
  defaultTimezone: string;
  heroCopy: string;
  emptyStateCopy: string;
  defaultCenter: Coordinates;
  defaultZoom: number;
  defaultFilterConfig: NicheDefaultFilters;
  wishesEnabled: boolean;
  isDefault: boolean;
  isEnabled: boolean;
}

export interface AppConfig {
  activeNiche: NicheConfig;
  enabledNiches: NicheConfig[];
  allNiches: NicheConfig[];
  tags: Tag[];
}

export interface Area {
  id: string;
  name: string;
  slug: string;
  subtitle: string;
  center: Coordinates;
  defaultZoom: number;
}

export interface Venue {
  id: string;
  name: string;
  areaName: string;
  landmarkHint: string;
  location: Coordinates;
}

export interface UserSummary {
  id: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  bio: string;
  role: UserRole;
  isSuspended?: boolean;
}

export interface UserProfile extends UserSummary {
  email: string;
  themePreference: ThemePreference;
  savedEventIds: string[];
  hasPassword?: boolean;
  createdAt: string;
}

export interface EventSummary {
  id: string;
  nicheSlug: string;
  title: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  location: Coordinates;
  venueId: string | null;
  venueName: string;
  areaName: string;
  landmarkHint: string;
  flyerUrl: string | null;
  thumbUrl?: string | null;
  posterTone: PosterTone;
  tags: Tag[];
  status: EventStatus;
  cancelReason: string | null;
  source: EventSource;
  organizer: UserSummary;
  distanceKm?: number;
}

export interface EventDetail extends EventSummary {
  description: string;
  canEdit?: boolean;
  seededSourceNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListEventsParams {
  bbox?: BoundingBox;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  niche?: string;
  tagSlugs?: string[];
  datePreset?: DatePreset;
  startsAfter?: string;
  endsBefore?: string;
  q?: string;
  includePast?: boolean;
  organizerId?: string;
  cursor?: string;
  limit?: number;
}

export interface PaginatedEvents {
  items: EventSummary[];
  totalCount: number;
  nextCursor: string | null;
}

export interface CreateEventPayload {
  nicheSlug?: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  location: Coordinates;
  venueId?: string | null;
  venueName: string;
  areaName?: string;
  landmarkHint: string;
  tagSlugs: string[];
  flyerUrl?: string | null;
  thumbUrl?: string | null;
  posterTone?: PosterTone;
  seededSourceNote?: string | null;
  fulfilledWishId?: string | null;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;

export interface SearchVenuesParams {
  q?: string;
  lat?: number;
  lng?: number;
  limit?: number;
}

export interface MediaUploadResult {
  url: string;
  thumbUrl?: string | null;
  sizeBytes: number;
  width: number;
  height: number;
  mimeType: string;
}

export type ReportTargetType = 'event' | 'user';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type ReportResolutionAction = 'dismiss' | 'remove' | 'restore' | 'suspend';

export interface SafetyReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string | null;
  reporterId: string;
  reporterName: string;
  status: ReportStatus;
  resolutionAction: ReportResolutionAction | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AuthResponse {
  user: UserProfile;
  isNewUser?: boolean;
  sessionToken?: string | null;
}

export type WishStatus = 'open' | 'fulfilled';

export interface EventWish {
  id: string;
  nicheSlug: string;
  title: string;
  details: string;
  areaSlug: string;
  areaName: string;
  preferredTiming: string;
  tags: Tag[];
  author: UserSummary;
  supporterIds: string[];
  supportCount: number;
  isBackedByMe?: boolean;
  isPostedByMe?: boolean;
  canDelete?: boolean;
  status: WishStatus;
  fulfilledEventId: string | null;
  fulfilledEventTitle: string | null;
  createdAt: string;
}

export interface CreateWishPayload {
  nicheSlug?: string;
  title: string;
  details?: string;
  areaSlug: string;
  areaName: string;
  preferredTiming: string;
  tagSlugs: string[];
  guestName?: string;
}

export interface ListWishesParams {
  niche?: string;
  areaSlug?: string;
}


import { env } from '../../config/env';
import { compressImageFile } from '../../lib/imageCompress';
import { validatePasswordStrength } from '../../lib/password';
import { ApiError } from '../client';
import type {
  AppConfig,
  Area,
  AuthResponse,
  CreateEventPayload,
  CreateWishPayload,
  EventDetail,
  EventSummary,
  EventWish,
  ListEventsParams,
  ListWishesParams,
  MediaUploadResult,
  NicheConfig,
  PaginatedEvents,
  ReportResolutionAction,
  ReportStatus,
  ReportTargetType,
  SafetyReport,
  SearchVenuesParams,
  Tag,
  ThemePreference,
  UpdateEventPayload,
  UserProfile,
  UserSummary,
  Venue,
} from '../types';
import {
  filterMockEvents,
  haversineKm,
  loadMockDb,
  saveMockDb,
  simulateLatency,
  toEventSummary,
} from './mockStore';

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAuthenticatedUser(db = loadMockDb()): UserProfile {
  if (!db.sessionUserId) {
    throw new ApiError('Please sign in to continue.', 401, 'UNAUTHORIZED');
  }
  const user = db.users.find((u) => u.id === db.sessionUserId);
  if (!user) {
    throw new ApiError('Session expired. Please sign in again.', 401, 'UNAUTHORIZED');
  }
  return user;
}

function requireAdmin(db = loadMockDb()): UserProfile {
  const user = getAuthenticatedUser(db);
  if (user.role !== 'admin') {
    throw new ApiError('Admin permission is required for this action.', 403, 'FORBIDDEN');
  }
  return user;
}

function toUserSummary(u: UserProfile): UserSummary {
  return {
    id: u.id,
    displayName: u.displayName,
    initials: u.initials,
    avatarUrl: u.avatarUrl,
    bio: u.bio,
    role: u.role,
    isSuspended: u.isSuspended,
  };
}

function withEditPermission(event: EventDetail, viewer: UserProfile | null): EventDetail {
  return {
    ...event,
    canEdit: Boolean(viewer && (event.organizer.id === viewer.id || viewer.role === 'admin')),
  };
}

function withWishFlags(wish: EventWish, actorId: string, isAdmin: boolean): EventWish {
  const isBackedByMe = wish.supporterIds.includes(actorId);
  const isPostedByMe = wish.author.id === actorId;
  return {
    ...wish,
    isBackedByMe,
    isPostedByMe,
    canDelete: isPostedByMe || isAdmin,
  };
}

export const mockHandlers = {
  // Config, Tags, Areas
  async getAppConfig(nicheSlug?: string): Promise<AppConfig> {
    await simulateLatency();
    const db = loadMockDb();
    const enabledNiches = db.niches.filter((n) => n.isEnabled);
    const activeNiche =
      (nicheSlug ? db.niches.find((n) => n.slug === nicheSlug && n.isEnabled) : undefined) ||
      enabledNiches.find((n) => n.isDefault) ||
      enabledNiches.find((n) => n.slug === env.defaultNicheSlug) ||
      enabledNiches[0] ||
      db.niches[0];
    const tags = db.tags.filter((t) => t.nicheSlug === activeNiche.slug && t.isActive);
    return {
      activeNiche,
      enabledNiches,
      allNiches: db.niches,
      tags,
    };
  },

  async listTags(nicheSlug?: string, includeInactive = false): Promise<Tag[]> {
    await simulateLatency(140);
    const db = loadMockDb();
    const target = nicheSlug || env.defaultNicheSlug;
    return db.tags.filter(
      (t) => t.nicheSlug === target && (includeInactive || t.isActive),
    );
  },

  async searchAreas(query?: string): Promise<Area[]> {
    await simulateLatency(120);
    const db = loadMockDb();
    const q = query?.trim().toLowerCase() || '';
    if (!q) return db.areas;
    return db.areas.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.slug.includes(q),
    );
  },

  // Auth
  async requestEmailOtp(payload: { email: string }): Promise<{ sent: true; demoHint: string }> {
    await simulateLatency();
    if (!payload.email.includes('@')) {
      throw new ApiError('Enter a valid email address.', 400, 'INVALID_EMAIL');
    }
    return { sent: true, demoHint: 'Use code 123456 in prototype mode.' };
  },

  async verifyEmailOtp(payload: {
    email: string;
    code: string;
    displayName?: string;
  }): Promise<AuthResponse> {
    await simulateLatency();
    if (payload.code.trim() !== '123456') {
      throw new ApiError('Invalid verification code. Use 123456 in prototype mode.', 400, 'INVALID_OTP');
    }
    const db = loadMockDb();
    const email = payload.email.trim().toLowerCase();
    let user = db.users.find((u) => u.email.toLowerCase() === email);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const isDemoAdmin = email === 'admin@pano.zm';
      const displayName =
        payload.displayName?.trim() || (isDemoAdmin ? 'Pano Admin' : email.split('@')[0]);
      user = {
        id: `user-${Date.now()}`,
        email,
        displayName,
        initials: makeInitials(displayName),
        avatarUrl: null,
        bio: isDemoAdmin ? 'Lusaka events curator & community moderator.' : 'Lusaka community member',
        role: isDemoAdmin ? 'admin' : 'member',
        themePreference: 'system',
        savedEventIds: [],
        hasPassword: false,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
    } else if (email === 'admin@pano.zm' && user.role !== 'admin') {
      user.role = 'admin';
    }

    db.sessionUserId = user.id;
    saveMockDb(db);
    return { user, isNewUser };
  },

  async registerWithPassword(payload: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<AuthResponse> {
    await simulateLatency();
    const passwordError = validatePasswordStrength(payload.password, payload.email);
    if (passwordError) {
      throw new ApiError(passwordError, 400, 'WEAK_PASSWORD');
    }
    const db = loadMockDb();
    const email = payload.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new ApiError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }
    const user: UserProfile = {
      id: `user-${Date.now()}`,
      email,
      displayName: payload.displayName.trim(),
      initials: makeInitials(payload.displayName),
      avatarUrl: null,
      bio: '',
      role: 'member',
      themePreference: 'system',
      savedEventIds: [],
      hasPassword: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    db.sessionUserId = user.id;
    saveMockDb(db);
    return { user, isNewUser: true };
  },

  async loginWithPassword(payload: { email: string; password: string }): Promise<AuthResponse> {
    await simulateLatency();
    const db = loadMockDb();
    const email = payload.email.trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || payload.password.length < 4) {
      throw new ApiError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }
    db.sessionUserId = user.id;
    saveMockDb(db);
    return { user };
  },

  async resetPasswordWithOtp(payload: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<AuthResponse> {
    await simulateLatency();
    if (payload.code.trim() !== '123456') {
      throw new ApiError('Invalid verification code. Use 123456 in prototype mode.', 400, 'INVALID_OTP');
    }
    const passwordError = validatePasswordStrength(payload.newPassword, payload.email);
    if (passwordError) {
      throw new ApiError(passwordError, 400, 'WEAK_PASSWORD');
    }
    const db = loadMockDb();
    const email = payload.email.trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      throw new ApiError(
        'No active account found for this email. Create an account instead.',
        404,
        'ACCOUNT_NOT_FOUND',
      );
    }
    user.hasPassword = true;
    db.sessionUserId = user.id;
    saveMockDb(db);
    return { user };
  },

  async logout(): Promise<void> {
    await simulateLatency(120);
    const db = loadMockDb();
    db.sessionUserId = null;
    saveMockDb(db);
  },

  // Users
  async getCurrentUser(): Promise<UserProfile | null> {
    await simulateLatency(120);
    const db = loadMockDb();
    if (!db.sessionUserId) return null;
    return db.users.find((u) => u.id === db.sessionUserId) ?? null;
  },

  async updateCurrentUser(payload: {
    displayName?: string;
    bio?: string;
    avatarUrl?: string | null;
    themePreference?: ThemePreference;
    savedEventIds?: string[];
  }): Promise<UserProfile> {
    await simulateLatency();
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    if (payload.displayName !== undefined) {
      user.displayName = payload.displayName.trim();
      user.initials = makeInitials(user.displayName);
    }
    if (payload.bio !== undefined) user.bio = payload.bio;
    if (payload.avatarUrl !== undefined) user.avatarUrl = payload.avatarUrl;
    if (payload.themePreference !== undefined) user.themePreference = payload.themePreference;
    if (payload.savedEventIds !== undefined) user.savedEventIds = payload.savedEventIds;
    const summary = toUserSummary(user);
    db.events.forEach((evt) => {
      if (evt.organizer.id === user.id) {
        evt.organizer = summary;
      }
    });
    saveMockDb(db);
    return user;
  },

  async updatePassword(payload: {
    currentPassword?: string;
    newPassword: string;
  }): Promise<UserProfile> {
    await simulateLatency();
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    const passwordError = validatePasswordStrength(payload.newPassword, user.email);
    if (passwordError) {
      throw new ApiError(passwordError, 400, 'WEAK_PASSWORD');
    }
    if (user.hasPassword && !payload.currentPassword) {
      throw new ApiError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
    }
    user.hasPassword = true;
    saveMockDb(db);
    return user;
  },

  async deleteAccount(payload: { confirmText: string }): Promise<void> {
    await simulateLatency();
    if (payload.confirmText !== 'DELETE') {
      throw new ApiError('Type DELETE to confirm account removal.', 400, 'CONFIRM_REQUIRED');
    }
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    user.displayName = 'Former Member';
    user.initials = 'FM';
    user.email = `deleted-${user.id}@pano.local`;
    user.bio = '';
    user.avatarUrl = null;
    db.sessionUserId = null;
    saveMockDb(db);
  },

  async getUserProfile(userId: string): Promise<UserSummary> {
    await simulateLatency(150);
    const db = loadMockDb();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new ApiError('Organizer not found.', 404, 'NOT_FOUND');
    return toUserSummary(user);
  },

  // Media
  async uploadMedia(file: File, _purpose: 'flyer' | 'avatar'): Promise<MediaUploadResult> {
    await simulateLatency(180);
    const compressed = await compressImageFile(file);
    return { ...compressed, thumbUrl: compressed.url };
  },

  // Events
  async listEvents(params: ListEventsParams = {}): Promise<PaginatedEvents> {
    await simulateLatency();
    const db = loadMockDb();
    const filtered = filterMockEvents(db, params);
    const limit = params.limit ?? 50;
    const offset = params.cursor ? Number(params.cursor) || 0 : 0;
    const page = filtered.slice(offset, offset + limit);
    const nextCursor = offset + limit < filtered.length ? String(offset + limit) : null;
    return {
      items: page,
      totalCount: filtered.length,
      nextCursor,
    };
  },

  async getEventsByIds(eventIds: string[]): Promise<EventSummary[]> {
    await simulateLatency(120);
    if (eventIds.length === 0) return [];
    const db = loadMockDb();
    const idSet = new Set(eventIds);
    const items = db.events
      .filter(
        (e) =>
          idSet.has(e.id) &&
          e.status !== 'removed' &&
          !db.deletedEventIds.includes(e.id),
      )
      .map((e) => toEventSummary(e));
    items.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    return items;
  },

  async getEvent(eventId: string): Promise<EventDetail> {
    await simulateLatency(160);
    const db = loadMockDb();
    if (db.deletedEventIds.includes(eventId)) {
      throw new ApiError('This event has been removed.', 404, 'NOT_FOUND');
    }
    const event = db.events.find((e) => e.id === eventId && e.status !== 'removed');
    if (!event) throw new ApiError('Event not found.', 404, 'NOT_FOUND');
    const viewer = db.sessionUserId
      ? (db.users.find((u) => u.id === db.sessionUserId) ?? null)
      : null;
    return withEditPermission(event, viewer);
  },

  async createEvent(payload: CreateEventPayload): Promise<EventDetail> {
    await simulateLatency();
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    const nicheSlug = payload.nicheSlug || env.defaultNicheSlug;
    const resolvedTags = db.tags.filter((t) => payload.tagSlugs.includes(t.slug));
    const nowIso = new Date().toISOString();

    const created: EventDetail = {
      id: `evt-${Date.now()}`,
      nicheSlug,
      title: payload.title.trim(),
      description: payload.description.trim(),
      startsAt: payload.startsAt,
      endsAt: payload.endsAt,
      timezone: 'Africa/Lusaka',
      location: payload.location,
      venueId: payload.venueId ?? null,
      venueName: payload.venueName.trim(),
      areaName: payload.areaName?.trim() || 'Lusaka',
      landmarkHint: payload.landmarkHint.trim(),
      flyerUrl: payload.flyerUrl ?? null,
      thumbUrl: payload.thumbUrl ?? payload.flyerUrl ?? null,
      posterTone: payload.posterTone || 'eucalyptus',
      tags: resolvedTags,
      status: 'published',
      cancelReason: null,
      source: 'user',
      organizer: toUserSummary(user),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.events.unshift(created);
    if (payload.fulfilledWishId) {
      const wish = db.wishes.find((w) => w.id === payload.fulfilledWishId);
      if (wish && wish.status !== 'fulfilled') {
        wish.status = 'fulfilled';
        wish.fulfilledEventId = created.id;
        wish.fulfilledEventTitle = created.title;
      }
    }
    saveMockDb(db);
    return withEditPermission(created, user);
  },

  async updateEvent(eventId: string, payload: UpdateEventPayload): Promise<EventDetail> {
    await simulateLatency();
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new ApiError('Event not found.', 404, 'NOT_FOUND');
    if (event.organizer.id !== user.id && user.role !== 'admin') {
      throw new ApiError('Only the organizer can edit this event.', 403, 'FORBIDDEN');
    }

    if (payload.title !== undefined) event.title = payload.title.trim();
    if (payload.description !== undefined) event.description = payload.description.trim();
    if (payload.startsAt !== undefined) event.startsAt = payload.startsAt;
    if (payload.endsAt !== undefined) event.endsAt = payload.endsAt;
    if (payload.location !== undefined) event.location = payload.location;
    if (payload.venueId !== undefined) event.venueId = payload.venueId;
    if (payload.venueName !== undefined) event.venueName = payload.venueName.trim();
    if (payload.areaName !== undefined) event.areaName = payload.areaName.trim();
    if (payload.landmarkHint !== undefined) event.landmarkHint = payload.landmarkHint.trim();
    if (payload.flyerUrl !== undefined) event.flyerUrl = payload.flyerUrl;
    if (payload.thumbUrl !== undefined) {
      event.thumbUrl = payload.thumbUrl;
    } else if (payload.flyerUrl !== undefined) {
      event.thumbUrl = payload.flyerUrl;
    }
    if (payload.posterTone !== undefined) event.posterTone = payload.posterTone;
    if (payload.tagSlugs !== undefined) {
      event.tags = db.tags.filter((t) => payload.tagSlugs!.includes(t.slug));
    }
    event.updatedAt = new Date().toISOString();
    saveMockDb(db);
    return withEditPermission(event, user);
  },

  async cancelEvent(eventId: string, payload: { reason?: string } = {}): Promise<EventDetail> {
    await simulateLatency();
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new ApiError('Event not found.', 404, 'NOT_FOUND');
    if (event.organizer.id !== user.id && user.role !== 'admin') {
      throw new ApiError('Only the organizer can cancel this event.', 403, 'FORBIDDEN');
    }
    event.status = 'cancelled';
    event.cancelReason = payload.reason?.trim() || null;
    event.updatedAt = new Date().toISOString();
    saveMockDb(db);
    return withEditPermission(event, user);
  },

  async deleteEvent(eventId: string): Promise<void> {
    await simulateLatency();
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new ApiError('Event not found.', 404, 'NOT_FOUND');
    if (event.organizer.id !== user.id && user.role !== 'admin') {
      throw new ApiError('Only the organizer can delete this event.', 403, 'FORBIDDEN');
    }
    event.status = 'removed';
    if (!db.deletedEventIds.includes(eventId)) db.deletedEventIds.push(eventId);
    saveMockDb(db);
  },

  // Venues
  async searchVenues(params: SearchVenuesParams = {}): Promise<Venue[]> {
    await simulateLatency(130);
    const db = loadMockDb();
    const q = params.q?.trim().toLowerCase() || '';
    let list = db.venues.filter((v) => {
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.areaName.toLowerCase().includes(q) ||
        v.landmarkHint.toLowerCase().includes(q)
      );
    });
    if (params.lat !== undefined && params.lng !== undefined) {
      const origin = { lat: params.lat, lng: params.lng };
      list = [...list].sort(
        (a, b) => haversineKm(origin, a.location) - haversineKm(origin, b.location),
      );
    }
    return list.slice(0, params.limit ?? 10);
  },

  // Safety
  async submitReport(payload: {
    targetType: ReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  }): Promise<SafetyReport> {
    await simulateLatency();
    const db = loadMockDb();
    const reporter = db.users.find((u) => u.id === db.sessionUserId);
    const targetLabel =
      payload.targetType === 'event'
        ? db.events.find((e) => e.id === payload.targetId)?.title || payload.targetId
        : db.users.find((u) => u.id === payload.targetId)?.displayName || payload.targetId;

    const report: SafetyReport = {
      id: `rep-${Date.now()}`,
      targetType: payload.targetType,
      targetId: payload.targetId,
      targetLabel,
      reason: payload.reason,
      details: payload.details?.trim() || null,
      reporterId: reporter?.id || 'anonymous',
      reporterName: reporter?.displayName || 'Community member',
      status: 'open',
      resolutionAction: null,
      resolutionNote: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    db.reports.unshift(report);
    saveMockDb(db);
    return report;
  },

  async blockUser(userId: string): Promise<void> {
    await simulateLatency(150);
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    if (!db.blocks.some((b) => b.blockerId === user.id && b.blockedId === userId)) {
      db.blocks.push({ blockerId: user.id, blockedId: userId });
      saveMockDb(db);
    }
  },

  async unblockUser(userId: string): Promise<void> {
    await simulateLatency(150);
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    db.blocks = db.blocks.filter((b) => !(b.blockerId === user.id && b.blockedId === userId));
    saveMockDb(db);
  },

  async listBlockedUsers(): Promise<UserSummary[]> {
    await simulateLatency(150);
    const db = loadMockDb();
    const user = getAuthenticatedUser(db);
    const ids = new Set(db.blocks.filter((b) => b.blockerId === user.id).map((b) => b.blockedId));
    return db.users.filter((u) => ids.has(u.id)).map(toUserSummary);
  },

  // Admin
  async adminCreateNiche(payload: Omit<NicheConfig, 'id'>): Promise<NicheConfig> {
    await simulateLatency();
    const db = loadMockDb();
    requireAdmin(db);
    const niche: NicheConfig = { ...payload, id: `niche-${Date.now()}` };
    db.niches.push(niche);
    saveMockDb(db);
    return niche;
  },

  async adminUpdateNiche(
    nicheId: string,
    payload: Partial<Omit<NicheConfig, 'id'>>,
  ): Promise<NicheConfig> {
    await simulateLatency();
    const db = loadMockDb();
    requireAdmin(db);
    const niche = db.niches.find((n) => n.id === nicheId);
    if (!niche) throw new ApiError('Niche not found.', 404, 'NOT_FOUND');
    if (payload.isDefault) {
      db.niches.forEach((n) => {
        n.isDefault = false;
      });
      niche.isEnabled = true;
    }
    Object.assign(niche, payload);
    if (payload.isEnabled === false && niche.isDefault) {
      niche.isDefault = false;
      const fallback = db.niches.find((n) => n.id !== niche.id && n.isEnabled);
      if (fallback) fallback.isDefault = true;
    }
    saveMockDb(db);
    return niche;
  },

  async adminCreateTag(payload: { nicheSlug: string; name: string; slug: string }): Promise<Tag> {
    await simulateLatency();
    const db = loadMockDb();
    requireAdmin(db);
    const tag: Tag = {
      id: `tag-${Date.now()}`,
      nicheSlug: payload.nicheSlug,
      name: payload.name.trim(),
      slug: payload.slug.trim(),
      isActive: true,
    };
    db.tags.push(tag);
    saveMockDb(db);
    return tag;
  },

  async adminUpdateTag(
    tagId: string,
    payload: Partial<Pick<Tag, 'name' | 'slug' | 'isActive'>>,
  ): Promise<Tag> {
    await simulateLatency();
    const db = loadMockDb();
    requireAdmin(db);
    const tag = db.tags.find((t) => t.id === tagId);
    if (!tag) throw new ApiError('Tag not found.', 404, 'NOT_FOUND');
    Object.assign(tag, payload);
    saveMockDb(db);
    return tag;
  },

  async adminListReports(status?: ReportStatus): Promise<SafetyReport[]> {
    await simulateLatency();
    const db = loadMockDb();
    requireAdmin(db);
    return status ? db.reports.filter((r) => r.status === status) : db.reports;
  },

  async adminResolveReport(
    reportId: string,
    payload: { action: ReportResolutionAction; note?: string },
  ): Promise<SafetyReport> {
    await simulateLatency();
    const db = loadMockDb();
    requireAdmin(db);
    const report = db.reports.find((r) => r.id === reportId);
    if (!report) throw new ApiError('Report not found.', 404, 'NOT_FOUND');

    report.status = payload.action === 'dismiss' ? 'dismissed' : 'resolved';
    report.resolutionAction = payload.action;
    report.resolutionNote = payload.note?.trim() || null;
    report.resolvedAt = new Date().toISOString();

    if (report.targetType === 'event') {
      const event = db.events.find((e) => e.id === report.targetId);
      if (event) {
        if (payload.action === 'remove') event.status = 'removed';
        if (payload.action === 'restore') event.status = 'published';
      }
    } else if (report.targetType === 'user' && payload.action === 'suspend') {
      const user = db.users.find((u) => u.id === report.targetId);
      if (user) user.isSuspended = true;
    }

    saveMockDb(db);
    return report;
  },

  async adminSeedEvent(payload: CreateEventPayload): Promise<EventDetail> {
    await simulateLatency();
    const db = loadMockDb();
    const admin = requireAdmin(db);
    const nicheSlug = payload.nicheSlug || env.defaultNicheSlug;
    const resolvedTags = db.tags.filter((t) => payload.tagSlugs.includes(t.slug));
    const nowIso = new Date().toISOString();

    const seeded: EventDetail = {
      id: `evt-seed-${Date.now()}`,
      nicheSlug,
      title: payload.title.trim(),
      description: payload.description.trim(),
      startsAt: payload.startsAt,
      endsAt: payload.endsAt,
      timezone: 'Africa/Lusaka',
      location: payload.location,
      venueId: payload.venueId ?? null,
      venueName: payload.venueName.trim(),
      areaName: payload.areaName?.trim() || 'Lusaka',
      landmarkHint: payload.landmarkHint.trim(),
      flyerUrl: payload.flyerUrl ?? null,
      thumbUrl: payload.thumbUrl ?? payload.flyerUrl ?? null,
      posterTone: payload.posterTone || 'eucalyptus',
      tags: resolvedTags,
      status: 'published',
      cancelReason: null,
      source: 'admin_seeded',
      seededSourceNote: payload.seededSourceNote?.trim() || null,
      organizer: toUserSummary(admin),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.events.unshift(seeded);
    saveMockDb(db);
    return withEditPermission(seeded, admin);
  },

  // Wishes
  async listWishes(params: ListWishesParams = {}): Promise<EventWish[]> {
    await simulateLatency(140);
    const db = loadMockDb();
    const viewer = db.sessionUserId
      ? (db.users.find((u) => u.id === db.sessionUserId) ?? null)
      : null;
    const viewerId = viewer?.id ?? null;
    const actorId = viewerId ?? 'guest-local';
    const isAdmin = viewer?.role === 'admin';
    const blockedIds = new Set<string>();
    if (viewerId) {
      db.blocks.forEach((b) => {
        if (b.blockerId === viewerId) blockedIds.add(b.blockedId);
        if (b.blockedId === viewerId) blockedIds.add(b.blockerId);
      });
    }

    return db.wishes
      .filter((w) => {
        if (blockedIds.has(w.author.id)) return false;
        if (params.niche && w.nicheSlug !== params.niche) return false;
        if (params.areaSlug && w.areaSlug !== params.areaSlug) return false;
        return true;
      })
      .map((w) => withWishFlags(w, actorId, isAdmin));
  },

  async createWish(payload: CreateWishPayload): Promise<EventWish> {
    await simulateLatency(160);
    const db = loadMockDb();
    const title = payload.title.trim();
    if (title.length < 3 || title.length > 100) {
      throw new ApiError('Give your wish a title between 3 and 100 characters.', 400, 'INVALID_TITLE');
    }
    const user = db.sessionUserId
      ? (db.users.find((u) => u.id === db.sessionUserId) ?? null)
      : null;

    const guestDisplayName = payload.guestName?.trim() || 'Lusaka neighbor';
    const author: UserSummary = user
      ? toUserSummary(user)
      : {
          id: 'guest-local',
          displayName: guestDisplayName,
          initials: makeInitials(guestDisplayName),
          avatarUrl: null,
          bio: '',
          role: 'member',
        };

    const nicheSlug = payload.nicheSlug || env.defaultNicheSlug;
    const resolvedTags = db.tags.filter((t) => payload.tagSlugs.includes(t.slug));

    const wish: EventWish = {
      id: `wish-${Date.now()}`,
      nicheSlug,
      title,
      details: payload.details?.trim() || '',
      areaSlug: payload.areaSlug,
      areaName: payload.areaName.trim() || 'Lusaka',
      preferredTiming: payload.preferredTiming.trim() || 'Flexible',
      tags: resolvedTags,
      author,
      supporterIds: [author.id],
      supportCount: 1,
      status: 'open',
      fulfilledEventId: null,
      fulfilledEventTitle: null,
      createdAt: new Date().toISOString(),
    };

    db.wishes.unshift(wish);
    saveMockDb(db);
    return withWishFlags(wish, author.id, user?.role === 'admin');
  },

  async toggleWishSupport(wishId: string, guestActorId = 'guest-local'): Promise<EventWish> {
    await simulateLatency(120);
    const db = loadMockDb();
    const wish = db.wishes.find((w) => w.id === wishId);
    if (!wish) throw new ApiError('Wish not found.', 404, 'NOT_FOUND');

    const user = db.sessionUserId
      ? (db.users.find((u) => u.id === db.sessionUserId) ?? null)
      : null;
    const actorId = user?.id || guestActorId;
    const alreadySupported = wish.supporterIds.includes(actorId);
    if (alreadySupported) {
      wish.supporterIds = wish.supporterIds.filter((id) => id !== actorId);
      wish.supportCount = Math.max(0, wish.supportCount - 1);
    } else {
      wish.supporterIds = [...wish.supporterIds, actorId];
      wish.supportCount += 1;
    }

    saveMockDb(db);
    return withWishFlags(wish, actorId, user?.role === 'admin');
  },

  async deleteWish(wishId: string, guestActorId = 'guest-local'): Promise<void> {
    await simulateLatency(120);
    const db = loadMockDb();
    const wish = db.wishes.find((w) => w.id === wishId);
    if (!wish) throw new ApiError('Wish not found.', 404, 'NOT_FOUND');
    const user = db.sessionUserId
      ? (db.users.find((u) => u.id === db.sessionUserId) ?? null)
      : null;
    const actorId = user?.id || guestActorId;
    if (wish.author.id !== actorId && user?.role !== 'admin') {
      throw new ApiError('Only the person who posted this wish can remove it.', 403, 'FORBIDDEN');
    }
    db.wishes = db.wishes.filter((w) => w.id !== wishId);
    saveMockDb(db);
  },
};

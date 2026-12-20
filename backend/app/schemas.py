from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

_COMMON_WEAK_PASSWORD_SUBSTRINGS = (
    "password",
    "12345678",
    "qwerty123",
    "pano1234",
)


def validate_strong_password_value(value: str) -> str:
    if not re.search(r"[A-Z]", value):
        raise ValueError("Password must include at least one uppercase letter.")
    if not re.search(r"[a-z]", value):
        raise ValueError("Password must include at least one lowercase letter.")
    if not re.search(r"[0-9]", value):
        raise ValueError("Password must include at least one number.")
    lower = value.lower()
    if any(weak in lower for weak in _COMMON_WEAK_PASSWORD_SUBSTRINGS):
        raise ValueError("Choose a less predictable password.")
    return value


def validate_password_not_containing_email(password: str, email: str | None) -> None:
    if not email:
        return
    email_str = str(email).strip().lower()
    local_part = email_str.split("@", 1)[0]
    lower_pw = password.lower()
    if email_str in lower_pw or (len(local_part) >= 3 and local_part in lower_pw):
        raise ValueError("Password cannot contain your email address.")


DatePreset = Literal["upcoming", "today", "this_weekend", "custom"]
ThemePreference = Literal["system", "light", "dark"]
EventStatus = Literal["published", "cancelled", "removed"]
EventSource = Literal["user", "admin_seeded"]
PosterTone = Literal["eucalyptus", "chalk", "sand", "slate", "clay"]
UserRole = Literal["member", "admin"]
ReportTargetType = Literal["event", "user"]
ReportStatus = Literal["open", "resolved", "dismissed"]
ReportResolutionAction = Literal["dismiss", "remove", "restore", "suspend"]
WishStatus = Literal["open", "fulfilled"]


class Coordinates(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)


class TagDTO(BaseModel):
    id: str
    nicheSlug: str
    name: str
    slug: str
    isActive: bool


class NicheDefaultFiltersDTO(BaseModel):
    datePreset: DatePreset = "upcoming"
    radiusKm: float = 15.0
    defaultTagSlugs: list[str] = Field(default_factory=list)


class NicheConfigDTO(BaseModel):
    id: str
    slug: str
    name: str
    cityName: str
    defaultTimezone: str
    heroCopy: str
    emptyStateCopy: str
    defaultCenter: Coordinates
    defaultZoom: float
    defaultFilterConfig: NicheDefaultFiltersDTO
    wishesEnabled: bool
    isDefault: bool
    isEnabled: bool


class AppConfigDTO(BaseModel):
    activeNiche: NicheConfigDTO
    enabledNiches: list[NicheConfigDTO]
    allNiches: list[NicheConfigDTO]
    tags: list[TagDTO]


class AreaDTO(BaseModel):
    id: str
    name: str
    slug: str
    subtitle: str
    center: Coordinates
    defaultZoom: float


class VenueDTO(BaseModel):
    id: str
    name: str
    areaName: str
    landmarkHint: str
    location: Coordinates


class UserSummaryDTO(BaseModel):
    id: str
    displayName: str
    initials: str
    avatarUrl: str | None = None
    bio: str = ""
    role: UserRole = "member"
    isSuspended: bool | None = None


class UserProfileDTO(UserSummaryDTO):
    email: str
    themePreference: ThemePreference = "system"
    savedEventIds: list[str] = Field(default_factory=list)
    hasPassword: bool = False
    createdAt: str


class EventSummaryDTO(BaseModel):
    id: str
    nicheSlug: str
    title: str
    startsAt: str
    endsAt: str
    timezone: str
    location: Coordinates
    venueId: str | None = None
    venueName: str
    areaName: str
    landmarkHint: str
    flyerUrl: str | None = None
    thumbUrl: str | None = None
    posterTone: PosterTone = "eucalyptus"
    tags: list[TagDTO] = Field(default_factory=list)
    status: EventStatus
    cancelReason: str | None = None
    source: EventSource
    organizer: UserSummaryDTO
    distanceKm: float | None = None


class EventDetailDTO(EventSummaryDTO):
    description: str
    canEdit: bool = False
    seededSourceNote: str | None = None
    createdAt: str
    updatedAt: str


class PaginatedEventsDTO(BaseModel):
    items: list[EventSummaryDTO]
    totalCount: int
    nextCursor: str | None = None


class CreateEventPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    nicheSlug: str | None = None
    title: str = Field(..., min_length=3, max_length=100)
    description: str = Field(..., min_length=10, max_length=3000)
    startsAt: datetime
    endsAt: datetime
    location: Coordinates
    venueId: str | None = None
    venueName: str = Field(..., min_length=1, max_length=100)
    areaName: str | None = Field(default=None, max_length=100)
    landmarkHint: str = Field(..., min_length=3, max_length=240)
    tagSlugs: list[str] = Field(default_factory=list)
    flyerUrl: str | None = None
    thumbUrl: str | None = None
    posterTone: PosterTone | None = "eucalyptus"
    seededSourceNote: str | None = Field(default=None, max_length=200)
    fulfilledWishId: str | None = None


class UpdateEventPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    nicheSlug: str | None = None
    title: str | None = Field(default=None, min_length=3, max_length=100)
    description: str | None = Field(default=None, min_length=10, max_length=3000)
    startsAt: datetime | None = None
    endsAt: datetime | None = None
    location: Coordinates | None = None
    venueId: str | None = None
    venueName: str | None = Field(default=None, max_length=100)
    areaName: str | None = Field(default=None, max_length=100)
    landmarkHint: str | None = Field(default=None, min_length=3, max_length=240)
    tagSlugs: list[str] | None = None
    flyerUrl: str | None = None
    thumbUrl: str | None = None
    posterTone: PosterTone | None = None
    seededSourceNote: str | None = Field(default=None, max_length=200)


class CancelEventPayload(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


class MediaUploadResultDTO(BaseModel):
    url: str
    thumbUrl: str | None = None
    sizeBytes: int
    width: int
    height: int
    mimeType: str


class OtpRequestPayload(BaseModel):
    email: EmailStr


class OtpVerifyPayload(BaseModel):
    email: EmailStr
    code: str = Field(..., min_length=4, max_length=10)
    displayName: str | None = Field(default=None, max_length=60)


class RegisterPasswordPayload(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    displayName: str = Field(..., min_length=2, max_length=60)

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        return validate_strong_password_value(value)

    @model_validator(mode="after")
    def validate_password_not_matching_email(self) -> "RegisterPasswordPayload":
        validate_password_not_containing_email(self.password, str(self.email))
        return self


class ResetPasswordPayload(BaseModel):
    email: EmailStr
    code: str = Field(..., min_length=4, max_length=10)
    newPassword: str = Field(..., min_length=8, max_length=128)

    @field_validator("newPassword")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        return validate_strong_password_value(value)

    @model_validator(mode="after")
    def validate_password_not_matching_email(self) -> "ResetPasswordPayload":
        validate_password_not_containing_email(self.newPassword, str(self.email))
        return self


class UpdatePasswordPayload(BaseModel):
    currentPassword: str | None = Field(default=None, max_length=128)
    newPassword: str = Field(..., min_length=8, max_length=128)

    @field_validator("newPassword")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        return validate_strong_password_value(value)


class LoginPasswordPayload(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class AuthResponseDTO(BaseModel):
    user: UserProfileDTO
    isNewUser: bool | None = None
    sessionToken: str | None = None


class UpdateCurrentUserPayload(BaseModel):
    displayName: str | None = Field(default=None, min_length=2, max_length=60)
    bio: str | None = Field(default=None, max_length=280)
    avatarUrl: str | None = None
    themePreference: ThemePreference | None = None
    savedEventIds: list[str] | None = None


class DeleteAccountPayload(BaseModel):
    confirmText: str


class SubmitReportPayload(BaseModel):
    targetType: ReportTargetType
    targetId: str
    reason: str = Field(..., min_length=2, max_length=120)
    details: str | None = Field(default=None, max_length=500)


class SafetyReportDTO(BaseModel):
    id: str
    targetType: ReportTargetType
    targetId: str
    targetLabel: str
    reason: str
    details: str | None = None
    reporterId: str
    reporterName: str
    status: ReportStatus
    resolutionAction: ReportResolutionAction | None = None
    resolutionNote: str | None = None
    createdAt: str
    resolvedAt: str | None = None


class ResolveReportPayload(BaseModel):
    action: ReportResolutionAction
    note: str | None = Field(default=None, max_length=500)


class AdminCreateNichePayload(BaseModel):
    slug: str = Field(..., min_length=2, max_length=80)
    name: str = Field(..., min_length=2, max_length=100)
    cityName: str = "Lusaka"
    defaultTimezone: str = "Africa/Lusaka"
    heroCopy: str = ""
    emptyStateCopy: str = ""
    defaultCenter: Coordinates
    defaultZoom: float = Field(default=12.2, ge=3.0, le=20.0)
    defaultFilterConfig: NicheDefaultFiltersDTO = Field(default_factory=NicheDefaultFiltersDTO)
    wishesEnabled: bool = False
    isDefault: bool = False
    isEnabled: bool = True


class AdminUpdateNichePayload(BaseModel):
    slug: str | None = Field(default=None, min_length=2, max_length=80)
    name: str | None = Field(default=None, min_length=2, max_length=100)
    cityName: str | None = None
    defaultTimezone: str | None = None
    heroCopy: str | None = None
    emptyStateCopy: str | None = None
    defaultCenter: Coordinates | None = None
    defaultZoom: float | None = Field(default=None, ge=3.0, le=20.0)
    defaultFilterConfig: NicheDefaultFiltersDTO | None = None
    wishesEnabled: bool | None = None
    isDefault: bool | None = None
    isEnabled: bool | None = None


class AdminCreateTagPayload(BaseModel):
    nicheSlug: str
    name: str = Field(..., min_length=2, max_length=60)
    slug: str = Field(..., min_length=2, max_length=60)


class AdminUpdateTagPayload(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=60)
    slug: str | None = Field(default=None, min_length=2, max_length=60)
    isActive: bool | None = None


class EventWishDTO(BaseModel):
    id: str
    nicheSlug: str
    title: str
    details: str
    areaSlug: str
    areaName: str
    preferredTiming: str
    tags: list[TagDTO]
    author: UserSummaryDTO
    supporterIds: list[str]
    supportCount: int
    isBackedByMe: bool = False
    isPostedByMe: bool = False
    canDelete: bool = False
    status: WishStatus
    fulfilledEventId: str | None = None
    fulfilledEventTitle: str | None = None
    createdAt: str


class CreateWishPayload(BaseModel):
    nicheSlug: str | None = None
    title: str = Field(..., min_length=3, max_length=100)
    details: str | None = Field(default="", max_length=500)
    areaSlug: str
    areaName: str
    preferredTiming: str = Field(default="Flexible", max_length=80)
    tagSlugs: list[str] = Field(default_factory=list)
    guestName: str | None = Field(default=None, max_length=60)

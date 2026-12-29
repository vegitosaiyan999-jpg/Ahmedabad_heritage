"""Django admin registration for heritage content (server-side management)."""
from django.contrib import admin

from .models import (
    Author,
    FeedbackReport,
    Landmark,
    Narration,
    Stop,
    Trail,
    TrailVersion,
)


class StopInline(admin.TabularInline):
    model = Stop
    extra = 1
    fields = ("sequence", "name_en", "name_gu", "verification_status")


@admin.register(Landmark)
class LandmarkAdmin(admin.ModelAdmin):
    list_display = ("name_en", "name_gu", "category", "period_en", "slug")
    search_fields = ("name_en", "name_gu", "slug")
    list_filter = ("category",)


@admin.register(Trail)
class TrailAdmin(admin.ModelAdmin):
    list_display = ("title_en", "title_gu", "status", "current_version", "difficulty", "updated_at")
    list_filter = ("status", "category", "difficulty")
    search_fields = ("title_en", "title_gu", "slug")
    inlines = [StopInline]


@admin.register(TrailVersion)
class TrailVersionAdmin(admin.ModelAdmin):
    list_display = ("trail", "version_number", "published_at", "created_by")
    list_filter = ("trail",)


@admin.register(Stop)
class StopAdmin(admin.ModelAdmin):
    list_display = ("trail", "sequence", "name_en", "name_gu", "verification_status")
    list_filter = ("verification_status", "trail")
    search_fields = ("name_en", "name_gu")


@admin.register(Narration)
class NarrationAdmin(admin.ModelAdmin):
    list_display = ("stop", "language", "recording_status", "review_status", "source", "duration_sec")
    list_filter = ("language", "recording_status", "review_status", "source")


@admin.register(Author)
class AuthorAdmin(admin.ModelAdmin):
    list_display = ("name", "role", "organisation", "email", "user")
    list_filter = ("role",)


@admin.register(FeedbackReport)
class FeedbackReportAdmin(admin.ModelAdmin):
    list_display = ("issue_type", "trail", "stop", "status", "created_at")
    list_filter = ("issue_type", "status")
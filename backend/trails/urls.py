"""API URL routing for Amdavad Heritage Trails.

Public visitor endpoints live under /api/ (no auth). Authoring endpoints live
under /api/admin/ (JWT-protected). Auth token endpoints use
django-rest-framework-simplejwt.
"""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from . import views

router = DefaultRouter()
router.register("landmarks", views.LandmarkViewSet, basename="admin-landmark")
router.register("trails", views.TrailViewSet, basename="admin-trail")
router.register("stops", views.StopViewSet, basename="admin-stop")
router.register("narrations", views.NarrationViewSet, basename="admin-narration")
router.register("authors", views.AuthorViewSet, basename="admin-author")
router.register("readiness", views.SubmissionReadinessViewSet, basename="admin-readiness")

auth_patterns = [
    path("login/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
]

admin_patterns = [
    path("uploads/image/", views.ImageUploadView.as_view(), name="admin-upload-image"),
    path("uploads/audio/", views.AudioUploadView.as_view(), name="admin-upload-audio"),
    path("dashboard/", views.DashboardView.as_view(), name="admin-dashboard"),
]

urlpatterns = [
    # Public visitor API
    path("landmarks/", views.LandmarkListView.as_view(), name="landmark-list"),
    path("landmarks/<slug:slug>/", views.LandmarkDetailView.as_view(), name="landmark-detail"),
    path("trails/", views.TrailListView.as_view(), name="trail-list"),
    path("trails/<slug:slug>/", views.TrailDetailView.as_view(), name="trail-detail"),
    path("trails/<slug:slug>/manifest/", views.TrailManifestView.as_view(), name="trail-manifest"),
    path("trails/<slug:slug>/versions/", views.TrailVersionListView.as_view(), name="trail-versions"),
    path("search/", views.SearchView.as_view(), name="search"),
    path("feedback/", views.FeedbackCreateView.as_view(), name="feedback-create"),
    # Auth
    path("auth/", include(auth_patterns)),
    # Authoring (JWT-protected)
    path("admin/", include((router.urls, "trails_admin"))),
    path("admin/", include(admin_patterns)),
]
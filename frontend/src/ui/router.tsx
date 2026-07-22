import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { AdminLayout } from "./components/AdminLayout";
import { EventScopeLayout } from "./components/admin/EventScopeLayout";
import { CallbackPage } from "./pages/CallbackPage";
import { HomePage } from "./pages/HomePage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { RegistrationDetailPage } from "./pages/RegistrationDetailPage";
import { AccountPage } from "./pages/AccountPage";
import { LinkCallbackPage } from "./pages/LinkCallbackPage";
import { EventsPage } from "./pages/admin/EventsPage";
import { CatalogPage } from "./pages/admin/CatalogPage";
import { EventOverviewPage } from "./pages/admin/EventOverviewPage";
import { ParticipantsPage } from "./pages/admin/ParticipantsPage";
import { AdmissionPage } from "./pages/admin/AdmissionPage";
import { EventCategoriesPage } from "./pages/admin/EventCategoriesPage";
import { EventScoringPage } from "./pages/admin/EventScoringPage";
import { JuryAssignmentsPage } from "./pages/admin/JuryAssignmentsPage";
import { ResultsPage } from "./pages/admin/ResultsPage";
import { EventSettingsPage } from "./pages/admin/EventSettingsPage";
import { JudgeScoringPage } from "./pages/JudgeScoringPage";
import { StyleguidePage } from "./pages/StyleguidePage";
import { PreviewPage } from "./pages/PreviewPage";

// Each flow renders its own shell (RegistrationLayout / AdminLayout / launcher),
// so the root is just an outlet — no shared chrome.
const rootRoute = createRootRoute({ component: Outlet });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/register",
  component: RegisterPage,
});

// Participant dashboard — the signed-in user's registrations.
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/me",
  component: DashboardPage,
});

// A single registration's detail + inline edit, scoped to one event.
const registrationDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/me/$eventId",
  component: RegistrationDetailPage,
});

// Admin console: a layout route (sidebar + gate) with child pages. The console
// is scope-based — the landing is the event picker, and per-event work lives
// under /admin/events/$eventSlug/*.
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  component: AdminLayout,
});

// Landing: pick (or create) an event to work in.
const adminIndexRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "/",
  component: EventsPage,
});

// Global defaults/templates shared across events.
const adminCatalogRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "catalog",
  component: CatalogPage,
});

// Event scope: everything below is bound to one event.
const eventScopeRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "events/$eventSlug",
  component: EventScopeLayout,
});

const eventOverviewRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "/",
  component: EventOverviewPage,
});

const eventParticipantsRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "participants",
  component: ParticipantsPage,
  // Optional drilldown filter set by the Overview KPI tiles.
  validateSearch: (search: Record<string, unknown>): { filter?: string } => ({
    filter: typeof search.filter === "string" ? search.filter : undefined,
  }),
});

const eventAdmissionRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "admission",
  component: AdmissionPage,
});

const eventCategoriesRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "categories",
  component: EventCategoriesPage,
});

const eventScoringRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "scoring",
  component: EventScoringPage,
});

const eventJuryRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "jury",
  component: JuryAssignmentsPage,
});

const eventResultsRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "results",
  component: ResultsPage,
});

const eventSettingsRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "settings",
  component: EventSettingsPage,
});

// Judge-facing scoring view (top-level; gated on manage:scores inside the page).
const judgeScoringRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/scoring",
  component: JudgeScoringPage,
});

// Self-service account management (linked social accounts). Top-level; the page
// renders its own shell and gates on auth internally.
const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
});

// Return leg of the social-link redirect (GitHub/Discord → back to us).
const linkCallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account/link-callback",
  component: LinkCallbackPage,
});

const callbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/callback",
  component: CallbackPage,
});

// Dev-only design-system reference.
const styleguideRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/styleguide",
  component: StyleguidePage,
});

// Dev-only showcase of redesigned authenticated screens (sample data).
const previewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/preview",
  component: PreviewPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  registerRoute,
  dashboardRoute,
  registrationDetailRoute,
  accountRoute,
  linkCallbackRoute,
  judgeScoringRoute,
  adminRoute.addChildren([
    adminIndexRoute,
    adminCatalogRoute,
    eventScopeRoute.addChildren([
      eventOverviewRoute,
      eventParticipantsRoute,
      eventAdmissionRoute,
      eventCategoriesRoute,
      eventScoringRoute,
      eventJuryRoute,
      eventResultsRoute,
      eventSettingsRoute,
    ]),
  ]),
  callbackRoute,
  ...(import.meta.env.DEV ? [styleguideRoute, previewRoute] : []),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

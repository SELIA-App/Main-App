import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { ModuleShell } from "./components/ModuleRail";
import { EventScopeLayout } from "./components/events/EventScopeLayout";
import { EventsLayout } from "./components/events/EventsLayout";
import { CallbackPage } from "./pages/CallbackPage";
import { HomePage } from "./pages/HomePage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { RegistrationDetailPage } from "./pages/RegistrationDetailPage";
import { PortalSchedulePage } from "./pages/PortalSchedulePage";
import { AccountPage } from "./pages/AccountPage";
import { LinkCallbackPage } from "./pages/LinkCallbackPage";
import { EventsPage } from "./pages/events/EventsPage";
import { SystemLayout } from "./components/SystemLayout";
import { GuideLayout, GuideIndexPage, GuideArticlePage } from "./pages/guide/GuidePages";
import { EventTypesPage } from "./pages/system/EventTypesPage";
import { EmptyAccountsPage } from "./pages/system/EmptyAccountsPage";
import { RoleAccountsPage } from "./pages/system/RoleAccountsPage";
import { SchoolsPage } from "./pages/system/SchoolsPage";
import { HotelsPage } from "./pages/system/HotelsPage";
import { HistoryPage } from "./pages/system/HistoryPage";
import { LogtoNotificationsPage } from "./pages/system/LogtoNotificationsPage";
import { WorkDeclarationsPage } from "./pages/system/WorkDeclarationsPage";
import { EventOverviewPage } from "./pages/events/EventOverviewPage";
import { ParticipantsPage } from "./pages/events/ParticipantsPage";
import { validateParticipantsSearch } from "./lib/participantsSearch";
import { openExpandedTable } from "./lib/expandedParticipantTable";
import { validateAssignmentSearch } from "./lib/assignmentSearch";
import { EventHistoryPage } from "./pages/events/EventHistoryPage";
import { EventCategoriesPage } from "./pages/events/EventCategoriesPage";
import { AwardsPage } from "./pages/scoring/AwardsPage";
import { AdditionalCategoriesPage } from "./pages/scoring/AdditionalCategoriesPage";
import { CertificatesPage } from "./pages/scoring/CertificatesPage";
import { GroupsPage } from "./pages/scoring/GroupsPage";
import { JuryPage } from "./pages/scoring/JuryPage";
import { RankingPage } from "./pages/scoring/RankingPage";
import { SetupPage } from "./pages/scoring/SetupPage";
import { TurnInPage } from "./pages/scoring/TurnInPage";
import { EventSettingsPage } from "./pages/events/EventSettingsPage";
import { EventTransportPage } from "./pages/events/EventTransportPage";
import { EventStatisticsPage } from "./pages/events/EventStatisticsPage";
import { EventTeamPage } from "./pages/events/EventTeamPage";
import { ScoringBoardPage } from "./pages/scoring/ScoringBoardPage";
import { validateScoringSearch } from "./lib/scoringBoard";
import { ScoringLayout } from "./components/scoring/ScoringLayout";
import { ScheduleLayout } from "./components/schedule/ScheduleLayout";
import { MyTasksPage } from "./pages/schedule/MyTasksPage";
import { LocationsPage } from "./pages/schedule/LocationsPage";
import { SchedulePage } from "./pages/schedule/SchedulePage";
import { validateDaySearch } from "@/lib/scheduleFormat";
import { validateScheduleSearch } from "@/lib/scheduleTeam";
import { ScheduleSettingsPage } from "./pages/schedule/ScheduleSettingsPage";
import { StyleguidePage } from "./pages/StyleguidePage";
import { PreviewPage } from "./pages/PreviewPage";
import { AccommodationLayout } from "./components/accommodation/AccommodationLayout";
import { EventPickerScreen } from "./components/EventPickerScreen";
import { ModuleEventPickerPage } from "./pages/ModuleEventPickerPage";
import { AccommodationEventPickerPage } from "./pages/accommodation/AccommodationEventPickerPage";
import { HomePage as AccommodationHomePage } from "./pages/accommodation/HomePage";
import { HotelsGroupsPage } from "./pages/accommodation/HotelsGroupsPage";
import { RoomManagerPage } from "./pages/accommodation/RoomManagerPage";
import { RegistryPage } from "./pages/accommodation/RegistryPage";
import { AddParticipantPage } from "./pages/accommodation/AddParticipantPage";
import { EventHotelsPage } from "./pages/accommodation/EventHotelsPage";
import { LogisticsLayout } from "./components/logistics/LogisticsLayout";
import { AssignmentPage } from "./pages/logistics/AssignmentPage";
import { BoardingPage } from "./pages/logistics/BoardingPage";
import { BusesPage } from "./pages/logistics/BusesPage";
// Aliased to avoid colliding with the admin console's own ParticipantsPage import.
import { ParticipantsPage as AccommodationParticipantsPage } from "./pages/accommodation/ParticipantsPage";

export const SUBDOMAINS = ["portal", "backoffice"] as const;
export type Subdomain = (typeof SUBDOMAINS)[number];

type SubdomainConfig = {
  allowedPaths: RegExp[];
  forbiddenPathFallback: string;
};

export const DEFAULT_SUBDOMAIN: Subdomain = "portal";

const GLOBAL_PATHS = [
  /^\/account(\/|$)/,
  /^\/callback\/?$/,
  /^\/styleguide\/?$/,
  /^\/preview\/?$/,
];

const SUBDOMAIN_CONFIGS: Map<Subdomain, SubdomainConfig> = new Map([
  [
    "portal",
    {
      allowedPaths: [...GLOBAL_PATHS, /^\/register(\/|$)/, /^\/me(\/|$)/],
      forbiddenPathFallback: "/me",
    },
  ],
  [
    "backoffice",
    {
      allowedPaths: [
        ...GLOBAL_PATHS,
        /^\/$/,
        /^\/events(\/|$)/,
        /^\/admin(\/|$)/,
        /^\/system(\/|$)/,
        /^\/accommodation(\/|$)/,
        /^\/logistics(\/|$)/,
        /^\/scoring(\/|$)/,
        /^\/schedule(\/|$)/,
        /^\/guide(\/|$)/,
      ],
      forbiddenPathFallback: "/",
    },
  ],
]);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Each flow renders its own shell (RegistrationLayout / a module layout / launcher);
// the root only adds the staff module rail, mounted once so it never remounts.
const rootRoute = createRootRoute({
  component: ModuleShell,
  beforeLoad: ({ location }) => {
    const url = new URL(location.pathname, window.location.origin);
    const subdomain = url.hostname.split(".")[0];

    const subdomainConfig = SUBDOMAIN_CONFIGS.get(subdomain as Subdomain);
    if (subdomainConfig == null) {
      url.hostname = `${DEFAULT_SUBDOMAIN}.${url.hostname}`;
      throw redirect({ href: url.toString() });
    }

    if (
      !subdomainConfig.allowedPaths.some((pattern) =>
        pattern.test(url.pathname),
      )
    ) {
      url.pathname = subdomainConfig.forbiddenPathFallback;
      throw redirect({ href: url.toString() });
    }
  },
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

const guideRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/guide",
  component: GuideLayout,
});
const guideIndexRoute = createRoute({
  getParentRoute: () => guideRoute,
  path: "/",
  component: GuideIndexPage,
});
const guideArticleRoute = createRoute({
  getParentRoute: () => guideRoute,
  path: "$articleSlug",
  component: GuideArticlePage,
});

export const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/register/$eventId",
  beforeLoad: ({ params }) => {
    if (!UUID_REGEX.test(params.eventId)) {
      throw redirect({ to: "/me" });
    }
  },
  component: RegisterPage,
});

// Participant dashboard — the signed-in user's registrations.
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/me",
  component: DashboardPage,
});

// A single registration's detail + inline edit, scoped to one event. The
// segment is the event's slug; an old link with the event's UUID still opens
// and is replaced by the slug address (`usePortalEvent`).
const registrationDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/me/$eventSlug",
  component: RegistrationDetailPage,
});

// The participant's programme for one event (the Schedule's Portal reader).
const portalScheduleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/me/$eventSlug/schedule",
  component: PortalSchedulePage,
  // `?day=YYYY-MM-DD`: the day shown, so a link opens on it.
  validateSearch: validateDaySearch,
});

// `/admin` was the admin console; its pages moved to the Events module
// (`/events`), the System module and the accommodation Registry. The old URLs
// only redirect.
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  component: Outlet,
});

const adminIndexRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/events", replace: true });
  },
});

// The pages that moved to /system keep answering on their old URLs.
const redirectToSystem = (
  path: string,
  to:
    | "/system/schools"
    | "/system/event-types"
    | "/system/hotels"
    | "/system/empty-accounts"
    | "/system/history",
) =>
  createRoute({
    getParentRoute: () => adminRoute,
    path,
    beforeLoad: () => {
      throw redirect({ to, replace: true });
    },
  });

const adminCatalogRoute = redirectToSystem("catalog", "/system/event-types");
const adminEmptyAccountsRoute = redirectToSystem(
  "empty-accounts",
  "/system/empty-accounts",
);
const adminSchoolsRoute = redirectToSystem("schools", "/system/schools");
const adminHotelsRoute = redirectToSystem("hotels", "/system/hotels");
const adminAuditLogRoute = redirectToSystem("audit-log", "/system/history");

// The old per-event URLs (`/admin/events/:slug/*`) forward to the module that
// now owns the page.
const adminEventRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "events/$eventSlug",
  component: Outlet,
});

const legacyEventRedirect = (
  path: string,
  to:
    | "/events/$eventSlug"
    | "/events/$eventSlug/participants"
    | "/events/$eventSlug/add-participant"
    | "/events/$eventSlug/categories"
    | "/events/$eventSlug/transport"
    | "/events/$eventSlug/statistics"
    | "/events/$eventSlug/export"
    | "/events/$eventSlug/history"
    | "/events/$eventSlug/settings"
    | "/accommodation/$eventSlug/registry"
    | "/accommodation/$eventSlug/hotels"
    | "/scoring/$eventSlug/setup"
    | "/scoring/$eventSlug/jury"
    | "/scoring/$eventSlug/ranking"
    | "/scoring/$eventSlug/certificates",
) =>
  createRoute({
    getParentRoute: () => adminEventRoute,
    path,
    beforeLoad: ({ params }) => {
      throw redirect({
        to,
        params: { eventSlug: params.eventSlug },
        replace: true,
      });
    },
  });

const adminEventIndexRoute = legacyEventRedirect("/", "/events/$eventSlug");
const adminEventParticipantsRoute = legacyEventRedirect(
  "participants",
  "/events/$eventSlug/participants",
);
const adminEventAddParticipantRoute = legacyEventRedirect(
  "add-participant",
  "/events/$eventSlug/add-participant",
);
const adminEventAdmissionRoute = legacyEventRedirect(
  "admission",
  "/accommodation/$eventSlug/registry",
);
const adminEventCategoriesRoute = legacyEventRedirect(
  "categories",
  "/events/$eventSlug/categories",
);
const adminEventTransportRoute = legacyEventRedirect(
  "transport",
  "/events/$eventSlug/transport",
);
const adminEventHotelsRoute = legacyEventRedirect(
  "hotels",
  "/accommodation/$eventSlug/hotels",
);
const adminEventStatisticsRoute = legacyEventRedirect(
  "statistics",
  "/events/$eventSlug/statistics",
);
const adminEventExportsRoute = legacyEventRedirect(
  "exports",
  "/events/$eventSlug/export",
);
const adminEventAuditLogRoute = legacyEventRedirect(
  "audit-log",
  "/events/$eventSlug/history",
);
const adminEventSettingsRoute = legacyEventRedirect(
  "settings",
  "/events/$eventSlug/settings",
);
// The scoring tabs moved into the Scoring module.
const adminEventScoringRoute = legacyEventRedirect(
  "scoring",
  "/scoring/$eventSlug/setup",
);
const adminEventJuryRoute = legacyEventRedirect(
  "jury",
  "/scoring/$eventSlug/jury",
);
const adminEventResultsRoute = legacyEventRedirect(
  "results",
  "/scoring/$eventSlug/ranking",
);
const adminEventCertificatesRoute = legacyEventRedirect(
  "certificates",
  "/scoring/$eventSlug/certificates",
);

// System module: setup that belongs to no event (`system:admin`).
const systemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/system",
  component: SystemLayout,
});

const systemIndexRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/system/schools", replace: true });
  },
});

const systemSchoolsRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "schools",
  component: SchoolsPage,
});

// Event types and their template categories (global defaults for new events).
const systemEventTypesRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "event-types",
  component: EventTypesPage,
});

const systemHotelsRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "hotels",
  component: HotelsPage,
});

// Everyone holding a role of ours, and where the roles are given (ADR 0010).
const systemUsersRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "users",
  component: RoleAccountsPage,
});

// Work declarations people sign for working on our contests, and who signed them.
const systemWorkDeclarationsRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "work-declarations",
  component: WorkDeclarationsPage,
});

const systemEmptyAccountsRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "empty-accounts",
  component: EmptyAccountsPage,
});

// The audit trail across every event (and the writes that belong to none).
const systemHistoryRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "history",
  component: HistoryPage,
});

// What Logto sent out (codes by e-mail/SMS, user webhooks), from the webhooks-handler service.
const systemLogtoNotificationsRoute = createRoute({
  getParentRoute: () => systemRoute,
  path: "logto-notifications",
  component: LogtoNotificationsPage,
});

// Events module (`events:admin`; `events:delete` for the danger zone): the
// events list, and everything bound to one event below it.
const eventsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/events",
  component: EventsLayout,
});

const eventsIndexRoute = createRoute({
  getParentRoute: () => eventsRoute,
  path: "/",
  component: EventsPage,
});

const eventScopeRoute = createRoute({
  getParentRoute: () => eventsRoute,
  path: "$eventSlug",
  component: EventScopeLayout,
});

const eventOverviewRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "/",
  component: EventOverviewPage,
});

// Staff add a participant from the events participant list too.
const eventAddParticipantRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "add-participant",
  component: () => <AddParticipantPage context="events" />,
});

const eventParticipantsRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "participants",
  component: ParticipantsPage,
  // Keep roster drilldowns, shareable filters, drawer selection and the
  // expanded table on refresh.
  validateSearch: validateParticipantsSearch,
});

const eventCategoriesRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "categories",
  component: EventCategoriesPage,
});

const eventTransportRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "transport",
  component: EventTransportPage,
});

const eventTeamRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "team",
  component: EventTeamPage,
});

const eventStatisticsRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "statistics",
  component: EventStatisticsPage,
});

// The export page gave way to the expanded participant table, which exports
// what it shows; old links open that table.
const eventExportsRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "export",
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/events/$eventSlug/participants",
      params: { eventSlug: params.eventSlug },
      search: openExpandedTable({}),
      replace: true,
    });
  },
});

const eventHistoryRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "history",
  component: EventHistoryPage,
});

const eventSettingsRoute = createRoute({
  getParentRoute: () => eventScopeRoute,
  path: "settings",
  component: EventSettingsPage,
});

// Scoring module: category scoring board and independent work-submission desk.
const scoringRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/scoring",
  component: ScoringLayout,
});

// `/scoring` is the shared event picker; the pages live under the event.
const scoringIndexRoute = createRoute({
  getParentRoute: () => scoringRoute,
  path: "/",
  component: () => <EventPickerScreen moduleId="scoring" />,
});

const scoringEventRoute = createRoute({
  getParentRoute: () => scoringRoute,
  path: "$eventSlug",
  component: Outlet,
});

const scoringBoardRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "table",
  component: ScoringBoardPage,
  validateSearch: validateScoringSearch,
});

// The module opens on the board, which moved from the event's own URL; old
// links keep their tab, sort and filter.
const scoringEventIndexRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "/",
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: "/scoring/$eventSlug/table",
      params: { eventSlug: params.eventSlug },
      search: validateScoringSearch(search as Record<string, unknown>),
      replace: true,
    });
  },
});

const scoringRankingRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "ranking",
  component: RankingPage,
});

const scoringAwardsRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "awards",
  component: AwardsPage,
});

const turnInRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "turn-in",
  component: TurnInPage,
});

const scoringGroupsRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "groups",
  component: GroupsPage,
});

const scoringAdditionalCategoriesRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "additional-categories",
  component: AdditionalCategoriesPage,
});

const scoringCertificatesRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "certificates",
  component: CertificatesPage,
  // The full-screen view („Цял екран“) and the chosen category (a category or
  // age-group tab key, or `others` for „Не ученици“) are kept in the URL.
  validateSearch: (
    search: Record<string, unknown>,
  ): { expanded?: true; category?: string } => ({
    expanded: search.expanded === true || search.expanded === "true" ? true : undefined,
    category: typeof search.category === "string" && search.category ? search.category : undefined,
  }),
});

const scoringSetupRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "setup",
  component: SetupPage,
});

const scoringJuryRoute = createRoute({
  getParentRoute: () => scoringEventRoute,
  path: "jury",
  component: JuryPage,
});

// Schedule module: the event's programme by day, its Locations and settings.
const scheduleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/schedule",
  component: ScheduleLayout,
});

// `/schedule` is the shared event picker; the pages live under the event.
const scheduleIndexRoute = createRoute({
  getParentRoute: () => scheduleRoute,
  path: "/",
  component: () => <EventPickerScreen moduleId="schedule" />,
});

const scheduleEventRoute = createRoute({
  getParentRoute: () => scheduleRoute,
  path: "$eventSlug",
  component: Outlet,
});

const scheduleListRoute = createRoute({
  getParentRoute: () => scheduleEventRoute,
  path: "/",
  component: SchedulePage,
  // The group and Team member filters, so a link carries them.
  validateSearch: validateScheduleSearch,
});

const scheduleMyTasksRoute = createRoute({
  getParentRoute: () => scheduleEventRoute,
  path: "my-tasks",
  component: MyTasksPage,
});

const scheduleLocationsRoute = createRoute({
  getParentRoute: () => scheduleEventRoute,
  path: "locations",
  component: LocationsPage,
});

const scheduleSettingsRoute = createRoute({
  getParentRoute: () => scheduleEventRoute,
  path: "settings",
  component: ScheduleSettingsPage,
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

// Operational console for accommodation & logistics. A separate module from the
// admin console: its own shell, its own top-nav IA mirroring the legacy system.
const accommodationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/accommodation",
  component: Outlet,
});

// The shared event picker; `?pick` lists the events even with one remembered
// (the top bar's "change event").
const accommodationIndexRoute = createRoute({
  getParentRoute: () => accommodationRoute,
  path: "/",
  component: AccommodationEventPickerPage,
  validateSearch: (search: Record<string, unknown>): { pick?: boolean } => ({
    pick: search.pick === true || search.pick === "true" ? true : undefined,
  }),
});

const accommodationEventRoute = createRoute({
  getParentRoute: () => accommodationRoute,
  path: "$eventSlug",
  component: AccommodationLayout,
});

const accommodationHomeRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "/",
  component: AccommodationHomePage,
});

// --- The eight screens Tasks 5–10 implement -------------------------------
//
// AccommodationLayout's nav (Task 4) already links to every one of these
// paths, matching the legacy IA verbatim. Each of Tasks 5–10 wired its own
// route's `component` to the real page as it landed; as of Task 10 (the
// last), none of these point at the shared `ComingSoonPage` anymore.
const accommodationParticipantsRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "participants",
  component: AccommodationParticipantsPage,
  // Set by the nav's per-hotel dropdown entries; ParticipantsPage reads it as a filter.
  validateSearch: (search: Record<string, unknown>): { hotel?: string } => ({
    hotel: typeof search.hotel === "string" ? search.hotel : undefined,
  }),
});

const accommodationHotelsGroupsRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "hotels-groups",
  component: HotelsGroupsPage,
});

const accommodationRoomsRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "rooms/$eventHotelId",
  component: RoomManagerPage,
});

const accommodationBusBoardingRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "bus-boarding",
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/logistics/$eventSlug/boarding",
      params: { eventSlug: params.eventSlug },
      replace: true,
    });
  },
});

const accommodationInBusRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "in-bus",
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/logistics/$eventSlug/boarding",
      params: { eventSlug: params.eventSlug },
      replace: true,
    });
  },
});

const accommodationAddParticipantRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "add-participant",
  component: () => <AddParticipantPage context="accommodation" />,
});

// The event's hotel inventory (`accommodation:admin`); a link in the nav.
const accommodationEventHotelsRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "hotels",
  component: EventHotelsPage,
});

const accommodationRegistryRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "registry",
  component: RegistryPage,
});

// All data is an export preset and statistics live in /events; old links land
// on the module home.
const accommodationAllDataRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "all-data",
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/accommodation/$eventSlug",
      params: { eventSlug: params.eventSlug },
      replace: true,
    });
  },
});

const accommodationStatisticsRoute = createRoute({
  getParentRoute: () => accommodationEventRoute,
  path: "statistics",
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/accommodation/$eventSlug",
      params: { eventSlug: params.eventSlug },
      replace: true,
    });
  },
});

// Logistics: the shared picker, then the module's pages under the event.
const logisticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/logistics",
  component: Outlet,
});

const logisticsIndexRoute = createRoute({
  getParentRoute: () => logisticsRoute,
  path: "/",
  component: () => <ModuleEventPickerPage moduleId="logistics" />,
});

const logisticsEventRoute = createRoute({
  getParentRoute: () => logisticsRoute,
  path: "$eventSlug",
  component: LogisticsLayout,
});

// The layout forwards the bare `/logistics/:slug` to the caller's first page.
const logisticsEventIndexRoute = createRoute({
  getParentRoute: () => logisticsEventRoute,
  path: "/",
  component: () => null,
});

const logisticsBusesRoute = createRoute({
  getParentRoute: () => logisticsEventRoute,
  path: "buses",
  component: BusesPage,
});

const logisticsAssignmentRoute = createRoute({
  getParentRoute: () => logisticsEventRoute,
  path: "assignment",
  component: AssignmentPage,
  validateSearch: validateAssignmentSearch,
});

const logisticsBoardingRoute = createRoute({
  getParentRoute: () => logisticsEventRoute,
  path: "boarding",
  component: BoardingPage,
});

// В автобуса merged into Качване в автобус; old links land there.
const logisticsInBusRoute = createRoute({
  getParentRoute: () => logisticsEventRoute,
  path: "in-bus",
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/logistics/$eventSlug/boarding",
      params: { eventSlug: params.eventSlug },
      replace: true,
    });
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  guideRoute.addChildren([guideIndexRoute, guideArticleRoute]),
  registerRoute,
  dashboardRoute,
  registrationDetailRoute,
  portalScheduleRoute,
  accountRoute,
  linkCallbackRoute,
  scoringRoute.addChildren([
    scoringIndexRoute,
    scoringEventRoute.addChildren([
      scoringEventIndexRoute,
      scoringBoardRoute,
      scoringRankingRoute,
      scoringAwardsRoute,
      turnInRoute,
      scoringGroupsRoute,
      scoringAdditionalCategoriesRoute,
      scoringCertificatesRoute,
      scoringSetupRoute,
      scoringJuryRoute,
    ]),
  ]),
  scheduleRoute.addChildren([
    scheduleIndexRoute,
    scheduleEventRoute.addChildren([
      scheduleListRoute,
      scheduleMyTasksRoute,
      scheduleLocationsRoute,
      scheduleSettingsRoute,
    ]),
  ]),
  logisticsRoute.addChildren([
    logisticsIndexRoute,
    logisticsEventRoute.addChildren([
      logisticsEventIndexRoute,
      logisticsBusesRoute,
      logisticsAssignmentRoute,
      logisticsBoardingRoute,
      logisticsInBusRoute,
    ]),
  ]),
  systemRoute.addChildren([
    systemIndexRoute,
    systemSchoolsRoute,
    systemEventTypesRoute,
    systemHotelsRoute,
    systemUsersRoute,
    systemEmptyAccountsRoute,
    systemWorkDeclarationsRoute,
    systemHistoryRoute,
    systemLogtoNotificationsRoute,
  ]),
  eventsRoute.addChildren([
    eventsIndexRoute,
    eventScopeRoute.addChildren([
      eventOverviewRoute,
      eventParticipantsRoute,
      eventAddParticipantRoute,
      eventCategoriesRoute,
      eventTransportRoute,
      eventTeamRoute,
      eventStatisticsRoute,
      eventExportsRoute,
      eventHistoryRoute,
      eventSettingsRoute,
    ]),
  ]),
  adminRoute.addChildren([
    adminIndexRoute,
    adminCatalogRoute,
    adminEmptyAccountsRoute,
    adminSchoolsRoute,
    adminHotelsRoute,
    adminAuditLogRoute,
    adminEventRoute.addChildren([
      adminEventIndexRoute,
      adminEventParticipantsRoute,
      adminEventAddParticipantRoute,
      adminEventAdmissionRoute,
      adminEventCategoriesRoute,
      adminEventTransportRoute,
      adminEventHotelsRoute,
      adminEventStatisticsRoute,
      adminEventExportsRoute,
      adminEventAuditLogRoute,
      adminEventSettingsRoute,
      adminEventScoringRoute,
      adminEventJuryRoute,
      adminEventResultsRoute,
      adminEventCertificatesRoute,
    ]),
  ]),
  accommodationRoute.addChildren([
    accommodationIndexRoute,
    accommodationEventRoute.addChildren([
      accommodationHomeRoute,
      accommodationParticipantsRoute,
      accommodationHotelsGroupsRoute,
      accommodationRoomsRoute,
      accommodationBusBoardingRoute,
      accommodationInBusRoute,
      accommodationEventHotelsRoute,
      accommodationRegistryRoute,
      accommodationAddParticipantRoute,
      accommodationAllDataRoute,
      accommodationStatisticsRoute,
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

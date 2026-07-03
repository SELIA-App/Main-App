import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { AdminLayout } from "./components/AdminLayout";
import { CallbackPage } from "./pages/CallbackPage";
import { HomePage } from "./pages/HomePage";
import { RegisterPage } from "./pages/RegisterPage";
import { OverviewPage } from "./pages/admin/OverviewPage";
import { EventsPage } from "./pages/admin/EventsPage";
import { CatalogPage } from "./pages/admin/CatalogPage";
import { ParticipantsPage } from "./pages/admin/ParticipantsPage";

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

// Admin console: a layout route (sidebar + gate) with child pages.
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  component: AdminLayout,
});

const adminIndexRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "/",
  component: OverviewPage,
});

const adminEventsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "events",
  component: EventsPage,
});

const adminCatalogRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "catalog",
  component: CatalogPage,
});

const adminParticipantsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: "participants",
  component: ParticipantsPage,
});

const callbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/callback",
  component: CallbackPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  registerRoute,
  adminRoute.addChildren([
    adminIndexRoute,
    adminEventsRoute,
    adminCatalogRoute,
    adminParticipantsRoute,
  ]),
  callbackRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

import type { Principal } from "@/core/entities";
import { useMe } from "@/application/me";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { EventPickerScreen } from "@/ui/components/EventPickerScreen";
import { useAuth } from "@/ui/hooks/useAuth";
import {
  getBackofficeModule,
  type BackofficeModuleId,
} from "@/ui/lib/backofficeModules";

/**
 * The root of an event-bound module that has no sidebar layout of its own
 * (`/accommodation`, `/logistics`): the access gate, then the shared event
 * picker. `canEnter` overrides who may reach the module when that is wider
 * than the module's permissions.
 */
export function ModuleEventPickerPage({
  moduleId,
  canEnter,
  forcePick,
}: {
  moduleId: BackofficeModuleId;
  canEnter?: (principal: Principal | undefined) => boolean;
  forcePick?: boolean;
}) {
  const module = getBackofficeModule(moduleId);
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const canEnterModule =
    isAuthenticated && (canEnter ?? module.canAccess)(me.data);
  const returnTo = module.entry();

  if (isAuthLoading || (isAuthenticated && me.isLoading)) {
    return <BackofficeAccessScreen state="loading" />;
  }

  if (!isAuthenticated) {
    return (
      <BackofficeAccessScreen state="login" onLogin={() => login(returnTo)} />
    );
  }

  if (me.isError) {
    return (
      <BackofficeAccessScreen
        state="error"
        error={me.error}
        onRetry={() => void me.refetch()}
        onLogin={() => login(returnTo)}
        retrying={me.isFetching}
      />
    );
  }

  if (!canEnterModule) {
    return me.data ? (
      <BackofficeAccessScreen
        state="module-denied"
        moduleId={moduleId}
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    );
  }

  return (
    <div className="px-4 py-12">
      <EventPickerScreen moduleId={moduleId} forcePick={forcePick} />
    </div>
  );
}

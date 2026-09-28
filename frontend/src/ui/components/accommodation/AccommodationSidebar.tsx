import { Link } from "@tanstack/react-router";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/ui/components/ui/sidebar";
import type { NavEntry, NavTarget } from "./AccommodationLayout";

/**
 * The operational console's nav as ModuleSidebarShell content — the same
 * scope-gated `navEntries` the desk staff's top nav renders. Groups (hotel
 * lists, buses) become labelled sections instead of dropdowns.
 */
export function AccommodationSidebarNav({ entries }: { entries: NavEntry[] }) {
  const links = entries.filter((e) => e.kind === "link");
  const groups = entries.filter((e) => e.kind === "group");

  return (
    <>
      <SidebarGroup>
        <SidebarMenu>
          {links.map((entry) => (
            <NavItem key={entry.label} item={entry} exact={entry.exact} />
          ))}
        </SidebarMenu>
      </SidebarGroup>
      {groups.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
          <SidebarMenu>
            {group.items.map((item) => (
              // Exact: hotel filters share one path and differ only by
              // search, which the router otherwise matches partially —
              // lighting up "Всички" alongside the selected hotel.
              <NavItem
                key={`${item.label}-${JSON.stringify(item.search ?? {})}`}
                item={item}
                exact
              />
            ))}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  );
}

function NavItem({ item, exact }: { item: NavTarget; exact?: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild>
        {/* The router marks the active link; `data-active` is what the
            sidebar button styles key off. */}
        <Link
          to={item.to}
          params={item.params}
          search={item.search}
          activeOptions={{ exact: Boolean(exact) }}
          activeProps={{ "data-active": true }}
        >
          <span className="truncate">{item.label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

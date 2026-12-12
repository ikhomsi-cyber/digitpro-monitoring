"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, type ComponentProps, type MouseEvent } from "react";
import {
  Activity, Building2, CircleEllipsis, CreditCard, House, Landmark,
  Navigation, Settings, ShoppingBasket, Sparkles, TrendingUp, Wallet, type LucideIcon
} from "lucide-react";
import { useOptionalDashboardSection } from "@/components/dashboard/DashboardSectionContext";

type Destination = { key: string; href: string; label: string; short?: string; icon: LucideIcon };
const professional: Destination[] = [
  { key: "full", href: "/dashboard", label: "Vue d’ensemble", short: "Accueil", icon: House },
  { key: "activite", href: "/dashboard?section=activite", label: "Activité", icon: Activity },
  { key: "valeur", href: "/dashboard?panel=valeur-reelle", label: "Valeur réelle", short: "Analyse", icon: Wallet },
  { key: "sasu", href: "/dashboard?section=sasu", label: "Flux de la SASU", icon: CreditCard },
  { key: "impots", href: "/dashboard?section=impots", label: "Fiscalité", icon: Landmark }
];
const personal: Destination[] = [
  { key: "pilote", href: "/dashboard?section=pilote", label: "Budget personnel", short: "Budget", icon: Navigation },
  { key: "invest", href: "/dashboard?section=invest", label: "Investissements", icon: TrendingUp },
  { key: "courses", href: "/dashboard?section=courses", label: "Courses", short: "Achats", icon: ShoppingBasket },
  { key: "lmnp", href: "/dashboard?panel=lmnp", label: "Immobilier LMNP", icon: Building2 }
];
const tools: Destination[] = [
  { key: "chat", href: "/dashboard?section=chat", label: "Assistant", icon: Sparkles },
  { key: "parametres", href: "/parametres", label: "Réglages", icon: Settings }
];
const primary = [professional[0], professional[2], professional[1], personal[2]];
const menuGroups = [
  { label: "Professionnel", items: professional.slice(3) },
  { label: "Personnel", items: personal.filter(item => item.key !== "courses") },
  { label: "Outils", items: tools }
];
const secondary = menuGroups.flatMap(group => group.items);

export function MonitoringNavLink({
  href,
  fullNavigation = false,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string; fullNavigation?: boolean }) {
  const section = useOptionalDashboardSection();
  const pathname = usePathname();
  const onNavigation = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.altKey || event.shiftKey || fullNavigation || !pathname?.startsWith("/dashboard") ||
      !href.startsWith("/dashboard") || !section || href.includes("panel=lmnp")
    ) return;
    event.preventDefault();
    section.navigateWithinDashboard(href);
  };

  return <Link {...props} href={href} prefetch={false} onClick={onNavigation} />;
}

function useActiveDestination() {
  const pathname = usePathname();
  const fallbackSearch = useSearchParams();
  const section = useOptionalDashboardSection();
  const search = section?.searchParams ?? fallbackSearch;
  if (pathname === "/parametres") return "parametres";
  if (pathname === "/categorisation") return "activite";
  if (search.get("panel") === "lmnp") return "lmnp";
  if (search.get("panel") === "valeur-reelle") return "valeur";
  if (section) return section.section;
  return search.get("section") ?? "full";
}

function NavigationItem({
  item, active, fullNavigation, short, onClick
}: {
  item: Destination; active: boolean; fullNavigation: boolean; short?: boolean; onClick?: () => void;
}) {
  const Icon = item.icon;
  return (
    <MonitoringNavLink
      href={item.href}
      fullNavigation={fullNavigation}
      className="dp-nav-link"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      <Icon aria-hidden="true" size={short ? 22 : 18} strokeWidth={active ? 2.1 : 1.8} />
      <span>{short && item.short ? item.short : item.label}</span>
    </MonitoringNavLink>
  );
}

export function DashboardFloatingDock({ fullNavigation = false }: { fullNavigation?: boolean }) {
  const active = useActiveDestination();
  const menu = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => { if (menu.current) menu.current.open = false; };
  return (
    <nav className="dp-floating-dock" aria-label="Navigation principale">
      {primary.map(item => (
        <NavigationItem key={item.key} item={item} active={active === item.key} fullNavigation={fullNavigation} short onClick={closeMenu} />
      ))}
      <details className="dp-more" data-active={secondary.some(item => item.key === active)} ref={menu} onKeyDown={event => {
        if (event.key === "Escape" && menu.current?.open) {
          closeMenu();
          menu.current?.querySelector("summary")?.focus();
        }
      }}>
        <summary className="dp-nav-link">
          <CircleEllipsis aria-hidden="true" size={22} />
          <span>Plus</span>
        </summary>
        <div className="dp-more-panel">
          <p>Explorer DigitPro</p>
          <div className="dp-more-groups">
            {menuGroups.map(group => (
              <div key={group.label} role="group" aria-label={group.label} className="dp-more-group">
                <p>{group.label}</p>
                {group.items.map(item => (
                  <NavigationItem key={item.key} item={item} active={active === item.key} fullNavigation={fullNavigation} onClick={closeMenu} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </details>
    </nav>
  );
}

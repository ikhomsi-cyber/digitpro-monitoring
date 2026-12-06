"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, type ComponentProps, type MouseEvent } from "react";
import {
  Activity, ArrowUpRight, CircleEllipsis, CreditCard, Grid2X2, House, Landmark,
  Navigation, Settings, ShoppingBasket, Sparkles, TrendingUp, Wallet, type LucideIcon
} from "lucide-react";
import { useOptionalDashboardSection } from "@/components/dashboard/DashboardSectionContext";

type Destination = { key: string; href: string; label: string; short?: string; icon: LucideIcon };
const professional: Destination[] = [
  { key: "full", href: "/dashboard", label: "Vue d’ensemble", short: "Accueil", icon: Grid2X2 },
  { key: "activite", href: "/dashboard?section=activite", label: "Activité", icon: Activity },
  { key: "valeur", href: "/dashboard?panel=valeur-reelle", label: "Valeur réelle", short: "Valeur", icon: Wallet },
  { key: "sasu", href: "/dashboard?section=sasu", label: "Flux de la SASU", icon: CreditCard },
  { key: "impots", href: "/dashboard?section=impots", label: "Fiscalité", icon: Landmark }
];
const personal: Destination[] = [
  { key: "pilote", href: "/dashboard?section=pilote", label: "Budget personnel", short: "Budget", icon: Navigation },
  { key: "invest", href: "/dashboard?section=invest", label: "Investissements", icon: TrendingUp },
  { key: "courses", href: "/dashboard?section=courses", label: "Courses", icon: ShoppingBasket },
  { key: "lmnp", href: "/dashboard?panel=lmnp", label: "Immobilier LMNP", icon: House }
];
const tools: Destination[] = [
  { key: "chat", href: "/dashboard?section=chat", label: "Assistant", icon: Sparkles },
  { key: "parametres", href: "/parametres", label: "Réglages", icon: Settings }
];
const primary = [...professional.slice(0, 3), personal[0]];
const secondary = [...professional.slice(3), ...personal.slice(1), ...tools];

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
      <Icon aria-hidden="true" size={18} strokeWidth={active ? 2.2 : 1.8} />
      <span>{short && item.short ? item.short : item.label}</span>
    </MonitoringNavLink>
  );
}

export function DashboardFloatingDock({ fullNavigation = false }: { fullNavigation?: boolean }) {
  const active = useActiveDestination();
  const menu = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => { if (menu.current) menu.current.open = false; };
  return (
    <nav className="dp-mobile-nav" aria-label="Navigation principale">
      {primary.map(item => (
        <NavigationItem key={item.key} item={item} active={active === item.key} fullNavigation={fullNavigation} short onClick={closeMenu} />
      ))}
      <details className="dp-more" ref={menu} onKeyDown={event => {
        if (event.key === "Escape" && menu.current?.open) {
          closeMenu();
          menu.current?.querySelector("summary")?.focus();
        }
      }}>
        <summary className="dp-nav-link">
          <CircleEllipsis aria-hidden="true" size={19} />
          <span>Plus</span>
        </summary>
        <div className="dp-more-panel">
          <p>Explorer DigitPro</p>
          {secondary.map(item => (
            <NavigationItem key={item.key} item={item} active={active === item.key} fullNavigation={fullNavigation} onClick={closeMenu} />
          ))}
        </div>
      </details>
    </nav>
  );
}

export function DashboardDesktopSidebar({ fullNavigation = false }: { fullNavigation?: boolean }) {
  const active = useActiveDestination();
  return (
    <aside className="dp-sidebar">
      <MonitoringNavLink href="/dashboard" fullNavigation={fullNavigation} className="dp-sidebar-brand" aria-label="DigitPro Monitoring, accueil">
        <span className="dp-brand-mark" aria-hidden="true"><Activity size={21} strokeWidth={2.2} /></span>
        <span><strong>DigitPro</strong><small>MONITORING</small></span>
      </MonitoringNavLink>
      <nav className="dp-desktop-nav" aria-label="Navigation principale">
        {[{ title: "Professionnel", entries: professional }, { title: "Personnel", entries: personal }].map(group => (
          <div className="dp-nav-group" key={group.title}>
            <p>{group.title}</p>
            {group.entries.map(item => (
              <NavigationItem key={item.key} item={item} active={active === item.key} fullNavigation={fullNavigation} />
            ))}
          </div>
        ))}
        <div className="dp-nav-group dp-nav-tools">
          <p>Espace de travail</p>
          {tools.map(item => <NavigationItem key={item.key} item={item} active={active === item.key} fullNavigation={fullNavigation} />)}
        </div>
      </nav>
      <div className="dp-sidebar-foot">
        <span><span aria-hidden="true" /> DigitPro Consulting</span>
        <ArrowUpRight size={14} aria-hidden="true" />
      </div>
    </aside>
  );
}

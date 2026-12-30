"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, type ComponentProps, type MouseEvent } from "react";
import {
  Activity, Building2, CircleEllipsis, CreditCard, House, Landmark, LoaderCircle,
  Navigation, Settings, ShoppingBasket, Sparkles, TrendingUp, Wallet, type LucideIcon
} from "lucide-react";
import { useOptionalDashboardSection } from "@/components/dashboard/DashboardSectionContext";

type Destination = { key: string; href: string; label: string; short?: string; icon: LucideIcon };
const professional: Destination[] = [
  { key: "full", href: "/dashboard", label: "Vue d’ensemble", short: "Accueil", icon: House },
  { key: "activite", href: "/dashboard?section=activite", label: "Activité", icon: Activity },
  { key: "valeur", href: "/dashboard?panel=valeur-reelle", label: "Valeur réelle", short: "Analyse", icon: Wallet },
  { key: "sasu-is", href: "/dashboard?section=sasu-is", label: "SASU IS 2027", icon: Landmark },
  { key: "sasu", href: "/dashboard?section=sasu", label: "Flux de la SASU", icon: CreditCard },
  { key: "impots", href: "/dashboard?section=impots", label: "Fiscalité", icon: Landmark }
];
const personal: Destination[] = [
  { key: "pilote", href: "/dashboard?section=pilote", label: "Budget personnel", short: "Budget", icon: Navigation },
  { key: "invest", href: "/dashboard?section=invest", label: "Investissements", icon: TrendingUp },
  { key: "courses", href: "/dashboard?section=courses", label: "Courses", icon: ShoppingBasket },
  { key: "lmnp", href: "/dashboard?panel=lmnp", label: "Immobilier LMNP", icon: Building2 }
];
const tools: Destination[] = [
  { key: "chat", href: "/dashboard?section=chat", label: "Assistant", icon: Sparkles },
  { key: "parametres", href: "/parametres", label: "Réglages", icon: Settings }
];
const primary = [professional[0], professional[2], professional[1], personal[0]];
const menuGroups = [
  { label: "Professionnel", items: professional.slice(3) },
  { label: "Personnel", items: personal.filter(item => item.key !== "pilote") },
  { label: "Outils", items: tools }
];
const secondary = menuGroups.flatMap(group => group.items);

export function MonitoringNavLink({
  href,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const section = useOptionalDashboardSection();
  const onNavigation = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.altKey || event.shiftKey || !section?.canNavigateWithinDashboard(href)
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
  item, active, short, onClick
}: {
  item: Destination; active: boolean; short?: boolean; onClick?: () => void;
}) {
  const warm = () => {
    if (item.key === "sasu-is") void import("./SasuIsSection").catch(() => {});
    if (item.key === "pilote") void import("./PiloteSection").catch(() => {});
    if (item.key === "activite") void import("./BillableDaysCalendarBlock").catch(() => {});
    if (item.key === "valeur") void import("./ValeurReelleClient").catch(() => {});
  };
  return (
    <MonitoringNavLink
      onPointerEnter={warm} onFocus={warm}
      href={item.href}
      className="dp-nav-link"
      aria-current={active ? "page" : undefined}
      title={item.label}
      onClick={onClick}
    >
      <DestinationIcon icon={item.icon} size={short ? 22 : 18} active={active} />
      <span>{short && item.short ? item.short : item.label}</span>
    </MonitoringNavLink>
  );
}

function DestinationIcon({ icon: Icon, size, active }: { icon: LucideIcon; size: number; active: boolean }) {
  const { pending } = useLinkStatus();
  return pending
    ? <LoaderCircle aria-hidden="true" size={size} className="motion-safe:animate-spin" />
    : <Icon aria-hidden="true" size={size} strokeWidth={active ? 2.1 : 1.8} />;
}

export function DashboardFloatingDock() {
  const active = useActiveDestination();
  const menu = useRef<HTMLDetailsElement>(null);
  const index = primary.findIndex(item => item.key === active);
  useEffect(() => {
    const dismiss = (event: Event) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  const closeMenu = () => { if (menu.current) menu.current.open = false; };
  return (
    <>
    <aside className="dp-desktop-sidebar" aria-label="Espace DigitPro">
      <MonitoringNavLink href="/dashboard" className="dp-sidebar-brand">
        <span className="dp-brand-mark"><Activity size={21} aria-hidden="true" /></span>
        <span><strong>DigitPro<span>.</span></strong><small>MONITORING</small></span>
      </MonitoringNavLink>
      <nav aria-label="Navigation principale sur ordinateur" className="dp-sidebar-groups">
        {[{ label: "Professionnel", items: professional }, { label: "Personnel", items: personal }, { label: "Outils", items: tools }].map(group => (
          <div className="dp-sidebar-group" key={group.label} role="group" aria-label={group.label}>
            <p>{group.label}</p>
            {group.items.map(item => <NavigationItem key={item.key} item={item} active={active === item.key} />)}
          </div>
        ))}
      </nav>
      <div className="dp-sidebar-footer"><span className="dp-sidebar-dot" aria-hidden="true" /> DigitPro Consulting</div>
    </aside>
    <nav className="dp-floating-dock" aria-label="Navigation principale">
      <span className="dp-lens" aria-hidden style={{ transform: `translateX(${(index < 0 ? 4 : index) * 100}%)` }} />
      {primary.map(item => (
        <NavigationItem key={item.key} item={item} active={active === item.key} short onClick={closeMenu} />
      ))}
      <details className="dp-more" data-active={secondary.some(item => item.key === active)} ref={menu} onKeyDown={event => {
        if (event.key === "Escape" && menu.current?.open) {
          closeMenu();
          menu.current?.querySelector("summary")?.focus();
        }
      }}>
        <summary className="dp-nav-link" title="Explorer DigitPro">
          <CircleEllipsis aria-hidden="true" size={22} />
          <span>Plus</span>
        </summary>
        <div className="dp-more-panel">
          <div className="dp-sheet-heading"><strong>Explorer</strong><button type="button" onClick={() => {
            closeMenu();
            menu.current?.querySelector("summary")?.focus();
          }}>Fermer</button></div>
          <div className="dp-more-groups">
            {menuGroups.map(group => (
              <div key={group.label} role="group" aria-label={group.label} className="dp-more-group">
                <p>{group.label}</p>
                {group.items.map(item => (
                  <NavigationItem key={item.key} item={item} active={active === item.key} onClick={closeMenu} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </details>
    </nav>
    </>
  );
}

"use client";

import { ArrowUpRight, CalendarCheck, Landmark, Navigation, Wallet } from "lucide-react";
import { MonitoringNavLink } from "./DashboardFloatingDock";

const shortcuts = [
  { title: "Réserves IS", detail: "Anticiper 2027", href: "/dashboard?section=sasu-is", Icon: Landmark, tone: "mint" },
  { title: "Activité", detail: "Jours & factures", href: "/dashboard?section=activite", Icon: CalendarCheck, tone: "blue" },
  { title: "Valeur réelle", detail: "Après charges", href: "/dashboard?panel=valeur-reelle", Icon: Wallet, tone: "violet" },
  { title: "Mon budget", detail: "Dépenses perso", href: "/dashboard?section=pilote", Icon: Navigation, tone: "sand" },
] as const;

export function DashboardQuickAccess() {
  return (
    <section className="dp-quick-access" aria-labelledby="dp-quick-title">
      <h2 id="dp-quick-title">Accès rapides</h2>
      <div className="dp-quick-grid">
        {shortcuts.map(({ title, detail, href, Icon, tone }) => (
          <MonitoringNavLink className="dp-quick-link" key={href} href={href} data-tone={tone}>
            <span className="dp-quick-icon"><Icon size={20} aria-hidden="true" /></span>
            <span className="dp-quick-copy"><strong>{title}</strong><small>{detail}</small></span>
            <ArrowUpRight className="dp-quick-arrow" size={16} aria-hidden="true" />
          </MonitoringNavLink>
        ))}
      </div>
    </section>
  );
}

"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Activity, ArrowLeftRight, ArrowUpRight, FlaskConical, LayoutDashboard, LockKeyhole } from "lucide-react";
import { useOptionalDashboardSection } from "./DashboardSectionContext";
import { MonitoringNavLink } from "./DashboardFloatingDock";

const copy = {
  full: { title: "Vue d’ensemble", description: "Trésorerie, activité et échéances : l’essentiel pour piloter DigitPro." },
  activite: { title: "Activité", description: "Suivez vos jours facturés, vos déplacements et votre objectif annuel." },
  valeur: { title: "Valeur réelle", description: "Ce qu’il reste de l’activité, après charges et provisions." },
  "sasu-is": { title: "SASU IS 2027", description: "Des jours travaillés au résultat après charges et impôt." },
  sasu: { title: "Flux de la SASU", description: "Analysez les entrées et les dépenses de votre société." },
  private: { title: "Flux personnels", description: "Retrouvez vos entrées et sorties personnelles." },
  impots: { title: "Fiscalité", description: "Conservez une vue claire sur vos provisions et dettes fiscales." },
  pilote: { title: "Budget personnel", description: "Vos dépenses essentielles, vos budgets et ce qu’il reste." },
  courses: { title: "Courses", description: "Suivez vos achats et vos habitudes au fil des mois." },
  invest: { title: "Investissements", description: "Une vue consolidée pour suivre vos investissements." },
  chat: { title: "Assistant", description: "Faites le point sur vos finances du quotidien." },
  lmnp: { title: "Immobilier LMNP", description: "Suivez la performance et les charges de votre location." }
};

export function MonitoringPageHeader({ demoMode, lmnp, controls }: { demoMode: boolean; lmnp: boolean; controls?: ReactNode }) {
  const context = useOptionalDashboardSection();
  const section = lmnp ? "lmnp" : context?.section ?? "full";
  const { title, description } = copy[section];
  const personal = ["private", "pilote", "invest", "courses", "lmnp"].includes(section);
  const StatusIcon = demoMode ? FlaskConical : LockKeyhole;
  return (
    <header className="dp-page-header" data-section={section}>
      <div className="dp-topbar">
        <div className="dp-breadcrumb">
          <span className="dp-mobile-brand" aria-hidden="true"><Activity size={16} strokeWidth={2.2} /></span>
          <span>DigitPro</span><span className="dp-breadcrumb-slash" aria-hidden="true">/</span>
          <span className="dp-breadcrumb-scope">{personal ? "Espace personnel" : "Espace professionnel"}</span>
        </div>

        <div className="dp-topbar-controls">
          <Link className="dp-workspace-selector" href="/espaces" prefetch={false} aria-label="Changer d’espace" title="Changer d’espace">
            <ArrowLeftRight size={17} aria-hidden="true" /><span>Espaces</span>
          </Link>
          {controls}
        </div>
      </div>
      <div className="dp-page-heading">
        <div className="dp-page-title">
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="dp-page-actions">
          <span className="dp-status" data-demo={demoMode}><StatusIcon size={15} aria-hidden="true" />{demoMode ? "Données fictives" : "Espace privé"}</span>
          {section === "full" ? (
            <MonitoringNavLink className="dp-command" href="/dashboard?section=activite">
              <LayoutDashboard size={16} aria-hidden="true" /><span>Voir l’activité</span><ArrowUpRight size={14} aria-hidden="true" />
            </MonitoringNavLink>
          ) : null}
        </div>
      </div>
    </header>
  );
}

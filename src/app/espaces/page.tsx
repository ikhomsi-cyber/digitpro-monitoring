import Link from "next/link";
import { Activity, ArrowRight, BriefcaseBusiness, ShieldCheck } from "lucide-react";

export const metadata = { title: "Choisir un espace | DigitPro" };

export default function WorkspacesPage() {
  return (
    <main className="workspace-picker">
      <div className="workspace-picker-inner">
        <p className="ws-kicker"><span className="ws-picker-brand"><Activity size={19} aria-hidden="true" /></span> DIGITPRO</p>
        <h1>Choisir un espace</h1>
        <p className="ws-picker-intro">Choisissez ce que vous voulez consulter. Vous pouvez changer d’espace à tout moment.</p>
        <div className="ws-picker-options">
          <Link href="/dashboard" prefetch={false} className="ws-picker-option">
            <span className="ws-picker-icon"><Activity size={24} aria-hidden="true" /></span>
            <strong>DigitPro Monitoring</strong>
            <span>Trésorerie, activité, fiscalité et budget.</span>
            <span className="ws-picker-action">Ouvrir DigitPro <ArrowRight size={17} aria-hidden="true" /></span>
          </Link>
          <Link href="/hiway" prefetch={false} className="ws-picker-option ws-picker-hiway">
            <span className="ws-picker-icon"><BriefcaseBusiness size={24} aria-hidden="true" /></span>
            <strong>Espace Hiway</strong>
            <span>Comptabilité et facturation, dans un espace dédié.</span>
            <span className="ws-picker-action">Ouvrir Hiway <ArrowRight size={17} aria-hidden="true" /></span>
          </Link>
        </div>
        <p className="ws-picker-foot"><ShieldCheck size={17} aria-hidden="true" /> Deux espaces, une seule session DigitPro.</p>
      </div>
    </main>
  );
}

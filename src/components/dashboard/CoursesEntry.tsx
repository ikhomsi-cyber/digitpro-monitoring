"use client";
import { PersonalPageSkeleton } from "./PersonalPageSkeleton";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChartNoAxesCombined, ShoppingBasket } from "lucide-react";
import { GroceriesSection } from "./GroceriesSection";
import { useDashboardSection } from "./DashboardSectionContext";
import { useDashboardDummyData } from "./DashboardDisplayFormatContext";

const Drive = dynamic(() => import("./drive/drive"), {
  ssr: false,
  loading: () => (
    <div role="status" className="p-6 text-sm">
      Ouverture du panier…
    </div>
  ),
});
type CoursesProps = { demoMode: boolean; ownerId?: string };

export function CoursesContent({ demoMode, ownerId }: CoursesProps) {
  const { searchParams } = useDashboardSection();
  const masked = useDashboardDummyData();
  const drive = searchParams.get("view") === "drive";
  const scope = demoMode || masked ? undefined : ownerId;
  return (
    <>
      <nav aria-label="Vues des courses" className="mb-4 flex justify-center">
        <div className="inline-flex gap-1 rounded-full bg-[var(--dp-accent-soft)] p-1">
          {[
            {
              active: !drive,
              href: "/dashboard?section=courses",
              title: "Mes dépenses",
              Icon: ChartNoAxesCombined,
            },
            {
              active: drive,
              href: "/dashboard?section=courses&view=drive",
              title: "Mon Drive",
              Icon: ShoppingBasket,
            },
          ].map(({ active, href, title, Icon }) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold ${active ? "bg-[var(--dp-surface)] text-[var(--dp-accent)] shadow-sm" : "text-[var(--dp-muted)]"}`}
            >
              <Icon size={16} aria-hidden="true" />
              {title}
            </Link>
          ))}
        </div>
      </nav>
      {drive ? (
        <Drive key={scope ?? "demo"} ownerId={scope} />
      ) : (
        <GroceriesSection demoMode={demoMode} />
      )}
    </>
  );
}

/** Direct Courses entry avoids loading bank history and unrelated dashboard modules. */
export function CoursesEntry({ demoMode, ownerId }: CoursesProps) {
  const router = useRouter();
  const { section } = useDashboardSection();
  useEffect(() => {
    if (section !== "courses") router.refresh();
  }, [section, router]);
  useEffect(() => {
    document.documentElement.dataset.digitproDashboardReady = "1";
    window.dispatchEvent(new Event("digitpro:dashboard-ready"));
  }, []);
  return section === "courses" ? (
    <CoursesContent demoMode={demoMode} ownerId={ownerId} />
  ) : (
    <PersonalPageSkeleton kind={section === "invest" ? "invest" : "pilote"} />
  );
}

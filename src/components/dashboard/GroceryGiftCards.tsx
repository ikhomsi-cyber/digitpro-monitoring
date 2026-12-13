"use client";

import { ExternalLink, Gift, LockKeyhole, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  createGiftVault, giftCardExpiryStatus, giftCardSchema, GIFT_CARD_ISSUERS, MAX_CARDS,
  MIN_PASSPHRASE, openGiftVault, parseGiftBalance, sealGiftCards, validGiftDate, vaultStorageKey,
  type GiftCard
} from "@/lib/groceries/gift-card-vault";
import { useDashboardDummyData } from "./DashboardDisplayFormatContext";

type Session = Awaited<ReturnType<typeof openGiftVault>>["session"];
type Draft = { issuer: GiftCard["issuer"]; label: string; number: string; pin: string; balance: string; expiry: string };
const emptyDraft: Draft = { issuer: "carrefour", label: "", number: "", pin: "", balance: "", expiry: "" };
const money = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const parisDay = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());
const frenchDay = (day: string) => day.split("-").reverse().join("/");
const field = "min-h-11 w-full rounded-xl border border-[var(--dp-line)] bg-[var(--dp-surface)] px-3 text-base text-[var(--dp-ink)]";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--dp-line)] px-3 text-xs font-semibold text-[var(--dp-ink)] disabled:opacity-50";
const accent = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#12577f] px-4 text-sm font-semibold text-white disabled:opacity-50";

export function GroceryGiftCards({ ownerId, demoMode }: { ownerId?: string; demoMode: boolean }) {
  const masked = useDashboardDummyData();
  return (
    <section className="dp-panel space-y-3" aria-labelledby="gift-cards-heading">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]"><Gift size={19} aria-hidden="true" /></span>
        <div><h2 id="gift-cards-heading" className="dp-panel-title">Cartes cadeaux</h2>
          <p className="text-xs text-[var(--dp-muted)]">Carrefour, Illicado et autres enseignes</p></div>
      </div>
      {!ownerId || demoMode || masked
        ? <p className="text-sm text-[var(--dp-muted)]">Disponible dans ton compte, en mode données réelles.</p>
        : <GiftVault key={ownerId} scope={vaultStorageKey(ownerId)} />}
    </section>
  );
}

function GiftVault({ scope }: { scope: string }) {
  const [exists, setExists] = useState<boolean | null>(null);
  const [cards, setCards] = useState<GiftCard[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [showCodes, setShowCodes] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const session = useRef<Session | null>(null);
  const sealed = useRef<string | null>(null);
  const generation = useRef(0);
  const busyRef = useRef(false);

  const lock = useCallback(() => {
    generation.current += 1;
    session.current = null;
    sealed.current = null;
    setUnlocked(false);
    setCards([]);
    setEditing(null);
    setDraft(emptyDraft);
    setShowCodes(false);
    setRemoveId(null);
    setPassphrase("");
    setConfirmPassphrase("");
    setError("");
  }, []);

  useEffect(() => {
    try { setExists(localStorage.getItem(scope) !== null); }
    catch { setError("Le stockage local est bloqué dans ce navigateur."); }
    const changed = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== scope && event.key !== null)) return;
      lock();
      try { setExists(localStorage.getItem(scope) !== null); }
      catch { setExists(null); }
      setError("Le coffre a changé dans un autre onglet. Déverrouille-le à nouveau.");
    };
    window.addEventListener("storage", changed);
    window.addEventListener("pagehide", lock);
    return () => {
      generation.current += 1;
      session.current = null;
      sealed.current = null;
      window.removeEventListener("storage", changed);
      window.removeEventListener("pagehide", lock);
    };
  }, [scope, lock]);

  useEffect(() => {
    if (!unlocked) return;
    let timer: ReturnType<typeof setTimeout>;
    let last = Date.now();
    const refresh = () => {
      const now = Date.now();
      if (now - last >= 300_000) { lock(); return; }
      last = now;
      clearTimeout(timer);
      timer = setTimeout(lock, 300_000);
    };
    const visible = () => { if (!document.hidden && Date.now() - last >= 300_000) lock(); };
    timer = setTimeout(lock, 300_000);
    window.addEventListener("pointerdown", refresh);
    window.addEventListener("keydown", refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", refresh);
      window.removeEventListener("keydown", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [unlocked, lock]);

  useEffect(() => {
    if (!showCodes) return;
    const timer = setTimeout(() => setShowCodes(false), 30_000);
    return () => clearTimeout(timer);
  }, [showCodes]);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || exists === null) return;
    if (!window.isSecureContext || !window.crypto?.subtle) {
      setError("Un navigateur compatible et une connexion HTTPS sont nécessaires.");
      return;
    }
    if (!exists && (passphrase.length < MIN_PASSPHRASE || passphrase !== confirmPassphrase)) {
      setError("Saisis deux fois la même phrase de passe, de 12 caractères minimum.");
      return;
    }
    const epoch = generation.current;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const current = localStorage.getItem(scope);
      if (exists !== (current !== null)) throw new Error("Vault changed");
      if (current !== null) {
        const opened = await openGiftVault(scope, passphrase, current);
        if (epoch !== generation.current || localStorage.getItem(scope) !== current) return;
        session.current = opened.session;
        sealed.current = current;
        setCards(opened.cards);
      } else {
        const created = await createGiftVault(scope, passphrase);
        if (epoch !== generation.current || localStorage.getItem(scope) !== null) return;
        localStorage.setItem(scope, created.sealed);
        session.current = created.session;
        sealed.current = created.sealed;
        setExists(true);
      }
      setUnlocked(true);
    } catch {
      if (epoch === generation.current) setError(exists
        ? "Impossible d’ouvrir le coffre. Vérifie la phrase de passe."
        : "Impossible de créer le coffre dans ce navigateur.");
    } finally {
      setPassphrase("");
      setConfirmPassphrase("");
      busyRef.current = false;
      setBusy(false);
    }
  }

  function cancelEdit() {
    setEditing(null);
    setDraft(emptyDraft);
    setShowCodes(false);
  }

  async function persist(next: GiftCard[]) {
    const key = session.current;
    const previous = sealed.current;
    if (!key || previous === null || busyRef.current) return false;
    const epoch = generation.current;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const encrypted = await sealGiftCards(scope, key, next);
      if (epoch !== generation.current) return false;
      if (localStorage.getItem(scope) !== previous) {
        lock();
        setError("Le coffre a changé. Déverrouille-le avant de réessayer.");
        return false;
      }
      localStorage.setItem(scope, encrypted);
      sealed.current = encrypted;
      setCards(next);
      return true;
    } catch {
      if (epoch === generation.current) setError("Impossible d’enregistrer la modification. Les cartes précédentes n’ont pas été remplacées.");
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function beginEdit(card?: GiftCard) {
    setDraft(card ? {
      issuer: card.issuer, label: card.issuer === "other" ? card.label : "", number: card.number,
      pin: card.pin, balance: card.balanceCents === null ? "" : (card.balanceCents / 100).toFixed(2).replace(".", ","), expiry: card.expiry
    } : emptyDraft);
    setError("");
    setEditing(card?.id ?? "new");
    setRemoveId(null);
    setShowCodes(false);
  }

  async function submitCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busyRef.current) return;
    const old = cards.find(card => card.id === editing);
    let balance: number | null;
    try { balance = parseGiftBalance(draft.balance); } catch (e) { setError((e as Error).message); return; }
    if (draft.expiry && !validGiftDate(draft.expiry)) { setError("Vérifie la date d’expiration."); return; }
    const parsed = giftCardSchema.safeParse({
      id: old?.id ?? crypto.randomUUID(), issuer: draft.issuer,
      label: draft.issuer === "other" ? draft.label : GIFT_CARD_ISSUERS[draft.issuer].label,
      number: draft.number.replace(/[\s-]/g, ""), pin: draft.pin.trim(), balanceCents: balance, expiry: draft.expiry,
      checked: balance === null ? "" : old?.balanceCents === balance ? old.checked : parisDay()
    });
    if (!parsed.success) { setError("Vérifie l’enseigne, le numéro (au moins 4 caractères) et le PIN."); return; }
    const card = parsed.data;
    if (cards.some(item => item.id !== card.id && item.issuer === card.issuer &&
      (card.issuer !== "other" || item.label.toLowerCase() === card.label.toLowerCase()) &&
      item.number.toUpperCase() === card.number.toUpperCase())) {
      setError("Cette carte est déjà enregistrée."); return;
    }
    if (await persist(old ? cards.map(item => item.id === old.id ? card : item) : [...cards, card])) cancelEdit();
  }

  const today = parisDay();
  return <>
    {!unlocked && exists !== null ? (
      <form className="space-y-3" onSubmit={unlock} autoComplete="off">
        <p className="text-sm text-[var(--dp-muted)]">Les cartes sont chiffrées et gardées sur ce navigateur uniquement. Garde ta phrase de passe : elle n’est ni envoyée ni récupérable.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold">Phrase de passe
            <input className={field} type="password" autoComplete={exists ? "current-password" : "new-password"} maxLength={200} required value={passphrase} onChange={e => setPassphrase(e.target.value)} />
          </label>
          {!exists && <label className="space-y-1 text-xs font-semibold">Confirmer la phrase de passe
            <input className={field} type="password" autoComplete="new-password" maxLength={200} required value={confirmPassphrase} onChange={e => setConfirmPassphrase(e.target.value)} />
          </label>}
        </div>
        <button className={button} disabled={busy} type="submit"><LockKeyhole size={15} aria-hidden="true" />{busy ? "Ouverture…" : exists ? "Déverrouiller" : "Créer le coffre"}</button>
      </form>
    ) : unlocked ? (
      <>
        <p className="text-sm text-[var(--dp-muted)]">Solde et expiration à renseigner après vérification auprès de l’enseigne. Pas de mise à jour automatique.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={accent} disabled={busy || cards.length >= MAX_CARDS || editing !== null} onClick={() => beginEdit()}><Plus size={16} aria-hidden="true" />Ajouter une carte</button>
          <button type="button" className={button} onClick={lock}><LockKeyhole size={15} aria-hidden="true" />Verrouiller</button>
        </div>
        {editing && <form className="space-y-3 rounded-xl border border-[var(--dp-line)] p-3" onSubmit={submitCard} autoComplete="off">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold">Enseigne
              <select className={field} value={draft.issuer} onChange={e => setDraft({ ...draft, issuer: e.target.value as Draft["issuer"] })}>
                {Object.entries(GIFT_CARD_ISSUERS).map(([id, issuer]) => <option key={id} value={id}>{issuer.label}</option>)}
              </select>
            </label>
            {draft.issuer === "other" && <label className="space-y-1 text-xs font-semibold">Nom de l’enseigne
              <input className={field} required maxLength={64} value={draft.label} onChange={e => setDraft({ ...draft, label: e.target.value })} />
            </label>}
            <label className="space-y-1 text-xs font-semibold">Numéro de carte
              <input className={field} type={showCodes ? "text" : "password"} inputMode={draft.issuer === "other" ? "text" : "numeric"} autoComplete="off" spellCheck={false} required maxLength={60} value={draft.number} onChange={e => setDraft({ ...draft, number: e.target.value })} />
            </label>
            <label className="space-y-1 text-xs font-semibold">PIN / code de sécurité
              <input className={field} type={showCodes ? "text" : "password"} inputMode={draft.issuer === "other" ? "text" : "numeric"} autoComplete="off" spellCheck={false} required maxLength={24} value={draft.pin} onChange={e => setDraft({ ...draft, pin: e.target.value })} />
            </label>
            <label className="space-y-1 text-xs font-semibold">Solde (€)
              <input className={field} inputMode="decimal" maxLength={10} placeholder="Non renseigné" value={draft.balance} onChange={e => setDraft({ ...draft, balance: e.target.value })} />
            </label>
            <label className="space-y-1 text-xs font-semibold">Date d’expiration
              <input className={field} type="date" min="1900-01-01" max="9999-12-31" value={draft.expiry} onChange={e => setDraft({ ...draft, expiry: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={button} aria-pressed={showCodes} onClick={() => setShowCodes(!showCodes)}>{showCodes ? "Masquer les codes" : "Afficher les codes"}</button>
            {GIFT_CARD_ISSUERS[draft.issuer].url && <a className={button} href={GIFT_CARD_ISSUERS[draft.issuer].url!} target="_blank" rel="noopener noreferrer">Vérifier chez l’enseigne <ExternalLink size={14} aria-hidden="true" /></a>}
            <button type="button" className={button} disabled={busy} onClick={cancelEdit}>Annuler</button>
            <button type="submit" className={accent} disabled={busy}>Enregistrer</button>
          </div>
        </form>}
        {!cards.length && !editing && <p className="text-sm text-[var(--dp-muted)]">Aucune carte enregistrée.</p>}
        {!!cards.length && <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(card => {
            const status = giftCardExpiryStatus(card.expiry, today);
            const url = GIFT_CARD_ISSUERS[card.issuer].url;
            return <li key={card.id} className="min-w-0 space-y-2 rounded-xl border border-[var(--dp-line)] p-3">
              <div><h3 className="break-words font-semibold">{card.label}</h3><p className="text-xs text-[var(--dp-muted)]">Carte •••• {card.number.slice(-Math.min(4, card.number.length - 1))}</p></div>
              <dl className="space-y-2">
                <div><dt className="text-xs text-[var(--dp-muted)]">Solde renseigné</dt>
                  <dd className="text-lg font-semibold tabular-nums">{card.balanceCents === null ? "Non renseigné" : money.format(card.balanceCents / 100)}</dd>
                  {card.checked && <dd className="text-xs text-[var(--dp-muted)]">Mis à jour le {frenchDay(card.checked)}</dd>}</div>
                <div><dt className="text-xs text-[var(--dp-muted)]">Expiration</dt>
                  <dd className="text-sm">{card.expiry ? frenchDay(card.expiry) : "Non renseignée"}
                    {status === "soon" && <span className="ml-2 text-xs font-semibold text-amber-700 dark:text-amber-300">Expire bientôt</span>}
                    {status === "expired" && <span className="ml-2 text-xs font-semibold text-rose-700 dark:text-rose-300">Expirée</span>}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <button className={button} type="button" disabled={busy || editing !== null} onClick={() => beginEdit(card)}>Modifier</button>
                {url && <a className={button} href={url} target="_blank" rel="noopener noreferrer">Vérifier <ExternalLink size={13} aria-hidden="true" /></a>}
                <button className={button} type="button" aria-label={`Supprimer la carte ${card.label} de ce coffre`} disabled={busy || editing !== null} onClick={() => setRemoveId(card.id)}>Supprimer</button>
              </div>
              {removeId === card.id && <div className="space-y-2 rounded-lg border border-[var(--dp-line)] p-2">
                <p className="text-xs text-[var(--dp-muted)]">Retirer cette carte du coffre ? La carte chez l’enseigne n’est pas annulée.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} disabled={busy} onClick={() => setRemoveId(null)}>Annuler</button>
                  <button type="button" className={button} disabled={busy} onClick={async () => { if (await persist(cards.filter(item => item.id !== card.id))) setRemoveId(null); }}>Confirmer la suppression</button>
                </div>
              </div>}
            </li>;
          })}
        </ul>}
      </>
    ) : !error ? <p className="text-sm text-[var(--dp-muted)]">Chargement du coffre…</p> : null}
    {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
  </>;
}

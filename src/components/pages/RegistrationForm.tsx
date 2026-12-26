"use client";

import { useEffect, useId, useState } from "react";
import { ArrowSquareOut, Check, Copy } from "@phosphor-icons/react";
import {
  activeLink,
  feeDeadlines,
  fees,
  formatFee,
  paymentPortal,
  portalCategory,
  registrationCategories,
  registrationWindows,
  type LinkKey,
  type Region,
  type RegistrationCategory,
} from "@/content/fees";
import { keep } from "@/lib/keep";

type Affiliation = "" | "christ" | "non-christ";
type Origin = "" | "national" | "international";

const control =
  "h-12 w-full rounded-[14px] bg-white px-4 text-ink ring-1 ring-ink/15 outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-brand-ink";

/** A select with the site's chevron, since the native arrow differs per browser. */
function Select({ id, value, onChange, children, required }: { id: string; value: string; onChange: (v: string) => void; children: React.ReactNode; required?: boolean }) {
  return (
    <div className="relative">
      <select id={id} value={value} required={required} onChange={(e) => onChange(e.target.value)} className={`${control} appearance-none pr-11 ${value ? "" : "text-muted"}`}>
        {children}
      </select>
      <svg aria-hidden viewBox="0 0 12 8" className="pointer-events-none absolute top-1/2 right-4 w-3 -translate-y-1/2 text-ink/60">
        <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function Row({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="mt-2 text-sm text-muted">{hint}</p>}
    </div>
  );
}

const fmtDate = (iso: string) => new Date(iso + "T12:00:00+05:30").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/**
 * Registration finder: affiliation, where the delegate joins from, and category. Those three set the fee for the
 * window open now and the exact entry to pick on the payment portal, with the steps through it.
 * Nothing is collected here: the portal takes the delegate's details and payment.
 */
export function RegistrationForm() {
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const [affiliation, setAffiliation] = useState<Affiliation>("");
  const [origin, setOrigin] = useState<Origin>("");
  const [category, setCategory] = useState<RegistrationCategory | "">("");
  // The open window depends on today's date, so it is worked out in the browser, not at build time.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => setNow(Date.now()), []);

  const christ = affiliation === "christ";
  const region: Region | null = christ ? "christ" : affiliation === "non-christ" && origin ? origin : null;
  const row = category ? fees.find((f) => f.category === registrationCategories.find((c) => c.v === category)!.row)! : null;
  const link = now === null || !affiliation ? null : activeLink(christ, now);
  const tier = link === "regular" ? "regular" : "early";
  const fee = row && region ? (region === "christ" ? row.christ : row[region][tier]) : undefined;
  const payOpen = typeof fee === "number" && !!region && (link === "christ" || link === "early" || link === "regular");

  // Phones stack form, fee, steps. From lg the steps sit under the short form, beside the fee panel.
  return (
    <div className="grid gap-3 lg:grid-cols-[1.25fr_1fr] lg:items-start">
      <form
        noValidate
        onSubmit={(e) => e.preventDefault()}
        className="grid gap-6 rounded-[var(--radius-l)] bg-white p-[clamp(24px,3vw,48px)] ring-1 ring-ink/5 lg:col-start-1 lg:row-start-1"
      >
        <h2 className="t-h3">Find Your Fee</h2>
        <p className="-mt-3 text-sm text-muted">Answer these to see your fee. Your details and payment are taken on the bank&rsquo;s portal.</p>
        <Row label="Affiliation" htmlFor={id("affiliation")}>
          <Select id={id("affiliation")} value={affiliation} required onChange={(v) => setAffiliation(v as Affiliation)}>
            <option value="" disabled>Select affiliation</option>
            <option value="christ">CHRIST Affiliated</option>
            <option value="non-christ">Non-CHRIST Affiliated</option>
          </Select>
        </Row>

        {affiliation === "non-christ" && (
          <Row label="Joining From" htmlFor={id("origin")} hint="Foreign delegates pay in USD.">
            <Select id={id("origin")} value={origin} required onChange={(v) => setOrigin(v as Origin)}>
              <option value="" disabled>Select country group</option>
              <option value="national">India (National Delegate)</option>
              <option value="international">Outside India (Foreign Delegate)</option>
            </Select>
          </Row>
        )}

        <Row label="Category" htmlFor={id("category")}>
          <Select id={id("category")} value={category} required onChange={(v) => setCategory(v as RegistrationCategory)}>
            <option value="" disabled>Select category</option>
            {registrationCategories.map((c) => (
              <option key={c.v} value={c.v}>
                {c.label}
              </option>
            ))}
          </Select>
        </Row>
      </form>

      <Summary fee={fee} region={region} portalEntry={region && category ? portalCategory(region, category) : null} link={link} tier={tier} />
      {payOpen && <HowToPay amount={formatFee(fee, region)} />}
    </div>
  );
}

function Summary({ fee, region, portalEntry, link, tier }: { fee: number | null | undefined; region: Region | null; portalEntry: string | null; link: LinkKey | "soon" | "closed" | null; tier: "early" | "regular" }) {
  const notApplicable = fee === null;

  let body: React.ReactNode;
  if (link === "closed") {
    body = <p className="text-ink/75">Registration for IIC 2027 has closed. Write to the organisers if you still need to register.</p>;
  } else if (fee === undefined || !region) {
    body = <p className="text-ink/70">Choose your affiliation and category to see your fee and how to pay.</p>;
  } else if (notApplicable) {
    body = <p className="text-ink/75">This category is not offered to CHRIST-affiliated delegates. Choose another category, or write to the organisers if you are unsure.</p>;
  } else {
    const when = region === "christ" ? "One flat rate, GST excluded" : `${feeDeadlines[tier].label} \u00b7 ${keep(feeDeadlines[tier].display)}${region === "national" ? " \u00b7 GST included" : ""}`;
    body = (
      <>
        <p className="font-display text-[clamp(52px,5vw,80px)] leading-none font-semibold text-brand-deep [font-variant-numeric:lining-nums_tabular-nums]">{formatFee(fee, region)}</p>
        <p className="mt-3 text-ink/70">{when}</p>
      </>
    );
  }

  let action: React.ReactNode = null;
  if (fee !== undefined && region && !notApplicable && link) {
    if (link === "soon") {
      const k = region === "christ" ? "christ" : "early";
      action = <Note>Registration opens on {keep(fmtDate(registrationWindows[k].opens))}.</Note>;
    } else if (link !== "closed") {
      action = (
        <div className="mt-8">
          {portalEntry && <PortalEntry entry={portalEntry} />}
          <a href={paymentPortal.url} target="_blank" rel="noopener noreferrer" className="btn btn--brand mt-6">
            <span>Proceed to Payment</span>
            <span className="btn-tile" aria-hidden>
              <span className="grid place-items-center"><ArrowSquareOut size={17} weight="bold" /></span>
              <span className="grid place-items-center"><ArrowSquareOut size={17} weight="bold" /></span>
            </span>
          </a>
        </div>
      );
    }
  }

  return (
    <aside aria-live="polite" className="glow-bottom relative overflow-clip rounded-[var(--radius-l)] bg-brand-soft p-[clamp(24px,3vw,48px)] text-ink lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-stretch">
      {/* The panel runs the height of the form and the steps beside it; its contents stay in view while scrolling. */}
      <div className="lg:sticky lg:top-[calc(var(--header-h)+32px)]">
        <h2 className="t-h3 mb-6">Your Fee</h2>
        {body}
        {action}
      </div>
    </aside>
  );
}

/** The way through the FeeBook portal: campus, fee name, then the conference's own category. */
function HowToPay({ amount }: { amount: string }) {
  const B = ({ children }: { children: React.ReactNode }) => <b className="font-semibold text-ink">{children}</b>;
  const steps: React.ReactNode[] = [
    <>Open the payment portal with <B>Proceed to Payment</B> ({paymentPortal.name}, opens in a new tab).</>,
    <>In the first box, make sure <B>CHRIST (DEEMED TO BE UNIVERSITY) KENGERI CAMPUS</B> is selected.</>,
    <>In <B>Select Fee Name</B>, choose <B>CONFERENCE</B>. The <B>Select Category</B> box appears only after this.</>,
    <>
      In <B>Select Category</B>, choose the entry shown on this page. The conference&rsquo;s entries start with &ldquo;Intl. Interdisc. Conf.&rdquo;; ignore other events such as &ldquo;ECE ISSF Conf.&rdquo;.
    </>,
    <>Type the captcha code and press <B>Continue</B>.</>,
    <>Enter your details and pay {amount}.</>,
    <>Save the receipt. You can download it again later with <B>Get Receipt</B> on the portal.</>,
  ];
  return (
    <section aria-labelledby="how-to-pay" className="rounded-[var(--radius-l)] bg-white p-[clamp(24px,3vw,48px)] ring-1 ring-ink/5 lg:col-start-1 lg:row-start-2">
      <h2 id="how-to-pay" className="t-h3 mb-6">How to Pay</h2>
      <ol className="space-y-3.5 text-[15px] leading-relaxed text-ink/80">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3.5">
            <span aria-hidden className="mt-px grid size-7 flex-none place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-ink">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The portal's category name for this delegate, spelled exactly as the portal lists it, with a copy button. */
function PortalEntry({ entry }: { entry: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = () => {
    navigator.clipboard?.writeText(entry).then(() => setCopied(true), () => {});
  };
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-ink/70">Select this category on the portal</p>
      <div className="flex items-center gap-2 rounded-[14px] bg-white p-1.5 pl-4 ring-1 ring-brand/25">
        <code className="min-w-0 flex-1 py-2 font-[inherit] text-[14px] leading-snug font-medium text-brand-deep">
          {/* Wrap only after the underscores, so a word like "Faculty" never splits on a phone. */}
          {entry.split("_").map((part, i, all) => (
            <span key={i}>
              {part}
              {i < all.length - 1 && (
                <>
                  _<wbr />
                </>
              )}
            </span>
          ))}
        </code>
        <button
          type="button"
          onClick={copy}
          className="flex h-10 flex-none items-center gap-1.5 rounded-[10px] px-3 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-soft"
          aria-label={copied ? "Copied" : "Copy category name"}
        >
          {copied ? <Check size={16} weight="bold" /> : <Copy size={16} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => <p className="mt-6 rounded-[14px] bg-white/70 px-4 py-3 text-sm text-ink/80 ring-1 ring-ink/5">{children}</p>;

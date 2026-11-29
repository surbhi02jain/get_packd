import { Info, Check, X, CircleDashed, BadgeCheck, ShieldQuestion, Minus, Instagram, Star } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { inr, compact, money } from "@/lib/format";
import { useApp } from "@/context/AppState";

// One checklist line: what the listing says about it, and any amount added on top of the listed price. The icon says
// it in words too, for screen readers ("estimated" is an extra the operator charges on top, such as GST).
const LINE_WORDS = { included: "Included", partial: "Partly included", unknown: "Not listed", not_included: "Not included", estimated: "Extra, on top of the price" };
export function lineIcon(status, size = 14) {
  const icon = status === "included" ? <Check size={size} className="text-mint" aria-hidden />
    : status === "partial" ? <CircleDashed size={size} className="text-[#5f656b]" aria-hidden />
    : status === "unknown" ? <Minus size={size} className="text-muted-foreground" aria-hidden />
    : <X size={size} className="text-[#c9302a]" aria-hidden />;
  return <span className="inline-flex shrink-0">{icon}<span className="sr-only">{LINE_WORDS[status] ?? status}: </span></span>;
}
export const lineNote = (l, fmt = inr) => (l.amount ? `+ ${fmt(l.amount)} est.` : l.status === "unknown" ? "check with operator" : l.status === "not_included" ? "not included" : "included");

export function TruePricePopover({ card, testId }) {
  const { currency } = useApp();
  const inr = (n) => money(n, currency, true);
  const extra = card.true_price - card.price;
  const real = card.source === "import";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button data-testid={testId || `true-price-info-${card.dep_id}`} onClick={(e) => e.stopPropagation()} aria-label="How we calculated this"
          className="relative inline-grid h-5 w-5 place-items-center rounded-full text-muted-foreground transition-colors after:absolute after:-inset-2 after:content-[''] hover:bg-muted hover:text-foreground">
          <Info size={14} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 rounded-2xl p-4" onClick={(e) => e.stopPropagation()} data-testid="true-price-popover">
        <p className="font-display text-lg">How we calculated this</p>
        <p className="mt-1 text-xs text-muted-foreground">{real
          ? "The price comes from the operator's own page, exactly as they list it. When they say GST is extra, it's shown as \"+ 5% GST\" next to the price, as on their page."
          : "Every trip is normalised to the same checklist, from the meeting point onward. Anything excluded is estimated from our reference table."}</p>
        <div className="mt-3 space-y-1.5 text-sm">
          <Row label="Listed price" amount={inr(card.price)} />
          {card.breakdown.map((l) => (
            <div key={l.key} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                {lineIcon(l.status)}
                {l.label}
              </span>
              <span className={`font-mono text-xs ${l.amount ? "" : "text-muted-foreground"}`}>{lineNote(l, inr)}</span>
            </div>
          ))}
          <div className="perf my-2" />
          <Row label={<b>{real ? "Listed price" : "True total price"}</b>} amount={<b>{inr(card.true_price)}{card.gst_extra ? " + 5% GST" : ""}</b>} />
          {extra > 0 && <p className="text-xs text-muted-foreground">{real ? `${inr(extra)} GST the operator lists as extra.` : `${inr(extra)} of costs the listing didn't show.`}</p>}
          {card.flights_est > 0 && <p className="text-xs text-muted-foreground">Flights to the meeting point are not included (est. {inr(card.flights_est)} return, reference only).</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const Row = ({ label, amount }) => (
  <div className="flex items-center justify-between"><span>{label}</span><span className="font-mono text-xs">{amount}</span></div>
);

export function VerifiedStamp({ status, small }) {
  // "listed" operators come from the shared operator list; getPackd has not vetted them, so no stamp either way
  if (status === "listed") return null;
  if (status === "verified")
    return <span data-testid="verified-stamp" className={`stamp border-mint text-emerald-700 dark:text-emerald-300 ${small ? "" : "bg-emerald-50/70 dark:bg-emerald-950/40"}`}><BadgeCheck size={11} /> Verified</span>;
  return <span data-testid="unverified-stamp" className="stamp border-slate-400 text-slate-500"><ShieldQuestion size={11} /> {status === "pending" ? "Pending" : "Unverified"}</span>;
}

/** Instagram follower count for an operator: a sign of how big their audience is, not of quality. */
const SOURCES = { qoruz: "Qoruz", "instagram-api": "Instagram", manual: "entered by hand" };
const monthYear = (iso) => new Date(iso).toLocaleString("en-IN", { month: "short", year: "numeric" });
/** "as of Sep 2026 · Qoruz": when and where a follower figure comes from. */
export const followerNote = (at, source) => [at ? `as of ${monthYear(at)}` : null, SOURCES[source] ? (source === "manual" ? SOURCES[source] : `via ${SOURCES[source]}`) : null].filter(Boolean).join(" · ");

export function InstaCount({ handle, followers, at, source, full, plain, className = "" }) {
  if (!handle || followers == null) return null;
  const note = followerNote(at, source);
  const Tag = plain ? "span" : "a";
  return (
    <Tag {...(plain ? {} : { href: `https://www.instagram.com/${handle.replace("@", "")}/`, target: "_blank", rel: "noreferrer", onClick: (e) => e.stopPropagation() })} data-testid="instagram-followers"
      title={`${followers.toLocaleString("en-IN")} followers on Instagram (${handle})${note ? `, ${note}` : ""}. A sign of audience size, not a rating.`}
      className={`inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-coral ${className}`}>
      <Instagram size={12} /> <b className="font-semibold text-foreground">{compact(followers)}</b>{full ? " followers" : ""}
    </Tag>
  );
}

/** Star ratings from the operator's own Google Maps and Tripadvisor listings, each linking to the listing. */
export const RATING_SOURCES = { google: "Google Maps", tripadvisor: "Tripadvisor" };

// `plain` renders text instead of a link, for use inside something that is already a link
export function RatingBadges({ ratings, plain, className = "" }) {
  if (!ratings?.length) return null;
  const Tag = plain ? "span" : "a";
  return ratings.map((r) => (
    <Tag key={r.source} {...(plain ? {} : { href: r.url, target: "_blank", rel: "noreferrer", onClick: (e) => e.stopPropagation() })} data-testid={`rating-${r.source}`}
      title={`${r.rating} out of 5 from ${r.count.toLocaleString("en-IN")} reviews on ${RATING_SOURCES[r.source]}, as of ${monthYear(r.as_of)}`}
      className={`inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-coral ${className}`}>
      {r.source === "tripadvisor" && r.rating_image
        ? <img src={r.rating_image} alt={`${r.rating} of 5 bubbles`} className="h-3.5" />
        : <><Star size={12} className="fill-[#16181b] text-[#16181b]" /><b className="font-semibold text-foreground">{r.rating.toFixed(1)}</b></>}
      <span>({compact(r.count)})</span> <span>{RATING_SOURCES[r.source]}</span>
    </Tag>
  ));
}

export function AgeBar({ range, median }) {
  if (!range) return null;
  const pos = (a) => `${Math.max(0, Math.min(100, ((a - 18) / 55) * 100))}%`;
  return (
    <div className="w-full" title={`Ages ${range[0]}–${range[1]}, median ${median}`}>
      <div className="relative h-1.5 rounded-full bg-muted">
        <div className="absolute h-1.5 rounded-full bg-[#16181b]/60" style={{ left: pos(range[0]), width: `calc(${pos(range[1])} - ${pos(range[0])})` }} />
        <div className="absolute -top-[3px] h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white bg-midnight dark:border-midnight dark:bg-sand" style={{ left: pos(median) }} />
      </div>
      <p className="mt-1 font-mono text-[12px] text-muted-foreground">ages {range[0]}–{range[1]} · med {median}</p>
    </div>
  );
}

export function GenderBar({ split }) {
  if (!split) return null;
  const f = Math.round(split.female * 100);
  return (
    <div className="w-full" title={`${f}% women`}>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-sky-300/70">
        <div className="h-full bg-[#16181b]/70" style={{ width: `${f}%` }} />
      </div>
      <p className="mt-1 font-mono text-[12px] text-muted-foreground">{f}% women · {100 - f}% men</p>
    </div>
  );
}

export function Donut({ value, size = 120, color = "#16181b", label, sub }) {
  const r = size / 2 - 10, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#7dd3fc" strokeOpacity=".6" strokeWidth="12" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="12" strokeDasharray={`${c * value} ${c}`} strokeLinecap="round" />
      </g>
      <text x="50%" y="50%" textAnchor="middle" className="fill-current font-display text-xl">{label}</text>
      <text x="50%" y="64%" textAnchor="middle" className="fill-current text-[10px] opacity-60">{sub}</text>
    </svg>
  );
}

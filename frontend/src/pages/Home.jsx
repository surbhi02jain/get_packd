import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SearchBar, { useNarrow } from "@/components/SearchBar";
import TripPhoto from "@/components/TripPhoto";
import { useApp } from "@/context/AppState";
import { money } from "@/lib/format";
import { Reveal } from "@/components/Decor";
import { InkTitle, useInkPage } from "@/components/Ink";
// the 3D book (three.js) downloads on its own, so the headline and search show while it loads
const Sketchbook = lazy(() => import("@/components/Sketchbook"));
import Journal from "@/components/Journal";
import { http } from "@/lib/api";
import { SKETCHES } from "@/lib/sketches";
import { usePageTitle } from "@/lib/pageTitle";

const searchFor = (d) => `/search?q=${encodeURIComponent(d.destination)}`;

// ---------- hero ----------
const AUTO_MS = 5000;

const Chevron = ({ flip }) => (
  <svg viewBox="0 0 18 44" className="h-11 w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden>
    <path d={flip ? "M2 2 L16 22 L2 42" : "M16 2 L2 22 L16 42"} />
  </svg>
);

function Hero({ dests, stats }) {
  const ref = useRef(null);
  const nav = useNavigate();
  const reduced = useReducedMotion();
  const phone = useNarrow();
  // a landmark for every destination that has departures (lib/sketches.js), alternating between abroad and India
  const spreads = useMemo(() => {
    const by = new Map(dests.map((d) => [d.slug, d]));
    return SKETCHES.filter((s) => by.has(s.dest)).map((s) => {
      const d = by.get(s.dest);
      return {
        slug: s.id, destination: d.destination, stamp: s.stamp, price: d.min_price, image: s.src, credit: s.credit,
        label: s.where ? `${s.place} · ${s.where}` : s.place,
      };
    });
  }, [dests]);
  const n = spreads.length;
  const [idx, setIdx] = useState(0);
  // the spread on the open pages: it follows idx once the book has painted and turned to it, so the caption under the
  // book never names a place before its picture is there
  const [shownIdx, setShownIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const step = useCallback((d) => n && setIdx((i) => (i + d + n) % n), [n]);
  const open = useCallback((i) => spreads[i] && nav(searchFor(spreads[i])), [spreads, nav]);
  const cur = spreads[shownIdx];
  // the name tucks behind the top of the book and the place sits under it, wherever the book lands on this screen
  const [box, setBox] = useState(null);
  const narrow = box?.width < 640;
  const nameSize = box ? (narrow ? box.width * 0.2 : Math.min(box.width * 0.125, box.height * 0.26)) : 0;

  // the book leafs on by itself, counting from when a page is shown; any turn by hand restarts the wait. It stops for
  // the pause button, while the pointer is on the book, and with reduced motion
  useEffect(() => {
    if (n < 2 || reduced || paused || hovering || phone) return undefined;
    const t = setTimeout(() => step(1), AUTO_MS);
    return () => clearTimeout(t);
  }, [idx, shownIdx, n, reduced, paused, hovering, phone, step]);
  useEffect(() => {
    const onKey = (e) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r || r.bottom < window.innerHeight / 2 || e.target.closest?.("input,textarea,select,[contenteditable]")) return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  return (
    <section ref={ref} data-testid="home-hero" className="relative z-10 flex min-h-[100svh] flex-col overflow-hidden bg-[#f8f4ec] max-md:min-h-0">
      {/* on phones the destination cards (in the column below) take the book's place, and three.js never loads */}
      {!phone && (<>
      {/* the stage: the book, the name out of focus behind it, an arrow either side and the place underneath */}
      <div className="relative h-[66svh] min-h-[470px] shrink-0">
        {/* the name, out of focus behind the book: decoration (the page's heading is the line under the book) */}
        <p aria-hidden className={`pointer-events-none absolute inset-x-0 select-none text-center font-['Jost'] font-medium leading-none tracking-[.01em] text-coral/75 blur-[7px] transition-opacity duration-700 ${box ? "" : "opacity-0"}`}
          style={{ top: box ? box.top - nameSize * (narrow ? 0.85 : 0.6) : 0, fontSize: nameSize || "12vw" }}>getPackd</p>

        <div onPointerEnter={(e) => e.pointerType === "mouse" && setHovering(true)} onPointerLeave={() => setHovering(false)} className="absolute inset-0 z-10">
          <Suspense fallback={null}>
            <Sketchbook spreads={spreads} index={idx} reduced={reduced} fill={0.56} lower={0.13} onOpen={open} onStep={step} onLayout={setBox} onShown={setShownIdx} className="absolute inset-0" />
          </Suspense>
        </div>

        {[-1, 1].map((d) => (
          <button key={d} onClick={() => step(d)} data-testid={d < 0 ? "hero-prev" : "hero-next"} aria-label={d < 0 ? "Previous destination" : "Next destination"}
            className={`absolute z-20 -translate-y-1/2 p-3 text-[#898d90] transition-colors hover:text-[#16181b] ${d < 0 ? "left-[1.5%]" : "right-[1.5%]"}`}
            style={{ top: box ? (box.top + box.bottom) / 2 : "57%" }}><Chevron flip={d > 0} /></button>
        ))}

        <div className="absolute inset-x-0 z-20 flex items-center justify-center px-4" style={{ top: box ? box.bottom + 20 : "85%" }}>
          <AnimatePresence mode="wait">
            {cur && (
              <motion.div key={cur.slug} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
                <Link to={searchFor(cur)} data-testid="hero-place" title={cur.credit ? `Sketched from a photo by ${cur.credit.by} (${cur.credit.license})` : undefined} className="text-[12px] uppercase tracking-[.14em] text-[#5f656b] transition-colors hover:text-[#16181b] sm:text-[12px]">{cur.label}</Link>
              </motion.div>
            )}
          </AnimatePresence>
          {n > 1 && !reduced && (
            <button onClick={() => setPaused((p) => !p)} data-testid="hero-pause" aria-pressed={paused} aria-label={paused ? "Play the sketchbook" : "Pause the sketchbook"}
              className="ml-3 grid h-6 w-6 place-items-center text-[#5f656b] transition-colors hover:text-[#16181b]">
              <svg viewBox="0 0 10 12" className="h-3 w-2.5" fill="currentColor" aria-hidden>{paused ? <path d="M1 0 L10 6 L1 12 Z" /> : <><rect x="0" y="0" width="3" height="12" /><rect x="6" y="0" width="3" height="12" /></>}</svg>
            </button>
          )}
        </div>
      </div>
      </>)}

      {/* where to next, and the search: on phones the headline comes before the book (their search is the pill at the top) */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1200px] flex-1 flex-col items-center px-4 pt-6 max-md:order-first max-md:flex-none sm:px-8">
        <WhereNext className="w-full" testId="hero-what" atTop stats={stats} />
        {phone && <DestinationRow dests={dests} />}
        <button onClick={() => document.getElementById("home-below")?.scrollIntoView({ behavior: "smooth" })} data-testid="hero-scroll" aria-label="Scroll down"
          className="mt-auto p-2 pb-6 pt-8 text-[#a8acaf] transition-colors hover:text-[#16181b] max-md:hidden">
          <svg viewBox="0 0 30 16" className="h-4 w-[30px]" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden><path d="M1 1 L15 8 L29 1 M1 8 L15 15 L29 8" /></svg>
        </button>
      </div>
    </section>
  );
}

// ---------- on phones: where groups are going ----------
// every place with a sketchbook landmark has its watercolour saved at card size (public/watercolors/<slug>.webp, painted
// once with the book's own shader), so the cards keep the book's look without loading three.js
const PAINTED = new Set(SKETCHES.map((s) => s.dest));

/**
 * In the book's place on a phone: the places with the most trips coming up, as cards to swipe through, each with its
 * lowest price and how many departures it has. A tap opens that place's trips. Grey cards hold the space while loading.
 */
function DestinationRow({ dests }) {
  const { currency } = useApp();
  const list = useMemo(() => [...dests].sort((a, b) => b.count - a.count).slice(0, 12), [dests]);
  const card = "w-[42%] shrink-0 snap-start transition-opacity active:opacity-80";
  // grey placeholders while loading match the paper the paintings sit on
  return (
    <section className="mt-8 w-full text-left" data-testid="home-destinations">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-semibold">Where groups are going</h2>
        <Link to="/search" className="-my-2 py-2 text-[14px] font-medium text-coral" data-testid="home-destinations-all">See all</Link>
      </div>
      <div className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {list.length ? list.map((d) => (
          // by destination too, so the trips shown are the ones counted on the card (the name alone matches more)
          <Link key={d.slug} to={`${searchFor(d)}&dest=${d.slug}`} className={card} data-testid={`home-dest-${d.slug}`}>
            <div className="relative aspect-[4/5] overflow-hidden rounded-[6px] bg-[#f1ebdf] shadow-[0_1px_2px_rgba(60,45,20,.1),0_8px_16px_-10px_rgba(60,45,20,.35)]">
              {PAINTED.has(d.slug)
                ? <img src={`${process.env.PUBLIC_URL}/watercolors/${d.slug}.webp`} alt="" loading="lazy" width="480" height="600" className="h-full w-full object-cover" />
                : <TripPhoto src={d.image} dest={d.slug} seed={d.slug} alt="" loading="lazy" className="h-full w-full object-cover" />}
              <span className="absolute left-2 top-2 rounded-full bg-[#fffdf9]/95 px-2.5 py-1 text-[12px] font-semibold leading-none text-[#16181b] shadow-[0_1px_3px_rgba(0,0,0,.15)]">{d.count} {d.count === 1 ? "departure" : "departures"}</span>
            </div>
            <p className="mt-2 truncate text-[15px] font-semibold">{d.destination}</p>
            <p className="truncate text-[13px] text-[#5b6066]">from {money(d.min_price, currency, d.dtype === "international", true)}</p>
          </Link>
        )) : [0, 1, 2].map((i) => <div key={i} className={`${card} aspect-[4/5] animate-pulse rounded-[6px] bg-[#ebe3d3]`} />)}
      </div>
    </section>
  );
}

// ---------- where to next ----------
const FadeIn = ({ children, delay = 0, className = "" }) => (
  <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.7 }} className={className}>{children}</motion.div>
);

/**
 * What getPackd is, in one line under the sketchbook, and the search right under it. At the top (`atTop`) the text and
 * search fade in on load, because a scroll-triggered reveal can leave the search bar hidden just below the fold.
 */
function WhereNext({ className = "", testId, atTop = false, stats }) {
  const Fade = atTop ? FadeIn : Reveal;
  return (
    <div className={`text-center ${className}`} data-testid={testId}>
      <InkTitle as="h1" ink="compared.">Every group trip in India,</InkTitle>
      <Fade delay={0.1}>
        <p className="mx-auto mt-4 max-w-[560px] text-[15px] leading-relaxed text-[#5b6066]">
          {stats ? `${stats.departures.toLocaleString("en-IN")} departures from ${stats.operators} operators` : "Every operator's departures"}, with dates and prices read from their own sites. Find the one that fits, then book with the operator.
        </p>
      </Fade>
      {/* not on phones: there the pill at the top opens this same search */}
      <Fade delay={0.2} className="mx-auto mt-10 max-w-[1040px] text-left max-md:hidden"><div id="hero-search"><SearchBar /></div></Fade>
    </div>
  );
}

export default function Home() {
  usePageTitle(null);
  useInkPage();
  const { data } = useQuery({ queryKey: ["home"], queryFn: () => http.get("/home").then((r) => r.data) });
  const dests = data?.destinations || [];
  // no loading screen: the search is there at once, and the book shows its blank pages until the first spread is painted
  return (
    <MotionConfig reducedMotion="user">
      {/* one sheet of warm paper from top to bottom: the sketchbook and the search, then two back pages of the same
          journal (the trip styles and the next departures) */}
      <div className="relative overflow-x-clip bg-[#f8f4ec] font-['Jost'] text-[#16181b]">
        {/* out here, not in the hero, so it can stay pinned past it */}
        <Navbar overlay />
        <main id="main">
          <Hero dests={dests} stats={data?.stats} />
          <Journal styles={data?.styles} />
        </main>
        <div className="relative z-10"><Footer /></div>
      </div>
    </MotionConfig>
  );
}

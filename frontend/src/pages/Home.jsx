import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MotionConfig, motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import TripPhoto from "@/components/TripPhoto";
import { useApp } from "@/context/AppState";
import { money } from "@/lib/format";
import { InkTitle, useInkPage } from "@/components/Ink";
import Journal from "@/components/Journal";
import { http } from "@/lib/api";
import { watercolor } from "@/lib/sketches";
import { usePageTitle } from "@/lib/pageTitle";

const searchFor = (d) => `/search?q=${encodeURIComponent(d.destination)}`;

// ---------- hero ----------
// the same on every screen: what getPackd is in one line, then where groups are going. The search is the one in the bar
function Hero({ dests, stats }) {
  return (
    <section data-testid="home-hero" className="relative z-10 bg-[#f8f4ec]">
      <div className="mx-auto w-full max-w-[1200px] px-4 pt-6 sm:px-8 md:pt-14">
        <WhereNext stats={stats} />
        <DestinationRow dests={dests} />
      </div>
    </section>
  );
}

// ---------- where groups are going ----------

/**
 * The places with the most trips coming up, each with its lowest price and how many departures it has: cards to swipe
 * through on a phone, two rows of six on wide screens. A tap opens that place's trips. Grey cards hold the space while loading.
 */
function DestinationRow({ dests }) {
  const { currency } = useApp();
  const list = useMemo(() => [...dests].sort((a, b) => b.count - a.count).slice(0, 12), [dests]);
  const card = "w-[42%] shrink-0 snap-start transition-opacity active:opacity-80 md:w-auto md:[&:nth-child(n+13)]:hidden";
  // grey placeholders while loading match the paper the paintings sit on
  return (
    <section className="mt-8 w-full text-left md:mt-14" data-testid="home-destinations">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[16px] font-semibold md:text-[20px]">Where groups are going</h2>
        <Link to="/search" className="-my-2 py-2 text-[14px] font-medium text-coral" data-testid="home-destinations-all">See all</Link>
      </div>
      <div className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:mt-5 md:grid md:grid-cols-6 md:gap-x-5 md:gap-y-8 md:overflow-visible md:px-0">
        {list.length ? list.map((d) => (
          // by destination too, so the trips shown are the ones counted on the card (the name alone matches more)
          <Link key={d.slug} to={`${searchFor(d)}&dest=${d.slug}`} className={card} data-testid={`home-dest-${d.slug}`}>
            <div className="relative aspect-[4/5] overflow-hidden rounded-[6px] bg-[#f1ebdf] shadow-[0_1px_2px_rgba(60,45,20,.1),0_8px_16px_-10px_rgba(60,45,20,.35)]">
              {/* the book's watercolour of the place, so the cards keep its look without loading three.js */}
              {watercolor(d.slug)
                ? <img src={watercolor(d.slug)} alt="" loading="lazy" width="480" height="600" className="h-full w-full object-cover" />
                : <TripPhoto src={d.image} dest={d.slug} seed={d.slug} alt="" loading="lazy" className="h-full w-full object-cover" />}
              <span className="absolute left-2 top-2 rounded-full bg-[#fffdf9]/95 px-2.5 py-1 text-[12px] font-semibold leading-none text-[#16181b] shadow-[0_1px_3px_rgba(0,0,0,.15)]">{d.count} {d.count === 1 ? "departure" : "departures"}</span>
            </div>
            <p className="mt-2 truncate text-[14px] font-semibold">{d.destination}</p>
            <p className="truncate text-[13px] text-[#5b6066]">from {money(d.min_price, currency, d.dtype === "international", true)}</p>
          </Link>
        )) : [0, 1, 2].map((i) => <div key={i} className={`${card} aspect-[4/5] animate-pulse rounded-[6px] bg-[#ebe3d3]`} />)}
      </div>
    </section>
  );
}

// ---------- where to next ----------
/** What getPackd is, in one line; it fades in on load. */
function WhereNext({ stats }) {
  return (
    <div className="text-center" data-testid="hero-what">
      <InkTitle as="h1" ink="compared.">Every group trip in India,</InkTitle>
      <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.7 }}
        className="mx-auto mt-4 max-w-[560px] text-[15px] leading-relaxed text-[#5b6066]">
        {stats ? `${stats.departures.toLocaleString("en-IN")} departures from ${stats.operators} operators.` : "Every operator's departures."}
      </motion.p>
    </div>
  );
}

export default function Home() {
  usePageTitle(null);
  useInkPage();
  const { data } = useQuery({ queryKey: ["home"], queryFn: () => http.get("/home").then((r) => r.data) });
  const dests = data?.destinations || [];
  return (
    <MotionConfig reducedMotion="user">
      {/* one sheet of warm paper from top to bottom: the headline and places, then the next departures and the trip styles */}
      <div className="relative overflow-x-clip bg-[#f8f4ec] font-['Jost'] text-[#16181b]">
        <Navbar />
        <main id="main">
          <Hero dests={dests} stats={data?.stats} />
          <Journal styles={data?.styles} />
        </main>
        <div className="relative z-10"><Footer /></div>
      </div>
    </MotionConfig>
  );
}

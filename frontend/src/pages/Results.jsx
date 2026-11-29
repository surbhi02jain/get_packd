import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useInfiniteQuery, keepPreviousData } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellPlus, List, Loader2, Map as MapIcon, Wand2 } from "lucide-react";
import { hidden } from "@/lib/constants";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SearchBar, { PhoneSearch, useMeta } from "@/components/SearchBar";
import { watercolor } from "@/lib/sketches";
import FilterRail from "@/components/FilterRail";
import TripTile from "@/components/TripTile";
import StyleBar from "@/components/StyleBar";
// the map (Leaflet) downloads the first time someone opens it; it starts closed
const PriceMap = lazy(() => import("@/components/PriceMap"));
import { SortMenu } from "@/components/ResultsBits";
import { CompareTray, SaveSearchDialog, FitQuiz, EmptyState } from "@/components/Overlays";
import { useApp } from "@/context/AppState";
import { http, qs } from "@/lib/api";
import { track } from "@/lib/analytics";
import { InkLabel, InkTitle } from "@/components/Ink";
import { usePageTitle } from "@/lib/pageTitle";

// The Explore page laid out like Airbnb's search results: a search pill in the header, the trip styles as a row of
// categories with one Filters button, a grid of photo-first trips, and a map of prices beside them.

// what the Filters button counts: everything set from inside the filters popup
const FILTER_KEYS = ["gender", "dtype", "place", "country", "visa_easy", "dur", "climate", "incl", "op_type", "operator"];

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

function GridSkeleton() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-6 gap-y-10" data-testid="results-loading">
      {[...Array(6)].map((_, i) => (
        <div key={i}>
          <div className="shimmer aspect-[20/19] rounded-xl" />
          <div className="shimmer mt-3 h-4 w-2/3 rounded" /><div className="shimmer mt-2 h-4 w-1/2 rounded" /><div className="shimmer mt-2 h-4 w-1/3 rounded" />
        </div>
      ))}
    </div>
  );
}

export default function Results({ preset = {}, title, sub }) {
  const [sp, setSp] = useSearchParams();
  const { quiz, setQuiz, compare } = useApp();

  const url = Object.fromEntries(sp);
  const params = { ...preset, ...url };
  // how many trips are shown is in the address (replaced, not pushed), so going back to this page shows as many again
  const shown = Math.max(30, +sp.get("show") || 30);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  // on wide screens: the map "split" beside the list, "full" across the page, or "off"; it starts collapsed, so the
  // trips get the whole width until someone opens it
  const [mapMode, setMapMode] = useState("off");
  const [mobileMap, setMobileMap] = useState(false); // the map in place of the list, on narrow ones
  const [hovered, setHovered] = useState(null);
  // once opened, the map stays mounted (it slides shut and opens again where it was)
  const mapUsed = useRef(false);
  if (mapMode !== "off" || mobileMap) mapUsed.current = true;

  // the header and the styles row stick together; the map and the opened search sit just under them, so measure both
  const bar = useRef(null);
  const [h, setH] = useState({ nav: 75, all: 155 });
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH({ nav: el.firstElementChild?.offsetHeight ?? 75, all: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const update = (patch, { replace = false } = {}) => {
    const base = patch.__replace ? Object.fromEntries(Object.entries(url).filter(([k]) => ["sort", "view"].includes(k))) : { ...url };
    if (patch.__replace) Object.keys(preset).forEach((k) => { base[k] = ""; });
    Object.entries(patch).forEach(([k, v]) => {
      if (k === "__replace") return;
      if (v === null || v === undefined || v === "") { if (preset[k]) base[k] = ""; else delete base[k]; } else base[k] = String(v);
    });
    delete base.show;
    // each change is a step in the browser's history, so Back undoes the last filter rather than leaving the search
    setSp(base, { replace });
  };
  // "Clear all" in the filters clears the filters, not where and when you're searching
  const KEEP = ["q", "start", "end", "flex", "sort", "view"];
  const clear = () => {
    const b = Object.fromEntries(Object.entries(url).filter(([k]) => KEEP.includes(k)));
    Object.keys(preset).forEach((k) => { b[k] = ""; });
    setSp(b);
  };

  const apiParams = { ...Object.fromEntries(Object.entries(params).filter(([k, v]) => v && !["view", "show"].includes(k))), ...(quiz || {}) };
  const key = qs(apiParams);
  // the first page is as long as the address says; "Show more" fetches only the next 30
  const { data: pages, isLoading, isFetching, isError, refetch, fetchNextPage, isFetchingNextPage, isPlaceholderData } = useInfiniteQuery({
    queryKey: ["search", key],
    queryFn: ({ pageParam }) => http.get(`/search?${key}&offset=${pageParam.offset}&limit=${pageParam.limit}`).then((r) => r.data),
    initialPageParam: { offset: 0, limit: shown },
    getNextPageParam: (last, all) => (last.has_more ? { offset: all.reduce((n, p) => n + p.clusters.length, 0), limit: 30 } : undefined),
    placeholderData: keepPreviousData,
  });
  const data = pages?.pages[0];
  const clusters = pages?.pages.flatMap((p) => p.clusters) ?? [];
  const hasMore = pages?.pages[pages.pages.length - 1]?.has_more;
  const more = () => { fetchNextPage(); setSp({ ...url, show: String(clusters.length + 30) }, { replace: true }); };

  // each search someone makes (a place, dates or a filter), once its results are in: what they looked for and how
  // many departures it found, so searches that find nothing show up in the analytics
  const tracked = useRef(null);
  useEffect(() => {
    if (!data || isPlaceholderData || tracked.current === key) return;
    tracked.current = key;
    const filters = Object.keys(apiParams).filter((k) => !["sort", "true_price"].includes(k));
    if (!filters.length) return;
    track("search", { q: params.q || null, results: data.total_departures, dates: !!params.start, filters: filters.join(",").slice(0, 200) });
  }, [data, isPlaceholderData, key]); // eslint-disable-line react-hooks/exhaustive-deps

  // a sentence typed into Where ("beach trip for New Year") comes back read as filters: put those in the address, so
  // the search pill and the filters show what was understood
  useEffect(() => {
    if (!data?.interpreted) return;
    toast.success(`Showing: ${data.interpreted.summary}`);
    // replaced, not pushed: Back shouldn't land on the sentence again, which would only be read again
    update({ ...data.interpreted.params, q: data.interpreted.params.q ?? null }, { replace: true });
  }, [data?.interpreted]); // eslint-disable-line react-hooks/exhaustive-deps
  const showTrue = params.true_price !== "0";
  const n = data?.total_departures;
  // what the Filters button counts: filters someone set, not the one a collection page stands for (its title says it);
  // travellers (seats) are set in the search pill, not the popup
  const set = (k) => params[k] && params[k] !== preset[k];
  const filterCount = FILTER_KEYS.reduce((s, k) => s + (set(k) ? String(params[k]).split(",").length : 0), 0)
    + (set("min_price") || set("max_price") ? 1 : 0);
  const place = params.q ? titleCase(data?.corrected_q || params.q) : null;
  // a place's results carry on the home page's look: its name in blue ink, as the home headlines have it, and the
  // watercolour of it that the home page's card showed (by `dest` from those cards, or by the place's name)
  const { data: meta } = useMeta();
  const destSlug = params.dest || (place && meta?.destinations?.find((d) => d.name.toLowerCase() === place.toLowerCase())?.slug);
  const painting = !title && destSlug ? watercolor(destSlug) : null;
  const heading = title || (place ? `Group trips in ${place}` : null);
  const pick = (p) => { update({ q: p.destination }); setMobileMap(false); };
  usePageTitle(heading || "Explore trips");
  const top = h.all;

  return (
    <div className="air min-h-screen">
      <div ref={bar} className="sticky top-0 z-40">
        <Navbar><SearchBar variant="pill" initial={params} onSearch={update} onLive={update} className="hidden w-full max-w-[600px] md:flex" /></Navbar>
        <div className="border-b border-[#e7dece] bg-[#f8f4ec]" data-testid="sticky-search">
          <div className="mx-auto max-w-[2000px] px-4 pt-3 sm:px-6 lg:px-10">
            <PhoneSearch params={params} onSearch={update} onLive={update} className="mx-auto mb-3 w-full max-w-[280px] justify-center md:hidden" />
            <StyleBar counts={data?.facets?.style} active={params.style && !params.style.includes(",") ? params.style : null}
              onPick={(s, also) => update({ style: s, ...also })} filterCount={filterCount} onFilters={() => setFiltersOpen(true)}
              womenOnly={params.gender === "women_only"} onWomenOnly={(on) => update({ gender: on ? "women_only" : null })} />
          </div>
        </div>
      </div>

      <main id="main" className="mx-auto flex max-w-[2000px]">
        <section className={`min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-10 ${mobileMap ? "max-lg:hidden" : ""} ${mapMode === "full" ? "lg:hidden" : ""}`}>
          {heading && (
            <header className="mb-4 flex items-start justify-between gap-4" data-testid={title ? "category-header" : "results-hero"}>
              <div className="min-w-0">
                <h1 className="font-['Jost'] text-[clamp(1.6rem,3.2vw,2.8rem)] font-light leading-[1.08] tracking-[-.015em] text-[#16181b]">
                  {title || <>Group trips in <span className="text-coral">{place}.</span></>}
                </h1>
                {sub && <p className="mt-1 text-[15px] text-[#5b6066]">{sub}</p>}
                {data?.corrected_q && <p className="mt-1 text-[15px] text-[#5b6066]" data-testid="results-corrected">Showing results for <b className="font-semibold text-[#16181b]">{data.corrected_q}</b>. No trips matched “{params.q}”.</p>}
              </div>
              {/* the painting, as a little print tucked beside the heading */}
              {painting && <img src={painting} alt="" width="480" height="600" data-testid="results-painting"
                className="w-14 shrink-0 -rotate-2 sm:w-[72px] rounded-[4px] shadow-[0_1px_2px_rgba(60,45,20,.12),0_8px_14px_-8px_rgba(60,45,20,.4)]" />}
            </header>
          )}
          {!heading && (
            <header className="mb-6" data-testid="results-hero">
              <InkLabel>Explore</InkLabel>
              <InkTitle as="h1" className="mt-2 !text-[clamp(1.6rem,3.2vw,2.8rem)]" ink="side by side.">Every group trip,</InkTitle>
            </header>
          )}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#16181b]" data-testid="result-counter">
              {n != null ? `${n.toLocaleString("en-IN")} group ${n === 1 ? "departure" : "departures"}` : "Group departures"}
              {/* on phones the count alone, so Sort fits beside it */}
              {data && <span className="font-normal text-[#5b6066] max-sm:hidden"> · {data.total_trips} {data.total_trips === 1 ? "trip" : "trips"} from {data.total_operators} {data.total_operators === 1 ? "operator" : "operators"}</span>}
              {isFetching && <Loader2 size={14} className="ml-2 inline animate-spin text-[#5b6066]" />}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {/* on wide screens the map opens beside the list from here; its own handle widens or closes it */}
              <button data-testid="map-toggle-wide" onClick={() => setMapMode((m) => (m === "off" ? "split" : "off"))}
                className="hidden items-center gap-1.5 rounded-full border border-[#e7dece] bg-[#fffdf9] px-4 py-2 font-medium text-[#16181b] transition-colors hover:border-[#16181b] lg:flex">
                <MapIcon size={15} /> {mapMode === "off" ? "Show map" : "Hide map"}
              </button>
              <SortMenu sort={params.sort || "best"} onChange={(s) => update({ sort: s === "best" ? null : s })} />
              {!hidden("fitScore") && <button data-testid="open-fit-quiz" onClick={() => setQuizOpen(true)} className="flex items-center gap-1.5 rounded-full px-3 py-2 font-semibold text-[#16181b] underline-offset-4 hover:bg-black/[.04] hover:underline">
                <Wand2 size={15} /> {quiz ? "Fit score on" : "Fit score"}
              </button>}
              {quiz && !hidden("fitScore") && <button data-testid="fit-quiz-reset" onClick={() => setQuiz(null)} className="text-xs text-[#5b6066] underline">reset</button>}
              {!hidden("saveSearch") && <button data-testid="save-search-button" onClick={() => setSaveOpen(true)} className="flex items-center gap-1.5 rounded-full px-3 py-2 font-semibold text-[#16181b] underline-offset-4 hover:bg-black/[.04] hover:underline">
                <BellPlus size={15} /> Save search
              </button>}
            </div>
          </div>

          {isError ? (
            <div className="rounded-xl border border-[#e7dece] p-10 text-center" data-testid="results-error">Something went wrong loading trips. <button onClick={() => refetch()} className="font-semibold underline">Retry</button></div>
          ) : isLoading ? <GridSkeleton /> : n === 0 ? (
            <EmptyState relaxations={data.relaxations} update={update} clear={clear} />
          ) : (
            <>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-6 gap-y-10" data-testid="results-list">
                {clusters.map((c) => <TripTile key={c.trip_id} card={c.lead} cluster={c} showTrue={showTrue} onHover={setHovered} womenOnlyPage={params.gender === "women_only"} />)}
              </div>
              {data.relaxations?.length > 0 && (
                <p className="mt-8 text-sm text-[#5b6066]">Want more options? {data.relaxations.map((r, i) => <button key={i} data-testid={`inline-relaxation-${i}`} onClick={() => update(r.patch)} className="ml-2 font-semibold text-[#16181b] underline">{r.label} (+{r.add})</button>)}</p>
              )}
              {hasMore && (
                <div className="mt-12 flex flex-col items-center gap-3">
                  <p className="text-[15px] font-semibold text-[#16181b]">Continue exploring group trips</p>
                  <button data-testid="show-more-button" onClick={more} disabled={isFetchingNextPage} className="flex items-center gap-2 rounded-2xl bg-coral px-6 py-3 text-[15px] font-semibold text-white transition-colors hover:brightness-[.88] disabled:opacity-70">
                    {isFetchingNextPage && <Loader2 size={16} className="animate-spin" />} Show more
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* stays mounted when collapsed, so the map slides shut and opens again where it was */}
        <aside className={`hidden shrink-0 transition-[width] duration-300 ease-out lg:block ${mapMode === "full" ? "lg:w-full" : mapMode === "split" ? "lg:w-[42%] xl:w-[40%]" : "lg:w-0"}`}
          inert={mapMode === "off"}>
          <div className="sticky" style={{ top, height: `calc(100vh - ${top}px)` }}>
            {mapUsed.current && <Suspense fallback={null}><PriceMap points={data?.map} active={hovered} onPick={pick} className="h-full" mode={mapMode} onMode={setMapMode} /></Suspense>}
          </div>
        </aside>
      </main>
      {mobileMap && <div className="fixed inset-x-0 bottom-0 z-20 lg:hidden" style={{ top }}><Suspense fallback={null}><PriceMap points={data?.map} onPick={pick} className="h-full" /></Suspense></div>}

      {/* on phones, Airbnb's floating switch between the list and the map; wide screens use the map's own handle */}
      <button data-testid="map-toggle" onClick={() => setMobileMap((m) => !m)}
        className={`fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-coral px-5 py-3.5 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,.2)] transition-[bottom,transform] duration-300 hover:scale-105 lg:hidden ${compare.length ? "bottom-[calc(var(--tabbar,0px)+7rem)]" : "bottom-[calc(var(--tabbar,0px)+2rem)]"}`}>
        {mobileMap ? <>Show list <List size={16} /></> : <>Show map <MapIcon size={16} /></>}
      </button>

      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="air flex max-h-[88vh] max-w-[720px] flex-col gap-0 overflow-hidden rounded-xl bg-[#fffdf9] p-0" data-testid="filters-dialog"
          onCloseAutoFocus={(e) => { e.preventDefault(); document.querySelector('[data-testid="open-filters"]')?.focus(); }}>
          <div className="border-b border-[#e7dece] py-5 text-center">
            <DialogTitle className="text-base font-semibold">Filters</DialogTitle>
            <DialogDescription className="sr-only">Narrow the departures; the results update as you pick.</DialogDescription>
          </div>
          <div className="flex-1 overflow-y-auto px-6">
            <FilterRail facets={data?.facets} params={params} update={update} bounds={data?.price_bounds} hide={["Seats available"]} />
          </div>
          <div className="flex items-center justify-between border-t border-[#e7dece] px-6 py-4">
            <button onClick={clear} data-testid="filters-clear-all" className="rounded-lg px-2 py-2 text-[15px] font-semibold text-[#16181b] underline">Clear all</button>
            <button onClick={() => setFiltersOpen(false)} data-testid="filters-show-trips" className="rounded-2xl bg-coral px-6 py-3 text-[15px] font-semibold text-white hover:brightness-[.88]">
              Show {n != null ? n.toLocaleString("en-IN") : ""} {n === 1 ? "departure" : "departures"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <SaveSearchDialog open={saveOpen} onOpenChange={setSaveOpen} params={params} count={n} />
      <FitQuiz open={quizOpen} onOpenChange={setQuizOpen} />
      <CompareTray />
      <Footer />
    </div>
  );
}

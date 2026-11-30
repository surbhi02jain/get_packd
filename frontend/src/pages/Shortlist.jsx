import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ThumbsUp, ThumbsDown, Share2, Copy } from "lucide-react";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import TripTile from "@/components/TripTile";
import { CompareTray } from "@/components/Overlays";
import { useApp } from "@/context/AppState";
import { http } from "@/lib/api";
import { track } from "@/lib/analytics";
import { fmtRange, money } from "@/lib/format";
import TripPhoto from "@/components/TripPhoto";
import { usePageTitle } from "@/lib/pageTitle";

export function Shortlist() {
  usePageTitle("Your shortlist");
  const { hearts, user, settleHearts } = useApp();
  const [link, setLink] = useState(null);
  const [gone, setGone] = useState(0);
  const ids = hearts.join(",");
  const { data, isLoading, isError } = useQuery({ queryKey: ["deps", ids], queryFn: () => http.get(`/departures?ids=${encodeURIComponent(ids)}`).then((r) => r.data), enabled: !!ids });
  // a saved trip that was renamed or lost its date is saved under its new id; one that is no longer listed is dropped
  useEffect(() => {
    const moved = data?.moved ?? {};
    const missing = data?.missing ?? [];
    if (!missing.length && !Object.keys(moved).length) return;
    if (missing.length) setGone((n) => n + missing.length);
    settleHearts(moved, missing);
  }, [data, settleHearts]);
  // the same shortlist gives the same link, so friends' votes all land in one place; a changed shortlist gets a new one
  const share = async () => {
    let id = null;
    try { const last = JSON.parse(localStorage.getItem("wf_shared") || "null"); if (last?.ids === ids) id = last.id; } catch { /* private mode */ }
    if (!id) {
      const { data: r } = await http.post("/shortlists", { dep_ids: hearts });
      id = r.id;
      try { localStorage.setItem("wf_shared", JSON.stringify({ ids, id })); } catch { /* private mode */ }
    }
    const url = `${window.location.origin}/s/${id}`;
    setLink(url);
    track("share_shortlist", { trips: hearts.length });
    // on a phone, the share sheet (WhatsApp and the rest); elsewhere, the link is copied
    if (navigator.share && window.matchMedia("(hover: none)").matches) {
      navigator.share({ title: "Our trip shortlist", text: "Vote on the trips we could take:", url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).catch(() => {});
      toast.success("Share link copied");
    }
  };
  return (
    <div className="min-h-screen">
      <Navbar />
      <main id="main" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="font-display text-[1.75rem] sm:text-5xl">Your shortlist</h1><p className="mt-2 text-muted-foreground" data-testid="shortlist-where">
            {user ? <>Saved on your account, so it's on every device you log in on. Share it and let friends vote.</>
              : <>Saved on this device. Share it and let friends vote. <Link to="/signup" state={{ from: "/shortlist" }} data-testid="shortlist-signup" className="text-coral underline-offset-2 hover:underline">Sign up</Link> to keep it on every device (optional).</>}
          </p></div>
          {hearts.length > 0 && <button data-testid="shortlist-share-button" onClick={share} className="flex items-center gap-2 rounded-2xl bg-coral px-5 py-2.5 font-semibold text-white"><Share2 size={16} /> Share with friends</button>}
        </div>
        {link && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border-2 border-dashed border-coral/50 p-3 text-sm" data-testid="shortlist-share-link">
            <span className="truncate font-mono">{link}</span>
            <button onClick={() => { navigator.clipboard?.writeText(link); toast.success("Link copied"); }} aria-label="Copy link"><Copy size={15} /></button>
            <a href={`https://wa.me/?text=${encodeURIComponent(`Vote on the trips we could take: ${link}`)}`} target="_blank" rel="noreferrer" data-testid="shortlist-whatsapp" className="ml-auto shrink-0 font-semibold text-coral underline">WhatsApp</a>
            <Link to={link.replace(window.location.origin, "")} className="shrink-0 font-semibold underline">Open</Link>
          </div>
        )}
        <div className="mt-8 space-y-5">
          {gone > 0 && <p data-testid="shortlist-gone" className="text-muted-foreground">
            {gone === 1 ? "1 trip you saved is" : `${gone} trips you saved are`} no longer listed by {gone === 1 ? "its operator" : "their operators"}, so {gone === 1 ? "it was" : "they were"} taken off your shortlist.</p>}
          {isError && <p data-testid="shortlist-error">Couldn't load your saved trips just now. Please try again in a moment.</p>}
          {!hearts.length && <div data-testid="shortlist-empty"><p className="text-[15px] text-[#5b6066]">Nothing saved yet. Tap the heart on any trip to save it here.</p><Link to="/search" className="mt-5 inline-flex items-center rounded-2xl bg-coral px-5 py-2.5 text-[15px] font-semibold text-white transition-opacity hover:opacity-90">Explore trips</Link></div>}
          {isLoading && <div className="shimmer h-56 rounded-[24px]" />}
          {data?.items?.length > 0 && <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-10">{data.items.map((c) => <div key={c.dep_id} data-testid={`shortlist-card-${c.dep_id}`}><TripTile card={c} /></div>)}</div>}
        </div>
      </main>
      <CompareTray />
      <Footer />
    </div>
  );
}

// the key a vote is saved under: the name as typed (राहुल, "Priya S." and "Priya S" are three people), with only what a
// database field can't hold swapped out. The API works it out the same way (backend/src/server.ts, voterKey).
const voterKey = (name) => name.normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 30).replaceAll(".", "\uFF0E").replace(/^\$/, "\uFF04") || "anon";

export function SharedShortlist() {
  usePageTitle("Shared shortlist");
  const { id } = useParams();
  const { currency } = useApp();
  const qc = useQueryClient();
  const [voter, setVoter] = useState(() => localStorage.getItem("wf_voter") || "");
  useEffect(() => { if (voter) localStorage.setItem("wf_voter", voter); }, [voter]);
  const { data, isLoading, isError } = useQuery({ queryKey: ["sl", id], queryFn: () => http.get(`/shortlists/${id}`).then((r) => r.data) });
  const vote = async (dep, v) => {
    if (!voter.trim()) return toast.error("Add your name first so friends know who voted");
    const key = dep.replace(/\./g, "_");
    const mine = data.shortlist.votes?.[key]?.[voterKey(voter)];
    const { data: r } = await http.post(`/shortlists/${id}/vote`, { dep_id: dep, voter, vote: mine === v ? "none" : v });
    qc.setQueryData(["sl", id], r);
  };
  if (isError) return <div className="min-h-screen"><Navbar /><p className="p-20 text-center" data-testid="shortlist-not-found">Shortlist not found. <Link to="/search" className="underline">Browse trips</Link></p></div>;
  return (
    <div className="min-h-screen">
      <Navbar />
      <main id="main" className="mx-auto max-w-[1000px] px-4 py-10 sm:px-8">
        <p className="label-mono">Shared shortlist</p>
        <h1 className="mt-2 font-display text-[1.75rem] sm:text-5xl">{data?.shortlist.name || "…"}</h1>
        <input data-testid="voter-name-input" value={voter} onChange={(e) => setVoter(e.target.value)} placeholder="Your name (to vote)" className="mt-5 w-full max-w-xs rounded-2xl border bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-coral" />
        <div className="mt-6 space-y-4">
          {isLoading && <div className="shimmer h-32 rounded-[24px]" />}
          {data?.items.map((c) => {
            const v = data.shortlist.votes?.[c.dep_id.replace(/\./g, "_")] || {};
            const ups = Object.entries(v).filter(([, x]) => x === "up"), downs = Object.entries(v).filter(([, x]) => x === "down");
            const mine = voter.trim() ? v[voterKey(voter)] : null;
            const names = (list) => list.map(([n]) => n.replaceAll("\uFF0E", ".").replace(/^\uFF04/, "$")).join(", ");
            return (
              <div key={c.dep_id} className="flex flex-col gap-4 rounded-[24px] bg-card p-4 shadow-soft sm:flex-row sm:items-center" data-testid={`shared-item-${c.dep_id}`}>
                <TripPhoto src={c.image} dest={c.dest_slug} seed={c.trip_id} className="h-24 w-full rounded-2xl object-cover sm:w-36" />
                <div className="min-w-0 flex-1">
                  <Link to={`/trip/${c.trip_id}?dep=${encodeURIComponent(c.dep_id)}`} className="font-display text-xl hover:underline">{c.title}</Link>
                  <p className="text-sm text-muted-foreground">{c.op.name} · {fmtRange(c.start, c.end)} · <b className="text-foreground">{c.price_from ? "from " : ""}{money(c.true_price, currency, c.dtype === "international")}</b> per person{c.gst_extra ? " + 5% GST" : ""}</p>
                  {(ups.length > 0 || downs.length > 0) && <p className="mt-1 text-xs text-muted-foreground">{[ups.length ? `${names(ups)} liked` : null, downs.length ? `${names(downs)} passed` : null].filter(Boolean).join(" · ")}</p>}
                </div>
                <div className="flex gap-2">
                  {/* your own vote stays marked, so you can see it and tap again to take it back */}
                  <button data-testid={`vote-up-${c.dep_id}`} onClick={() => vote(c.dep_id, "up")} aria-pressed={mine === "up"} aria-label={`Like (${ups.length})`}
                    className={`flex items-center gap-1.5 rounded-full border-2 px-4 py-2 text-sm font-semibold hover:border-mint hover:text-mint ${mine === "up" ? "border-mint bg-mint/10 text-mint" : ""}`}><ThumbsUp size={15} /> {ups.length}</button>
                  <button data-testid={`vote-down-${c.dep_id}`} onClick={() => vote(c.dep_id, "down")} aria-pressed={mine === "down"} aria-label={`Pass (${downs.length})`}
                    className={`flex items-center gap-1.5 rounded-full border-2 px-4 py-2 text-sm font-semibold hover:border-coral hover:text-coral ${mine === "down" ? "border-coral bg-coral/10 text-coral" : ""}`}><ThumbsDown size={15} /> {downs.length}</button>
                </div>
              </div>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}

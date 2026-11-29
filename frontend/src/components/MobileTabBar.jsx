import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Heart, Search, UserRound } from "lucide-react";
import { useApp } from "@/context/AppState";

// a trip page has its own bar at the bottom (price and Book); the login pages and admin need no tabs
const NO_TABS = /^\/(trip\/|admin|login|signup)/;

/**
 * The tabs at the bottom of a phone, as on Airbnb: Explore, the shortlist, and log in (or your account). They slide
 * away while you scroll down to read and come back as soon as you scroll up. While they show, `--tabbar` on the root
 * holds their height, so the floating buttons ("Show map", the compare tray) sit above them instead of under them.
 */
export default function MobileTabBar() {
  const { hearts, user, checking, signOut } = useApp();
  const { pathname, search } = useLocation();
  const [away, setAway] = useState(false);
  const [account, setAccount] = useState(false);
  const box = useRef(null);
  const off = NO_TABS.test(pathname);
  const shown = !off && !away;

  useEffect(() => { setAway(false); setAccount(false); }, [pathname]);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return; // ignore the jitter of a resting thumb
      setAway(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--tabbar", shown ? "calc(64px + env(safe-area-inset-bottom, 0px))" : "0px");
    if (!shown) setAccount(false);
  }, [shown]);
  useEffect(() => () => document.documentElement.style.removeProperty("--tabbar"), []);
  useEffect(() => {
    if (!account) return undefined;
    const outside = (e) => !box.current?.contains(e.target) && setAccount(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [account]);

  if (off) return null;
  const tab = (on) => `relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${on ? "text-coral" : "text-[#5b6066]"}`;
  return (
    <nav ref={box} aria-label="Main" data-testid="mobile-tabbar"
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-[#e7dece] bg-[#fffdf9]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur transition-transform duration-300 md:hidden ${away ? "translate-y-full" : ""}`}>
      <div className="mx-auto flex h-16 max-w-md">
        {/* the home page is where exploring starts, so Explore is lit there too */}
        <NavLink to="/search" data-testid="tab-explore" className={({ isActive }) => tab(isActive || pathname === "/")}>
          <Search size={22} strokeWidth={1.8} aria-hidden />Explore
        </NavLink>
        <NavLink to="/shortlist" data-testid="tab-shortlist" className={({ isActive }) => tab(isActive)}>
          <Heart size={22} strokeWidth={1.8} aria-hidden />Shortlist
          {hearts.length > 0 && <span data-testid="tab-shortlist-count" className="absolute left-1/2 top-2 ml-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">{hearts.length}</span>}
        </NavLink>
        {checking ? <span className="flex-1" />
          : user ? (
            <button type="button" data-testid="tab-account" onClick={() => setAccount((a) => !a)} aria-expanded={account} className={tab(account)}>
              <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-[#16181b] text-[11px] text-white">{user.name?.trim()?.[0]?.toUpperCase() || "?"}</span>You
            </button>
          ) : (
            <NavLink to="/login" state={{ from: pathname + search }} data-testid="tab-login" className={({ isActive }) => tab(isActive)}>
              <UserRound size={22} strokeWidth={1.8} aria-hidden />Log in
            </NavLink>
          )}
      </div>
      {account && user && (
        <div data-testid="tab-account-menu" className="absolute bottom-full right-3 mb-2 w-60 rounded-2xl border border-[#e7dece] bg-[#fffdf9] p-2 text-[15px] shadow-[0_8px_28px_rgba(22,24,27,.12)]">
          <p className="truncate px-4 pb-1 pt-2 font-medium text-[#16181b]">{user.name}</p>
          <p className="truncate px-4 pb-2 text-[13px] text-[#5f656b]">{user.email}</p>
          <button type="button" onClick={() => { setAccount(false); signOut(); }} data-testid="tab-logout"
            className="w-full rounded-xl border-t border-[#e7dece] px-4 py-2.5 text-left transition-colors hover:bg-[#f1eadd]">Log out</button>
        </div>
      )}
    </nav>
  );
}

import { useEffect } from "react";

// the site's own title (index.html), kept for the home page
const SITE = "getPackd | Group trips in one place";

/** Names the page in the browser tab and in shared links: "Group trips in Ladakh · getPackd". No title: the site's. */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · getPackd` : SITE;
  }, [title]);
}

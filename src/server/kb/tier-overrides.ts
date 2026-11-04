import type { RarityId } from "@/lib/shared";

/**
 * Editorial corrections to the computed tiers (see tiers.ts): question id → answer (as listed) → tier.
 * Made with AI assistance and a manual pass where Wikipedia readership misjudges how readily a fan would think
 * of an answer *for this question*: a famous moment whose player is little read about today, a well-known
 * answer whose page is quiet (or was renamed), or a big name that is an unexpected answer here.
 * Admins can make further corrections at /admin/tiers; those are stored in the database and win over these.
 */
export const TIER_OVERRIDES: Record<string, Record<string, RarityId>> = {
  "aw-ballon-dor": { "Michel Platini": "unusual", "Franz Beckenbauer": "unusual" },
  "aw-ballon-dor-english-club": { "Rodri": "unusual", "Michael Owen": "unusual" },
  "aw-wc-top-scorer": { "Just Fontaine": "rare" }, // 13 goals in 1958, still the record
  "aw-pl-golden-boot": { "Luis Suárez": "unusual", "Didier Drogba": "unusual", "Robin van Persie": "unusual" },
  "aw-golden-shoe": { "Luis Suárez": "unusual" },
  "aw-pfa-poty": { "Luis Suárez": "unusual" },
  "rc-pl-30-season": { "Alan Shearer": "common", "Luis Suárez": "unusual" },
  "rc-pl-100-goals": { "Andy Cole": "unusual" },
  "cl-france-champions": { "RC Strasbourg": "rare", "RC Lens": "unusual" },
  "cl-fa-cup-winners": { "Wigan Athletic": "rare" }, // the 2013 upset
  "in-wc-2022-teams": { "Qatar": "common" }, // the hosts
  "in-concacaf-wc": { "Costa Rica": "unusual" }, // 2014 quarter-finalists
  "in-african-wc": { "DR Congo": "rare" }, // only as Zaire, 1974
  "in-afcon-winners": { "DR Congo": "unusual" },
  "in-afc-wc": { "Dutch East Indies": "one_in_a_million" }, // 1938; the page measured is today's Indonesia
  "in-euro-hosts": { "West Germany": "rare" }, // 1988; the page measured is today's Germany
  "mg-man-utd": { "Ryan Giggs": "rare", "Michael Carrick": "unusual" }, // interim spells only
  "mg-england-managers": { "Alf Ramsey": "unusual" },
  "mg-real-madrid": { "Vicente del Bosque": "unusual" },
  "mg-arsenal": { "George Graham": "unusual" },
  "hi-beckham-clubs": { "LA Galaxy": "unusual" },
  "pl-gk-scored": { "Brad Friedel": "rare", "Jens Lehmann": "rare", "Peter Shilton": "rare", "Edwin van der Sar": "rare" },
  "pl-wc-final-scorers": { "Geoff Hurst": "common", "Mario Götze": "common", "Marco Materazzi": "unusual" },
  "pl-france-wc-winners": { "Hugo Lloris": "unusual", "Didier Deschamps": "unusual" }, // the two captains
  "pl-wc-winning-gk": { "Gordon Banks": "unusual", "Dino Zoff": "unusual" },
  "pl-libertadores-ucl": { "Cafu": "unusual" },
  "st-brazil-2014": { "Castelão": "unusual" }, // page renamed during the year: too few views measured
  "st-pl-2526": { "Hill Dickinson Stadium": "unusual" }, // Everton's new ground; many fans still think Goodison
};

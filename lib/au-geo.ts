import { ReplayStep } from "./types";

export interface AuStateGeo {
  id: string;
  name: string;
  labelPos: [number, number];
  coords: [number, number][];
}

export const AU_STATES: AuStateGeo[] = [
  {
    id: "WA",
    name: "Western Australia",
    labelPos: [122.0, -25.2],
    coords: [
      [113.45, -22.2], [114.15, -21.8], [115.6, -21.1], [116.85, -20.6], [118.6, -20.3],
      [119.9, -19.9], [121.5, -18.7], [122.25, -17.95], [123.05, -16.45], [124.45, -15.3],
      [125.95, -14.15], [127.6, -14.25], [128.95, -14.85], [129.0, -14.9], [129.0, -31.68],
      [127.0, -32.25], [125.1, -32.4], [123.65, -33.88], [121.88, -33.86], [119.95, -34.05],
      [117.88, -35.02], [116.1, -34.95], [115.05, -34.35], [115.35, -33.4], [115.75, -32.05],
      [115.1, -30.3], [114.6, -28.75], [113.8, -26.5], [113.45, -24.4], [113.45, -22.2],
    ],
  },
  {
    id: "NT",
    name: "Northern Territory",
    labelPos: [133.5, -19.4],
    coords: [
      [129.0, -14.9], [130.05, -13.6], [130.85, -12.45], [132.4, -11.4], [134.4, -11.95],
      [136.75, -12.35], [136.45, -13.75], [135.75, -14.85], [137.1, -15.95], [138.0, -16.75],
      [138.0, -26.0], [129.0, -26.0], [129.0, -14.9],
    ],
  },
  {
    id: "SA",
    name: "South Australia",
    labelPos: [135.6, -30.2],
    coords: [
      [129.0, -26.0], [141.0, -26.0], [141.0, -38.05], [140.2, -37.55], [139.65, -36.65],
      [138.55, -35.55], [138.5, -34.8], [137.75, -33.1], [137.1, -34.9], [135.85, -34.75],
      [134.85, -33.6], [133.65, -32.15], [131.65, -31.5], [129.0, -31.68], [129.0, -26.0],
    ],
  },
  {
    id: "QLD",
    name: "Queensland",
    labelPos: [144.6, -22.2],
    coords: [
      [138.0, -16.75], [139.6, -17.55], [140.95, -17.45], [141.45, -15.3], [141.8, -12.9],
      [142.53, -10.75], [143.15, -12.35], [144.2, -14.4], [145.4, -15.75], [146.15, -17.95],
      [147.15, -19.25], [148.95, -20.55], [149.85, -22.15], [150.9, -23.5], [152.5, -25.1],
      [153.15, -26.7], [153.55, -28.16], [152.2, -28.4], [151.1, -28.95], [149.0, -29.0],
      [141.0, -29.0], [141.0, -26.0], [138.0, -26.0], [138.0, -16.75],
    ],
  },
  {
    id: "NSW",
    name: "New South Wales",
    labelPos: [146.8, -32.4],
    coords: [
      [141.0, -29.0], [149.0, -29.0], [151.1, -28.95], [153.55, -28.16], [153.2, -30.25],
      [152.85, -31.5], [152.2, -32.65], [151.3, -33.85], [150.85, -34.95], [150.1, -36.5],
      [149.98, -37.5], [148.2, -36.65], [146.9, -36.05], [145.0, -35.85], [143.4, -35.1],
      [141.0, -34.02], [141.0, -29.0],
    ],
  },
  {
    id: "VIC",
    name: "Victoria",
    labelPos: [144.2, -36.9],
    coords: [
      [141.0, -34.02], [143.4, -35.1], [145.0, -35.85], [146.9, -36.05], [148.2, -36.65],
      [149.98, -37.5], [148.2, -37.85], [146.4, -38.85], [145.0, -38.45], [144.65, -38.28],
      [143.55, -38.85], [142.2, -38.35], [141.0, -38.05], [141.0, -34.02],
    ],
  },
  {
    id: "TAS",
    name: "Tasmania",
    labelPos: [146.6, -42.0],
    coords: [
      [144.65, -40.72], [146.4, -41.05], [148.3, -40.85], [148.25, -42.2],
      [147.65, -43.25], [146.6, -43.55], [145.6, -43.1], [144.95, -41.8], [144.65, -40.72],
    ],
  },
  {
    id: "ACT",
    name: "ACT",
    labelPos: [149.13, -35.42],
    coords: [
      [148.78, -35.15], [149.38, -35.18], [149.3, -35.85], [148.8, -35.8], [148.78, -35.15],
    ],
  },
];

export const AU_CITIES: Array<{ name: string; coords: [number, number] }> = [
  { name: "Sydney", coords: [151.21, -33.87] },
  { name: "Melbourne", coords: [144.96, -37.81] },
  { name: "Brisbane", coords: [153.03, -27.47] },
  { name: "Adelaide", coords: [138.6, -34.93] },
  { name: "Perth", coords: [115.86, -31.95] },
  { name: "Canberra", coords: [149.13, -35.28] },
  { name: "Hobart", coords: [147.33, -42.88] },
  { name: "Darwin", coords: [130.84, -12.46] },
];

export const FOOTPRINT_TAGS = [
  { id: "retail", label: "Retail & Cold-Chain" },
  { id: "yotpo", label: "SaaS: Yotpo / eComm" },
  { id: "aws", label: "Cloud: AWS Sydney" },
  { id: "banking", label: "Banking & Payments" },
  { id: "logistics", label: "Logistics & Postal" },
  { id: "federal", label: "Federal / SOCI Act" },
];

export const REPLAY_STEPS: ReplayStep[] = [
  { date: "2026-12-04", label: "Dec 4", note: "Woolworths discloses Dec 3 breach (~14M records); early retail wave" },
  { date: "2026-12-09", label: "Dec 9", note: "Woolworths second wave & online shutdown; NAB DDoS; Bunnings records" },
  { date: "2026-12-12", label: "Dec 12", note: "Yotpo SaaS breach confirmed; Woolworths fresh produce gaps & A$180M hit" },
  { date: "2026-12-18", label: "Dec 18", note: "CI-ISAC raises AU threat to HIGH; Australia Post NSW Supreme Court injunction" },
  { date: "2026-12-20", label: "Dec 20", note: "Dept. of Home Affairs & AGD contain non-core portals; Aldi supplier notice" },
  { date: "2026-12-23", label: "Dec 23", note: "UBS models up to A$1.1B WOW Q2 drag; continuous Telegraph monitoring" },
];

export const TELEGRAPH_COLLABORATORS = [
  {
    builder: "ace (Osuwon / Community Cascade)",
    miners: "#7039 osuwon-footing",
    role: "Public DNS & supply links (limit: a link does not show that a disruption reached anyone) + unified Cascade host",
    url: "https://github.com/ace-coderr/telegraph-cascade",
  },
  {
    builder: "mrnetwork0001 (Truvian)",
    miners: "#7052, #6479, #7064, #7065, #7056, #7068",
    role: "ASX share price reactions, ASX filings, AU news & IOC/URL checks",
    url: "https://github.com/mrnetwork0001/Truvian",
  },
  {
    builder: "MONEY OWED",
    miners: "#7116 moneyowed-supplier-links",
    role: "AusTender federal contracts, AusPost partners, AWS AU orgs & Port of Melbourne tenants",
    url: "https://moneyowed.38-49-216-59.sslip.io/miner-links.yaml",
  },
  {
    builder: "ANThonyRix (Countersign)",
    miners: "#6596, #6762, #6763",
    role: "Maritime AIS/port wait delays, leak-free AU news & B2B/SaaS enricher",
    url: "https://github.com/ANThonyRix/countersign-miners",
  },
  {
    builder: "investor567768 (Chrysolite)",
    miners: "#6895 chrysolite-aemo-nem-price",
    role: "Real 5-minute AEMO NEM wholesale electricity spot prices (NSW/VIC/QLD/SA/TAS)",
    url: "https://github.com/investor567768/telegraph-provider",
  },
  {
    builder: "defisensei-maxxing (Sensei)",
    miners: "#7040 sensei-disruption-cost",
    role: "Contractual delay & disruption obligation calculator",
    url: "https://github.com/defisensei-maxxing/telegraph-contract-triggers",
  },
  {
    builder: "Ritapossible (AdversarialEval)",
    miners: "#7043 asx-share-price",
    role: "Independent ASX equity verification & adversarial checks",
    url: "https://github.com/Ritapossible/AdversarialEval",
  },
  {
    builder: "zkasuran · LiveCert · Sentinel · AsuraProof",
    miners: "#6347, #6229, #6947 (and original Cascade design)",
    role: "Original Telegraph Cascade design, general web intelligence & PortWatch reference",
    url: "https://telegraph-cascade-community.vercel.app",
  },
  {
    builder: "kellycryptos (Faultline / SkyClaim)",
    miners: "#6774, #6767, #6777, #6778, #6769, #7808, #7809, #7810, #7811, #7814, #7816",
    role: "GLEIF LEI, CVE/CVSS, TLS, URL/DNS, email auth (SPF/DMARC/DKIM), ASX/US spot prices, classify, extract & sentiment",
    url: "https://github.com/kellycryptos/SkyClaim",
  },
] as const;

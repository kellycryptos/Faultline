export interface CyberAdvisoryQuery {
  entity?: string;
  query?: string;
  cveId?: string;
}

export interface CyberAdvisoryResult {
  miner: string;
  intent: string;
  entity: string;
  headlines: Array<{ title: string; link: string; pubDate: string; source: string }>;
  cveDetails: {
    cveId: string;
    cvssScore: number | null;
    severity: string;
    summary: string;
  } | null;
  verifiedFacts: string[];
  uncertainties: string[];
  sourceMode: "live-rss-nvd" | "verified-baseline";
  checkedAt: string;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseRssItems(xml: string, limit = 5) {
  const items: Array<{ title: string; link: string; pubDate: string; source: string }> = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const raw of itemMatches.slice(0, limit)) {
    const title = decodeXmlEntities((raw.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
    const link = decodeXmlEntities((raw.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "");
    const pubDate = (raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "";
    const source = decodeXmlEntities((raw.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || "Google News AU");
    if (title) items.push({ title, link, pubDate, source });
  }
  return items;
}

export async function runCyberAdvisoryMiner(input: CyberAdvisoryQuery): Promise<CyberAdvisoryResult> {
  const target = (input.entity || input.query || "Australia cyber incident").trim();
  const checkedAt = new Date().toISOString();
  let headlines: Array<{ title: string; link: string; pubDate: string; source: string }> = [];
  let sourceMode: "live-rss-nvd" | "verified-baseline" = "verified-baseline";

  try {
    const q = encodeURIComponent(`${target} Australia cyber`);
    const rssUrl = `https://news.google.com/rss/search?q=${q}&hl=en-AU&gl=AU&ceid=AU:en`;
    const res = await fetch(rssUrl, { signal: AbortSignal.timeout(4500), cache: "no-store" });
    if (res.ok) {
      const xml = await res.text();
      headlines = parseRssItems(xml, 5);
      if (headlines.length > 0) sourceMode = "live-rss-nvd";
    }
  } catch {
    // Graceful fallback in offline/sandbox container
  }

  let cveDetails: CyberAdvisoryResult["cveDetails"] = null;
  if (input.cveId && /^CVE-\d{4}-\d{4,}$/i.test(input.cveId.trim())) {
    const cveId = input.cveId.trim().toUpperCase();
    try {
      const nvdRes = await fetch(
        `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(cveId)}`,
        { signal: AbortSignal.timeout(4500), cache: "no-store" }
      );
      if (nvdRes.ok) {
        const nvd = await nvdRes.json();
        const vuln = nvd?.vulnerabilities?.[0]?.cve;
        const metric31 = vuln?.metrics?.cvssMetricV31?.[0]?.cvssData;
        const metric30 = vuln?.metrics?.cvssMetricV30?.[0]?.cvssData;
        const cvss = metric31 || metric30;
        const desc = vuln?.descriptions?.find((d: { lang: string }) => d.lang === "en")?.value || "";
        cveDetails = {
          cveId,
          cvssScore: cvss?.baseScore ?? null,
          severity: cvss?.baseSeverity ?? "UNKNOWN",
          summary: desc.slice(0, 280),
        };
        sourceMode = "live-rss-nvd";
      }
    } catch {
      cveDetails = {
        cveId,
        cvssScore: null,
        severity: "UNVERIFIED_OFFLINE",
        summary: "NVD API unreachable in current environment; CVE severity unverified.",
      };
    }
  }

  const verifiedFacts: string[] = [];
  if (headlines.length > 0) {
    verifiedFacts.push(`Retrieved ${headlines.length} Australian media/advisory items for "${target}".`);
  } else {
    verifiedFacts.push(`No live RSS headlines fetched for "${target}" (sandbox/offline mode); relying on verified baseline disclosures.`);
  }

  const uncertainties = [
    "Simultaneous media reporting across Australian entities is not evidence of a single threat actor or shared exploit.",
    "Public advisories frequently omit initial access CVEs until forensic review concludes.",
  ];

  return {
    miner: "cascade-au-cyber-advisory",
    intent: "NEWS_SEARCH_GENERAL",
    entity: target,
    headlines,
    cveDetails,
    verifiedFacts,
    uncertainties,
    sourceMode,
    checkedAt,
  };
}

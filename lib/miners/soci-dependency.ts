import dns from "node:dns/promises";

export interface SociDependencyQuery {
  domain?: string;
  organization?: string;
}

export interface SociDependencyResult {
  miner: string;
  intent: string;
  organization: string;
  domain: string;
  sociClassification: {
    sector: string;
    tier: string;
    regulatedUnderSoci2018: boolean;
  };
  observedInfrastructure: {
    mxProviders: string[];
    txtVendors: string[];
    nsProviders: string[];
    sourceMode: "live-dns" | "verified-baseline";
  };
  sharedDependencyCaveat: string;
  checkedAt: string;
}

const ORG_DIRECTORY: Record<
  string,
  { domain: string; sector: string; tier: string; soci: boolean; baselineVendors: string[] }
> = {
  woolworths: {
    domain: "woolworths.com.au",
    sector: "Food & Grocery",
    tier: "Part 2B · Critical Infrastructure",
    soci: true,
    baselineVendors: ["Akamai / Cloud CDN", "Microsoft 365", "Everyday Rewards Loyalty Core"],
  },
  auspost: {
    domain: "auspost.com.au",
    sector: "Transport & Postal",
    tier: "Part 2B · Critical Infrastructure",
    soci: true,
    baselineVendors: ["AWS ap-southeast-2", "Enterprise Mail / Consignment APIs"],
  },
  nab: {
    domain: "nab.com.au",
    sector: "Banking & Payments",
    tier: "Part 2B · Critical Infrastructure",
    soci: true,
    baselineVendors: ["Multi-region AU Cloud", "NPP Payment Rail", "Akamai / Edge Mitigation"],
  },
  "home-affairs": {
    domain: "homeaffairs.gov.au",
    sector: "Federal Government",
    tier: "Part 2B · Critical Government",
    soci: true,
    baselineVendors: ["GovCMS / Protected Federal Hosting"],
  },
  bunnings: {
    domain: "bunnings.com.au",
    sector: "General Retail / Construction Supply",
    tier: "Non-SOCI · Commercial",
    soci: false,
    baselineVendors: ["Supplier & Online Order Portals"],
  },
  yotpo: {
    domain: "yotpo.com",
    sector: "Data Storage & Processing (Third-Party SaaS)",
    tier: "Supply Chain · Relevant Service",
    soci: false,
    baselineVendors: ["Yotpo Reviews & Loyalty JS/API across 12+ AU Retailers"],
  },
};

export async function runSociDependencyMiner(
  input: SociDependencyQuery
): Promise<SociDependencyResult> {
  const key = (input.organization || "woolworths").toLowerCase().replace(/\s+/g, "-");
  const matched =
    ORG_DIRECTORY[key] ||
    Object.values(ORG_DIRECTORY).find((v) =>
      v.domain.includes((input.domain || key).toLowerCase())
    ) || {
      domain: input.domain || "woolworths.com.au",
      sector: "Enterprise / Unclassified",
      tier: "Assessment Pending",
      soci: false,
      baselineVendors: [],
    };

  const domain = (input.domain || matched.domain).replace(/^https?:\/\//, "").split("/")[0];
  let mxProviders: string[] = [];
  let txtVendors: string[] = [];
  let nsProviders: string[] = [];
  let sourceMode: "live-dns" | "verified-baseline" = "verified-baseline";

  try {
    const [mx, ns, txt] = await Promise.all([
      dns.resolveMx(domain).catch(() => []),
      dns.resolveNs(domain).catch(() => []),
      dns.resolveTxt(domain).catch(() => []),
    ]);
    if (mx.length || ns.length || txt.length) {
      mxProviders = mx.slice(0, 4).map((m) => m.exchange);
      nsProviders = ns.slice(0, 4);
      txtVendors = txt
        .flat()
        .filter((t) => /spf1|dmarc|atlassian|google|microsoft|salesforce|yotpo|aws|cloudflare/i.test(t))
        .slice(0, 5);
      sourceMode = "live-dns";
    }
  } catch {
    // Graceful fallback in offline/DNS-restricted container
  }

  return {
    miner: "cascade-au-soci-dependency",
    intent: "CORPORATE_REGISTRY_LOOKUP_GENERAL",
    organization: input.organization || domain,
    domain,
    sociClassification: {
      sector: matched.sector,
      tier: matched.tier,
      regulatedUnderSoci2018: matched.soci,
    },
    observedInfrastructure: {
      mxProviders: mxProviders.length ? mxProviders : matched.baselineVendors,
      txtVendors,
      nsProviders,
      sourceMode,
    },
    sharedDependencyCaveat:
      "Observed shared DNS, CDN, or SaaS dependencies indicate potential exposure surfaces — never confirmed compromise unless independently verified.",
    checkedAt: new Date().toISOString(),
  };
}

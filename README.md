# Faultline

**Australian cyber-impact intelligence — turning incidents into verifiable operational, supply-chain, and financial cascades via Telegraph Protocol.**

> *"Knowing which company was attacked is only the beginning. Faultline tracks what broke, what recovered, who else is exposed, where capital moves, and how reliable every claim is."*

[**Repository**](https://github.com/kellycryptos/Faultline) · [**MIT License**](LICENSE) · [**Specialist Miners (`public/miners/`)**](public/miners/) · [**MCP Server (`mcp/server.ts`)**](mcp/server.ts)

---

## Telegraph Direct-Miner Orchestration & Receipt Box

Faultline executes live intelligence requests through **Telegraph Protocol's direct Miner request mechanism** (`POST /engine/ask/:minerId`) across both community-built Cascade Miners and Faultline's 5 reusable specialist Miners:

### Integrated Community Telegraph Miners & Contributors (Direct `/engine/ask/:minerId`)
Built collaboratively with the Telegraph Cascade community — also see the restored unified Cascade continuation ([`ace-coderr/telegraph-cascade`](https://github.com/ace-coderr/telegraph-cascade), where Faultline's PR #1 order-depth controls, `#6596`, and `#7116` normalisers are merged) and [`telegraph-cascade-community.vercel.app`](https://telegraph-cascade-community.vercel.app).

| Miner ID | Slug | Builder / Role in Faultline | Source / Attribution |
| :--- | :--- | :--- | :--- |
| **`#7052` / `#6479`** | `truvian-asx-price` / `truvian-filings` | ASX equity price `/reaction` vs ASX 200 & live ASX filings `/monitor` | [`mrnetwork0001` (Truvian)](https://github.com/mrnetwork0001/Truvian) |
| **`#7064` / `#7065`** | `truvian-news-search` / `truvian-news-headlines` | Multi-feed AU news search & headlines | [`mrnetwork0001` (Truvian)](https://truvian.xyz/) |
| **`#7056` / `#7068`** | `truvian-threat-intel` / `truvian-url-verdict` | Keyless blocklist IOC & URL safety checks | [`mrnetwork0001` (Truvian)](https://github.com/mrnetwork0001/Truvian) |
| **`#7039`** | `osuwon-footing` | Public DNS & shared provider dependency mapping *(limit: "a link does not show that a disruption reached anyone")* | [`ace-coderr` (Osuwon Footing #7039)](https://ace-coderr.github.io/osuwon/map/?company=Woolworths) |
| **`#7116`** | `moneyowed-supplier-links` | AusTender federal contracts (58,915 notices), AusPost 186 partners, AWS AU 144 orgs, Port of Melbourne 34 tenants | [MONEY OWED](https://moneyowed.38-49-216-59.sslip.io/miner-links.yaml) |
| **`#7040`** | `sensei-disruption-cost` | Contractual delay & disruption cost calculator (24H / 7D / 30D) | [`defisensei-maxxing` (Sensei)](https://github.com/defisensei-maxxing/telegraph-contract-triggers) |
| **`#6762` / `#6763` / `#6596`** | `countersign-intel` / `countersign-enrich` / `countersign-maritime` | Leak-free `as_of` AU news, B2B/SaaS fingerprinting, primary maritime AIS delay risk (auto-failover when `#6947` returns upstream 402) | [`ANThonyRix` (Countersign)](https://github.com/ANThonyRix/countersign-miners) |
| **`#6895`** | `chrysolite-aemo-nem-price` | Real 5-minute AEMO NEM spot electricity prices (`NSW1`, `VIC1`, `QLD1`, `SA1`, `TAS1`) + historical DispatchIS intervals | [`investor567768` (Chrysolite)](https://github.com/investor567768/telegraph-provider) |
| **`#7043`** | `asx-share-price` | ASX equity price cross-check backup | [`Ritapossible` (AdversarialEval)](https://github.com/Ritapossible/AdversarialEval) |
| **`#6947` / `#6347` / `#6229`** | `asuraproof-port-wait` / `livecert` / `sentinel-risk-oracle` | PortWatch reference, sourced web answers & original Cascade architecture (`zkasuran`) | AsuraProof · LiveCert · Sentinel · [`ace-coderr/telegraph-cascade`](https://github.com/ace-coderr/telegraph-cascade) |
| **`#6774` / `#6767` / `#6777` / `#6778` / `#6769`** | `skyclaim-gleif-corp-v1` / `cve-nvd-osv-v1` / `tls-cert-v1` / `url-phish-v1` / `dns-ip-v1` | Approved GLEIF LEI lookup, NVD/OSV CVE CVSS triage, port-443 TLS check & independent URL/DNS failover | [`kellycryptos` (SkyClaim / Faultline)](https://github.com/kellycryptos/SkyClaim) |
| **`#7808` / `#7809` / `#7810` / `#7811` / `#7814` / `#7816`** | `skyclaim-asx-equity-v1` / `classify-v1` / `email-sec-v1` / `extract-v1` / `sentiment-v1` / `us-equity-v1` | Approved ASX failover & US vendor equity spot feeds, email auth audit (MX/SPF/DMARC/DKIM), text classification, structured extraction & sentiment scoring | [`kellycryptos` (SkyClaim / Faultline)](https://github.com/kellycryptos/SkyClaim) |

### Faultline Specialist Miners & Core Modules

| Capability | Telegraph Protocol / Miner | Source & Endpoint |
| :--- | :--- | :--- |
| **Live Telegraph Ask & Escrow** | `POST /engine/ask`, `/engine/escrow/balance`, `/leaderboard/miners` | [`lib/telegraph-client.ts`](lib/telegraph-client.ts) |
| **AU Cyber Advisory & CVE Miner** | `cascade-au-cyber-advisory` (`NEWS_SEARCH_GENERAL`, `THREAT_INTELLIGENCE_INDICATOR`, `VULNERABILITY_TRIAGE_GENERAL`) | [`lib/miners/cyber-advisory.ts`](lib/miners/cyber-advisory.ts) · [`/api/miner/cyber-advisory`](app/api/miner/cyber-advisory/route.ts) |
| **ASX Equity & Capital Flow Miner** | `cascade-asx-financial-impact` (`STOCK_PRICE_ASX_EQUITY`, `FINANCIAL_DATA_GENERAL`) | [`lib/miners/asx-financial.ts`](lib/miners/asx-financial.ts) · [`/api/miner/asx-financial`](app/api/miner/asx-financial/route.ts) |
| **SOCI Act & Dependency Miner** | `cascade-au-soci-dependency` (`CORPORATE_REGISTRY_LOOKUP_GENERAL`, `VENDOR_VERIFY_GENERAL`) | [`lib/miners/soci-dependency.ts`](lib/miners/soci-dependency.ts) · [`/api/miner/soci-dependency`](app/api/miner/soci-dependency/route.ts) |
| **Cold-Chain & Maritime Logistics Miner** | `cascade-au-supply-logistics` (`LIVE_PORT_CONGESTION_GENERAL`, `SHIPMENT_DELAY_RISK_GENERAL`) | [`lib/miners/supply-logistics.ts`](lib/miners/supply-logistics.ts) · [`/api/miner/supply-logistics`](app/api/miner/supply-logistics/route.ts) |
| **Independent Brier & Anti-Correlation Verifier** | `cascade-brier-claim-verifier` (`FACT_CHECK_GENERAL`, `EVENT_OUTCOME_RESOLUTION_GENERAL`) | [`lib/miners/brier-verifier.ts`](lib/miners/brier-verifier.ts) · [`/api/miner/brier-verifier`](app/api/miner/brier-verifier/route.ts) |
| **Continuous Lifecycle Engine** | Ask → Verify → Follow-Up Generation → What Changed → Webhooks | [`lib/cascade-engine.ts`](lib/cascade-engine.ts) |
| **MCP Server (7 Tools)** | Exact parity with Web UI & REST APIs | [`mcp/server.ts`](mcp/server.ts) |

---

## Core Capabilities

1. **Interactive Australia Cascade Map ([`AustraliaCascadeMap.tsx`](components/AustraliaCascadeMap.tsx))** — 60fps geospatial canvas mapping active Australian incidents, regional stability (`WA / TAS / NT`), and branching multi-order consequences.
2. **Multi-Order Consequences & Shared Dependencies** — Investigates cold-chain truck capacity, short-shelf-life horticulture, linked basket SKUs, and 1-to-many SaaS blasts (e.g., Yotpo across 12+ AU retail brands) with an explicit **Anti-Correlation Gate** that blocks attributing disjoint incidents (e.g., Dept. of Home Affairs, Attorney-General's Dept.) without shared IOCs.
3. **Follow the Money & Scenario Sensitivity** — Models Best / Baseline / Worst scenarios, ASX equity reactions (`WOW.AX`), and displaced-demand caveats (e.g., Coles capacity warnings and Aldi's Dec 18–19 supplier portal containment).
4. **Live · Detonate · Replay**
   - **Live:** Continuously updated Australian incidents, `What Changed` diffs, and `Recovered vs. Affected vs. Unknown` service states.
   - **Detonate:** Synthetic 24H / 7D / 30D disruption simulations on critical anchors (`AWS Sydney ap-southeast-2`, `Port of Melbourne`, `Woolworths`, `NAB`, `Bunnings`) clearly labeled `SIMULATED`.
   - **Replay:** Strict timeline isolation (`Dec 4` → `Dec 23`) — future incidents, future findings, and post-date claim resolutions are never leaked into historical snapshots.
5. **Brier Calibration & Provenance** — Separates event probability from evidence reliability, preserves immutable historical predictions, and computes per-Miner Brier scores.
6. **My Footprint (Enterprise & SOCI Act 2018)** — Filters exposures across Retail & Cold-Chain, Shared SaaS, AWS Sydney, Banking & Payments, Logistics & Postal, and Federal / SOCI Part 2B classifications.
7. **Continuous Signal Stream & Autonomous Follow-Ups** — Queries Telegraph Protocol (`Ask & Verify`), executes specialist Miners concurrently, generates follow-up questions from unresolved uncertainties, and dispatches webhooks.

---

## 90-Second Quickstart (Zero-Config Sandbox Resilient)

Faultline boots cleanly with **no `.env` file** present:

```bash
git clone https://github.com/kellycryptos/Faultline.git
cd Faultline
npm install
npm run lint
npm test
npm run build && npm start
```

Open `http://localhost:3000`.

### Enable Live Telegraph Protocol Queries
```bash
cp .env.example .env
# Set TELEGRAPH_API_KEY=anjoman_...
npm run test:telegraph
```

Live test verified against `https://devnode.telegraphprotocol.com` (Epoch 259) and `https://backend.telegraphprotocol.com` routing `WEB_SEARCH_GENERAL` to `Telegraph Sentinel Risk Intelligence` (miner `6229`, `$0.01`, returning real `signalHash` and `receiptHash` receipts).

---

## Programmatic Interfaces (REST & MCP)

### REST Endpoints
- `GET /api/health` — Telegraph connectivity, epoch, escrow status, specialist Miners
- `GET /api/cascades?mode=live|detonate|replay&severity=50&asOf=2026-12-23`
- `GET /api/incidents/[id]`
- `POST /api/investigate` — `{ "entityId": "woolworths", "question": "..." }`
- `POST /api/signal-tick` — Executes next queued autonomous investigation & dispatches webhooks
- `POST /api/detonate` — `{ "targetId": "port-melb", "duration": "7D", "severity": 65 }`
- `POST /api/footprint` — `{ "tags": ["retail", "aws"], "states": ["NSW", "VIC"] }`
- `GET /api/calibration?asOf=2026-12-23`
- `GET|POST /api/webhooks` — Register HTTPS webhooks or dispatch test reflex events

### Reusable Specialist Miner Endpoints (`/api/miner/*`)
Manifests in [`public/miners/`](public/miners/):
- `GET /api/miner/cyber-advisory?entity=Woolworths`
- `GET /api/miner/asx-financial?ticker=WOW.AX`
- `GET /api/miner/soci-dependency?organization=woolworths`
- `GET /api/miner/supply-logistics?node=Port%20of%20Melbourne&durationHours=168&severity=60`
- `POST /api/miner/brier-verifier` — `{ "claim": "...", "evidenceText": "..." }`

### MCP Server (`stdio`)
```bash
npm run mcp
```
Exposes 7 tools: `get_live_cascades`, `get_verification_trace`, `check_footprint_exposure`, `simulate_detonate`, `investigate_cascade_question`, `get_what_changed_and_calibration`, `dispatch_reflex_webhook`.

---

## Verified Initial Australian Incident Baseline (Dec 2026)

- **Woolworths Group (`WOW.AX`)** — Dec 3 breach (~14M customer/Everyday Rewards records, ~10.3M listed on dark web) + Dec 8–9 shutdown; online platforms offline into 2027; ASX disclosed ~A$180M lost sales Dec 8–13; UBS models up to A$1.1B quarterly hit; `WOW.AX` dropped from A$41.72 (Dec 7) to mid-A$35s; WA, TAS, and NT stable.
- **Yotpo Shared SaaS** — Dec 10 breach exposing names, emails, phones, and order histories (zero payment cards/passwords) across 12+ AU/global brands including Kmart Australia, David Jones, Bonds, Kathmandu, Rip Curl, IKEA, LSKD, Decjuba, Sportscraft, Quad Lock, Purebaby, and Princess Polly.
- **Australia Post** — Compromised millions of customer consignment records & staff records offered online; secured NSW Supreme Court interim injunctions; physical parcel sorting remained active.
- **Dept. of Home Affairs & Attorney-General's Dept.** — Dec 20 non-core public portals / FDR Register incidents contained; held strictly disjoint (`0%` causal link) from retail breaches.
- **Aldi Australia, Bunnings Group, NAB** — Aldi Dec 18–19 supplier portal containment (0 customer data loss); Bunnings ~70k contact records (stores open); NAB Dec 9 DDoS recovered same day (0 data loss).

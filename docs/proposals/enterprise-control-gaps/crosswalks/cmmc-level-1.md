# Crosswalk: Enterprise Controls to CMMC Level 1

Part of #525, issue #529. Follows the [Framework mapping guide](../framework-mapping-guide.md). Documentation only: nothing here changes the Control Library, the A.5-A.8 proposals or the Framework import file. Level 1 is reviewed on its own, as a self-assessment of the 15 FAR 52.204-21(b)(1) practices, not as a subset of Level 2.

## 1. Header

- **Baseline commit:** `a25423c` (the Enterprise Control baseline: 68 Controls, 26 from Document F and 42 new). Updated for the CTL-SR-001 supplier agreement clause (#538, #543); other mappings are still against baseline a25423c.
- **Framework, edition and level:** CMMC (Cybersecurity Maturity Model Certification), Level 1 (Foundational), as set out in 32 CFR 170 and assessed with the DoD CIO Level 1 Assessment Guide. Self-assessment only; Level 1 has no certification assessment (Assessment Guide, PDF p. 6).
- **Official sources** (checked against the files the product owner supplied; file names only, no local paths). "PDF p." is the page marker of the PDF; the printed page number follows in brackets where the guide has one.

| Document | Title and number | Version and date on the cover | Pages | SHA-256 |
| --- | --- | --- | --- | --- |
| `AssessmentGuideL1v2.pdf` | CMMC Assessment Guide, Level 1 (DoD-CIO-00002, ZRIN 0790-ZA18, 24-T-2764) | Version 2.13, September 2024 | 54 | `88116fa807b3685703f08c1992580ad0cfbc22ad2bcf76f99378fadf964f7368` |
| `ScopingGuideL1v2.pdf` | CMMC Scoping Guide, Level 1 (DoD-CIO-00005, ZRIN 0790-ZA21, 24-T-2769) | Version 2.13, September 2024 | 8 | `fef1da3962dc1ba4f98ebdd41bb71bdaf17bcaf9cc0359bbd5dbe14b807c8cad` |

  - Both covers say "Version 2.13 | September 2024". The PDF metadata creation dates are 15 October 2024 (Assessment Guide) and 16 October 2024 (Scoping Guide); that is the "October 2024" of the file date in #525. The cover date is the document date; the October date is when the PDF was produced.
  - Both carry "DISTRIBUTION STATEMENT A. Approved for public release", and the notice that they do not have the force of law (PDF p. 2 of each).
  - The link for the Assessment Guide in #525 ends in `AssessmentGuideL1.pdf`, while the file supplied is `AssessmentGuideL1v2.pdf`. dodcio.defense.gov refuses automated fetches, so the URL could not be checked. The version string comes from the document itself, not from the URL.
- **Underlying clause:** FAR 52.204-21, Basic Safeguarding of Covered Contractor Information Systems (Nov 2021), paragraph (b)(1)(i)-(xv). Read on acquisition.gov on 2026-12-06. Its 15 sentences match the guide's requirement statements word for word. FAR text and the DoD guides are US government works, so short phrases are quoted; all tables below are in the author's own words.
- **Existing import file:** `prisma/seed-data/frameworks/cmmc-level-1-2.0.json` (Framework "CMMC Level 1", version "2.0", licensing QUOTABLE, `strictComplianceRequired: true`).
- **Citation form:** "AG p. 16 (12)" is Assessment Guide PDF page 16, printed page 12; "SG p. 4 (2)" is Scoping Guide PDF page 4, printed page 2. Assessment objectives are cited by their letter, for example AC.L1-b.1.i [d].

### How Level 1 is assessed (rules that decide verdicts)

These rules come from the guides and are applied in every verdict below.

1. **Objective level.** The self-assessment records a finding per assessment objective. One objective NOT MET fails the whole requirement; an objective that does not apply counts as MET (AG p. 12 (8)). So "Full" below means the Control covers every applicable objective.
2. **Scope is FCI assets.** In scope: every asset that processes, stores or transmits Federal Contract Information, including paper (SG p. 4 (2)). Assets that do not are out of scope and not assessed. Scope covers people, technology, facilities and external service providers (SG p. 6 (4)).
3. **Specialized Assets** (IoT and IIoT devices, Operational Technology, Government Furnished Equipment, Restricted Information Systems, Test Equipment) are not assessed against Level 1 (SG p. 4-5 (2-3)). Operational Technology explicitly includes "physical access control mechanisms" (SG p. 5 (3)).
4. **Evidence in final form.** Drafts, working papers and unapproved policies do not count (AG p. 11-12 (7-8)).
5. **Inheritance.** A requirement is MET when another part of the enterprise or an External Service Provider (cloud, managed service or security provider) implements the objective and adequate evidence is shown (AG p. 12-13 (8-9)).
6. **Not applicable.** A requirement or objective that does not apply at the time of the assessment is N/A, with a recorded reason. The guide's own example is SC.L1-b.1.xi when there are no publicly accessible systems (AG p. 12 (8)).
7. **Enduring exceptions and temporary deficiencies** are assessed MET when documented in a system security plan or an operational plan of action (AG p. 12 (8)). A system security plan is recommended at Level 1 but not required (AG p. 16, note 4; SG p. 6, note 2).
8. **Enterprise Control scope.** An Enterprise Control's "in-scope" means the Systems in the Compliance Boundary (for example "FCI boundary (CMMC Level 1)") that the Control applies to. A Control is assumed to apply to FCI assets only through that Boundary; paper FCI is not a System (see decision 2).

## 2. Source inventory and reconciliation against the import file

### 2.1 Enterprise Control inventory

The data file `public/design/enterprise-library/enterprise-data.js` holds 68 `CTL-...` entries: 26 from Document F and 42 local proposals (A.5 16, A.6 5, A.7 10, A.8 11). A plain search of the five Markdown proposals finds 67 distinct IDs. The missing one is **CTL-PM-001 (AI system inventory)**, a Document F Control with no Annex A mapping that appears only in the data file. There is no extra ID: the 67 are a subset of the 68. This crosswalk uses all 68.

### 2.2 Requirement inventory

The Assessment Guide has **15 Requirements** in six domains (AG p. 3-4 contents; each requirement section starts on the PDF page shown). Objective counts are from the guide.

| ID | Short name | Domain | Objectives | Locator |
| --- | --- | --- | --- | --- |
| AC.L1-b.1.i | Authorized Access Control | Access Control | 6 ([a]-[f]) | AG p. 16-18 (12-14) |
| AC.L1-b.1.ii | Transaction & Function Control | Access Control | 2 ([a]-[b]) | AG p. 19-20 (15-16) |
| AC.L1-b.1.iii | External Connections | Access Control | 6 ([a]-[f]) | AG p. 21-23 (17-19) |
| AC.L1-b.1.iv | Control Public Information | Access Control | 5 ([a]-[e]) | AG p. 24-25 (20-21) |
| IA.L1-b.1.v | Identification | Identification and Authentication | 3 ([a]-[c]) | AG p. 26-27 (22-23) |
| IA.L1-b.1.vi | Authentication | Identification and Authentication | 3 ([a]-[c]) | AG p. 28-30 (24-26) |
| MP.L1-b.1.vii | Media Disposal | Media Protection | 2 ([a]-[b]) | AG p. 31-32 (27-28) |
| PE.L1-b.1.viii | Limit Physical Access | Physical Protection | 4 ([a]-[d]) | AG p. 33-34 (29-30) |
| PE.L1-b.1.ix | Manage Visitors & Physical Access | Physical Protection | 6 ([a]-[f]) | AG p. 35-37 (31-33) |
| SC.L1-b.1.x | Boundary Protection | System and Communications Protection | 8 ([a]-[h]) | AG p. 38-40 (34-36) |
| SC.L1-b.1.xi | Public-Access System Separation | System and Communications Protection | 2 ([a]-[b]) | AG p. 41-42 (37-38) |
| SI.L1-b.1.xii | Flaw Remediation | System and Information Integrity | 6 ([a]-[f]) | AG p. 43-45 (39-41) |
| SI.L1-b.1.xiii | Malicious Code Protection | System and Information Integrity | 2 ([a]-[b]) | AG p. 46-48 (42-44) |
| SI.L1-b.1.xiv | Update Malicious Code Protection | System and Information Integrity | 1 ([a]) | AG p. 49-50 (45-46) |
| SI.L1-b.1.xv | System & File Scanning | System and Information Integrity | 3 ([a]-[c]) | AG p. 51-52 (47-48) |

Total: 15 Requirements, 59 assessment objectives. Level 1 has no further level or profile, so each Requirement appears once.

### 2.3 Import file reconciliation

The import file has **16 entries with a `code` key**: 15 Requirements and 1 Supplementary Control (`CMMC-SUP-01`, "Control of information on publicly accessible systems", PER_SYSTEM, mandatory). The other entry is the `framework` header, which has no code.

| Check | Result |
| --- | --- |
| Requirement IDs | All 15 match the guide's IDs exactly, including the odd roman-numeral suffixes (`b.1.i` to `b.1.xv`). No missing and no extra ID. |
| Titles | Match the short names. The guide's heading for SI.L1-b.1.xiii prints "ProTection" (AG p. 3, 46); the import file spells it "Protection". Not a difference of substance. |
| Requirement text | Each `text` is the FAR sentence plus a "FAR 52.204-21(b)(1)(n); NIST SP 800-171 Rev. 2 x.y.z" reference. The sentences match FAR and the guide. The NIST numbers match the guide's key references (AG p. 18, 20, 23, 25, 27, 30, 32, 34, 37, 40, 42, 45, 48, 50, 52). |
| PE.L1-b.1.ix | The import note that the one FAR requirement is split into three NIST practices (3.10.3, 3.10.4, 3.10.5) matches AG p. 37 (33). |
| SC.L1-b.1.xi | The import text adds "Not applicable if the organization has no publicly accessible systems." That sentence is not in FAR. The guide only says the requirement "might be N/A" in that case, as an example (AG p. 12 (8)). Minor: the import states as a rule what the guide gives as an example. |
| Assessment objectives | Not recorded anywhere in the import file except in the rationale of the `CMMC-SUP-01` mapping ([a]-[e] of AC.L1-b.1.iv). The guide's rule is that every objective must be MET (AG p. 12 (8)), so a Full mapping cannot be judged from the Requirement text alone. See decision 4. |
| Scope | The description says the requirements apply "for systems that process, store or transmit Federal Contract Information". That matches SG p. 4 (2). It leaves out two scope rules that change verdicts: paper FCI is in scope, and Specialized Assets are not assessed. |
| Mappings | All 34 mappings are to ISO 27001 Annex A base Controls (for example A.8.3, A.7.14) or `CMMC-SUP-01`; none is to an Enterprise Control. Under product-owner decision 2 (full replacement) every mapping must be redone against the 68 Enterprise Controls; this crosswalk is that review. |
| Supplementary Control | `CMMC-SUP-01` lists the five parts of AC.L1-b.1.iv [a]-[e]: who may post, procedures that keep FCI off, review before posting, review of what is posted, and removal. That matches AG p. 24 (20). See proposal 5. |

**Verdicts in the import file that change under a strict objective-level review.** The import file marks 8 Requirements Full (AC.L1-b.1.ii, AC.L1-b.1.iv, IA.L1-b.1.v, IA.L1-b.1.vi, MP.L1-b.1.vii, PE.L1-b.1.viii, SI.L1-b.1.xii, SI.L1-b.1.xiii). Against the Enterprise Controls: IA.L1-b.1.v and IA.L1-b.1.vi drop to Partial because no Enterprise Control tests unique identification or authentication of processes and devices ([b], [c]); MP.L1-b.1.vii drops because paper is a different Control from storage media (see section 3); SI.L1-b.1.xii drops because the remediation SLA covers only critical and high flaws and no reporting step exists. SI.L1-b.1.xiv rises from Partial to Full because CTL-SI-001 sets the update age. The other Full verdicts stand.

### 2.4 What the "2.0" label means

- **Import file `version: "2.0"`** is the version of the CMMC Program model ("CMMC 2.0", the three-level model that 32 CFR 170 puts into regulation). It names the model the Requirements belong to.
- **"Version 2.13"** is the revision number of the two guides, dated September 2024. It says which edition of the guidance text and assessment objectives was used. The guides themselves never use the label "2.0" (searched in both texts); the file names `...L1v2.pdf` carry only "v2".
- The two are different kinds of number and neither is wrong. The Framework `name` plus `version` is the key for a Framework (Framework import README), and Requirement IDs are unchanged by the guide revision, so renaming the version would create a second Framework and lose mappings and gap acceptances for no gain.
- **Recommendation:** keep `version: "2.0"` and the file name. Say which guide edition the import follows in the `description` ("Codes and assessment objectives follow the CMMC Assessment Guide, Level 1, version 2.13, September 2024"), so the next guide revision can be told apart in the history. If a later revision changes a Requirement, bump the Framework version then. See decision 1.

## 3. Requirement to Enterprise Control

Verdicts are for the 68 Controls as they stand at the baseline commit. "Full" needs one Control to cover every applicable objective, parameter values included; several Partials never add up. Objective letters name what a Control covers and what stays open. A Control listed only as "considered" is named so the decision is visible, but is not mapped. CTL-SC-001 is not read as covering FCI unless FCI is classified inside its `encryption_scope` (decision 3).

| Requirement ID and source locator | Enterprise Control ID | Full, Partial, gap or pending | Rationale, scope and evidence | Proposed change or decision |
| --- | --- | --- | --- | --- |
| **AC.L1-b.1.i** Authorized Access Control, 6 objectives, AG p. 16-18 (12-14) | CTL-AC-005 (Partial), CTL-AC-006 (Partial), CTL-AC-003 (Partial), CTL-AC-004 (Partial), CTL-CM-002 (Partial, [c] only). Considered, not mapped: CTL-IA-002, CTL-AC-002 | **Partial only** (coverage gap: no Full) | CTL-AC-005 grants access to in-scope systems only through approved roles or recorded direct grants, which covers [a] (authorized users identified) and [d] (access limited to them); it says nothing about processes or devices. CTL-AC-006 limits remote interactive access to managed, compliant devices, covering [c] and [f] for the remote path only (the guide's printer and personal-device examples, AG p. 17 (13), are wider). CTL-AC-003 and CTL-AC-004 remove access no longer authorized (support [d]). CTL-CM-002 records devices and assets with an owner, which is part of [c] but not "authorized to connect", and does not list other systems. Uncovered: [b] and [e] (processes acting for users) entirely, [c] and [f] for devices on the internal network and other systems. Evidence the guide expects: list of authorized users, list of authorized devices and systems, account approval records (AG p. 16-17 (12-13)). | Proposal 1 (new CTL-IA-003) gives Full |
| **AC.L1-b.1.ii** Transaction & Function Control, 2 objectives, AG p. 19-20 (15-16) | CTL-AC-005 (Full), CTL-AC-001 (Partial, privileged functions only) | **Full** by CTL-AC-005, with conditions | [a] The role model's approved permissions are the "types of transactions and functions" authorized users may execute, and each permission is approved on least privilege and need-to-use. [b] Access is granted only through a role or a recorded direct grant, which limits a user to those functions. Conditions: the role model must state permissions at function level (for the guide's own example, read versus create, update and delete, AG p. 20 (16)), not only "access to system X", and the test must look at the system's access control list or role configuration, not only the model document. CTL-AC-001 covers privileged functions and adds nothing to the Full verdict. Evidence: role model, role permission export, access control lists, direct-grant register. | None. Test wording note in decision 5 |
| **AC.L1-b.1.iii** External Connections, 6 objectives, AG p. 21-23 (17-19) | CTL-SR-002 (Partial), CTL-AC-006 (Partial), CTL-SR-001 (Partial), CTL-SC-002 (Partial), CTL-SC-005 (Partial), CTL-SC-007 (Partial) | **Partial only** | External systems here include personally owned devices, cloud services used from the organization's systems, partner and contractor systems, and the organization's own networks outside the assessment scope (AG p. 21-22 (17-18)). CTL-SR-002 identifies and security-reviews cloud services before use ([b], [d], [f] for cloud only). CTL-SR-001 keeps an assurance record per provider and, since #538, tests that each supplier has a current agreement whose security terms cover "the security requirements and controls the supplier must meet"; the guide lists "terms and conditions for external systems" among the objects to examine, so this is evidence for [d] for providers, still not for every external system. Agreement terms do not verify or limit a connection ([a], [c], [e]). CTL-AC-006 limits personal and external devices to managed, compliant ones for remote access ([d], [f] for devices). CTL-SC-002 permits traffic between zones only by recorded rules ([e], when external networks are zones). CTL-SC-005 records recurring transfers to external parties and their channel ([a], transfers only). CTL-SC-007 blocks listed web destinations ([e], web only). No Control identifies all connections ([a]), verifies all connections ([c]) or controls use of every kind of external system ([f]). Evidence the guide expects: connection allow and deny lists, firewall rules, terms for external systems, device lists (AG p. 21 (17)). | Proposal 3 (new CTL-AC-008) gives Full |
| **AC.L1-b.1.iv** Control Public Information, 5 objectives, AG p. 24-25 (20-21) | CTL-SC-005 (Partial). Supplementary Control CMMC-SUP-01 (Full, import file). Considered, not mapped: CTL-RA-001, CTL-PM-002, CTL-IR-001 | **Partial only** against the 68; **Full** only if CMMC-SUP-01 is kept | CTL-SC-005 stops labelled or content-identified information from leaving over listed channels (web upload, collaboration, external sharing) to destinations the transfer rules do not allow, which supports [b] and [d] technically. It does not name who may post ([a]), require review before publishing ([c]) or a way to remove a posting and handle it ([e]); a permitted poster publishing FCI is not stopped by it. CTL-RA-001 labels information (helps recognise FCI), CTL-PM-002 holds the posting rules as policy, CTL-IR-001 handles the incident after discovery; none tests [a], [c] or [e]. CMMC-SUP-01 states all five parts, matching [a]-[e] (AG p. 24 (20)); its fitness is checked in proposal 5. Evidence: list of people allowed to post, approval step for press releases and web content, review records, takedown records (AG p. 24-25 (20-21)). | Proposal 5: keep CMMC-SUP-01 as the Control for this Requirement. Decision 6 |
| **IA.L1-b.1.v** Identification, 3 objectives, AG p. 26-27 (22-23) | CTL-CM-002 (Partial, [c]) | **Partial only** | [c] devices that access the system are identified: CTL-CM-002 records every in-scope asset with an owner, but it is an inventory, not a requirement that each connecting device has a unique identifier the system recognizes. No Control requires unique user identifiers ([a]; shared accounts are not excluded) or identifying processes and service accounts ([b]). CTL-AC-004 and CTL-AC-005 handle accounts and roles after identification exists. The import file's Full on A.5.16 (identity life cycle) does not carry over: it speaks of people and systems but has no objective-level test for unique user, process and device identifiers. Evidence the guide expects: list of system accounts, unique IDs, service account inventory, unique device identifiers (AG p. 26-27 (22-23)). | Proposal 1 (new CTL-IA-003) gives Full |
| **IA.L1-b.1.vi** Authentication, 3 objectives, AG p. 28-30 (24-26) | CTL-IA-001 (Partial), CTL-IA-002 (Partial), CTL-AC-006 (Partial) | **Partial only** | [a] CTL-IA-001 requires at least two factors for every interactive user sign-in to an in-scope system; that is stronger than Level 1 asks, so [a] is met for interactive sign-in. CTL-IA-002 stores and rotates credentials used by workloads, which supports [b] (authenticating processes) but does not require that a process authenticates before access. CTL-AC-006 enforces device compliance on the remote access path, a partial answer to [c]. Uncovered: [b] and [c] as general rules (processes and devices connecting inside the network), and default credentials, which the guide treats as the main risk (AG p. 29 (25)). | Proposal 1 (new CTL-IA-003) gives Full |
| **MP.L1-b.1.vii** Media Disposal, 2 objectives, AG p. 31-32 (27-28) | CTL-MP-001 (Partial), CTL-SI-003 (Partial) | **Partial only** | The guide's discussion says the requirement covers digital and non-digital media, "such as paper and microfilm" (AG p. 31 (27)). CTL-MP-001 sanitises or destroys every storage medium and every device that holds one before disposal, re-use or return, verified and recorded, which meets [a] and [b] for digital media (NIST SP 800-88 standard is above the guide's bar). It states it does not cover paper (a7-physical.md, rationale of CTL-MP-001, product-owner decision 2026-12-05). CTL-SI-003 destroys printed in-scope information through locked containers and shredding to a stated standard, with certificates, which covers [a] for paper; paper is not reused, so [b] is trivially met. Neither Control covers the whole requirement, and the two Partials do not add up. Evidence: sanitisation record, destruction certificates, shredding service certificates. | Proposal 8 (extend CTL-MP-001), subject to decision 7 |
| **PE.L1-b.1.viii** Limit Physical Access, 4 objectives, AG p. 33-34 (29-30) | CTL-PE-001 (Full), CTL-PE-007 (Partial, [c]) | **Full** by CTL-PE-001, with conditions | [a] Badges and keys are issued only on the zone owner's recorded approval, against the holder, and each zone has an access list reviewed every 90 days for secure areas, 12 months otherwise. [b] and [d] Entry to every zone, including offices, equipment rooms and secure areas, is restricted to authorized persons by a named mechanism. [c] Equipment in a restricted zone is protected by the zone; CTL-PE-007 adds locked racks and the placement of printers and output devices, which the guide lists (AG p. 34 (30)). Conditions: the site zone plan must place the FCI systems and equipment inside zones with restricted entry, and portable FCI equipment must be covered by the zone it is kept in. The guide applies the requirement only to areas not designated publicly accessible (AG p. 34 (30)), which matches the zone model. Specialized Assets rule (SG p. 5 (3)): the badge and lock system itself is Operational Technology and not assessed, but the requirement is about access to FCI assets, so the verdict is unaffected. Evidence: site zone plan, access lists and their reviews, badge system configuration, key issue records. | None |
| **PE.L1-b.1.ix** Manage Visitors & Physical Access, 6 objectives, AG p. 35-37 (31-33) | CTL-PE-001 (Partial), CTL-PE-002 (Partial), CTL-PS-004 (Partial) | **Partial only** | CTL-PE-001: visitors are identified on arrival and escorted beyond reception ([a]); entries of personnel and visitors are recorded and kept for 12 months ([c]); badges and keys are issued on approval and recorded against the holder ([d], [e]). CTL-PE-002 reviews the physical access logs and visitor records of the secure areas every 3 months, with "visitors without a recorded escort" as an anomaly, and watches entry points (supports [b] for secure areas only). CTL-PS-004 gets keys and badges back from leavers, and rekeys or revokes those not recovered (supports [f]). Uncovered: [b] visitor activity monitored outside secure areas and visitors made visibly distinct (AG p. 37 (33)); [d] an inventory of physical access devices as a whole, with locks, combinations and readers, not only items issued to a person; [f] managing the devices over their life: revoking, changing locks, maintaining the system. Scope question: if a site's badge readers and electronic locks are Operational Technology (SG p. 5 (3)), the assessor may treat [d]-[f] as limited to keys and badges. This crosswalk keeps the guide's own wording, which asks for keys, locks, combinations and card readers (AG p. 36 (32)). | Proposal 4 (extend CTL-PE-001) gives Full. Decision 8 |
| **SC.L1-b.1.x** Boundary Protection, 8 objectives, AG p. 38-40 (34-36) | CTL-SC-002 (Partial), CTL-AU-002 (Partial), CTL-SC-006 (Partial), CTL-SC-001 (Partial), CTL-SC-007 (Partial), CTL-CM-005 (Partial) | **Partial only** | [a] and [b] the external boundary and the key internal boundaries are defined: CTL-SC-002 segments networks into zones with a rule base, which defines internal boundaries but does not require an external boundary definition. [c] and [d] communications are monitored at the boundaries: CTL-AU-002 triages alerts for in-scope systems but does not name boundary traffic. [e] and [f] communications are controlled: CTL-SC-002 permits cross-zone traffic only by recorded rules (internal), CTL-SC-007 egress-filters servers and blocks listed web destinations, CTL-CM-005 denies non-production to production traffic (one of the guide's own examples of an internal boundary, AG p. 40 (36)). [g] and [h] communications are protected: CTL-SC-006 requires authenticated and encrypted VPN and site-to-site links, and CTL-SC-001 encrypts data in transit (TLS 1.2 or higher) for data classified at or above its `encryption_scope`; neither says "at the boundary". Evidence the guide expects: boundary diagram, firewall rules, logs and alerts from boundary devices (AG p. 38, 40 (34, 36)). | Proposal 2 (extend CTL-SC-002) gives Full |
| **SC.L1-b.1.xi** Public-Access System Separation, 2 objectives, AG p. 41-42 (37-38) | CTL-SC-002 (Partial), CTL-SC-003 (Partial) | **Partial only** | [a] publicly accessible components are identified: CTL-SC-003 requires an exposure register for storage, databases and management interfaces reachable from the internet, but not for web servers and other public-facing components. [b] they sit on separated subnetworks: CTL-SC-002 zones may include a DMZ but do not require public-facing components to be in one. Not applicable if the organization has no publicly accessible systems (AG p. 12 (8)); the guide's example of public systems includes internet-facing web servers, VPN gateways and publicly accessible cloud services (AG p. 42 (38)). | Proposal 2 (extend CTL-SC-002) gives Full |
| **SI.L1-b.1.xii** Flaw Remediation, 6 objectives, AG p. 43-45 (39-41) | CTL-VR-001 (Partial), CTL-CM-001 (Partial) | **Partial only** | The requirement needs a stated time to identify, to report and to correct flaws, and evidence that each was met (AG p. 43, 45 (39, 41)). CTL-VR-001 scans in-scope assets at least every 7 days ([a], [b]) and remediates critical findings within 14 days and high within 30 ([e], [f]), but only for critical and high vulnerabilities; medium and low flaws have no correction time, and the guide's flaws include misconfigurations and vendor-announced defects. CTL-CM-001 detects drift from the configuration baseline within 24 hours (identification of misconfiguration flaws only). Nothing sets or tests a time for reporting a flaw to the people who must act ([c], [d]). The import file's Full on A.8.8 does not carry over for these reasons. Evidence: scan reports, patch records, defined time frames (AG p. 43-45 (39-41)). | Proposal 6 (extend CTL-VR-001) gives Full |
| **SI.L1-b.1.xiii** Malicious Code Protection, 2 objectives, AG p. 46-48 (42-44) | CTL-SI-001 (Full) | **Full**, with conditions | [a] Designated locations: CTL-SI-001 designates every in-scope endpoint and server. [b] Protection is provided at them: each runs the approved endpoint protection agent. The guide's own example is to deploy antivirus on all hosts for which satisfactory antivirus is available (AG p. 47 (43)). Conditions: "endpoint" must include mobile devices that handle FCI, and mail gateways or other entry points the organization chooses to designate are recorded as additional locations; otherwise [a] is only met for the hosts named. Evidence: endpoint agent console, list of designated locations. | None |
| **SI.L1-b.1.xiv** Update Malicious Code Protection, 1 objective, AG p. 49-50 (45-46) | CTL-SI-001 (Full) | **Full** | [a] Detections and signatures are updated within `agent_update_age` (3 days). The requirement sets no figure; its example updates daily (AG p. 50 (46)) and the guide asks for a defined frequency, which the parameter is. The import file's Partial on A.8.7 does not carry over because CTL-SI-001 adds the update age. If the organization wants the update to follow "when new releases are available" more tightly, set the parameter lower (decision 5). Evidence: agent update records and policy settings. | None |
| **SI.L1-b.1.xv** System & File Scanning, 3 objectives, AG p. 51-52 (47-48) | CTL-SI-001 (Partial) | **Partial only** | CTL-SI-001 requires the agent to run on every endpoint and server, but does not say periodic scans are scheduled ([a], [b]: a defined frequency, met with that frequency) or that files from external sources (downloads, email attachments, removable media) are scanned in real time as they are downloaded, opened or executed ([c]). | Proposal 7 (extend CTL-SI-001) gives Full |

## 4. Enterprise Control to Requirement

All 68 Controls, in inventory order (Document F first, then the A.5, A.6, A.7 and A.8 proposals). "Full" and "Partial" repeat the verdict in section 3. A Control with no match is not a defect: Level 1 is the narrowest Framework, 15 practices, and covers none of governance, risk, supply chain, resilience or privacy.

| Enterprise Control ID | Matching Requirement IDs | No match or pending notes |
| --- | --- | --- |
| CTL-AC-001 Privileged access protection | AC.L1-b.1.ii (Partial) | Privileged functions only; Full comes from CTL-AC-005 |
| CTL-IA-001 Multi-factor authentication | IA.L1-b.1.vi (Partial, [a]) | Interactive user sign-in only |
| CTL-AC-002 Inactive account management | No match | Considered for AC.L1-b.1.i; disabling idle accounts does not test whether access was authorized |
| CTL-AC-003 User access review | AC.L1-b.1.i (Partial, [d]) | |
| CTL-AC-004 Joiner, mover and leaver deprovisioning | AC.L1-b.1.i (Partial, [d]) | |
| CTL-IA-002 Secrets management | IA.L1-b.1.vi (Partial, [b]) | Credential storage and rotation for workloads; does not require authentication before access. Considered for AC.L1-b.1.i [b] and IA.L1-b.1.v [b], not mapped |
| CTL-CM-001 Secure configuration baseline | SI.L1-b.1.xii (Partial) | Identifies misconfiguration flaws only |
| CTL-CM-002 System and asset inventory | AC.L1-b.1.i (Partial, [c]); IA.L1-b.1.v (Partial, [c]) | |
| CTL-CM-003 Change management | No match | Change records are evidence for SI.L1-b.1.xii [f] but the Control does not set a correction time |
| CTL-CM-004 Approved software and images | No match | Guide notes software integrity and configuration control can limit malicious code (AG p. 47 (43)); not an objective of SI.L1-b.1.xiii |
| CTL-VR-001 Vulnerability remediation | SI.L1-b.1.xii (Partial) | |
| CTL-VR-002 Security testing | No match | |
| CTL-AU-001 Centralized security logging | No match | Boundary and access logs from CTL-AU-001 are evidence for SC.L1-b.1.x [c], [d] and PE.L1-b.1.ix, but the Control tests logging, not monitoring |
| CTL-AU-002 Security monitoring and alerting | SC.L1-b.1.x (Partial, [c], [d]) | Not specific to boundary traffic |
| CTL-SI-001 Endpoint protection | SI.L1-b.1.xiii (Full); SI.L1-b.1.xiv (Full); SI.L1-b.1.xv (Partial) | |
| CTL-SC-001 Data encryption | SC.L1-b.1.x (Partial, [g], [h]) | Only for data inside `encryption_scope` (decision 3) |
| CTL-SC-002 Network segmentation | SC.L1-b.1.x (Partial); SC.L1-b.1.xi (Partial); AC.L1-b.1.iii (Partial, [e]) | |
| CTL-SC-003 Public exposure restriction | SC.L1-b.1.xi (Partial, [a]) | |
| CTL-SC-004 Cryptographic key management | No match | |
| CTL-CP-001 Backup | No match | |
| CTL-CP-002 Recovery testing | No match | |
| CTL-IR-001 Incident response handling | No match | Handles an FCI posting found after the event (supports AC.L1-b.1.iv [e]); not tested as such |
| CTL-IR-002 Significant incident reporting | No match | NIS2 style reporting; Level 1 has no incident reporting requirement. A contract may add one (section 5) |
| CTL-SR-001 Provider and supplier security assurance | AC.L1-b.1.iii (Partial, [d]) | Also the evidence route for the External Service Provider rule (section 5). Since #538 it also tests supplier agreements (A.5.20); the verdict does not change |
| CTL-PT-001 Personal data inventory | No match | |
| CTL-PM-001 AI system inventory | No match | Document F Control with no Annex A mapping |
| CTL-PM-002 Information security policy framework | No match | Holds the approved, published policies that Level 1 evidence needs (final form, not draft, AG p. 11-12 (7-8)); no objective is a policy objective |
| CTL-PM-003 Security roles and responsibilities | No match | |
| CTL-AC-005 Role-based access and segregation of duties | AC.L1-b.1.ii (Full); AC.L1-b.1.i (Partial, [a], [d]) | |
| CTL-SI-002 Threat intelligence | No match | Vendor advisories feed SI.L1-b.1.xii [b], but VR-001 carries the identification time |
| CTL-SA-001 Security requirements in projects and acquisitions | No match | |
| CTL-PS-004 Return of assets | PE.L1-b.1.ix (Partial, [e], [f]) | Keys and badges of leavers and movers |
| CTL-RA-001 Information classification and labelling | No match | Needed to recognise FCI (supports AC.L1-b.1.iv and the scope); a Level 1 objective does not test it |
| CTL-SC-005 Information transfer and data leakage prevention | AC.L1-b.1.iv (Partial, [b], [d]); AC.L1-b.1.iii (Partial, [a]) | |
| CTL-SR-002 Cloud service security | AC.L1-b.1.iii (Partial) | Cloud services only |
| CTL-IR-003 Post-incident review and evidence handling | No match | |
| CTL-CP-003 Security during disruption | No match | |
| CTL-PM-004 Legal, regulatory and contractual obligations | No match | The FAR clause and the annual affirmation belong in its obligations register (section 5); no Level 1 objective is tested by it |
| CTL-CM-006 Intellectual property rights | No match | |
| CTL-SI-003 Records retention and information deletion | MP.L1-b.1.vii (Partial, paper) | |
| CTL-CA-001 Independent review of information security | No match | A possible home for the annual self-assessment (decision 9); not a Level 1 objective |
| CTL-CA-003 Compliance with policies | No match | |
| CTL-PS-001 Personnel screening and terms of employment | No match | |
| CTL-PS-002 Confidentiality and non-disclosure agreements | No match | |
| CTL-PS-003 Disciplinary process | No match | |
| CTL-AT-001 Security awareness and training | No match | Training records are listed as examples of evidence for AC.L1-b.1.iv (AG p. 24 (20)), but no objective requires training |
| CTL-AC-006 Remote working and remote access | AC.L1-b.1.i (Partial, [c], [f]); AC.L1-b.1.iii (Partial, [d], [f]); IA.L1-b.1.vi (Partial, [c]) | Remote path and managed devices only |
| CTL-PE-001 Physical perimeter and entry control | PE.L1-b.1.viii (Full); PE.L1-b.1.ix (Partial) | |
| CTL-PE-002 Physical security monitoring | PE.L1-b.1.ix (Partial, [b], [c]) | Secure areas only |
| CTL-PE-003 Environmental protection and supporting utilities | No match | |
| CTL-PE-006 Working in secure areas | No match | Supervision of external parties in secure areas touches PE.L1-b.1.ix [a]; not mapped, because PE-001 covers escort |
| CTL-PE-007 Equipment siting and protection | PE.L1-b.1.viii (Partial, [c]) | |
| CTL-PE-004 Assets off-premises | No match | |
| CTL-PE-005 Cabling security | No match | |
| CTL-MA-001 Equipment maintenance | No match | |
| CTL-AC-007 Clear desk and clear screen | No match | |
| CTL-MP-001 Storage media lifecycle and secure disposal | MP.L1-b.1.vii (Partial, digital media) | |
| CTL-SA-002 Secure development lifecycle | No match | |
| CTL-SR-003 Outsourced development oversight | No match | |
| CTL-SA-003 Source code and pipeline protection | No match | |
| CTL-CM-005 Separation of environments | SC.L1-b.1.x (Partial, [f]) | Development to production boundary only |
| CTL-SA-004 Test information | No match | |
| CTL-PT-002 Data masking | No match | |
| CTL-CP-004 Capacity management | No match | |
| CTL-CP-005 Redundancy of information processing facilities | No match | |
| CTL-SC-006 Network service security | SC.L1-b.1.x (Partial, [g], [h]) | VPN and site-to-site links |
| CTL-SC-007 Web filtering | SC.L1-b.1.x (Partial, [e]); AC.L1-b.1.iii (Partial, [e]) | Web traffic only |
| CTL-CA-002 Protection of systems during audit testing | No match | |

Rows: 68. Matched to at least one Requirement: 27 Controls. No match: 41 Controls. The Supplementary Control `CMMC-SUP-01` from the import file is outside the 68 and maps to AC.L1-b.1.iv (Full).

## 5. Obligations beyond technical coverage

None of these is an assessment objective, so no Control mapping can satisfy them. Each needs its own evidence. Two come from the guides pinned above. Items marked "outside the pinned sources" come from the underlying regulation and must be confirmed against it (32 CFR 170) before they are relied on.

### 5.1 Annual Level 1 self-assessment (32 CFR 170.15)

- **Obligation.** The organization assesses its own FCI systems against all 15 requirements, once a year ("the annual self-assessment", AG p. 6 (2)). It may do this itself or with a third party's help; help does not turn it into a certification (AG p. 6 (2)). A finding of MET or N/A is needed on every requirement (AG p. 12 (8)).
- **Evidence needed.**
  - The self-assessment report, with a finding (MET, NOT MET or N/A) for each of the 15 requirements recorded at assessment-objective level, and for each N/A the reason (AG p. 6, 12 (2, 8)).
  - The evidence behind each MET, in final approved form; drafts, working papers and unapproved policies are not accepted (AG p. 11-12 (7-8)).
  - The date of the assessment, who performed it, and any third party that assisted.
  - The CMMC Assessment Scope used: which assets process, store or transmit FCI, covering people, technology, facilities and external service providers. The guide asks for no scope documentation at Level 1 (SG p. 4 (2)); keeping one is what lets the verdicts above be repeated.
  - A system security plan is recommended, not required (AG p. 16, note 4). It is the place to record enduring exceptions and mitigations, which are assessed MET when described there (AG p. 12 (8)).
- **Re-assessment trigger.** A new assessment is needed after significant architectural or boundary change, for example network expansion or a merger. Operational change inside the boundary that follows the existing plan is covered by the annual affirmation (SG p. 6 (4)).

### 5.2 Submission of results in SPRS and the annual affirmation

- **Obligation.** The primary result of the self-assessment is the entry of the Level 1 results in the Supplier Performance Risk System (SPRS) together with the self-assessment report (AG p. 6 (2)). Continuing compliance is affirmed every year (SG p. 6 (4) names "the annual affirmations to the continuing compliance with requirements"). The CMMC Status "Final Level 1 (Self)" depends on the self-assessment being scored and scoped under 32 CFR 170.24 and 170.19 (AG p. 7 (3)).
- **Evidence needed.**
  - SPRS submission record: date, the entity (CAGE code) and the scope covered, and the status result.
  - Affirmation record for each year: who affirmed, their title, the date, and the wording affirmed.
  - For a re-assessment: the changed scope and the date of the new submission.
  - Outside the pinned sources (32 CFR 170.22): the guides do not say who may affirm. The rule, as the author understands it, is that a senior official of the organization responsible for its compliance affirms the first time and then every year. Confirm the affirming official's required level and wording against the rule before the first affirmation is recorded.
- **Where the Enterprise Controls stand.** No Control tests this. CTL-PM-004 can hold the obligation in its register with a responsible person and a due date but does not check that the affirmation happened. See decision 9.

### 5.3 Flow-down to subcontractors (FAR 52.204-21(c))

- **Obligation.** The clause, including its flow-down paragraph, goes into subcontracts where the subcontractor may have FCI in or passing through its systems (FAR 52.204-21(c); acquisition.gov, Nov 2021 text; paragraph (c) is not repeated in the guides).
- **Evidence needed.** List of subcontractors that may hold FCI; the subcontract clauses that include FAR 52.204-21; for each such subcontractor, how the organization knows the 15 requirements are applied (the subcontractor's own Level 1 status, or an attestation). CTL-SR-001 is the natural home for the last item and, since #538, tests that every in-scope supplier has a current agreement whose security terms cover "conditions for subcontracting, with the same security terms passed on to subcontractors". That term sits in the organization's agreement with its supplier and makes that supplier pass its security terms on; it does not test that the organization's own subcontracts include FAR 52.204-21, and it is not limited to subcontractors that may hold FCI. The obligation stays outside the Controls: the FAR clause in the organization's subcontracts is not tested.

### 5.4 Scope definition and External Service Providers

- **Obligation.** Before assessing, state which assets are in scope (SG p. 4 (2)). External Service Providers (cloud, managed service, security providers) may satisfy requirements, if evidence shows they implement the objectives (AG p. 12-13 (8-9)).
- **Evidence needed.** Asset list by type for the FCI boundary, including paper FCI and any Specialized Assets treated as out of the assessment (with the reason); a list of ESPs and, for each requirement they carry, their evidence (a service description, a shared-responsibility record or an assurance report). In the app this is a Compliance Boundary and Control Inheritance from a Provider (CONTEXT.md); CTL-SR-002 records the responsibility split for cloud services.

### 5.5 Contract-specific obligations (outside the pinned sources)

- The contract states whether Level 1 Final (Self) status is a condition of award, and may add other clauses (for example reporting rules). The pinned guides do not cover this. Record each contract that carries FCI, its CMMC level condition and any extra clause in the obligations register of CTL-PM-004, with the contract owner.

## 6. Proposed changes

Eight proposals. Each prefers a mapping correction or an extension of an existing Control (same owner, trigger and evidence, decidable in one test) before a new Control; two new Controls are proposed where no existing owner and test fit. IDs of new Controls are provisional: the sibling crosswalks (#530-#532) may propose the same Control, and #525 merges duplicates into one proposal per Control. Parameter values are illustrative, as in the A.5-A.8 proposals. Extensions of Document F Controls (proposals 2, 6 and 7) follow product-owner decision 3: applied locally and fed back to Document F's authors in [document-f-feedback.md](../document-f-feedback.md).

### Proposal 1. New Control: identification and authentication of users, processes and devices

- **Gap and Requirements.** No Control requires unique identification or authentication of processes and devices, or says that access is limited to identified, authorized processes and devices. AC.L1-b.1.i [b], [c], [e], [f]; IA.L1-b.1.v [a]-[c]; IA.L1-b.1.vi [b], [c].
- **Affected Controls.** New `CTL-IA-003` (provisional ID, family IA after CTL-IA-002). Related and unchanged: CTL-IA-001, CTL-IA-002, CTL-AC-005, CTL-AC-006, CTL-CM-002.
- **Proposed content.**
  - Name: Identification and authentication of users, processes and devices.
  - Statement: Every user, every process that acts on behalf of a user (service accounts, scheduled tasks, scripts, automatic updates) and every device that can reach in-scope systems has a unique identifier recorded in {identity_register} against the person or owner who authorized it; access is refused to any user, process or device without that authorization; shared or anonymous accounts exist only as entries in the access exception register of CTL-AC-005; each user, process and device is authenticated, by a credential or certificate that is not a vendor default, before access is granted; and {identity_register} is reconciled with the directory, the service account list and the asset inventory of CTL-CM-002 at least every {identity_reconciliation_period}.
  - Parameters: identity_register = the user directory, the service account inventory and the device inventory of CTL-CM-002, each entry with an owner and an approver; identity_reconciliation_period = 3 months; device authentication = certificate, 802.1X or a device compliance check, chosen per network.
  - Behaviour PREVENTIVE; domain group Identity and access; owner Head of identity and access management; NIST SP 800-53 Rev. 5 IA-2; IA-3; IA-4; IA-5; NIS2 Art. 21(2) points (i) and (j) (to verify); ISO 27001 Annex A: none (see impact).
  - Evidence: directory and service account export, device list with identifiers, authentication configuration, a sample of connections by each kind of identity, and the reconciliation record.
- **Expected coverage after.** AC.L1-b.1.i Full, IA.L1-b.1.v Full, IA.L1-b.1.vi Full.
- **Impact on mappings.** No Annex A item moves: A.5.16 stays on CTL-AC-004 and A.8.5 on CTL-IA-001, because each item maps whole to one Control. Other Frameworks may map to it (user accounts and device identification are common requirements).
- **Rationale and alternatives.** Extending CTL-IA-001 was considered and rejected: it tests multi-factor sign-in of interactive users, and device and process identity need different evidence and a different sample. CTL-AC-005 tests the role rule set, CTL-CM-002 only the inventory, CTL-IA-002 only workloads' stored credentials and is owned by platform engineering. Remaining gap: none. Needs decision 5 (parameter wording).

### Proposal 2. Extend CTL-SC-002: boundaries and publicly accessible subnetworks

- **Gap and Requirements.** SC.L1-b.1.x [a]-[h]: no definition of the external boundary, no required monitoring or protection at boundaries. SC.L1-b.1.xi [a], [b]: no register of public-facing components and no required separation.
- **Affected Controls.** `CTL-SC-002` (Document F). References, unchanged: CTL-SC-003, CTL-AU-001, CTL-AU-002, CTL-SC-001, CTL-SC-006.
- **Current and proposed statement.**
  - Current: In-scope networks are segmented by zone and traffic between zones is permitted only by rules recorded in the approved rule base.
  - Proposed: Add: the external boundary of the in-scope networks and each key internal boundary (at least the boundary around any enclave that holds regulated information, such as FCI, and between development, test and production) are recorded in {boundary_register} with the devices that enforce them; every boundary denies traffic by default; connections and denied traffic at each boundary are logged to CTL-AU-001 and alerts on them are triaged under CTL-AU-002; traffic that crosses a boundary over an untrusted network is encrypted under CTL-SC-001 or CTL-SC-006; and every component reachable from the public (internet-facing web servers, VPN gateways, publicly accessible cloud services), including those on the exposure register of CTL-SC-003, is recorded in {boundary_register} and placed in a subnetwork that is physically or logically separated from the internal zones, with no traffic from it to the internal zones except under the rule base.
  - Parameters added: boundary_register = the boundary list and diagram of the network security standard; boundary_review_period = 12 months and after a network change.
  - Owner, behaviour and NIST (SC-7) unchanged.
- **Expected coverage after.** SC.L1-b.1.x Full and SC.L1-b.1.xi Full. SC.L1-b.1.xi is N/A when there are no public-facing components; then the added clause is vacuous (decision 4).
- **Impact on mappings.** A.8.22 stays on CTL-SC-002; no Annex A item moves. NIS2 and ISO fields unchanged. Other Frameworks that map to CTL-SC-002 are checked at merge, since the statement is longer.
- **Rationale and alternatives.** Same owner (Head of network engineering), same evidence (diagram, rule base, firewall configuration, boundary logs) and one test (sample each boundary and each public component). Monitoring and protection are tested here by reference to the Controls that own them, so the owner of CTL-AU-002 keeps owning alert triage. Alternative: a new `CTL-SC-008` Boundary protection, if the product owner does not want to extend a Document F Control. Depends on decision 3 for [g], [h].

### Proposal 3. New Control: external systems

- **Gap and Requirements.** No Control identifies and verifies all connections to and use of external systems. AC.L1-b.1.iii [a]-[f].
- **Affected Controls.** New `CTL-AC-008` (provisional ID, family AC after CTL-AC-007; NIST AC-20 first). Related and unchanged: CTL-SR-001, CTL-SR-002, CTL-AC-006, CTL-SC-002, CTL-SC-005, CTL-SC-007.
- **Proposed content.**
  - Name: External systems.
  - Statement: Every connection from in-scope systems to an external system, and every external system that may use or connect to in-scope systems, is recorded in {external_systems_register} with its owner, purpose and approver; "external" includes personally owned, partner and contractor devices, third-party and cloud services, networks of the organization that are outside the scope of the in-scope systems, and the internet; before it is enabled and at least every {external_review_period}, each connection and each use is verified by an agreement, an assurance record under CTL-SR-001 or a technical check of the other side (a certificate, an allowed address or a device compliance check under CTL-AC-006); and connections and use not in the register are blocked or, where they cannot be blocked technically, limited by a rule that personnel acknowledged under CTL-PM-002, with compliance sampled.
  - Parameters: external_systems_register = the register kept with the network security standard and the cloud services policy; external_review_period = 12 months.
  - Behaviour PREVENTIVE; domain group Protection (with CTL-SC-002); owner Head of network engineering; NIST AC-20; CA-3; SC-7; NIS2 Art. 21(2) point (i) (to verify); ISO 27001 Annex A: none (see impact).
  - Evidence: external systems register, firewall allow and deny rules, agreements or assurance records, device compliance reports, policy acknowledgements.
- **Expected coverage after.** AC.L1-b.1.iii Full.
- **Impact on mappings.** No Annex A item moves (A.8.20 is on CTL-SC-003, A.5.23 on CTL-SR-002). The guide counts a company's own networks outside the assessment scope as "external" (AG p. 22 (18)); the register must list them.
- **Rationale and alternatives.** Extending CTL-SC-002 covers connections only, CTL-AC-006 remote access only and CTL-SR-002 cloud services only, and each has a different owner; the requirement needs one register and one test. Remaining gap: none.

### Proposal 4. Extend CTL-PE-001: visitor monitoring and physical access devices

- **Gap and Requirements.** PE.L1-b.1.ix [b] visitor activity monitored outside secure areas; [d]-[f] physical access devices identified, controlled and managed as a whole.
- **Affected Controls.** `CTL-PE-001` (local proposal #223). References, unchanged: CTL-PE-002, CTL-PS-004.
- **Current and proposed statement.** Current text is in `enterprise-data.js` (visitors identified and escorted beyond reception; entries recorded; badges and keys issued on approval and recorded against the holder). Add: visitors are distinguishable from personnel (a visitor badge) and their activity in zones that hold in-scope systems is monitored by their escort, by cameras or by review of the visitor record when they leave; the physical access devices of every zone (keys, locks, combinations and door codes, badges and readers) are listed in {access_device_inventory} with the zone each opens; a device lost, not returned or compromised is deactivated, or its lock or code changed, within {access_device_sla}; and the inventory is checked against the zones' access lists at least every {physical_access_review_period}. Parameter added: access_device_sla = 1 working day for badges, 5 working days for locks and combinations.
- **Expected coverage after.** PE.L1-b.1.ix Full.
- **Impact on mappings.** A.7.1-A.7.3 stay on CTL-PE-001; no Annex A item moves. CTL-PS-004 keeps return of issued assets; the two reference each other.
- **Rationale and alternatives.** Same owner (Head of facilities), trigger (entry to a zone) and evidence (access system, key and badge register, visitor log). Alternative: extend CTL-PE-002 for the monitoring part; rejected because the device inventory belongs with the entry control. Condition: decision 8 (whether readers and locks, which are Operational Technology, are in scope of [d]-[f]).

### Proposal 5. Keep CMMC-SUP-01 as the Control for public information

- **Gap and Requirements.** No Enterprise Control states who may post, a review before posting, a review of published content or a removal procedure. AC.L1-b.1.iv [a]-[e].
- **Affected Controls.** Supplementary Control `CMMC-SUP-01` (import file; PER_SYSTEM, mandatory). No Enterprise Control changes. CTL-SC-005 (Partial) stays as a technical support.
- **Proposed change.** A mapping decision, not a text change: map AC.L1-b.1.iv to `CMMC-SUP-01` Full, as the import file does, and confirm it is carried into the Enterprise Control Library as a Supplementary Control. Checked against AG p. 24-25 (20-21): its description covers who may post or process ([a]), procedures that keep FCI off public systems ([b]), review before posting ([c]), review of content already posted ([d]) and removal and handling of an improper posting ([e]). Its `intent` states the same reading of CTL-SC-005 and access control as this crosswalk. No wording change is needed.
- **Expected coverage after.** AC.L1-b.1.iv Full.
- **Impact on mappings.** None on Annex A. A Supplementary Control is an ordinary Control once created (CONTEXT.md), so CMMC Level 2 (3.1.22, the same practice) can map to it too; #530 should reuse it, not propose another.
- **Rationale and alternatives.** Only FCI and CUI frameworks require this, so a Framework-origin Control fits. Alternatives: promote it to an Enterprise Control (for example `CTL-SC-008` Public information control) so the library stays one list; or extend CTL-SC-005 (rejected: its owner is security operations and its test is technical, while the posting rule is a content owner's process). Needs decision 6.

### Proposal 6. Extend CTL-VR-001: report flaws and correct all severities

- **Gap and Requirements.** SI.L1-b.1.xii [c], [d] no time to report flaws and no test; [e], [f] no correction time for medium and low flaws or for flaws other than scanned vulnerabilities.
- **Affected Controls.** `CTL-VR-001` (Document F). References: CTL-CM-001 (drift), CTL-SI-002 (vendor advisories).
- **Current and proposed statement.**
  - Current: In-scope assets are scanned at least every {scan_interval} and vulnerabilities rated critical or high are remediated within {remediation_sla}.
  - Proposed: In-scope assets are scanned at least every {scan_interval}; every flaw identified, from scans, vendor advisories, configuration drift reports and security tests, is reported to the System owner and the head of security operations within {flaw_report_sla}; and flaws are corrected within {remediation_sla}. A flaw that cannot be corrected in time is allowed only as an enduring exception with documented mitigations, or as a temporary deficiency with a plan of action that shows corrective progress (AG p. 12 (8)); a bare risk acceptance does not meet the Control.
  - Parameters: scan_interval = 7 days (unchanged); flaw_report_sla = 2 working days; remediation_sla = 14 days (critical), 30 days (high), 90 days (medium), 180 days (low) (the last two added, illustrative). A flaw means a security-relevant defect: patches, service packs, hot fixes and signature updates (AG p. 44 (40)).
- **Expected coverage after.** SI.L1-b.1.xii Full.
- **Impact on mappings.** A.8.8 stays on CTL-VR-001. Other Frameworks that map to CTL-VR-001 get longer deadlines for lower severities; check at merge. Feed back to Document F's authors with the other extensions.
- **Rationale and alternatives.** Same owner, trigger and evidence (scan reports, patch records) and one test. Alternative: a new "Flaw reporting" Control, rejected as the same people and records.

### Proposal 7. Extend CTL-SI-001: scheduled scans and real-time scanning of external files

- **Gap and Requirements.** SI.L1-b.1.xv [a]-[c]: no scan frequency and no real-time scanning of files from external sources.
- **Affected Controls.** `CTL-SI-001` (Document F). Reference: CTL-MP-001 (removable media).
- **Current and proposed statement.** Current: Every in-scope endpoint and server runs the approved endpoint protection agent with signatures or detections updated within {agent_update_age}. Proposed: add "performs a full scan at least every {full_scan_interval}, and scans in real time every file from an external source (a download, an email attachment, a removable medium, a cloud sync) as it is downloaded, opened or executed". Parameter added: full_scan_interval = 7 days.
- **Expected coverage after.** SI.L1-b.1.xv Full. SI.L1-b.1.xiii and SI.L1-b.1.xiv stay Full.
- **Impact on mappings.** A.8.7 and A.8.1 stay on CTL-SI-001. Feed back to Document F's authors.
- **Rationale and alternatives.** Same owner, trigger and evidence (agent console, scan results). Alternative: a separate scanning Control; rejected as the same agent configuration.

### Proposal 8. Extend CTL-MP-001 to non-digital media (needs decision 7)

- **Gap and Requirements.** MP.L1-b.1.vii [a]: the Requirement covers paper and other non-digital media (AG p. 31 (27)); CTL-MP-001 does not, and CTL-SI-003 covers paper but not storage media. No single Control covers the whole Requirement.
- **Affected Controls.** `CTL-MP-001`; reference `CTL-SI-003`.
- **Proposed change.** Add to CTL-MP-001: "and paper and other non-digital media holding in-scope information are destroyed or redacted before disposal to the {paper_destruction_standard} of CTL-SI-003, with the destruction certificates or record kept". CTL-SI-003 keeps ownership of the route, the containers and the certificates; the clause makes CTL-MP-001's test sample both, so one test decides the Requirement.
- **Expected coverage after.** MP.L1-b.1.vii Full.
- **Impact on mappings.** A.7.10 and A.7.14 stay on CTL-MP-001, A.5.33 and A.8.10 on CTL-SI-003. It sits beside the product-owner decision of 2026-12-05 that paper disposal is CTL-SI-003's (a7-physical.md, a5-organizational.md); it adds a cross-reference and does not move that ownership, but it means two Controls test the same paper route.
- **Rationale and alternatives.** (a) The extension above; (b) keep both Partial and record the paper part as a gap (the Level 1 self-assessment then cannot be MET, since one NOT MET objective fails the requirement); (c) map MP.L1-b.1.vii Full to CTL-SI-003 and extend it to sanitise digital media (rejected: it reverses the A.7.10/A.7.14 decision); (d) a third Control for media disposal (rejected: duplicates both).

## 7. Counts

Level 1 has one level and no profiles. All counts reconcile to 15 Requirements, 59 assessment objectives and 68 Controls.

### 7.1 Requirements

| State | Requirements | IDs |
| --- | ---: | --- |
| Full, against the 68 Controls as they stand | 4 | AC.L1-b.1.ii, PE.L1-b.1.viii, SI.L1-b.1.xiii, SI.L1-b.1.xiv |
| Partial-only (coverage gap) | 11 | AC.L1-b.1.i, AC.L1-b.1.iii, AC.L1-b.1.iv, IA.L1-b.1.v, IA.L1-b.1.vi, MP.L1-b.1.vii, PE.L1-b.1.ix, SC.L1-b.1.x, SC.L1-b.1.xi, SI.L1-b.1.xii, SI.L1-b.1.xv |
| Unmapped (no Full and no Partial) | 0 | |
| Pending (unresolved source or scope question) | 0 | Conditions on the Full verdicts and PE.L1-b.1.ix scope are in section 3 and decision 8, not pending |
| **Total** | **15** | Reconciles to section 2.2 |

- If `CMMC-SUP-01` is counted (import file Supplementary Control): Full 5 (AC.L1-b.1.iv added), Partial-only 10.
- After all eight proposals and with `CMMC-SUP-01` kept: **Full 15, Partial-only 0**. The Full verdicts come from: CTL-AC-005 (1: ii), CTL-PE-001 (2: viii, ix), CTL-SI-001 (3: xiii, xiv, xv), CTL-IA-003 (3: i, v, vi), CTL-SC-002 (2: x, xi), CTL-AC-008 (1: iii), CTL-VR-001 (1: xii), CTL-MP-001 (1: vii), CMMC-SUP-01 (1: iv). Total 15.
- Without proposal 8 (paper), MP.L1-b.1.vii stays Partial-only (14 Full, 1 Partial-only). Without proposal 5, AC.L1-b.1.iv stays Partial-only.
- Compare with the import file against Annex A base Controls: 8 Full, 7 Partial-only (section 2.3).

### 7.2 Controls

| State | Controls |
| --- | ---: |
| Matched to at least one Requirement (section 4) | 27 |
| No match | 41 |
| **Total (26 Document F plus 42 local proposals)** | **68** |

Of the 27 matched, 3 give Full coverage today (CTL-AC-005, CTL-PE-001, CTL-SI-001). The other 24 give only Partial coverage. After the proposals the library would have 70 Controls (68 plus CTL-IA-003 and CTL-AC-008) and five extensions: CTL-SC-002, CTL-VR-001 and CTL-SI-001 (Document F, three more extensions to feed back) and CTL-PE-001 and CTL-MP-001 (local).

## 8. Open product-owner decisions

1. **The "2.0" label of the import file.** Options: (a) keep `version: "2.0"` and note the guide edition (2.13, September 2024) in the description; (b) rename the Framework version to "2.13". Recommendation: (a). "2.0" names the CMMC model and is part of the Framework's key; "2.13" is the guide's revision and the guides never use "2.0". A later guide revision that changes a Requirement then becomes a new Framework version.
2. **Paper FCI is in scope but is not a System.** The Scoping Guide counts paper as FCI at rest (SG p. 4 (2)). Enterprise Controls apply to Systems in a Compliance Boundary, and paper has none. Options: (a) represent FCI on paper as an Information Type with a Sensitivity Level on the System that handles the contract, and rely on the Organization Control Implementation of CTL-SI-003 and CTL-MP-001; (b) add a "paper and physical FCI" record to the Boundary. Recommendation: (a) for now. It needs no new model and is enough for the MP.L1-b.1.vii test.
3. **Encryption scope and FCI classification.** CTL-SC-001 sets `encryption_scope = confidential and above`, but the Sensitivity Level scale in CTL-RA-001 is Public, Internal, Sensitive, Highly Sensitive, Critical Sensitivity, so "confidential" is not a level name. SC.L1-b.1.x [g], [h] and the guide's encryption example depend on it. Options: (a) fix the parameter to a named level and set FCI to that level or above; (b) leave it and treat SC-001 as not covering FCI. Recommendation: (a), and state the FCI Sensitivity Level in the Boundary description.
4. **Objective-level evidence and Not Applicable.** The guide scores per objective, and N/A at requirement or objective level counts as MET (AG p. 12 (8)); the import file holds no objective list. Options: (a) put the objective letters in the Requirement `text` or in each mapping rationale; (b) leave as is. And for SC.L1-b.1.xi with no public systems, whether to use the app's Not Applicable status per System. Recommendation: (a) for the letters; use per-System Not Applicable for the public-access requirement.
5. **Parameters and test wording.** Illustrative values proposed in section 6 (3 months, 7 days, 2 working days, 90 and 180 days, the CTL-SI-001 update age of 3 days against the guide's "daily" example) need the product owner's approval or other values. Also whether CTL-AC-005's test must check function-level permissions (AC.L1-b.1.ii). Recommendation: accept the values as illustrative; add the function-level wording to CTL-AC-005's test notes.
6. **Supplementary Controls in the replaced library (proposal 5).** Options: (a) keep CMMC-SUP-01 as a Supplementary Control beside the 68; (b) promote it to an Enterprise Control; (c) extend CTL-SC-005. Recommendation: (a); revisit if the product owner wants one flat list.
7. **Paper and media disposal (proposal 8).** Options: (a) extend CTL-MP-001 with a cross-reference clause; (b) leave Partial and accept the gap; (c) the other alternatives listed in proposal 8. Recommendation: (a), because a Level 1 self-assessment cannot be MET with the paper objective open.
8. **Physical access devices that are Operational Technology.** Badge readers and electronic locks are Operational Technology, which is a Specialized Asset and not assessed (SG p. 5 (3)), yet PE.L1-b.1.ix [d]-[f] ask about keys, locks, combinations and card readers (AG p. 36 (32)). Options: (a) keep the guide's wording and require the device inventory for all; (b) limit it to keys and badges. Recommendation: (a), because it is the stricter reading and matches the guide's own examples.
9. **Where the annual self-assessment and affirmation live (section 5.1, 5.2).** Options: (a) a Recurring Internal Audit per Compliance Boundary, yearly, plus a Document Requirement for the SPRS record and the affirmation; (b) CTL-CA-001 (independent review) as the carrier; (c) CTL-PM-004's obligations register only. Recommendation: (a), because it gives a due date and a stored record; CTL-PM-004 lists the obligation. A Control for it is not proposed, because an attestation is not a safeguard. Also confirm the affirming official rule in 32 CFR 170.22 against the regulation.
10. **Where Document F feedback goes.** Proposals 2, 6 and 7 extend three more Document F Controls (CTL-SC-002, CTL-VR-001, CTL-SI-001). Options: (a) apply locally and add to document-f-feedback.md, as decision 3 of the README did for the first three; (b) hold them until #525 merges overlapping proposals. Recommendation: (b), so the feedback is one list.

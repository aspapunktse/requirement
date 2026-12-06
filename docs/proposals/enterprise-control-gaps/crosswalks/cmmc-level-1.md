# Crosswalk: Enterprise Controls to CMMC Level 1

Part of #525, issue #529. Follows the [Framework mapping guide](../framework-mapping-guide.md). Documentation only: nothing here changes the Control Library, the A.5-A.8 proposals or the Framework import file. Level 1 is reviewed on its own, as a self-assessment of the 15 FAR 52.204-21(b)(1) practices, not as a subset of Level 2.

## 1. Header

- **Baseline commit:** `a25423c` (the Enterprise Control baseline: 68 Controls, 26 from Document F and 42 new).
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

Total: 15 Requirements, 63 assessment objectives. Level 1 has no further level or profile, so each Requirement appears once.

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

**Verdicts in the import file that change under a strict objective-level review.** The import file marks 8 Requirements Full (AC.L1-b.1.ii, AC.L1-b.1.iv, IA.L1-b.1.v, IA.L1-b.1.vi, MP.L1-b.1.vii, PE.L1-b.1.viii, SI.L1-b.1.xii, SI.L1-b.1.xiii). Against the Enterprise Controls: IA.L1-b.1.v and IA.L1-b.1.vi drop to Partial because the Annex A items cover people, not processes and devices ([b], [c]); MP.L1-b.1.vii drops because paper is a different Control from storage media (see section 3); SI.L1-b.1.xii drops because the remediation SLA covers only critical and high flaws and no reporting step exists. SI.L1-b.1.xiv rises from Partial to Full because CTL-SI-001 sets the update age. The other Full verdicts stand.

### 2.4 What the "2.0" label means

- **Import file `version: "2.0"`** is the version of the CMMC Program model ("CMMC 2.0", the three-level model that 32 CFR 170 puts into regulation). It names the model the Requirements belong to.
- **"Version 2.13"** is the revision number of the two guides, dated September 2024. It says which edition of the guidance text and assessment objectives was used. The guides themselves never use the label "2.0" (searched in both texts); the file names `...L1v2.pdf` carry only "v2".
- The two are different kinds of number and neither is wrong. The Framework `name` plus `version` is the key for a Framework (Framework import README), and Requirement IDs are unchanged by the guide revision, so renaming the version would create a second Framework and lose votes, mappings and gap acceptances for no gain.
- **Recommendation:** keep `version: "2.0"` and the file name. Say which guide edition the import follows in the `description` ("Codes and assessment objectives follow the CMMC Assessment Guide, Level 1, version 2.13, September 2024"), so the next guide revision can be told apart in the history. If a later revision changes a Requirement, bump the Framework version then. See decision 1.

# Cross-Framework summary of the Enterprise Control crosswalks

Part of #525. Follows the [Framework mapping guide](../framework-mapping-guide.md). Documentation only: nothing here changes the Control Library, the A.5-A.8 proposals, `enterprise-data.js` or a Framework import file. This summary merges the four crosswalks into one view: the counts side by side, one proposal per Control where several crosswalks touch the same Control, and one list of the product-owner decisions they leave open. The crosswalks stay the record of every verdict; where this file and a crosswalk differ, the crosswalk's own table is the source and the difference is listed in section 2.3.

## 1. Header

- **Baseline commit:** `a25423c` (the Enterprise Control baseline: 68 Controls, 26 from Document F and 42 new). All four crosswalks reconcile against the same 68 Controls.
- **Crosswalks merged:**

| Crosswalk | Issue | Framework, edition and levels | Pinned source edition |
| --- | --- | --- | --- |
| [CMMC Level 1](cmmc-level-1.md) | #529 | CMMC Level 1 (Foundational), the 15 practices of FAR 52.204-21(b)(1) | DoD CIO CMMC Assessment Guide and Scoping Guide, Level 1, version 2.13, September 2024; FAR 52.204-21 (Nov 2021). Import file version label "2.0" |
| [CMMC Level 2](cmmc-level-2.md) | #530 | CMMC Level 2, the 110 practices of NIST SP 800-171 Rev. 2, 320 assessment objectives | DoD CIO CMMC Assessment Guide and Scoping Guide, Level 2, version 2.13, September 2024. NIST SP 800-171, 32 CFR 170 and DFARS 252.204-7012 are not pinned |
| [Cyber Essentials 3.3](cyber-essentials-3.3.md) | #531 | Cyber Essentials, requirements for IT infrastructure; one set of requirements, no levels | NCSC, Cyber Essentials: Requirements for IT Infrastructure v3.3, April 2026 (26 pages) |
| [DEF STAN 05-138 Issue 4](def-stan-05-138-issue-4.md) | #532 | DEF STAN 05-138 Issue 4, Cyber Risk Profiles Level 0 Basic, Level 1 Foundational, Level 2 Advanced, Level 3 Expert (not cumulative) | Defence Standard 05-138 Issue 4, 14 May 2024 (37 pages), Table 1 |

- **Reading this file.** "Full", "Partial-only", "unmapped (Coverage Gap)" and "pending" are the guide's verdicts: Full only when one Control covers the whole Requirement within scope, parameters and thresholds included; several Partial mappings never add up to Full. All verdicts rate the 68 Controls as they stand today. "After" figures are each crosswalk's own expectation if its proposals are adopted as written. Parameter values are illustrative, as in Document F, unless a crosswalk marks one as a value the source requires.
- **Framework counts are not added together.** The four Frameworks use different Requirement units (practices, source statements, Table 1 rows), so the tables show them side by side and never sum them.

## 2. Counts by Framework and level or profile

### 2.1 Requirements against the 68 Controls as they stand

Figures are copied from section 7 of each crosswalk and were re-counted from its section 3 table (one row per Requirement, counted by verdict with a script). Pending is a Requirement with an unresolved source or scope question. The last column is the reconciliation check: Full + Partial-only + unmapped + pending = source Requirements.

| Framework and level or profile | Source Requirements | Full | Partial-only | Unmapped (Coverage Gap) | Pending | Check |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| CMMC Level 1 (#529) | 15 | 4 | 11 | 0 | 0 | 4 + 11 + 0 + 0 = 15 |
| CMMC Level 2 (#530) | 110 | 25 | 58 | 25 | 2 | 25 + 58 + 25 + 2 = 110 |
| Cyber Essentials 3.3 (#531), one profile | 47 | 1 | 32 | 14 | 0 | 1 + 32 + 14 + 0 = 47 |
| DEF STAN 05-138 Issue 4, Level 0 (#532) | 3 | 0 | 2 | 1 | 0 | 0 + 2 + 1 + 0 = 3 |
| DEF STAN 05-138 Issue 4, Level 1 | 101 | 17 | 65 | 19 | 0 | 17 + 65 + 19 + 0 = 101 |
| DEF STAN 05-138 Issue 4, Level 2 | 139 | 23 | 87 | 28 | 1 | 23 + 87 + 28 + 1 = 139 |
| DEF STAN 05-138 Issue 4, Level 3 | 144 | 23 | 91 | 29 | 1 | 23 + 91 + 29 + 1 = 144 |
| DEF STAN 05-138 Issue 4, distinct Requirements | 148 | 23 | 95 | 29 | 1 | 23 + 95 + 29 + 1 = 148 |

- Every figure above equals the crosswalk's section 7 and the count of its section 3 rows. The only differences found are about what the figures mean, not what they are, and are listed in section 2.3.
- DEF STAN counts a Requirement in every level it belongs to, so its level rows overlap; its levels are not cumulative (Level 1 holds 2300, 2502 and 2504, which Level 2 replaces with 2301, 2503 and 2505), so Level 1 is not a subset of Level 2. Only the distinct row is a total.
- CMMC Level 2 counts as Full the six practices that only a Framework-origin Supplementary Control covers (AC.L2-3.1.9, AC.L2-3.1.22, AT.L2-3.2.3, CA.L2-3.12.4, SC.L2-3.13.11, SC.L2-3.13.12). The other three crosswalks leave Supplementary Controls out of these figures. Section 2.3 shows the like-for-like figure.
- Level 1's 15 are the FAR clause's practices; Level 2's 110 are the practices of NIST SP 800-171. CMMC Level 1 is not read as a subset of Level 2.

### 2.2 Expected result after each crosswalk's proposals

| Framework and level or profile | Full | Partial-only | Unmapped | Pending | Total | What the figure assumes |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| CMMC Level 1 | 15 | 0 | 0 | 0 | 15 | All 8 proposals, with `CMMC-SUP-01` kept (14 Full without proposal 8) |
| CMMC Level 2 | 104 | 3 | 1 | 2 | 110 | All 22 proposals and the recommended decisions. Stays Partial-only: CM.L2-3.4.1, PE.L2-3.10.2, SI.L2-3.14.6; stays a Gap: SC.L2-3.13.4; stays pending: CA.L2-3.12.3, SC.L2-3.13.2 |
| Cyber Essentials 3.3 | 47 | 0 | 0 | 0 | 47 | CE-P1 to CE-P13. After CE-P1 to CE-P12 only: 39 Full, 1 Partial-only (CE-SC-06), 7 unmapped (the scope rules) |
| DEF STAN, Level 0 | 0 + 1 by Supplementary Control | 2 | 0 | 0 | 3 | All 35 proposals |
| DEF STAN, Level 1 | 84 + 3 by Supplementary Control | 14 | 0 | 0 | 101 | As above |
| DEF STAN, Level 2 | 110 + 5 by Supplementary Control | 23 | 0 | 1 | 139 | As above |
| DEF STAN, Level 3 | 113 + 5 by Supplementary Control | 25 | 0 | 1 | 144 | As above |
| DEF STAN, distinct | 116 + 5 by Supplementary Control | 26 | 0 | 1 | 148 | As above |

The "after" figures are expectations if every proposal is approved and its Controls pass their tests; they are not an assessment of any System. They are also not additive across Frameworks: this summary's merged proposals (section 3) change some wording and parameters, so each Framework's "after" holds only if the merged wording still meets its Requirement.

### 2.3 Discrepancies

| # | Where | What the crosswalks say | Treatment here |
| --- | --- | --- | --- |
| 1 | DEF STAN section 1 against section 7 | Section 1: the 35 proposals lift the result to "116 Full (of which 5 through the import file's Supplementary Controls), 26 Partial and 1 Pending, with 0 Gap". That sums to 143, not 148. Section 7's distinct row has Full 116, Supp 5, Partial 26, Gap 0, Pending 1, which sums to 148 and agrees with the four level rows. | Section 7 reconciles and is used. The section 1 sentence should read 116 Full plus 5 through Supplementary Controls (121 satisfied). Not corrected in the crosswalk; listed as a finding. |
| 2 | CMMC Level 2 section 7.1 against the other three | Level 2's Full of 25 is "19 by an Enterprise Control, 6 by a Supplementary Control". Level 1 reports 4 Full (5 with `CMMC-SUP-01`), Cyber Essentials 1 Full (8 with its five Supplementary Controls) and DEF STAN 23 Full, all without Supplementary Controls. | Section 2.1 prints each figure as reported. Like for like, against Enterprise Controls only: Level 1 4, Level 2 19, Cyber Essentials 1, DEF STAN 23 (distinct) Full. The Level 2 crosswalk gives no separate Enterprise-Control-only verdict for its six Supplementary-only practices (their coverage cell lists only the Supplementary Control), so they cannot be placed in Partial-only or unmapped here. |
| 3 | Cyber Essentials section 7, Controls | "25 matched at least once (as a verdict or as support), 43 with no match." Counting verdicts only (Full or Partial) gives 22; CTL-PS-004, CTL-SC-006 and CTL-SC-007 are named only as supporting a Requirement. | Consistent. Section 2.4 counts verdicts only, so Cyber Essentials shows 22 matched and 46 without a verdict. |

No other count in the four crosswalks disagrees with its own section 3 table: Requirement totals (15, 110, 47, 148), level totals (3, 101, 139, 144), Control totals (68 in each section 4), the Level 2 family table and the Cyber Essentials gap split (7 scope rules plus 7 safeguards with no Control) all reconcile.

### 2.4 How many Frameworks each Control maps to

"Full" means the Control is a Full mapping for at least one Requirement of that Framework; "Partial" that it has only Partial mappings; "-" that it has no mapping. A Control named only as supporting or related, or considered and not mapped, counts as no mapping. DEF STAN is one Framework across its four levels. The last column counts the Frameworks, out of four. Controls are in inventory order (Document F first).

| Control | CMMC L1 | CMMC L2 | CE 3.3 | DEF STAN | Frameworks |
| --- | --- | --- | --- | --- | ---: |
| CTL-AC-001 Privileged access protection | Partial | Partial | Partial | Full | 4 |
| CTL-IA-001 Multi-factor authentication | Partial | Partial | Full | Full | 4 |
| CTL-AC-002 Inactive account management | - | Full | Partial | Partial | 3 |
| CTL-AC-003 User access review | Partial | - | Partial | Partial | 3 |
| CTL-AC-004 Joiner, mover and leaver deprovisioning | Partial | Full | Partial | Partial | 4 |
| CTL-IA-002 Secrets management | Partial | - | - | Partial | 2 |
| CTL-CM-001 Secure configuration baseline | Partial | Partial | Partial | Full | 4 |
| CTL-CM-002 System and asset inventory | Partial | Partial | Partial | Partial | 4 |
| CTL-CM-003 Change management | - | Partial | Partial | Partial | 3 |
| CTL-CM-004 Approved software and images | - | Partial | Partial | Full | 3 |
| CTL-VR-001 Vulnerability remediation | Partial | Partial | Partial | Partial | 4 |
| CTL-VR-002 Security testing | - | - | - | Partial | 1 |
| CTL-AU-001 Centralized security logging | - | Partial | - | Full | 2 |
| CTL-AU-002 Security monitoring and alerting | Partial | Partial | - | Full | 3 |
| CTL-SI-001 Endpoint protection | Full | Partial | Partial | Partial | 4 |
| CTL-SC-001 Data encryption | Partial | Partial | - | Partial | 3 |
| CTL-SC-002 Network segmentation | Partial | Partial | Partial | Full | 4 |
| CTL-SC-003 Public exposure restriction | Partial | Partial | Partial | Partial | 4 |
| CTL-SC-004 Cryptographic key management | - | Partial | - | Partial | 2 |
| CTL-CP-001 Backup | - | Partial | - | Partial | 2 |
| CTL-CP-002 Recovery testing | - | - | - | Partial | 1 |
| CTL-IR-001 Incident response handling | - | Partial | Partial | Partial | 3 |
| CTL-IR-002 Significant incident reporting | - | - | - | Partial | 1 |
| CTL-SR-001 Provider and supplier security assurance | Partial | - | Partial | Partial | 3 |
| CTL-PT-001 Personal data inventory | - | - | - | Partial | 1 |
| CTL-PM-001 AI system inventory | - | - | - | - | 0 |
| CTL-PM-002 Information security policy framework | - | Partial | - | Full | 2 |
| CTL-PM-003 Security roles and responsibilities | - | - | - | Partial | 1 |
| CTL-AC-005 Role-based access and segregation of duties | Full | Full | Partial | Full | 4 |
| CTL-SI-002 Threat intelligence | - | Full | - | Full | 2 |
| CTL-SA-001 Security requirements in projects and acquisitions | - | - | - | - | 0 |
| CTL-PS-004 Return of assets | Partial | - | - | Partial | 2 |
| CTL-RA-001 Information classification and labelling | - | Partial | - | Partial | 2 |
| CTL-SC-005 Information transfer and data leakage prevention | Partial | Partial | - | Partial | 3 |
| CTL-SR-002 Cloud service security | Partial | Partial | Partial | Partial | 4 |
| CTL-IR-003 Post-incident review and evidence handling | - | - | - | Partial | 1 |
| CTL-CP-003 Security during disruption | - | - | - | Partial | 1 |
| CTL-PM-004 Legal, regulatory and contractual obligations | - | - | - | Partial | 1 |
| CTL-CM-006 Intellectual property rights | - | - | Partial | - | 1 |
| CTL-SI-003 Records retention and information deletion | Partial | - | - | Partial | 2 |
| CTL-CA-001 Independent review of information security | - | Partial | - | Partial | 2 |
| CTL-CA-003 Compliance with policies | - | - | - | Partial | 1 |
| CTL-PS-001 Personnel screening and terms of employment | - | Full | - | Partial | 2 |
| CTL-PS-002 Confidentiality and non-disclosure agreements | - | - | - | - | 0 |
| CTL-PS-003 Disciplinary process | - | - | - | Partial | 1 |
| CTL-AT-001 Security awareness and training | - | Full | Partial | Full | 3 |
| CTL-AC-006 Remote working and remote access | Partial | Full | Partial | Full | 4 |
| CTL-PE-001 Physical perimeter and entry control | Full | Full | - | Full | 3 |
| CTL-PE-002 Physical security monitoring | Partial | Partial | - | Partial | 3 |
| CTL-PE-003 Environmental protection and supporting utilities | - | Partial | - | Full | 2 |
| CTL-PE-006 Working in secure areas | - | - | - | - | 0 |
| CTL-PE-007 Equipment siting and protection | Partial | - | - | - | 1 |
| CTL-PE-004 Assets off-premises | - | Full | Partial | Full | 3 |
| CTL-PE-005 Cabling security | - | - | - | - | 0 |
| CTL-MA-001 Equipment maintenance | - | Full | - | Partial | 2 |
| CTL-AC-007 Clear desk and clear screen | - | Full | Partial | Full | 3 |
| CTL-MP-001 Storage media lifecycle and secure disposal | Partial | Full | - | Full | 3 |
| CTL-SA-002 Secure development lifecycle | - | - | - | - | 0 |
| CTL-SR-003 Outsourced development oversight | - | - | - | - | 0 |
| CTL-SA-003 Source code and pipeline protection | - | Partial | - | - | 1 |
| CTL-CM-005 Separation of environments | Partial | - | - | Partial | 2 |
| CTL-SA-004 Test information | - | - | - | - | 0 |
| CTL-PT-002 Data masking | - | - | - | - | 0 |
| CTL-CP-004 Capacity management | - | - | - | Partial | 1 |
| CTL-CP-005 Redundancy of information processing facilities | - | - | - | Partial | 1 |
| CTL-SC-006 Network service security | Partial | Partial | - | Partial | 3 |
| CTL-SC-007 Web filtering | Partial | - | - | Partial | 2 |
| CTL-CA-002 Protection of systems during audit testing | - | - | - | - | 0 |

Distribution: 12 Controls map to all four Frameworks (CTL-AC-001, CTL-IA-001, CTL-AC-004, CTL-CM-001, CTL-CM-002, CTL-VR-001, CTL-SI-001, CTL-SC-002, CTL-SC-003, CTL-AC-005, CTL-SR-002, CTL-AC-006), 16 to three, 15 to two, 15 to one, and 10 to none.

**Controls with no match in any of the four Frameworks (10):** CTL-PM-001 AI system inventory, CTL-SA-001 Security requirements in projects and acquisitions, CTL-PS-002 Confidentiality and non-disclosure agreements, CTL-PE-005 Cabling security, CTL-PE-006 Working in secure areas, CTL-SA-002 Secure development lifecycle, CTL-SR-003 Outsourced development oversight, CTL-SA-004 Test information, CTL-PT-002 Data masking, CTL-CA-002 Protection of systems during audit testing. Each crosswalk records "No match" for them without treating it as a defect: none of the four Frameworks asks for what they test. Per Framework, 41 Controls have no match for CMMC Level 1, 31 for Level 2, 43 for Cyber Essentials (25 matched once supporting references are counted, 22 by verdict) and 13 for DEF STAN.


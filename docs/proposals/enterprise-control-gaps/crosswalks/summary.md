# Cross-Framework summary of the Enterprise Control crosswalks

Part of #525. Follows the [Framework mapping guide](../framework-mapping-guide.md). Documentation only: nothing here changes the Control Library, the A.5-A.8 proposals, `enterprise-data.js` or a Framework import file. This summary merges the four crosswalks into one view: the counts side by side, one proposal per Control where several crosswalks touch the same Control, and one list of the product-owner decisions they leave open. The crosswalks stay the record of every verdict; where this file and a crosswalk differ, the crosswalk's own table is the source and the difference is listed in section 2.3.

## 1. Header

- **Baseline commit:** `a25423c` (the Enterprise Control baseline: 68 Controls, 26 from Document F and 42 new). All four crosswalks reconcile against the same 68 Controls. Updated for the CTL-SR-001 supplier agreement clause (#538, #543); other mappings are still against baseline a25423c. The clause changed no Requirement verdict, so no Requirement count changed; it adds CTL-SR-001 as a Partial for AC.L2-3.1.20 [d] (as at Level 1), which moves the Control counts.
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
| CTL-SR-001 Provider and supplier security assurance (also tests supplier agreements since #538; no Requirement verdict changed) | Partial | Partial | Partial | Partial | 4 |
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

Distribution: 13 Controls map to all four Frameworks (CTL-AC-001, CTL-IA-001, CTL-AC-004, CTL-CM-001, CTL-CM-002, CTL-VR-001, CTL-SI-001, CTL-SC-002, CTL-SC-003, CTL-AC-005, CTL-SR-002, CTL-AC-006, CTL-SR-001), 15 to three, 15 to two, 15 to one, and 10 to none.

**Controls with no match in any of the four Frameworks (10):** CTL-PM-001 AI system inventory, CTL-SA-001 Security requirements in projects and acquisitions, CTL-PS-002 Confidentiality and non-disclosure agreements, CTL-PE-005 Cabling security, CTL-PE-006 Working in secure areas, CTL-SA-002 Secure development lifecycle, CTL-SR-003 Outsourced development oversight, CTL-SA-004 Test information, CTL-PT-002 Data masking, CTL-CA-002 Protection of systems during audit testing. Each crosswalk records "No match" for them without treating it as a defect: none of the four Frameworks asks for what they test. Per Framework, 41 Controls have no match for CMMC Level 1, 30 for Level 2, 46 for Cyber Essentials by verdict (43 if supporting references count, as its section 7 does) and 13 for DEF STAN.


## 3. Merged proposed changes

The four crosswalks propose 8 + 22 + 13 + 35 = 78 changes. Many touch the same Control, so this section turns them into 27 merged proposals (MP-1 to MP-27), one per Control or per proposed new Control, plus a table of the proposals that appear in one crosswalk only (section 3.3). Nothing here is a new finding about a Framework: each Requirement ID, each wording element and each parameter traces to a proposal in a crosswalk, named in the first line of each subsection. Where merging needed judgement, the subsection says so and the choice is a decision in section 4.

**How a merged proposal is built.**

- The merged wording is the union of the clauses the crosswalks propose, so that every Requirement they name stays closed. Where the crosswalks give different values for one parameter, the strictest value is used and the Framework that drives it is named. "Strictest" is the value that satisfies all of them; where one is a source-required value and another an illustrative one, the source-required value wins.
- Parameter values are illustrative, as in Document F, unless marked "required by the source". A value with no crosswalk giving a number is left as a parameter and listed in decision 12.
- Control IDs of new Controls are provisional. The crosswalks reused the same IDs for different Controls (`CTL-SC-008` is proposed for four different things, `CTL-AC-008` for two, `CTL-SC-009` for one proposal under two numbers, `CTL-IA-003` for two), so this summary renames them: see decision 27. "Document F Control" means one of the 26 first in the Control inventory; a change to it is applied locally and fed back, as decision 14 sets out.
- "Closes" lists the Requirement IDs a crosswalk expects the proposal to move to Full. A Requirement that stays Partial-only after the proposal is named as such.
- Expected coverage is each crosswalk's own, taken from its proposal. It holds only if the merged wording still contains the clause that crosswalk relies on; where a merge moves a clause to another Control the subsection says which Requirement's Control changes.

### 3.1 New Controls

#### MP-1. New Control `CTL-IA-003`: identification and authentication of users, processes and devices

- **Source proposals.** CMMC Level 1 proposal 1; CMMC Level 2 proposal 1. Related: DEF STAN PR-20 (accounts and identities of systems and processes, on CTL-IA-002) and PR-05 (names `CTL-IA-003` as its alternative to extending CTL-IA-001); Cyber Essentials CE-P5 (alternative of a new Control for user authentication information).
- **Closes.** Level 1: AC.L1-b.1.i [b], [c], [e], [f]; IA.L1-b.1.v [a]-[c]; IA.L1-b.1.vi [b], [c]. Level 2: AC.L2-3.1.1 [b], [e], [f]; IA.L2-3.5.1 [b]; IA.L2-3.5.2 [b], [c]; IA.L2-3.5.5 [a], [b]. Cyber Essentials: none. DEF STAN: none unless decision 28c (2200, 2208, 2209, 2217, 2218, 2424 are on CTL-IA-002 in PR-20).
- **Merged change.** Name: Identification and authentication of users, processes and devices. Statement: "Every user, every process that acts on behalf of a user (service accounts, scheduled tasks, scripts, automatic updates) and every device that can reach in-scope systems has a unique identifier recorded in {identity_register} against the person or owner who authorized it; access is refused to any user, process or device without that authorization; shared or anonymous accounts exist only as entries in the access exception register of CTL-AC-005; each user, process and device is authenticated, by a credential or certificate that is not a vendor default, before access is granted; an identifier that has been removed is not assigned to another person, process or device within {identifier_reuse_period}; and {identity_register} is reconciled with the directory, the service account list and the asset inventory of CTL-CM-002 at least every {identity_reconciliation_period}." If decision 28c is (a), add: "every generic, service and system account has a single named owner and is managed by automated mechanisms" (DEF STAN PR-20).
- **Parameters.** identity_register = the user directory, the service account inventory and the device inventory of CTL-CM-002, each entry with an owner and an approver; identity_reconciliation_period = 3 months (Level 1 and 2); identifier_reuse_period = 3 years (Level 2, illustrative; the guide leaves the period to the organization); device authentication = certificate, 802.1X or a device compliance check, chosen per network. Level 2 drives the reuse clause.
- **Behaviour and ownership.** PREVENTIVE; domain group Identity and access; owner Head of identity and access management; NIST SP 800-53 Rev. 5 IA-2, IA-3, IA-4, IA-5; NIS2 Art. 21(2) points (i) and (j) (to verify).
- **Expected coverage after.** Level 1: AC.L1-b.1.i, IA.L1-b.1.v, IA.L1-b.1.vi Full. Level 2: AC.L2-3.1.1, IA.L2-3.5.1, IA.L2-3.5.2, IA.L2-3.5.5 Full. Cyber Essentials and DEF STAN: no change.
- **Impact on the Annex A crosswalk.** None: A.5.16 stays on CTL-AC-004 and A.8.5 on CTL-IA-001.
- **Conflicts.** The ID `CTL-IA-003` is also DEF STAN's alternative for authentication hygiene; here that content is MP-2 (`CTL-IA-004`). DEF STAN PR-20 puts the inventory and ownership of service accounts on CTL-IA-002, a Document F Control owned by platform engineering; this Control puts the same register under identity and access (decision 28c).

#### MP-2. New Control `CTL-IA-004`: authenticator management, and corrections to the cells of `CTL-IA-001`

- **Source proposals.** CMMC Level 2 proposal 10 (new `CTL-IA-004` and a cell correction to CTL-IA-001); Cyber Essentials CE-P5 (extends CTL-IA-001); DEF STAN PR-05 (extends CTL-IA-001; alternative `CTL-IA-003`). Decision 15 is where these placements differ.
- **Closes.** Level 2: IA.L2-3.5.3 (through the cell corrections), 3.5.4, 3.5.7, 3.5.8, 3.5.9, 3.5.10, 3.5.11. Cyber Essentials: CE-UAC-03, CE-UAC-05, CE-UAC-08, CE-UAC-09, CE-UAC-10, CE-UAC-11, CE-UAC-12 (CE-UAC-09's brute-force part is MP-3); CE-CFG-02 in part (deny list), with CE-P3. DEF STAN: 2211, 2213, 2215, 2419, 2420 (2214 is MP-3). DEF STAN 2210 and 2212 stay Partial-only (2212 also needs PR-20). Level 1: IA.L1-b.1.vi is closed by MP-1 and is not touched here.
- **Merged change.** Name: Authenticator management. Statement: "Passwords and other authenticators of in-scope systems meet {password_rules} (a minimum length, a blocklist of known-breached and common passwords, a minimum complexity, at least {changed_characters} characters changed in a new password, and no reuse of the last {password_history} passwords); the password element of a multi-factor sign-in has at least {mfa_password_min_length} characters and a password accepted without a second factor at least {password_only_min_length}, with no maximum length; every user signs in with credentials of their own; a temporary or first-time password is delivered through a secure channel, kept securely until used and must be changed at first use; passwords are stored only as salted hashes from an approved algorithm and sent only over an encrypted channel; the entry of an authenticator is obscured on screen and a failed sign-in does not say which part was wrong; users are given guidance on choosing unique passwords and a usable secure store; a password is changed within {compromise_reset_sla} of a known or suspected compromise of it or of its account; and network access to every account, privileged or not, uses a replay-resistant mechanism from {replay_resistant_methods}."
- **Parameters, strictest first.** password_rules = at least 14 characters or a passphrase, a blocklist, a minimum complexity (Level 2 drives; composition is in conflict with Cyber Essentials, decision 24); password_only_min_length = 14 (Level 2; the Cyber Essentials source requires 12, or 8 with a deny list); mfa_password_min_length = 8 (required by the Cyber Essentials source); changed_characters = 4 and password_history = 24 (Level 2); compromise_reset_sla = 24 hours (Cyber Essentials, illustrative: the source says "promptly"); replay_resistant_methods = phishing-resistant passkeys or smart cards, or protocols with a nonce or timestamp such as Kerberos or TLS client certificates (Level 2).
- **Behaviour and ownership.** PREVENTIVE; owner Head of identity and access management; NIST IA-5, IA-2(8), IA-6; NIS2 Art. 21(2) point (j) (to verify).
- **Cell corrections to `CTL-IA-001` (a Document F Control).** The union of the two: the on-premises cell tests MFA on interactive and network logon of privileged accounts and on network logon of non-privileged accounts, and on internal logon to every server and workstation whose operating system or application supports MFA (Level 2 and Cyber Essentials); no password-only internal logon with compensating network controls (Level 2); the Legacy cell requires MFA at the jump server for every privileged and non-privileged network session (Level 2), and passes a password-only path only for an application that cannot support MFA, where the password rules above apply (Cyber Essentials); the Azure platform cell drops the break-glass exclusion, and break-glass accounts use a phishing-resistant method (a FIDO2 key) (Cyber Essentials). Where Level 2 would not allow even the Cyber Essentials exception for an application that cannot support MFA, the Level 2 text rules.
- **Expected coverage after.** Level 2: the seven practices above Full. Cyber Essentials: the seven Requirements above Full (CE-CFG-09 Full together with CE-P6). DEF STAN: 2211, 2213, 2215, 2419, 2420 Full.
- **Impact on the Annex A crosswalk.** A.8.5 stays on CTL-IA-001. A.5.17 (authentication information) is mapped only to CTL-IA-002, which covers workload secrets, so user authentication information has no Control: Cyber Essentials (CE-P5) and DEF STAN (PR-05) both say this proposal closes that gap, and Level 2 says "A.5.17 stays with its current Control". Mapping A.5.17 also to this Control breaks the one-Control-per-item convention (decision 11).
- **Conflicts.** (1) Complexity: Level 2 asks for it; Cyber Essentials proposes "no composition rules" (decision 24). (2) Placement: Level 2 rejects extending CTL-IA-001 ("mixes two tests"); Cyber Essentials and DEF STAN extend it with the same owner and evidence (decision 15). This merge takes the Level 2 split, because it keeps the MFA test small and gives all three Frameworks one Control to map to. (3) DEF STAN PR-05 renames CTL-IA-001 "Authentication of users"; with the split it keeps its name.

#### MP-3. New Control `CTL-AC-009`: logon and session controls

- **Source proposals.** CMMC Level 2 proposal 9. Related: DEF STAN PR-05 (lockout) and PR-19 (end of network sessions); Cyber Essentials CE-P5 (guess limits; the device unlock rule stays on CTL-AC-007, CE-P6).
- **Closes.** Level 2: AC.L2-3.1.8 [a], [b]; AC.L2-3.1.11 [a], [b]; SC.L2-3.13.9 [a]-[c]. Cyber Essentials: CE-UAC-09 (brute-force protection of password sign-ins; MFA is the other allowed measure). DEF STAN: 2214 (repeated unsuccessful logon handling, Gap to Full) and 2303 (management of established network connections, Gap to Full; PR-19 puts it on CTL-CM-001, decision 28b).
- **Merged change.** Name: Logon and session controls. Statement: "Every in-scope system that authenticates users refuses further attempts for {lockout_duration}, or until an administrator unlocks the account, after {logon_attempt_limit} unsuccessful logon attempts within {logon_attempt_window}, and the lockout lengthens on repeated lockouts; a user session ends automatically on {session_end_conditions}; and the network connection of a communications session ends when the session ends or after {network_inactivity_timeout} of inactivity."
- **Parameters, strictest first.** logon_attempt_limit = 5 (Level 2; DEF STAN allows at most 10, Cyber Essentials at most 10 in 5 minutes or lockout after at most 10); logon_attempt_window = 15 minutes; lockout_duration = 30 minutes (Level 2; DEF STAN needs at least 15 minutes); lockout_lengthens = doubles on each repeat (DEF STAN); session_end_conditions = inactivity of 30 minutes for applications that hold CUI, end of the working day for administrative sessions, and loss of device compliance; network_inactivity_timeout = 30 minutes (VPN, remote desktop and administrative sessions). Level 2 drives every value; the DEF STAN doubling rule is added.
- **Behaviour and ownership.** PREVENTIVE; domain group Identity and access; owner Head of identity and access management; NIST AC-7, AC-12, SC-10; NIS2 Art. 21(2) point (i) (to verify).
- **Expected coverage after.** Level 2: AC.L2-3.1.8, 3.1.11, SC.L2-3.13.9 Full. Cyber Essentials: CE-UAC-09 Full by this Control or by CTL-IA-001's MFA, whichever it is mapped to. DEF STAN: 2214 Full, 2303 Full.
- **Impact on the Annex A crosswalk.** None: A.8.5 stays on CTL-IA-001.
- **Conflicts.** DEF STAN places lockout on CTL-IA-001 and session end on CTL-CM-001; Level 2 rejected both (a settings test, not a factor test, and not a baseline). Decision 28b.

#### MP-4. New Control `CTL-AC-008`: external systems

- **Source proposals.** CMMC Level 1 proposal 3; CMMC Level 2 proposal 3. DEF STAN PR-06 names the same ID `CTL-AC-008` as its alternative for the warning notice; that is a different Control (renamed `CTL-AC-010` in decision 27).
- **Closes.** Level 1: AC.L1-b.1.iii [a]-[f]. Level 2: AC.L2-3.1.20 [a]-[f]; AC.L2-3.1.21 [a]-[c]. Cyber Essentials and DEF STAN: none (DEF STAN 2428, connections from user devices to external systems, is a `CTL-SC-007` proposal in section 3.3 and can reference this register).
- **Merged change.** The Level 2 wording, which includes Level 1's. Name: External systems. Statement: "Every connection from in-scope systems to an external system, and every external system that may use or connect to in-scope systems, is recorded in {external_systems_register} with its owner, purpose and approver; 'external' includes personally owned, partner and contractor devices, third-party and cloud services, networks of the organization that are outside the scope of the in-scope systems, and the internet; before it is enabled and at least every {external_review_period}, each connection and each use is verified by an agreement, an assurance record under CTL-SR-001 or a technical check of the other side (a certificate, an allowed address or a device compliance check under CTL-AC-006); connections and use not in the register are blocked or, where they cannot be blocked technically, limited by a rule that personnel acknowledged under CTL-PM-002, with compliance sampled; and a portable storage device that holds CUI is used on an external system only as {portable_storage_external_rules} permit, which name the external systems allowed and require the device to be organization-issued and encrypted under CTL-MP-001, and every such use is recorded in the register."
- **Parameters.** external_review_period = 12 months; portable_storage_external_rules = no use on any external system, except on systems of an organization with a signed agreement and with the device encrypted (Level 2). No value differs between the crosswalks.
- **Behaviour and ownership.** PREVENTIVE; domain group Protection (with CTL-SC-002); owner Head of network engineering; NIST AC-20, CA-3, SC-7; NIS2 Art. 21(2) point (i) (to verify).
- **Expected coverage after.** Level 1: AC.L1-b.1.iii Full. Level 2: AC.L2-3.1.20, AC.L2-3.1.21 Full.
- **Impact on the Annex A crosswalk.** None: A.8.20 stays on CTL-SC-003 and A.5.23 on CTL-SR-002. The guide counts the company's own networks outside the assessment scope as external; the register must list them.
- **Conflicts.** None between the two CMMC proposals; the ID clash with DEF STAN's alternative is in decision 27.

#### MP-5. New Control `CTL-AU-003`: audit review, protection and management, with the extension of `CTL-AU-001`

- **Source proposals.** CMMC Level 2 proposal 13; DEF STAN PR-08 (extends CTL-AU-001 with the same elements). DEF STAN PR-09 (CTL-AU-002) is separate.
- **Closes.** Level 2: AU.L2-3.3.1, 3.3.2, 3.3.7 by CTL-AU-001; AU.L2-3.3.3, 3.3.4, 3.3.5, 3.3.6, 3.3.8, 3.3.9 and SI.L2-3.14.7 by CTL-AU-003. DEF STAN: 2203, 2206, 2216, 3103, 3107, 3108 (all Partial to Full in PR-08, on CTL-AU-001). Level 1 and Cyber Essentials: none.
- **Merged change.** CTL-AU-001 adds: "the event types to be logged are specified per system in {audit_event_types}; every audit record carries the unique identity of the user or process, the event type, the date and time, the source (device and port) and the outcome; every privileged action, and every use of a privileged function by a non-privileged user, is logged; and a sample of system clocks is compared with {time_source}". CTL-AU-003 (name: Audit review, protection and management): "Audit logs and logging tools of in-scope systems are protected from unauthorized access, modification and deletion; read access to log data and logging configuration, and the management of audit logging (switching it off, changing what is logged, deleting records), is limited to the members of {audit_admin_group} on a recorded need; logs are reviewed at least every {log_review_interval}; the logged event types are reviewed at least every {event_review_interval} and after an incident, a new threat or a system change; the owner is alerted within {logging_failure_alert_sla} when a log source stops sending or the log platform fails; the platform reduces and reports on audit records on demand without changing their content or order, and correlates records from different sources; logs are deleted after the documented retention period; and use of the system outside {authorized_use_rules} is identified from them."
- **Parameters, strictest first.** audit_event_types = sign-ins, privilege use, account creation and permission changes, security configuration changes, access to CUI and critical files, repeated failed sign-ins, logging failures, events of security functions and events on internet-connected systems (the union of Level 2 and DEF STAN's key_event_types); log_review_interval = 7 days (DEF STAN); event_review_interval = 6 months (DEF STAN; Level 2 proposes 12 months); logging_failure_alert_sla = 1 hour (Level 2; DEF STAN gives no value); audit_admin_group = a named group of the security operations team; authorized_use_rules = the acceptable use rules of CTL-PM-002.
- **Behaviour and ownership.** DETECTIVE; domain group Protection; owner Head of security operations; NIST AU-3, AU-5, AU-6, AU-7, AU-9, AU-12; NIS2 Art. 21(2) points (b), (f) (to verify).
- **Expected coverage after.** Level 2: the ten practices above Full. DEF STAN: 3107 Full by CTL-AU-001; 2206, 3103 and 3108 Full by CTL-AU-003; 2203 and 2216 Full by CTL-AU-001 together with CTL-AC-001's logging clause (MP-16).
- **Impact on the Annex A crosswalk.** None: A.8.15 stays on CTL-AU-001, A.8.16 on CTL-AU-002, A.8.17 on CTL-AU-001. CTL-AU-001's integrity protection and CTL-AU-003's access protection overlap on AU.L2-3.3.8 [b], [c]; the Control for the practice is CTL-AU-003.
- **Conflicts.** DEF STAN puts every element on CTL-AU-001; Level 2 splits it because CTL-AU-001 would become a seven-part Control with two owners. Under the split, each DEF STAN Requirement needs one Control with the whole text, so 2203 and 2216 (which span AU-001 and AC-001) and 3103 (access on AU-003, deletion by retention on AU-003) must be re-checked (decision 28a).

#### MP-6. New Control `CTL-IR-004`: reporting of incidents under contract, with the extension of `CTL-IR-001`

- **Source proposals.** CMMC Level 2 proposal 20 (new `CTL-IR-004` and an extension of CTL-IR-001); DEF STAN PR-26 (extends CTL-IR-001 and CTL-IR-003). DEF STAN decision 8 says the DEFCON 658 deadlines are not in its pinned source.
- **Closes.** Level 2: IR.L2-3.6.1, 3.6.2, 3.6.3. DEF STAN: 2703 (Partial to Full); 4101, 4103 and 4200 (Partial to Full); 4100, 4102 and 4104 stay Partial-only. Level 1 and Cyber Essentials: none (CE-UAC-12's compromise reset is in MP-2).
- **Merged change.** CTL-IR-001 adds: "the approved incident process includes preparation, detection, analysis, containment, recovery and user response activities; the incident plan is based on a risk assessment, covers a range of scenarios and is kept current; the exercise every {ir_exercise_interval} covers an incident that affects in-scope CUI and uses past incidents (own and others) and threat intelligence scenarios; handling includes forensic analysis and containment, with automated mitigations where possible; and staff and contractors are trained to report suspicious behaviour and are protected against recrimination for reporting". The SaaS, Azure platform and workload and on-premises cells test the exercise record in the period, not only an existing playbook. CTL-IR-003 (DEF STAN): root cause analysis and improvements within 30 days for every security incident; pir_severity = low, pir_deadline = 10 working days after closure. New CTL-IR-004, name Reporting of incidents under contract: "Every incident that affects CUI is recorded, tracked and documented in the incident record; the authorities (for a DoD contract, DoD through its reporting portal, and the contracting officer where the contract says so) and the officials to be told, and the incidents of at least {authority_reporting_severity} severity that other contracts require reported, are listed in {incident_reporting_register}; they are told within {contract_reporting_deadline} of discovery; the report, and where the contract requires them the images and malware samples, are kept for {evidence_retention_period}; and the register is reviewed at least every {reporting_review_period} and when a contract changes."
- **Parameters.** contract_reporting_deadline = 72 hours of discovery (DFARS 252.204-7012(c), outside the pinned source; the register holds the shortest deadline of any contract); evidence_retention_period = 90 days; reporting_review_period = 12 months; ir_exercise_interval and authority_reporting_severity have no value in either crosswalk.
- **Behaviour and ownership.** CORRECTIVE; owner Head of security operations; NIST IR-6; NIS2: none.
- **Expected coverage after.** Level 2: IR.L2-3.6.1, 3.6.2, 3.6.3 Full. DEF STAN: as above.
- **Impact on the Annex A crosswalk.** None: CTL-IR-002 and its NIS2 mapping stay as they are; A.5.24 to A.5.28 and A.6.8 stay. If DEF STAN's removal of the severity gate in CTL-IR-003 is adopted, Level 2's remark that its post-incident review applies to high severity only, so cannot serve CUI incidents, lapses.
- **Conflicts.** DEF STAN puts reporting to authorities in CTL-IR-001 for a severity; Level 2 puts it in a Control of its own because the DoD trigger is any incident that affects CUI, not a statutory "significant incident". This merge keeps the separate Control and makes it hold every contract-based reporting duty (decision 28f).

#### MP-7. New Control `CTL-RA-002`: risk assessment of in-scope systems

- **Source proposals.** CMMC Level 2 proposal 21; DEF STAN PR-01 Option B (the same Control; Option A keeps the ISO 27001 clause Controls instead).
- **Closes.** Level 2: RA.L2-3.11.1 [a], [b]. DEF STAN: 1200, 1201, 1202 (Gap to Full); 1103, 1204 and 2400 stay Partial-only. Level 1 and Cyber Essentials: none.
- **Merged change.** Name: Risk assessment of in-scope systems. Statement: "The risks to operations (mission, functions, image and reputation), assets, information and individuals from operating each in-scope system are identified, analysed and evaluated under {risk_method} against the system boundary of its security plan, at least every {risk_assessment_interval} and after a significant change or incident; every risk above {risk_acceptance_threshold} has a recorded treatment decision, an owner and a due date; the results are communicated to {risk_recipients}; and risks to security are weighed with the organization's other risks in {enterprise_risk_register}." Threat intelligence from CTL-SI-002 is an input.
- **Parameters.** risk_assessment_interval = 12 months (both); risk_method = the approved risk method of the ISMS (the Risk Analysis of the System); risk_acceptance_threshold set in the risk method; risk_recipients = the ISMS management review.
- **Behaviour and ownership.** PROACTIVE; owner Chief information security officer; NIST RA-3, RA-7, PM-9; ISO/IEC 27001 clauses 6.1.2, 6.1.3, 8.2 and 8.3 (outside Annex A); NIS2 Art. 21(2) point (a) (to verify).
- **Expected coverage after.** Level 2: RA.L2-3.11.1 Full. DEF STAN: 1200, 1201, 1202 Full.
- **Impact on the Annex A crosswalk.** None on Annex A items. The import files of ISO 27001, CMMC and CSA CCM map to the clause Controls ISMS-6.1.2, 6.1.3 and 8.2; a new Control overlaps them unless they are retired.
- **Conflicts.** DEF STAN recommends Option A (no new Control; map to the clause Controls) and Level 2 proposes the Control. Decision 16.

#### MP-8. New Control `CTL-SC-008`: firewall protection of devices

- **Source proposals.** Cyber Essentials CE-P4 only. Related: DEF STAN PR-03 puts the rule lifecycle on CTL-SC-002 (MP-13); CE-P4's own alternative extends CTL-SC-002, CTL-SC-003 and CTL-CM-001 instead.
- **Closes.** Cyber Essentials: CE-FW-01, CE-FW-02, CE-FW-03, CE-FW-04, CE-FW-05, CE-FW-06, CE-FW-07 (on a SaaS System the provider commitment of MP-27 evidences it). Level 1, Level 2 and DEF STAN: none.
- **Merged change.** CE-P4's statement with DEF STAN's review interval: "Every in-scope device is protected by a boundary firewall, a cloud data flow policy or a software firewall that blocks unauthenticated inbound connections by default, and a software firewall is enabled on every device used on a network the organization does not control; every inbound rule is recorded with its business need and approved by {rule_approver} before it takes effect, and the rule base is reviewed at least every {rule_review_period} and rules no longer needed are removed or disabled within {rule_removal_sla}; the administrative interface of every firewall is not reachable from the internet unless the exposure register of CTL-SC-003 records a business need for it and it is protected by multi-factor authentication or by an IP allow list of a small range of trusted addresses with passwords managed under CTL-IA-001; and the default administrative password of every firewall is changed to a strong unique one, or remote administration is disabled." Applies to desktops, laptops, servers, routers and cloud services; tablets and mobile phones may be recorded as not applicable (the source does not list them for this theme).
- **Parameters, strictest first.** rule_review_period = 6 months (DEF STAN PR-03; Cyber Essentials proposes 12 months, the source sets none); rule_removal_sla = 30 days (both; the source sets none); rule_approver = the System owner for System rules and the head of network engineering for boundary rules.
- **Behaviour and ownership.** PREVENTIVE; domain group Protection; owner Head of network engineering; NIST SC-7, CM-7 (to verify); ISO A.8.20 (decision 11).
- **Expected coverage after.** Cyber Essentials: CE-FW-01 to CE-FW-07 Full. Without this Control (the extension alternative), CE-FW-02 to CE-FW-07 are Full and CE-FW-01 stays Partial.
- **Impact on the Annex A crosswalk.** CTL-SC-002 and CTL-SC-003 unchanged. A.8.20 would have two Controls if mapped. The library grows to 69 Controls before the other new Controls.
- **Conflicts.** The rule lifecycle (approver, business need, review, removal) is proposed twice, on CTL-SC-002 by DEF STAN (2429, 2430, 2507) and here by Cyber Essentials (CE-FW-06, CE-FW-07). Written twice, the same rule would be tested twice (decision 28e).

#### MP-9. New Control `CTL-SC-009`: mobile code and voice over IP

- **Source proposals.** CMMC Level 2 proposal 16 (called `CTL-SC-008` there). Related: DEF STAN PR-13 (mobile code, on CTL-CM-004) and PR-16 (VoIP, on CTL-SC-006).
- **Closes.** Level 2: SC.L2-3.13.13 [a], [b]; SC.L2-3.13.14 [a], [b]. DEF STAN: 2413 (mobile code management) and 2412 (VoIP), both Gap to Full, if they move here from CTL-CM-004 and CTL-SC-006 (decision 28d). Level 1 and Cyber Essentials: none.
- **Merged change.** Name: Mobile code and voice over IP. Statement: "The mobile code technologies (scripts and active content in browsers, documents and email; macros; applets; browser extensions) and the VoIP technologies that in-scope systems use are listed with the types allowed in {mobile_code_and_voip_register}, with the acceptable and unacceptable mobile code defined and the usage restrictions and implementation guidance for VoIP; types not on it are blocked; their use is authorized, and monitored by logs sent to CTL-AU-001; VoIP runs on a separate voice network or is encrypted, and its call servers are recorded as boundary components under CTL-SC-002; and the register is reviewed at least every {mobile_code_review_period}."
- **Parameters.** mobile_code_review_period = 12 months (Level 2). DEF STAN gives none.
- **Behaviour and ownership.** PREVENTIVE; owner Head of network engineering; NIST SC-18, SC-19; NIS2 Art. 21(2) point (e) (to verify).
- **Expected coverage after.** Level 2: SC.L2-3.13.13, SC.L2-3.13.14 Full. DEF STAN: 2412, 2413 Full.
- **Impact on the Annex A crosswalk.** None: CTL-SC-007 stays web filtering; A.8.21 stays on CTL-SC-006.
- **Conflicts.** DEF STAN's two placements (decision 28d). The source says "should" for VoIP (DEF STAN 2412), so the VoIP clause is weaker for DEF STAN than for Level 2.

#### MP-10. Public information: keep three Supplementary Controls or promote one Control (`CTL-SC-011`)

- **Source proposals.** CMMC Level 1 proposal 5 (keep `CMMC-SUP-01`; alternative `CTL-SC-008`); CMMC Level 2 proposal 5 (`CMMC-L2-SUP-01`; recommends promotion to `CTL-SC-009`); DEF STAN PR-07 (`DEFSTAN-SUP-04`; alternative `CTL-SC-009`).
- **Closes.** Level 1: AC.L1-b.1.iv [a]-[e]. Level 2: AC.L2-3.1.22 [a]-[e]. DEF STAN: 2321. Cyber Essentials: none. All three are already Full through the import files' Supplementary Controls; none is Full against the 68 Controls.
- **Merged change.** A mapping decision, with wording if promoted. Today a Supplementary Control belongs to the Framework whose import file defines it, and a code owned by another Framework makes an import file invalid, so Level 1 cannot map to `CMMC-L2-SUP-01` nor Level 2 to `CMMC-SUP-01` (the Level 1 crosswalk advised the Level 2 one to reuse its Control; Level 2 found that impossible). Three Frameworks need the same Control, so the merged recommendation is to promote one. Statement if promoted: "Only {named_publishers}, trained for it, may post information to publicly accessible systems; procedures keep FCI, CUI and other non-public information off them; every posting is reviewed before it goes live; content already posted is reviewed at least every {public_content_review_period}; and an improper posting is removed and handled as an incident."
- **Parameters.** named_publishers = the roles authorized to post; public_content_review_period has no value in any crosswalk (decision 12).
- **Behaviour and ownership.** PREVENTIVE; owner Head of information management (role to define; DEF STAN); NIST AC-22 (to verify). CTL-SC-005 stays a technical support.
- **Expected coverage after.** Level 1, Level 2 and DEF STAN: Full, as today through the Supplementary Controls; no verdict changes.
- **Impact on the Annex A crosswalk.** None.
- **Conflicts.** Three IDs for one Control (`CTL-SC-008`, `CTL-SC-009`, and the renumbering in decision 27). Decision 9.


### 3.2 Extensions of existing Controls

#### MP-11. Extend `CTL-VR-001`: flaw reporting, all severities, applications and triggered scans (a Document F Control)

- **Source proposals.** CMMC Level 1 proposal 6; CMMC Level 2 proposal 6; Cyber Essentials CE-P1; DEF STAN PR-10.
- **Closes.** Level 1: SI.L1-b.1.xii [c]-[f]. Level 2: SI.L2-3.14.1 [c]-[f]; RA.L2-3.11.2 [c]-[e]; RA.L2-3.11.3 [b]. Cyber Essentials: CE-SUM-04. DEF STAN: 2402 and 2405.
- **Merged change.** Statement: "In-scope assets and applications (application and dependency scanning) are scanned at least every {scan_interval} and after a major system or application update; a scan of the affected assets starts within {new_vulnerability_scan_sla} of a new vulnerability being identified for software they run; every flaw identified, from scans, vendor advisories, configuration drift reports and security tests, is reported to the System owner and the head of security operations within {flaw_report_sla}; findings are rated on CVSS v3 or later (a vendor fix that states no severity is rated high, and a fix that bundles several issues is rated by the most severe of them) and the rating follows the risk assessment of CTL-RA-002 where it exists; and every flaw is corrected, or the software removed, within {remediation_sla} of the fix's release. A flaw not corrected in time is allowed only as an enduring exception with documented mitigations, or as a temporary deficiency with a plan of action that shows corrective progress; a bare risk acceptance does not meet the Control, and a finding not fixed within its SLA has a Risk Treatment Plan with an owner and a date. The patch programme names endpoints, network devices and software and has a process for emergency patching and mitigation outside the schedule." The Legacy cell no longer passes on "risk accepted by owner" or on an approved plan for the 14-day Cyber Essentials threshold; the cell tests are extended to medium and low findings and to application scans.
- **Strictest parameters.** remediation_sla = 14 days for critical, high and unrated (Cyber Essentials, required by the source), 90 days medium and 180 days low (CMMC Level 1 and 2, illustrative; the other two Frameworks set none); scan_interval = 7 days (unchanged; stricter than DEF STAN's monthly scan); flaw_report_sla = 2 working days (CMMC); new_vulnerability_scan_sla = 3 working days (CMMC Level 2). "High" means a vendor rating high or CVSS v3 base score 7.0 or above (Cyber Essentials). Cyber Essentials drives the 14-day value, which tightens the shared 30-day value for high for every Framework (decision 19).
- **Expected coverage after.** Level 1, Level 2, Cyber Essentials and DEF STAN: each Requirement above Full. The Cyber Essentials Supplementary Control CE-SUP-01 becomes redundant (decision 20).
- **Impact on the Annex A crosswalk.** None: A.8.8 stays on CTL-VR-001. NIST SI-2 and RA-5 as today.
- **Conflicts.** The 30-day value for high today is looser than Cyber Essentials' 14; the all-severity clock of the CMMC proposals is longer for low and medium than any value the sources require. Decisions 12 and 19. Applied locally and fed back to Document F's authors together with the other Document F extensions (decision 14).

#### MP-12. Extend `CTL-SI-001`: scheduled and real-time scanning, malware protection by platform, assurance audits (a Document F Control)

- **Source proposals.** CMMC Level 1 proposal 7; CMMC Level 2 proposal 7; Cyber Essentials CE-P10 (with a clause in CTL-CM-004, MP-19); DEF STAN PR-34.
- **Closes.** Level 1: SI.L1-b.1.xv [a]-[c]. Level 2: SI.L2-3.14.5 [a]-[c] and, by cell changes, SI.L2-3.14.2 and SI.L2-3.14.4. Cyber Essentials: CE-MP-01. DEF STAN: 2426.
- **Merged change.** Statement: "Every in-scope Windows or macOS device runs the approved endpoint protection agent with signatures or detections updated within {agent_update_age}, configured to {agent_configuration}, performs a full scan at least every {full_scan_interval}, and scans in real time every file from an external source (a download, an email attachment, a removable medium, a cloud sync) as it is downloaded, opened or executed; every other device, including Linux servers, mobile phones and tablets, is restricted to approved, code-signed applications under CTL-CM-004, whether or not an agent could run on it; the email and web gateways of CTL-SC-007 are designated locations beside the endpoints and servers; and at least every {antimalware_audit_interval} an audit checks that the agent is current, functional (real-time and periodic scans), managed, reports detections and updates both signatures and software." The Legacy cell's allow-listing, isolation and IPS substitute applies only to a platform on which no agent can run, is recorded per system in the exceptions record, and its test shows that the allow-list or IPS signature content is updated within {agent_update_age}; isolation alone does not pass; the SaaS cell requires a compliant managed device for every user. The CTL-SI-001 on-premises cell is split by operating system.
- **Strictest parameters.** agent_update_age = 3 days or the vendor's own recommendation if shorter (Cyber Essentials; CMMC Level 1 uses 3 days against the guide's daily example); full_scan_interval = 7 days (CMMC); antimalware_audit_interval = 90 days (DEF STAN); agent_configuration = real-time protection on, malware prevented from running, malicious code prevented from executing and connections to malicious websites blocked (Cyber Essentials).
- **Expected coverage after.** Level 1: SI.L1-b.1.xv Full (xiii and xiv stay Full). Level 2: SI.L2-3.14.2, 3.14.4, 3.14.5 Full. Cyber Essentials: CE-MP-01 Full; CE-SUP-05 stays until the cells carry the signature and platform checks (decision 20). DEF STAN: 2426 Full.
- **Impact on the Annex A crosswalk.** None: A.8.7 and A.8.1 stay on CTL-SI-001.
- **Conflicts.** None in the clauses. The Cyber Essentials platform split (agent only on Windows and macOS) is stricter than the CMMC wording, which allows an agent anywhere; this merge takes the Cyber Essentials split. Feedback decision 14.

#### MP-13. Extend `CTL-SC-002`: boundaries, public subnetworks, boundary monitoring, diagrams and rule lifecycle (a Document F Control)

- **Source proposals.** CMMC Level 1 proposal 2; CMMC Level 2 proposal 2; DEF STAN PR-03 (the rule lifecycle and diagrams) and the scope part of PR-35. Cyber Essentials CE-P4 proposes the same rule lifecycle on a new Control (MP-8).
- **Closes.** Level 1: SC.L1-b.1.x [a]-[h]; SC.L1-b.1.xi [a], [b]. Level 2: SC.L2-3.13.1 [a]-[d], [g], [h]; SC.L2-3.13.5 [a], [b]; SC.L2-3.13.6; SI.L2-3.14.6 [b], [c] in part (stays Partial-only, decision 7). DEF STAN: 1203, 2427, 2429, 2430, 2507 (and 2508 stays Full). Cyber Essentials: none, unless MP-8 is not taken (decision 28e).
- **Merged change.** Add to the current statement: "the external boundary of the in-scope networks and each key internal boundary (at least the boundary around any enclave that holds regulated information, such as FCI or CUI, and between development, test and production) are recorded in {boundary_register} with the devices that enforce them, and network diagrams of boundaries, internal and external connections and systems are kept up to date and reviewed at least every {diagram_review_period}; every boundary denies traffic by default, including the external boundary of a SaaS service (the customer allow-list, an IP allow-list or Conditional Access named locations, is required; a provider report alone does not pass); inbound and outbound traffic at the external boundary and at each key internal boundary, including from remote workers, is monitored for attacks and indicators of attacks (firewall and flow records, intrusion or network detection), and connections and denied traffic are logged to CTL-AU-001 with alerts triaged under CTL-AU-002; traffic that crosses a boundary over an untrusted network is encrypted under CTL-SC-001 or CTL-SC-006; every component reachable from the public (internet-facing web servers, VPN gateways, publicly accessible cloud services), including those on the exposure register of CTL-SC-003, is recorded in {boundary_register} and placed in a separated subnetwork (a zone for publicly accessible components) with no traffic from it to the internal zones except under the rule base; and every rule in the rule base has an approver (the Change Advisory Board for a new path) and a recorded business need, the rule base is reviewed at least every {rule_review_period}, and a rule without a current business need is removed within {rule_removal_sla} of being found."
- **Strictest parameters.** rule_review_period = 6 months (DEF STAN); rule_removal_sla = 30 days (DEF STAN); diagram_review_period = 12 months (DEF STAN); boundary_review_period = 12 months and after a network change (CMMC); boundary_monitoring = firewall logs plus network detection at the external boundary, flow records at the key internal boundaries (CMMC Level 2). No value conflicts.
- **Expected coverage after.** As each crosswalk expects: Level 1 Full for both Requirements (SC.L1-b.1.xi is Not Applicable when there is no public component); Level 2 Full for 3.13.1, 3.13.5 and 3.13.6; DEF STAN Full for the five Requirements.
- **Impact on the Annex A crosswalk.** None: A.8.22 stays on CTL-SC-002. Other Frameworks that map to CTL-SC-002 get a longer statement: check at merge.
- **Conflicts.** Both CMMC crosswalks name `CTL-SC-008` (a new Control) as their alternative to this extension, and Cyber Essentials also uses `CTL-SC-008` for its firewall Control (MP-8): decision 27. Placement of the rule lifecycle: decision 28e. Decision 14 for the Document F feedback.

#### MP-14. Extend `CTL-PE-001` and `CTL-PE-002`: visitors and physical access devices

- **Source proposals.** CMMC Level 1 proposal 4; CMMC Level 2 proposal 4; DEF STAN PR-25. `CTL-PE-001` is a local proposal (#223).
- **Closes.** Level 1: PE.L1-b.1.ix [b], [d]-[f]. Level 2: PE.L2-3.10.3 [b]; PE.L2-3.10.5 [a]-[c]. DEF STAN: 1503 (Full); 1500 stays Partial-only (the practice spans CTL-PE-001 and CTL-PE-002). Cyber Essentials: none.
- **Merged change.** CTL-PE-001 adds: "visitors are distinguishable from personnel (a visitor badge that differs from a staff badge, worn at all times and returned at the end of the day), are escorted at all times in zones that hold in-scope systems, and their activity there is monitored by their escort, by cameras or by review of the visitor record when they leave; exit is logged; the physical access devices of every zone (keys, locks, combinations and door codes, badges and readers) are listed in {access_device_inventory} with the zone each opens; a device lost, not returned or compromised is deactivated, or its lock or code changed, within {access_device_sla}; and the inventory is checked against the zones' access lists at least every {physical_access_review_period}". CTL-PE-002 (DEF STAN): physical access logs are reviewed for every facility where Data is stored or processed, not only secure areas.
- **Parameters.** access_device_sla = 1 working day for badges and 5 working days for locks and combinations (CMMC); physical_access_review_period has no value in the crosswalks (decision 12).
- **Expected coverage after.** Level 1 and Level 2: Full. DEF STAN: 1503 Full, 1500 Partial-only.
- **Impact on the Annex A crosswalk.** None: A.7.1 to A.7.3 stay on CTL-PE-001.
- **Conflicts.** None in wording. Whether readers and locks that are Operational Technology are inside the inventory: decision 10 (both CMMC crosswalks recommend yes).

#### MP-15. Extend `CTL-MP-001`, `CTL-CP-001` and `CTL-CP-002`: non-digital media, backups and media transport

- **Source proposals.** CMMC Level 1 proposal 8; CMMC Level 2 proposal 8 (needs the Level 1 decision on paper); DEF STAN PR-27.
- **Closes.** Level 1: MP.L1-b.1.vii [a]. Level 2: MP.L2-3.8.1 [a], [c]; MP.L2-3.8.2 [a]; MP.L2-3.8.3 [a]. DEF STAN: 2502, 2503, 2504, 2506 (Full); 2505 stays Partial-only (its recovery testing is in a second Control). Cyber Essentials: none.
- **Merged change.** CTL-MP-001 adds: "paper and other non-digital media holding in-scope information are destroyed or redacted before disposal to the {paper_destruction_standard} of CTL-SI-003, with the destruction record kept, and are kept under the same {media_handling_rules} as digital media (locked storage by Sensitivity Level, removal from site authorized and recorded, access limited to authorized users); backup media move in locked containers by a certified courier with chain of custody, tracking records and cryptographic protection of the contents". CTL-CP-001 adds: backups are encrypted and integrity checked, and a secure off-site copy supports availability. CTL-CP-002 adds: recovery plans exist for every system that delivers Functions or holds Data; restoration is tested at least every 12 months for all of them; deficiencies are recorded, risk assessed and fixed within {deficiency_fix_period}.
- **Parameters.** deficiency_fix_period = 30 days (DEF STAN); paper_destruction_standard is CTL-SI-003's.
- **Expected coverage after.** Level 1 and Level 2: Full. DEF STAN: as above.
- **Impact on the Annex A crosswalk.** None: A.7.10 and A.7.14 stay on CTL-MP-001, A.5.33 and A.8.10 on CTL-SI-003. Two Controls test the same paper route, which sits beside the product owner's 2026-12-05 decision that paper disposal is CTL-SI-003's.
- **Conflicts.** CMMC Level 1 gives alternatives (leave Partial; map to CTL-SI-003; a third Control): decision 17. The CP-001 and CP-002 parts are DEF STAN only; they are merged here because one Control group (continuity and media) owns them.

#### MP-16. Extend `CTL-AC-001`: security functions, dedicated administrative accounts, management separation (a Document F Control)

- **Source proposals.** CMMC Level 2 proposal 17; Cyber Essentials CE-P7. DEF STAN PR-08 refers to CTL-AC-001's logging of privileged use.
- **Closes.** Level 2: AC.L2-3.1.5 [c], [d]; AC.L2-3.1.6 [a], [b]; AC.L2-3.1.7 [a], [d]; SC.L2-3.13.3 [a]-[c]. Cyber Essentials: CE-UAC-06. DEF STAN: 2203 and 2216 together with MP-5. Level 1: none.
- **Merged change.** Add to the statement: "privileged access includes access to the security functions of in-scope systems and to the privileged functions listed in {security_functions}; privileged roles are held only by dedicated administrative accounts that are used for administration only, have no mailbox and are not used for email, web browsing or other standard user activity, as {admin_account_rules} sets; every holder of privileged access also has an ordinary account and uses it for everything that is not a security function; management interfaces are reachable only from the management network or the jump server, separate from user functionality; and execution of privileged functions is logged under CTL-AU-001". The Microsoft 365 and platform cells that use PIM change accordingly (CE-P7 changes how they use it).
- **Parameters.** security_functions = administration of identity, logging, endpoint protection, firewall and key management, and the creation of accounts and permissions (Level 2); admin_account_rules = a separate account per administrator with no mail licence, sign-in only from privileged workstations or the jump server, and web access blocked under CTL-SC-007 (Cyber Essentials). No value conflicts.
- **Expected coverage after.** Level 2 and Cyber Essentials: Full for the Requirements above.
- **Impact on the Annex A crosswalk.** None: A.8.2 stays on CTL-AC-001.
- **Conflicts.** None. Decision 14 for the Document F feedback; the PIM cell change is flagged by Cyber Essentials as a Document F change.

#### MP-17. Extend `CTL-AC-006`: remote access, device compliance, working locations and alternate sites

- **Source proposals.** CMMC Level 2 proposal 14; Cyber Essentials CE-P12; DEF STAN PR-17. `CTL-AC-006` is a local proposal.
- **Closes.** Level 2: AC.L2-3.1.12 [d]; AC.L2-3.1.13 [a], [b]; AC.L2-3.1.15 [a]-[d]; AC.L2-3.1.18 [c]; PE.L2-3.10.6 [b]; SC.L2-3.13.7. Cyber Essentials: CE-SC-07, CE-SC-08, CE-SC-12, CE-SC-13. DEF STAN: 2202, 2305, 2311 (Full); 2312 stays Partial-only. Level 1: none.
- **Merged change.** Add to the statement and the remote_access_methods: "every remote access session is multi-factor authenticated before the connection, encrypted with the FIPS-validated modules recorded under CMMC-L2-SUP-03 (CUI scope only), logged to CTL-AU-001 and monitored for use outside the remote working rules; a remote device cannot keep a connection to in-scope systems and to the internet at the same time (split tunnelling disabled); privileged commands and security-relevant information that may be run or read remotely are listed in {remote_privileged_scope} and authorized per person; each connection of a mobile device is authorized by its device compliance and logged; a maintained and communicated list of authorised working locations exists; the safeguards in {remote_working_rules} (screen privacy, no printing, paper locked away, no personal storage, always-on VPN or equivalent, USB restriction, full disk encryption, and user education on public Wi-Fi, calls, shoulder surfing and unattended devices) are acknowledged by the person and spot-checked at least every {alt_site_check_interval}; a router the organization supplies to a remote worker is an in-scope device under CTL-CM-001 and the firewall Control (MP-8); and any device that reaches in-scope systems, whoever owns it, meets {device_compliance_policy}, on the network as well as remotely."
- **Parameters.** remote_privileged_scope = administration of identity, firewall, logging and backup systems, and read access to security configuration and logs, only through the jump server (Level 2); alt_site_check_interval = 12 months (Level 2); device_compliance_policy = host firewall enabled, unlock credential set per CTL-AC-007, no unsupported operating system, critical and high updates installed within the CTL-VR-001 period (14 days), malware protection active per CTL-SI-001 (Cyber Essentials). The 14-day value is the strictest.
- **Expected coverage after.** As each crosswalk expects; Level 2 AC.L2-3.1.14 stays Full.
- **Impact on the Annex A crosswalk.** None: A.6.7 and A.8.1 stay.
- **Conflicts.** FIPS validation applies to CUI only; the clause is scoped to Level 2 (decision 3).

#### MP-18. Extend `CTL-CM-001`: baseline content, enforcement, least functionality (a Document F Control)

- **Source proposals.** CMMC Level 2 proposal 18 (the `CTL-CM-001` part); Cyber Essentials CE-P3; DEF STAN PR-19.
- **Closes.** Level 2: CM.L2-3.4.2 and 3.4.6 and 3.4.7 (with MP-19 and MP-20); CM.L2-3.4.1 stays Partial-only (baseline here, inventory in `CTL-CM-002`; decision 7). Cyber Essentials: CE-CFG-01, CE-CFG-02, CE-CFG-03, CE-CFG-04, CE-SUM-03. DEF STAN: 2204, 2418 (Full); 2303 (Gap to Full, but see MP-3 and decision 28b); 2415 and 2416 stay Partial.
- **Merged change.** The baseline {baseline_version} sets at least {baseline_minimum_settings} and includes "the essential programs, functions, ports, protocols and services of each resource (nonessential ones are disabled or blocked); documented hardening procedures and baselines for all IT products; restrictions on unsupported software and hardware; and, where the platform is the organization's own, protection against residual information transfer through shared resources, or provider evidence under CTL-SR-001 where it is not. Deviations are detected within {drift_detection_period} by automated means, and are corrected or blocked, not only detected: the SaaS, on-premises and Legacy cells show enforcement (policy deny, automatic reapplication or a blocking control) instead of a scan or a signed checklist; where the Legacy platform cannot enforce, the deviation is an enduring exception with mitigations in the security plan."
- **Parameters.** baseline_minimum_settings = (a) no vendor-default or guessable password in use on any account, changed before use; (b) guest, default and unused administrative accounts disabled or removed; (c) applications, system utilities and network services not needed for the device's role removed or disabled; (d) any auto-run feature that executes files without user authorisation, including on download, disabled; (e) automatic updates enabled wherever the vendor offers them (Cyber Essentials); drift_detection_period = 24 hours (unchanged).
- **Expected coverage after.** As each crosswalk expects. Cyber Essentials' CE-CFG-02 also needs MP-2's deny list.
- **Impact on the Annex A crosswalk.** None: A.8.9 stays on CTL-CM-001.
- **Conflicts.** DEF STAN puts "automatic end of network sessions after inactivity" (2303) in the baseline; CMMC Level 2 puts it in the new logon Control (MP-3): decision 28b. Decision 14.

#### MP-19. Extend `CTL-CM-004`: approved catalog, end of support, mobile code integrity, runtime enforcement and user installs (a Document F Control)

- **Source proposals.** CMMC Level 2 proposal 18 (the `CTL-CM-004` part); Cyber Essentials CE-P2 and the allow-listing clause of CE-P10; DEF STAN PR-13.
- **Closes.** Level 2: CM.L2-3.4.3, 3.4.8, 3.4.9 [c]. Cyber Essentials: CE-SUM-01, CE-SUM-02, CE-MP-01 (with MP-12). DEF STAN: 2410, 2425 (Full); 2413 (Gap to Full if kept here, otherwise in MP-9, decision 28d).
- **Merged change.** Add to the statement: "every entry in {approved_catalog} records the vendor's commitment to provide regular vulnerability fixes and the date it will stop (and its licence entitlement as kept under CTL-CM-006); software without such a commitment is not approved; software that reaches its end-of-support date is removed from in-scope devices by that date or its device is moved to a segment with no inbound or outbound internet traffic, update channels and remote support included, verified under CTL-SC-002; the catalog is reviewed at least every {catalog_review_period}; where application control is a device's malware protection, only applications with a valid signature run, approvals are given before deployment, the approved list is kept current and users cannot install unsigned applications or applications with an invalid signature; an application execution policy is enforced at runtime, not only at deployment (Defender for Cloud adaptive application controls, Azure Policy guest configuration, App Control or AppLocker on VMs, an SSM-distributed allow-list on EC2, an admission or runtime policy on containers) and its test samples running processes against the catalog; software installation by users is controlled by {user_install_policy}, and every attempt is logged and reviewed; and an integrity verification tool detects unauthorised changes to web-facing and critical software and firmware and triggers CTL-IR-001 on a mismatch."
- **Parameters.** catalog_review_period = 90 days (DEF STAN); user_install_policy = administrators only, or a catalog of approved applications users can install themselves (Level 2); unsupported_software_deadline = the vendor's end-of-support date (Cyber Essentials, required by the source).
- **Expected coverage after.** As each crosswalk expects. Mobile code (2413) moves to MP-9 if decision 28d is (a).
- **Impact on the Annex A crosswalk.** None: A.8.19 and A.8.18 stay on CTL-CM-004.
- **Conflicts.** The CE-SUP-05 Supplementary Control stays until the cells carry the signature and platform checks (decision 20).

#### MP-20. Extend `CTL-CM-003`: change procedure and change access (a Document F Control)

- **Source proposals.** CMMC Level 2 proposal 18 (the `CTL-CM-003` part); DEF STAN PR-12.
- **Closes.** Level 2: CM.L2-3.4.4 [a]; CM.L2-3.4.5 [a]-[d], [f]. DEF STAN: 2404 (Full); 2422 stays Partial.
- **Merged change.** Add: "the security impact of every change is analysed before approval, with mitigations; the physical and logical access restrictions for making changes are defined, documented, approved with the change and enforced {change_access_rules}; the change procedure is documented, published and reviewed at least every {change_policy_review_period}; it defines change types, including an emergency class (deployed before approval, approved afterwards within {emergency_approval_period}), and the roles that raise and approve changes; each change has acceptance criteria, a business impact analysis, a back-out procedure and a full audit trail of request, testing, approvals and outcome; and changes made outside the pipeline are detected, by comparing the Azure Activity Log and Resource Graph with pipeline runs, as the AWS cell already does with CloudTrail, tested on a sample of resources."
- **Parameters.** change_policy_review_period = 12 months; emergency_approval_period = 5 working days (DEF STAN); change_access_rules = who may make a change to what, from where and in which window (Level 2).
- **Expected coverage after.** As each crosswalk expects.
- **Impact on the Annex A crosswalk.** None: A.8.32 stays on CTL-CM-003.
- **Conflicts.** None.

#### MP-21. Extend `CTL-SC-001`, `CTL-SC-004` and `CTL-PE-004`: encryption scope, FIPS-validated cryptography, backups and endpoint encryption (Document F and local Controls)

- **Source proposals.** CMMC Level 2 proposal 12 (`CTL-SC-001` and `CTL-SC-004`); DEF STAN PR-14 (`CTL-SC-001`, `CTL-SC-004`, `CTL-PE-004`) and PR-32 (`CTL-SC-001` part). CMMC Level 1 proposal 2 uses `CTL-SC-001`'s scope as an existing dependency (decision 3).
- **Closes.** Level 2: SC.L2-3.13.8 [a]-[c], 3.13.10, 3.13.15 [a], 3.13.16 [a]; MP.L2-3.8.9 [a]; SC.L2-3.13.11 stays with `CMMC-L2-SUP-03`. DEF STAN: 2317, 2318, 2319 (Full via PR-14); 2301 (Full via PR-32); 2302 stays Partial. Level 1 and Cyber Essentials: none.
- **Merged change.** The detailed wording of CMMC Level 2 proposal 12 and DEF STAN PR-14 and PR-32 sets parameter and scope changes, not one sentence, and the two crosswalks do not name the same parameters; the merged change is therefore stated as the list of changes both ask for, to be worded once by the product owner (decisions 3 and 12): (1) `encryption_scope` is a named Sensitivity Level, and in a Compliance Boundary for CUI it applies to every item in the Boundary, not only "confidential and above" (Level 2; decision 3); (2) cryptography that protects CUI in transit and at rest uses FIPS-validated modules, recorded in `CMMC-L2-SUP-03`, or alternative physical safeguards for transit; (3) the authenticity of communications sessions is protected (Level 2 and DEF STAN 2414); (4) the backup copy of CUI is encrypted at its storage location (Level 2) and backups are encrypted and integrity checked (MP-15); (5) endpoint encryption in `CTL-PE-004` and key management in `CTL-SC-004` follow DEF STAN PR-14 for 2317 to 2319, and `CTL-SC-001` covers the classification-driven protection of PR-32 for 2301. The parameter values are in the two crosswalks' section 6 and are not repeated here, because they differ by Framework and none is yet chosen.
- **Expected coverage after.** As each crosswalk expects; it holds only if the single worded change keeps each clause.
- **Impact on the Annex A crosswalk.** None: A.8.24 stays on CTL-SC-004 and A.8.12 on CTL-SC-005.
- **Conflicts.** The merge here is a judgement: no common wording exists. Decisions 3, 12 and 26 (re-verify after wording).

#### MP-22. Extend `CTL-SC-006`: wireless, remote session cryptography, and VoIP if kept here

- **Source proposals.** CMMC Level 2 proposal 15; DEF STAN PR-16 (wireless, remote sessions and VoIP).
- **Closes.** Level 2: AC.L2-3.1.16 [a], [b]; AC.L2-3.1.17 [a], [b]. DEF STAN: 2304, 2306 (Full); 2414 stays Partial; 2412 (Gap to Full if kept here, otherwise MP-9). Level 1 and Cyber Essentials: none (CE-SC-06 in the Cyber Essentials crosswalk is a scope rule).
- **Merged change.** Add: "wireless networks that reach in-scope systems are listed with their access points in {network_service_baseline}; each is authorized by the network owner before use and requires authentication (WPA2 or WPA3 Enterprise, or certificates) and encryption; guest wireless separated from the in-scope networks is out of scope; remote access sessions that do not use a VPN (remote desktop gateways, for example) are cryptographically protected and authorized". DEF STAN PR-16 adds the same for wireless (2304) and remote sessions (2306) and, for VoIP (2412), the usage restrictions and authorization in MP-9.
- **Parameters.** wireless_standard = WPA3 Enterprise, or WPA2 Enterprise with AES, with certificate validation by the client (Level 2). DEF STAN gives none.
- **Expected coverage after.** Level 2: Full. DEF STAN: as above.
- **Impact on the Annex A crosswalk.** None: A.8.21 stays on CTL-SC-006.
- **Conflicts.** VoIP placement: decision 28d.

#### MP-23. Extend `CTL-AC-004`: joiner, mover and leaver steps (a Document F Control)

- **Source proposals.** Cyber Essentials CE-P8; DEF STAN PR-24 (the joiner step; screening is on `CTL-PS-001` and is in section 3.3).
- **Closes.** Cyber Essentials: CE-UAC-02, CE-UAC-04, CE-UAC-07. DEF STAN: 2700, 2701, 2702 in part (the screening part is `CTL-PS-001`). Level 1 and Level 2: none.
- **Merged change.** "A joiner's accounts are created only after an access request approved by {account_approver} and not before the start date; an account is disabled within {leaver_sla} of the HR termination date or of any other event that ends the need for it (contract end, project end), and by CTL-AC-002 after {inactivity_period} without sign-in; and on a role change the mover's special access privileges that the new role does not need are removed on the date of the change and other access that is not re-approved is removed within {mover_sla}." Document F feedback 4 already asks for the joiner step.
- **Parameters.** Values for leaver_sla, inactivity_period and mover_sla come from CE-P8 and are illustrative (decision 12).
- **Expected coverage after.** As each crosswalk expects.
- **Impact on the Annex A crosswalk.** None: A.5.16, A.5.18 stay on CTL-AC-004.
- **Conflicts.** None.

#### MP-24. Extend `CTL-MA-001`: maintenance tools, diagnostic media, sanitising and nonlocal maintenance

- **Source proposals.** CMMC Level 2 proposal 19; DEF STAN PR-30.
- **Closes.** Level 2: MA.L2-3.7.2 [a]; 3.7.3 [a]; 3.7.4 [a]; 3.7.5 [a], [b]. DEF STAN: 2510 (Gap to Full), 2511, 2512, 2513 (Full). Level 1 and Cyber Essentials: none.
- **Merged change.** Add: "maintenance tools and diagnostic media are approved before use (authorised or supplied for the staff who use them), inspected for modification and checked for malicious code before they are connected to in-scope systems; equipment that holds CUI is sanitised to {sanitisation_standard} before it leaves for repair, and a confidentiality agreement is not an alternative for CUI; a remote maintenance session starts only after multi-factor sign-in under CTL-IA-001 and ends with removal of the access when the job is complete; and the supervisors of maintenance staff are designated, qualified and experienced" (the last clause is DEF STAN's alone).
- **Parameters.** sanitisation_standard is not chosen in either crosswalk (decision 12).
- **Expected coverage after.** As each crosswalk expects.
- **Impact on the Annex A crosswalk.** None: A.7.13 stays on CTL-MA-001.
- **Conflicts.** None.

#### MP-25. Extend `CTL-RA-001` and `CTL-SC-005`: CUI markings, CUI flow and data classification

- **Source proposals.** CMMC Level 2 proposal 11; DEF STAN PR-32 (`CTL-RA-001`, `CTL-SC-005`) and PR-15 (data loss prevention, 2320).
- **Closes.** Level 2: AC.L2-3.1.3 [e]; MP.L2-3.8.4 [a], [b]. DEF STAN: 2316, 2300, 2308 stay Partial; 2301 is MP-21; 2320 stays Partial. Level 1 and Cyber Essentials: none.
- **Merged change.** `CTL-RA-001` labels information by classification and, for CUI, by CUI category with the distribution limitation marked on media; `CTL-SC-005` blocks, not only alerts, on data flows outside the approved sources and destinations for CUI (`dlp_block_scope`). The two crosswalks agree on the Controls and differ in the unit (CUI categories against UK classifications); the choice of unit is decision 3.
- **Parameters.** None chosen.
- **Expected coverage after.** Level 2: Full for the two practices. DEF STAN: no verdict changes.
- **Impact on the Annex A crosswalk.** None: A.5.12, A.5.13 and A.8.12 stay.
- **Conflicts.** Decision 3 (how CUI and FCI are classified).

#### MP-26. Extend `CTL-CA-001`: plan of action, governance and assurance

- **Source proposals.** CMMC Level 2 proposal 22; DEF STAN PR-28 (`CTL-PM-002`, `CTL-PM-003`, `CTL-CA-001`, `CTL-CA-003`).
- **Closes.** Level 2: CA.L2-3.12.1, CA.L2-3.12.2. DEF STAN: 1102, 1205, 1206 (Full); 1101, 1103 and 2101 stay Partial. Level 1 and Cyber Essentials: none.
- **Merged change.** `CTL-CA-001` adds: "every nonconformity, assessment finding, policy deviation and vulnerability not corrected within its deadline has an entry in the operational plan of action with its cause, milestones, owner, status and the date of its last review; an entry open longer than {poa_review_interval} is reviewed by {review_recipient}; an entry is closed only when the correction is verified; a deficiency that cannot be corrected is recorded as an enduring exception with its mitigations in the security plan, not as a risk acceptance alone; the independent review concludes on the effectiveness of technology, people and processes; and control_coverage_cycle is at most 12 months for every control that protects CUI Assets" (CMMC Level 2; the last two clauses add DEF STAN's 1205 and CMMC's CA.L2-3.12.1). DEF STAN adds on `CTL-PM-003` a board member accountable for security who receives reports at least every {board_report_interval}, written delegation of decision authority and published risk escalation channels, and on `CTL-CA-003` ongoing monitoring of control effectiveness with reporting to leadership (which is also CMMC Level 2 decision 8's option for CA.L2-3.12.3). The plan of action is not the assessment POA&M and has no 180-day limit (decision 4).
- **Parameters.** poa_review_interval = 90 days (Level 2); board_report_interval = 6 months (DEF STAN). No conflict.
- **Expected coverage after.** As each crosswalk expects.
- **Impact on the Annex A crosswalk.** None.
- **Conflicts.** None in wording. CMMC Level 2 and DEF STAN place the plan of action in different Controls of the same group (`CTL-CA-001` against `CTL-CA-001` and `CTL-CA-003`); this merge keeps one owner, `CTL-CA-001`.

#### MP-27. Extend `CTL-SR-002` and `CTL-SR-001`: cloud commitments, externally managed services and flow-down

- **Source proposals.** Cyber Essentials CE-P11; DEF STAN PR-29 (`CTL-SR-001`). CMMC Level 2 decision 10 asks for fields on both Controls but proposes no change.
- **Status.** Partly satisfied by #538, which extended `CTL-SR-001` to test that every in-scope supplier has a current agreement whose security terms cover {supplier_agreement_terms}: the security requirements and controls the supplier must meet, incident notification, the right to audit or to receive assurance, subcontracting with the same terms passed on, return or deletion, and confidentiality, checked at signature or renewal. That settles "the agreement states the security requirements the supplier must meet" (PR-29) and gives a generic agreement term for CE-SC-10, but no verdict changes: nothing in #538 touches `CTL-SR-002`, accounts a provider uses, provider-operated controls, dependency risk assessment, privacy terms, or the organization's own sub-contract flow-down.
- **Closes.** Cyber Essentials: CE-SC-10 (`CTL-SR-002`) and CE-SC-11 (`CTL-SR-001`); on a SaaS System the provider commitment also evidences MP-8's firewall Requirement. DEF STAN: 1400, 1401 (Full). Level 1 and Level 2: none.
- **Merged change (what is left after #538).** `CTL-SR-002` adds: "for each responsibility the recorded split gives the provider, the agreement, or a document the agreement references (such as a security or privacy statement), commits the provider to implementing it, and the customer remains responsible for the rest, as the provider type determines." `CTL-SR-001` adds: "for a provider that administers in-scope systems on the organization's behalf, or uses accounts the organization owns, the assurance record shows that the controls the provider operates meet the tests of the Enterprise Controls it supports, and those accounts are listed for CTL-AC-002 and CTL-AC-003; the security risk of each dependency is assessed before use and when it changes; the agreement also states the privacy requirements the supplier must meet, and the organization flows down, in its own sub-contracts, the requirements that apply to the data the supplier handles; and the trust relationship is documented and reviewed with the assurance record." The part of the original wording that required the agreement to state the security requirements the supplier must meet is satisfied by #538 and dropped.
- **Parameters.** None.
- **Expected coverage after.** As each crosswalk expects.
- **Impact on the Annex A crosswalk.** None: A.5.19 to A.5.23 stay.
- **Conflicts.** CMMC Level 2 decision 10 (a FedRAMP or equivalent field, and a "CMMC status required and held" field) is a further extension of the same two Controls: decision 4.

### 3.3 Proposals that appear in one crosswalk only

Every proposal of the two CMMC crosswalks is merged above. The table lists the Cyber Essentials and DEF STAN proposals, or the parts of them, that no other crosswalk touches. The change is summarised in one line; the crosswalk's section 6 has the wording. Parts of DEF STAN proposals already merged above are not repeated.

| Control | Crosswalk | Proposal | Change in one line |
| --- | --- | --- | --- |
| `CTL-AC-007` (local) | Cyber Essentials | CE-P6 | Device unlock: a credential of at least 6 characters, and at most 10 guesses in 5 minutes or lockout after 10 failures (values the source requires; CE-CFG-06 to CE-CFG-09); owner question in decision 18 |
| `CTL-AC-003` (local) | Cyber Essentials | CE-P9 | The account review includes accounts that suppliers, contractors and managed service providers use, and records how each authenticates (CE-UAC-01) |
| Cyber Essentials Supplementary Controls | Cyber Essentials | CE-P13 | Add `CE-SUP-06` (scope and certification) and `CE-SUP-07` (obligations O6 to O8) for the scope rules CE-SC-01 to CE-SC-06, CE-SC-09, CE-SC-14; `CE-SUP-07` needs sourcing first (decisions 5, 22) |
| `CTL-CP-003` | DEF STAN | PR-02 | Business continuity risk assessment covers security during disruption (4201) |
| DEF STAN Supplementary Controls | DEF STAN | PR-04 | Reuse `DEFSTAN-SUP-01` and `DEFSTAN-SUP-02` for Cyber Essentials and Cyber Essentials Plus certification (0001, 0002) |
| `DEFSTAN-SUP-05`, `DEFSTAN-SUP-03` | DEF STAN | PR-06 | Reuse for warning notices before access (2406, 2407); alternative is a new Control, renamed `CTL-AC-010` in decision 27 |
| `CTL-AU-002` | DEF STAN | PR-09 | Monitoring scope, hours, skills and hand-off (3100 to 3109, 3200 to 3203) |
| `CTL-VR-002` | DEF STAN | PR-11 | Penetration and exfiltration testing (2403, 4105) |
| `CTL-SC-001`, `CTL-SC-004`, `CTL-PE-004` | DEF STAN | PR-14 (merged in MP-21 for the shared parameters) | Cryptography and endpoint encryption scope and parameters (2317 to 2319) |
| new email Control | DEF STAN | PR-15 | New `CTL-SC-008` Email security, or extend `CTL-SC-007` to web and email filtering (2315, 2509); renamed in decision 27 |
| `CTL-SC-007` | DEF STAN | PR-18 | Internet access controls, connections from user devices to external systems (2411, 2428, 4106) |
| `CTL-IA-002` | DEF STAN | PR-20 | Accounts and identities of systems and processes (2200, 2208, 2209, 2217, 2218, 2424); decision 28c asks whether this belongs to MP-1 |
| `CTL-SI-003` | DEF STAN | PR-21 | Data destruction at the end of a contract (2323); narrowed by #538, which added return or deletion at the end of the agreement to the supplier agreement terms of `CTL-SR-001` |
| `CTL-AT-001` | DEF STAN | PR-22 | Awareness and training content (2601, 2602, 2603, 2605) |
| `CTL-PM-002` | DEF STAN | PR-23 | Acceptable use content (2604) |
| `CTL-PS-001` | DEF STAN | PR-24 (screening part) | Screening and vetting: UK Baseline Personnel Security Standard and National Security Vetting (2700 to 2702); decision 13 |
| `CTL-CM-002` | DEF STAN | PR-31 | Asset and component inventory (1300, 1301, 2415, 2423, 3204) |
| `CTL-CP-005`, `CTL-CP-004` | DEF STAN | PR-35 | Resilient design: remove the availability cutoff for the redundancy assessment (4202) |
| none | DEF STAN | PR-33 | No change proposed for UK GDPR compliance (2314); decision 8 |

## 4. Combined open product-owner decisions

The four crosswalks end with 10 + 12 + 12 + 9 = 43 open decisions. Many ask the same question, so this section merges them into 23 decisions (1 to 23) and adds 5 that exist only because the crosswalks were merged (24 to 28), 28 in all. Each decision names the crosswalk decisions it merges ("CMMC L1 #3" is decision 3 of the Level 1 crosswalk, "CMMC L2", "CE" and "DEF" likewise). Every one of the 43 appears once; none is dropped. Each recommendation is the crosswalks' own where they agree; where they differ the recommendation is this summary's and says so. Nothing is decided here: the product owner decides, and until then the crosswalks' verdicts stand as they are.

Decisions 1 to 6 are about scope and certification obligations, 7 to 13 about mapping verdicts, 14 to 20 and 24 to 28 about proposed Control changes, and 21 to 23 about the sources and import files.

### 4.1 Scope and certification obligations

#### Decision 1. Framework version label "2.0" of the CMMC import files

- **Merges.** CMMC L1 #1, CMMC L2 #8.
- **Options.** (a) Keep `version: "2.0"` and name the guide edition (2.13, September 2024) in the description. (b) Rename the version to "2.13".
- **Recommendation.** (a), as both crosswalks. "2.0" names the CMMC model and is part of the Framework's key; renaming would create a second Framework and lose mappings. A later guide revision that changes a Requirement becomes a new version.

#### Decision 2. Where the annual self-assessment, affirmation and assessment cycle live

- **Merges.** CMMC L1 #9, CMMC L2 #7.
- **Options.** (a) A yearly Recurring Internal Audit per Compliance Boundary, with a Document Requirement for the submission record and the affirmation. (b) `CTL-CA-001` as the carrier. (c) Only `CTL-PM-004`'s obligations register. For Level 2, also (d) nothing in the app.
- **Recommendation.** (a) for both levels, as both crosswalks: it gives a due date and a stored record, and `CTL-PM-004` lists the obligation. No Control is proposed, because an attestation is not a safeguard. Confirm the affirming official rule against 32 CFR 170.22 and the Level 2 cycle against 32 CFR 170.

#### Decision 3. How FCI and CUI are classified and scoped

- **Merges.** CMMC L1 #2, CMMC L1 #3, CMMC L2 #1.
- **Options.** (a) Add a Sensitivity Level or an Information Type attribute (FCI, CUI) that Controls can scope to. (b) Treat FCI and CUI as the content of a Compliance Boundary and let a Control apply to everything in it. (c) Leave it to wording. For paper FCI, which is in scope but is not a System: represent it as an Information Type with a Sensitivity Level on the System that handles the contract, or add a "paper and physical FCI" record to the Boundary. For `CTL-SC-001`, `encryption_scope = confidential and above` is not a Sensitivity Level name: fix it to a named level, or treat `CTL-SC-001` as not covering FCI.
- **Recommendation.** (b) now, with (a) revisited so that FCI and CUI share one answer (both crosswalks); paper through the Information Type route; fix `encryption_scope` to a named level and state the FCI or CUI level in the Boundary description. The choice drives MP-21 and MP-25 and the FIPS clause of MP-17.

#### Decision 4. Obligations outside the pinned sources: flow-down, cloud, POA&M and contract terms

- **Merges.** CMMC L2 #9, CMMC L2 #10, DEF #8.
- **Options.** For POA&M (CMMC L2 #9): (a) keep the assessment POA&M outside the app and link the security plan and the operational plan of action of MP-26; (b) add a POA&M object. For cloud and flow-down (CMMC L2 #10): (a) add parameters to `CTL-SR-002` (FedRAMP authorization or equivalent for CUI) and a "CMMC status required and held" field to `CTL-SR-001` (MP-27); (b) new Controls; (c) leave to contracts. Narrowed by #538: `CTL-SR-001` now tests that each supplier agreement has security terms and a subcontracting term with the same terms passed on; the FedRAMP parameter, the CMMC status field and the organization's own sub-contract flow-down are still open. For DEF STAN contract terms (DEF #8): add DEFCON 658 and the Security Aspects Letter model text as sources for a later pass, or record them as obligations with evidence only.
- **Recommendation.** CMMC L2 #9 (a) and #10 (a); for DEF STAN, obtain DEFCON 658 and check `CTL-IR-002`'s deadlines before adopting the reporting clauses of MP-6 and the flow-down of MP-27 (the 72-hour value in MP-6 comes from DFARS 252.204-7012, which is also not pinned). Verify the 32 CFR 170.21 rules and the minimum score before the first assessment.

#### Decision 5. Cyber Essentials scope rules as Requirements

- **Merges.** CE #10.
- **Options.** (a) Keep the seven scope rules mapped to the Supplementary Control `CE-SUP-06`. (b) Move them into a Framework scope statement and keep only safeguards as Requirements.
- **Recommendation.** (a), because Requirements are the unit of the Statement of Applicability. After the proposals these seven are the only Cyber Essentials Requirements not Full by an Enterprise Control.

#### Decision 6. Objective-level evidence and Not Applicable at Level 1

- **Merges.** CMMC L1 #4.
- **Options.** (a) Put the assessment objective letters in each Requirement's text or mapping rationale; use the app's per-System Not Applicable status for SC.L1-b.1.xi (no public components). (b) Leave as is.
- **Recommendation.** (a). The same applies to Level 2's 320 objectives, which its crosswalk records in section 3 only.

### 4.2 Mapping verdicts

#### Decision 7. Requirements covered whole by two Controls that are each Partial

- **Merges.** CMMC L2 #2, CMMC L2 #3, DEF #2.
- **Options.** (a) Keep the guide's rule (Partials never add up) and accept Partial-only. (b) Extend one Control to carry both halves where one team owns both. (c) Allow a Requirement to map to a pair of Controls as one Full ("Full by combination"). For SC.L2-3.13.2 (`CTL-SA-001` for acquisitions and `CTL-SA-002` for development), also (d) a new Control with one owner.
- **Recommendation.** (a) as the rule; (b) for CM.L2-3.4.1 and PE.L2-3.10.2 (same owner) and for DEF STAN 2305 as MP-17 does; keep (a) for SI.L2-3.14.6, whose halves have different owners; (d) for SC.L2-3.13.2 if (c) is rejected. Affects MP-13, MP-14 and MP-18.

#### Decision 8. Requirements to accept as gaps or pending

- **Merges.** CMMC L2 #4, CMMC L2 #5, DEF #6.
- **Options.** CA.L2-3.12.3 (ongoing monitoring of control effectiveness): (a) extend `CTL-CA-003` (as DEF STAN PR-28 does, MP-26), (b) a new Control, (c) the Recurring Internal Audit is the evidence. SC.L2-3.13.4 (shared resources): (a) leave the Gap and describe the inheritance in the security plan, (b) a platform isolation Control, (c) map to `CTL-SR-002`. DEF STAN 2601 (security culture), 2416 (shared system resources) and 2314 (UK GDPR as a whole): accept as Partial or Gap with a stated reason, or adopt the proposed wording (PR-22, PR-19, PR-33).
- **Recommendation.** CA.L2-3.12.3 (a), after confirming that a periodic audit counts as ongoing at the frequency "periodically" allows (at most one year); SC.L2-3.13.4 (a), with (b) if a C3PAO asks for more; DEF STAN: accept 2601 and 2416, adopt PR-33 only if the data protection owner wants it.

#### Decision 9. Supplementary Controls against Enterprise Controls (public information, notices, cryptography, certification)

- **Merges.** CMMC L1 #6, CMMC L2 #6, DEF #3.
- **Options.** (a) Keep one Supplementary Control per Framework (`CMMC-SUP-01`, `CMMC-L2-SUP-01` to `-06`, `DEFSTAN-SUP-01` to `-05`). (b) Promote the shared ones to Enterprise Controls mapped by every Framework that needs them. (c) Let a Supplementary Control belong to two Frameworks (a change to the import rule). (d) Extend `CTL-SC-005` (rejected by both CMMC crosswalks: its owner and test are technical).
- **Recommendation.** For public information (MP-10), which three Frameworks need and none can share today: (b) with the IDs of decision 27. For `CMMC-L2-SUP-03` (FIPS-validated cryptography), (b) as CMMC L2 #6 says. For the CUI-specific notices and the UK certification and warning-notice Controls, (a), as CMMC L2 #6 and DEF #3 say, since no other Framework needs them. The CMMC Level 1 recommendation ((a), revisit later) is the one that no longer holds once a third Framework needs the same Control.

#### Decision 10. Physical access devices that are Operational Technology

- **Merges.** CMMC L1 #8, CMMC L2 #11.
- **Options.** (a) Require the device inventory of MP-14 for all physical access devices, readers and locks included. (b) Limit it to keys and badges, treating OT as Specialized Assets described in the security plan.
- **Recommendation.** (a), the stricter reading, as both crosswalks.

#### Decision 11. Annex A mapping of the new Controls

- **Merges.** CE #6, CE #7.
- **Options.** (a) Map a new Control to an Annex A item beside the existing one, since Control Mappings are many-to-many (for example the firewall Control of MP-8 to A.8.20 beside `CTL-SC-003`, and MP-2 to A.5.17). (b) Leave it without an Annex A mapping, as `CTL-PM-001`. (c) Take the extension alternative and add no Control.
- **Recommendation.** (a) for MP-2 (it closes the A.5.17 gap, which maps only to workload secrets today) and MP-8 (the only route that makes CE-FW-01 Full), as CE #6 and #7 say. This departs from the A.5-A.8 convention of one Control per item; the convention was set for the first mapping of the Annex, not as a rule against several Controls testing one item.

#### Decision 12. Illustrative parameter values

- **Merges.** CMMC L1 #5, CMMC L2 #12, CE #12.
- **Options.** (a) Accept the illustrative values of section 3 as defaults, marked illustrative as in Document F. (b) The product owner sets them. Values with no number in any crosswalk (`physical_access_review_period`, `public_content_review_period`, `ir_exercise_interval`, `authority_reporting_severity`, `sanitisation_standard`, the leaver and mover values of MP-23) need a value either way.
- **Recommendation.** (a) for values that a source requires or that follow from it (14 days, 12 characters, the Cyber Essentials unlock values); (b) for the rest, which CMMC L2 #12 asks for. Note that NIST SP 800-63B departs from composition rules while the CMMC practice asks for complexity (decision 24).

#### Decision 13. UK-specific values and terms

- **Merges.** DEF #5.
- **Options.** (a) Set the 10-attempt, 15-minute lockout, the Baseline Personnel Security Standard, National Security Vetting and OFFICIAL as global reference values. (b) Scope them to the Framework, and keep the global reference values.
- **Recommendation.** (b), as DEF STAN. The merged lockout of MP-3 (5 attempts, 30 minutes) already satisfies the UK values.

### 4.3 Proposed Control changes

#### Decision 14. Where the Document F feedback goes

- **Merges.** CMMC L1 #10, CE #9, DEF #9.
- **Options.** (a) Apply each Document F extension locally and add it to the Document F feedback list at once. (b) Hold them until this summary merges overlapping proposals, then send one change per Control; mark them suggested, not agreed. (c) Apply locally only.
- **Recommendation.** (b), now possible: MP-11, MP-12, MP-13, MP-16, MP-18, MP-19, MP-20 and MP-23 are the Document F extensions, one wording each. CE #9 adds that the PIM cells of MP-16 change.

#### Decision 15. Where user authentication hygiene lives

- **Merges.** DEF #4.
- **Options.** (a) Extend `CTL-IA-001` (the three sources' common owner and evidence). (b) A new Control, `CTL-IA-004` in MP-2. (c) A new `CTL-IA-003` (DEF STAN's alternative).
- **Recommendation.** (b), this summary's merge of CMMC L2 (which rejects extending `CTL-IA-001`: two tests in one) with Cyber Essentials and DEF STAN (which extend it). `CTL-IA-001` keeps the factor test and takes only the cell corrections. DEF STAN's recommendation, (a), is also workable if the product owner prefers one Control fewer.

#### Decision 16. ISO 27001 clause Controls against a new risk assessment Control

- **Merges.** DEF #1.
- **Options.** (A) Keep the 14 ISO 27001 clause Controls (`ISMS-…`) beside the 68 and map risk assessment, assurance and management review to them; no new Control. (B) Add `CTL-RA-002` (MP-7) and absorb the rest in existing Controls.
- **Recommendation.** Not agreed between the crosswalks: DEF STAN recommends (A) because the clause requirements are management-system rules the baseline did not mean to replace; CMMC Level 2 proposes (B). This summary recommends (A) for DEF STAN's 1200 to 1202 and (B) only if the product owner wants CMMC RA.L2-3.11.1 Full against an Enterprise Control. Confirm in the README either way.

#### Decision 17. Paper and media disposal

- **Merges.** CMMC L1 #7.
- **Options.** (a) Extend `CTL-MP-001` with a cross-reference clause to `CTL-SI-003` (MP-15). (b) Leave both Partial. (c) Map MP.L1-b.1.vii Full to `CTL-SI-003` and extend it to digital media. (d) A third Control.
- **Recommendation.** (a), as CMMC L1, because a Level 1 self-assessment cannot be MET with the paper objective open. It adds a second Control testing the same paper route.

#### Decision 18. Owner of device unlocking

- **Merges.** CE #8.
- **Options.** (a) Extend `CTL-AC-007` and keep its owner (head of facilities). (b) Extend it and name end-user computing as test owner. (c) Put the settings in the baseline of `CTL-CM-001`.
- **Recommendation.** (a) now, raising the owner question in the next review round; (c) would leave CE-CFG-06 Partial.

#### Decision 19. Tightening the shared patch deadline

- **Merges.** CE #5.
- **Options.** (a) Set `remediation_sla` for high at 14 days for every Framework (MP-11). (b) Keep 30 days and keep `CE-SUP-01` as the Cyber Essentials threshold.
- **Recommendation.** (a): the source calls any longer period a serious risk, and one stricter value is simpler to operate. All four Frameworks then rely on the same threshold.

#### Decision 20. Retiring the Cyber Essentials Supplementary Controls

- **Merges.** CE #4.
- **Options.** (a) Keep all five (`CE-SUP-01` to `-05`). (b) Retire `CE-SUP-01` to `-04` once MP-11, MP-2 and CE-P6 are imported and keep `CE-SUP-05`. (c) Retire all five.
- **Recommendation.** (c), with `CE-SUP-05` last, because the thresholds then live in one place and a Requirement has one Full Control. `CE-SUP-05` stays until the cells of MP-12 and MP-19 carry the signature and platform checks.

### 4.4 Sources, import files and licensing

#### Decision 21. Licensing of the Cyber Essentials and DEF STAN import files

- **Merges.** CE #1, DEF #7.
- **Options.** (a) Confirm a licence in writing (NCSC, DStan) and keep `QUOTABLE`. (b) Switch the Framework to `PARAPHRASE_ONLY` and reword the text.
- **Recommendation.** (b) for both until a licence is confirmed. The Cyber Essentials PDF says only that all material is Crown copyright (p. 1) and grants no licence. The DEF STAN files set `QUOTABLE`, but the standard says "Copying Only as Agreed with DStan" (p. 37, and clause e, p. 3), so the two import-file settings contradict the source; the DEF STAN crosswalk already paraphrases.

#### Decision 22. Sourcing the Cyber Essentials certification obligations

- **Merges.** CE #11.
- **Options.** (a) Authorise sourcing and pinning the NCSC question set and the Cyber Essentials Plus test specification before `CE-SUP-07` is imported. (b) Leave `CE-SUP-07` out.
- **Recommendation.** (a). Obligations O6 to O8 cannot be verified from the pinned document.

#### Decision 23. Cyber Essentials corporate VPN sentence and "should" statements

- **Merges.** CE #2, CE #3.
- **Options.** VPN sentence (p. 5): (a) a new Requirement CE-FW-08, (b) fold it into CE-SC-08, (c) leave it in the definitions. "Should": (a) include the MFA "should" sentence in CE-UAC-05, (b) drop the other "should" Requirements, (c) keep as is.
- **Recommendation.** VPN (b), covered by MP-17; "should" (a), which changes no verdict beyond CE-UAC-05, already Full after MP-2.

### 4.5 Decisions that arise only from merging

These five come from the merge itself (conflicts between crosswalks, or limits of the merge) and are not in any crosswalk.

#### Decision 24. Password composition against no composition rules

- **Merges.** New. Arises from CMMC L2 #12's note on NIST SP 800-63B and the conflict in MP-2.
- **Options.** (a) Require complexity (CMMC Level 2, 3.5.7). (b) Require no composition rules (Cyber Essentials CE-P5, in line with NIST SP 800-63B), length and a blocklist only. (c) Both: length and a blocklist for every Framework, plus complexity only where the Framework's source asks for it.
- **Recommendation.** (c), so that CMMC Level 2 is met where it applies without lowering Cyber Essentials, which asks for no composition rules but allows them. Needs a way to scope a parameter to a Framework, which the app does not have; until then (a), the stricter, is safe for every source.

#### Decision 25. Staging the 27 merged proposals

- **Merges.** New.
- **Options.** (a) Adopt all at once. (b) By number of Frameworks closed: the two that close all four (MP-11, MP-12) first, then those that close three (MP-2, MP-3, MP-10, MP-13 to MP-19), then two (MP-1, MP-4 to MP-7, MP-9, MP-20 to MP-27), then one (MP-8). (c) By Framework in the order the product owner needs to certify.
- **Recommendation.** (b). Nine new Controls (MP-1 to MP-9, with the email Control of section 3.3 a tenth, and MP-10 optional) take the library from 68 to 77 or more.

#### Decision 26. Re-verification after the merged wording is fixed

- **Merges.** New.
- **Options.** (a) Accept each crosswalk's expected coverage as it stands. (b) Re-test every Full verdict that depends on a merged proposal against the final wording before import, as the guide's reconciliation requires.
- **Recommendation.** (b). Two merged proposals (MP-21 and MP-25) are lists of changes, not one agreed sentence, and the others are the union of the crosswalks' clauses; the final wording must be checked clause by clause against every crosswalk's Requirements.

#### Decision 27. IDs of the new Controls

- **Merges.** New.
- **Options.** (a) Use the IDs of this summary. (b) Use the first crosswalk's IDs and renumber the later ones. (c) Let the product owner assign them at import.
- **Recommendation.** (a): `CTL-IA-003` identification of users, processes and devices; `CTL-IA-004` authenticator management; `CTL-AC-008` external systems; `CTL-AC-009` logon and session controls; `CTL-AC-010` warning notice (DEF STAN's alternative, which used `CTL-AC-008`); `CTL-AU-003` audit review; `CTL-IR-004` incident reporting under contract; `CTL-RA-002` risk assessment; `CTL-SC-008` firewall protection of devices; `CTL-SC-009` mobile code and voice over IP; `CTL-SC-010` email security; `CTL-SC-011` public information. The crosswalks used `CTL-SC-008` for four different Controls, `CTL-AC-008` for two and `CTL-IA-003` for two.

#### Decision 28. Placement of clauses that two crosswalks put on different Controls

- **Merges.** New.
- **Options and recommendation, per clause.**
  - **a. Audit logging (MP-5).** DEF STAN puts every element on `CTL-AU-001`; CMMC Level 2 splits into `CTL-AU-001` and a new `CTL-AU-003`. Recommend the split (one Control with two owners is untestable); re-check DEF STAN 2203, 2216 and 3103.
  - **b. Lockout and end of session (MP-3).** DEF STAN puts lockout on `CTL-IA-001` and session end in the baseline of `CTL-CM-001`; CMMC Level 2 puts both on a new `CTL-AC-009`. Recommend the new Control; remove 2303 from the baseline list of MP-18.
  - **c. Accounts of systems and processes (MP-1).** DEF STAN extends `CTL-IA-002` (platform engineering); both CMMC crosswalks add a register under identity and access. Recommend `CTL-IA-003` for the register and `CTL-IA-002` for secrets only; DEF STAN 2200, 2208, 2209, 2217, 2218 and 2424 then map to `CTL-IA-003`.
  - **d. Mobile code and VoIP (MP-9).** DEF STAN puts them on `CTL-CM-004` and `CTL-SC-006`; CMMC Level 2 on a new `CTL-SC-009`. Recommend the new Control, one test for both.
  - **e. Firewall rule lifecycle (MP-8, MP-13).** DEF STAN on `CTL-SC-002`; Cyber Essentials on a new `CTL-SC-008`. Recommend writing it once on `CTL-SC-002` (boundary rules) and having `CTL-SC-008` refer to it for the devices' own rules.
  - **f. Incident reporting (MP-6).** DEF STAN on `CTL-IR-001`; CMMC Level 2 on a new `CTL-IR-004`. Recommend the separate Control, with the DEF STAN deadlines recorded in its register once DEFCON 658 is obtained (decision 4).

### 4.6 Coverage of the crosswalk decisions

| Crosswalk | Decisions | Merged into |
| --- | ---: | --- |
| CMMC Level 1 | 10 | #1 to 1, #2 and #3 to 3, #4 to 6, #5 to 12, #6 to 9, #7 to 17, #8 to 10, #9 to 2, #10 to 14 |
| CMMC Level 2 | 12 | #1 to 3, #2 and #3 to 7, #4 and #5 to 8, #6 to 9, #7 to 2, #8 to 1, #9 and #10 to 4, #11 to 10, #12 to 12 |
| Cyber Essentials | 12 | #1 to 21, #2 and #3 to 23, #4 to 20, #5 to 19, #6 and #7 to 11, #8 to 18, #9 to 14, #10 to 5, #11 to 22, #12 to 12 |
| DEF STAN | 9 | #1 to 16, #2 to 7, #3 to 9, #4 to 15, #5 to 13, #6 to 8, #7 to 21, #8 to 4, #9 to 14 |
| Total | 43 | 23 merged decisions, plus 5 new (24 to 28) = 28 |


## 5. Source and import-file findings

One line per finding the crosswalks made in `prisma/seed-data/frameworks/` import files or in the pinned source. "Open" means a decision in section 4 is attached; "cosmetic" means no change is needed. The import files stay unchanged until the proposals are reviewed.

| Crosswalk | Finding | Effect | Decision | Where |
| --- | --- | --- | --- | --- |
| CMMC Level 1 | Version label "2.0" names the CMMC model; the guides are version 2.13 and never use "2.0" | Keep the label, name the guide edition in the description | 1 | [section 2.4](cmmc-level-1.md#24-what-the-20-label-means) |
| CMMC Level 1 | SC.L1-b.1.xi text adds "Not applicable if the organization has no publicly accessible systems", which is not in FAR; the guide gives it as an example | Minor: a rule stated where the guide gives an example | 6 | [section 2.3](cmmc-level-1.md#23-import-file-reconciliation) |
| CMMC Level 1 | No assessment objectives in the import file, but the guide scores each objective; one NOT MET fails the Requirement | A Full verdict cannot be judged from the text alone | 6 | [section 2.3](cmmc-level-1.md#23-import-file-reconciliation) |
| CMMC Level 1 | All 34 mappings are to Annex A base Controls or `CMMC-SUP-01`; none to an Enterprise Control; the file marks 8 Requirements Full, and under strict review at least IA.L1-b.1.v and IA.L1-b.1.vi drop to Partial | Every mapping redone against the 68 Controls in the crosswalk | none | [section 2.3](cmmc-level-1.md#23-import-file-reconciliation) |
| CMMC Level 1 | Scope sentence omits that paper FCI is in scope and Specialized Assets are not assessed | Two scope rules that change verdicts | 3 | [section 2.3](cmmc-level-1.md#23-import-file-reconciliation) |
| CMMC Level 2 | 110 IDs, 14 sections and the Requirement wording match the guide; typos in the guide's titles are not copied; one apparent wording difference is a PDF extraction artifact | Cosmetic | none | [section 2.3](cmmc-level-2.md#23-import-file-reconciliation) |
| CMMC Level 2 | Mappings are to Annex A items and the six Supplementary Controls, never to Enterprise Controls (43 Requirements have a FULL mapping, 67 none) | Not comparable with the crosswalk's own table | none | [section 2.3](cmmc-level-2.md#23-import-file-reconciliation) |
| CMMC Level 2 | `CMMC-L2-SUP-01` repeats `CMMC-SUP-01` word for word, and a Supplementary Control belongs to one Framework | Duplicate Controls for one System in two scopes | 9 | [section 2.5](cmmc-level-2.md#25-supplementary-controls-disposition) |
| CMMC Level 2 | Version label "2.0" and the name "Advanced" are not used by the guide | Keep the label | 1 | [section 2.4](cmmc-level-2.md#24-what-the-20-label-means) |
| Cyber Essentials | `licensing` is `QUOTABLE` and the description says the material "is quoted"; the PDF grants no licence | Unverified; use `PARAPHRASE_ONLY` until confirmed | 21 | [section 2.2, D10](cyber-essentials-3.3.md#22-differences-between-the-import-file-and-the-pdf) |
| Cyber Essentials | The corporate VPN sentence (p. 5) is phrased as a requirement and has no code | Covered in substance by CE-SC-08 | 23 | [section 2.2, D4](cyber-essentials-3.3.md#22-differences-between-the-import-file-and-the-pdf) |
| Cyber Essentials | The "should always use MFA for administrative and internet-accessible accounts" sentence is not imported while four other "should" statements are | Inconsistent treatment of "should" | 23 | [section 2.2, D7](cyber-essentials-3.3.md#22-differences-between-the-import-file-and-the-pdf) |
| Cyber Essentials | `CE-SUP-05` does not say the anti-malware option applies only to Windows and macOS | A Linux server or mobile device cannot meet it with anti-malware alone | 20 | [section 2.2, D9](cyber-essentials-3.3.md#22-differences-between-the-import-file-and-the-pdf) |
| Cyber Essentials | Per-theme "Applies to" lists, Table 1 values and scope definitions (cloud service, sub-set, devices, software) are not carried into the import; CE-UAC-09 and CE-CFG-09 carry curatorial cross-references the source lacks | No loss of Requirements; scope definitions must be applied by the reader | 5 | [section 2.2, D2 to D8](cyber-essentials-3.3.md#22-differences-between-the-import-file-and-the-pdf) |
| DEF STAN | `licensing` is `QUOTABLE` but the standard says "Copying Only as Agreed with DStan" (p. 37, and clause e, p. 3) | Contradiction between the import setting and the source | 21 | [section 2, D6](def-stan-05-138-issue-4.md#2-source-inventory-and-reconciliation-against-the-import-files) |
| DEF STAN | Mappings go to Annex A, to 14 ISO 27001 clause Controls (`ISMS-…`, not among the 68) and to five Supplementary Controls; the import files give 82 Requirements a Full mapping and 66 Partial only | The Enterprise Controls give fewer Full results; clause Controls affected by decision 16 | 16 | [section 2, D5](def-stan-05-138-issue-4.md#2-source-inventory-and-reconciliation-against-the-import-files) |
| DEF STAN | Source quirks copied: 2210's text is garbled, 2412 says "should" where the rest say "shall", 2604 items vii and viii repeat a topic, 2314 says "UK GDPR" in the title and "General Data Protection Regulation" in the text | Cosmetic | none | [section 2, D3, D4](def-stan-05-138-issue-4.md#2-source-inventory-and-reconciliation-against-the-import-files) |
| DEF STAN | Section labels ("Certification" for 0001 and 0002) and section counts differ from the standard's headings | Cosmetic | none | [section 2, D1, D2](def-stan-05-138-issue-4.md#2-source-inventory-and-reconciliation-against-the-import-files) |
| DEF STAN | The standard's scope is the Supplier's whole environment; the import files are per level and per System | A Boundary question, not a Control one | 4 | [section 2, D7](def-stan-05-138-issue-4.md#2-source-inventory-and-reconciliation-against-the-import-files) |
| DEF STAN | Issue 4 drops Issue 3's incident reporting clause (now DEFCON 658) and the MOD identifiable information annex | Reporting to the MOD sits in the contract, outside the pinned source | 4 | [section 2, D8](def-stan-05-138-issue-4.md#2-source-inventory-and-reconciliation-against-the-import-files) |
| All four | Summary of the counts: every ID, level membership and Requirement total matched the import files; the only count differences are the reading differences in section 2.3 | None | none | [section 2.3 above](#23-discrepancies) |

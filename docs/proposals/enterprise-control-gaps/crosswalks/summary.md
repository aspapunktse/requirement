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
- **Closes.** Level 1: AC.L1-b.1.iii [a]-[f]. Level 2: AC.L2-3.1.20 [a]-[f]; AC.L2-3.1.21 [a]-[c]. Cyber Essentials and DEF STAN: none (DEF STAN 2428, connections from user devices to external systems, is MP-24's neighbour on CTL-SC-007 and can reference this register).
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


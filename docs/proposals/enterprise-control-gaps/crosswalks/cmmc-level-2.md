# Crosswalk: Enterprise Controls to CMMC Level 2

Part of #525, issue #530. Follows the [Framework mapping guide](../framework-mapping-guide.md). Documentation only: nothing here changes the Control Library, the A.5-A.8 proposals or the Framework import file. Level 2 is reviewed on its own, as the 110 practices of NIST SP 800-171 Rev. 2 that CMMC assesses, at the level of the assessment objectives. The Level 1 sibling ([cmmc-level-1.md](cmmc-level-1.md), #529) reviews the 15 FAR 52.204-21 practices; where a Level 2 gap is the same gap, this document reuses that proposal rather than making a second one.

## 1. Header

- **Baseline commit:** `a25423c` (the Enterprise Control baseline: 68 Controls, 26 from Document F and 42 new). Updated for the CTL-SR-001 supplier agreement clause (#538, #543); other mappings are still against baseline a25423c.
- **Framework, edition and level:** CMMC (Cybersecurity Maturity Model Certification), Level 2 (Advanced in the model's earlier wording; the guide does not use that word, see section 2.4), as set out in 32 CFR 170 and assessed with the DoD CIO Level 2 Assessment Guide. The practices are the 110 requirements of NIST SP 800-171 Rev. 2, in 14 families. Assessed by a self-assessment or, where the contract requires it, by a C3PAO certification assessment; the requirements are the same (Scoping Guide, PDF p. 3).
- **Official sources** (checked against the files the product owner supplied; file names only, no local paths). "PDF p." is the page marker of the PDF; the printed page number follows in brackets. In the Assessment Guide the printed page is the PDF page minus 8, in the Scoping Guide minus 2.

| Document | Title and number | Version and date on the cover | Pages | SHA-256 |
| --- | --- | --- | --- | --- |
| `AssessmentGuideL2v2.pdf` | CMMC Assessment Guide, Level 2 (DoD-CIO-00003, ZRIN 0790-ZA19, 24-T-0461) | Version 2.13, September 2024 | 276 | `0dcaba1626a0d23893981d74dd3f0f2338fff54cece67d81bc811ce76392d867` |
| `ScopingGuideL2v2.pdf` | CMMC Scoping Guide, Level 2 (DoD-CIO-00006, ZRIN 0790-ZA22, 24-T-2770) | Version 2.13, September 2024 | 16 | `377b758393908d6c20a9813fa213c5d3ec36e00018a798d09e59f00eb8627981` |

  - Both covers say "Version 2.13 | September 2024". The cover date is the document date. The PDF metadata creation dates were not checked for these two files; the Level 1 crosswalk found October 2024 for its pair.
  - Both carry "DISTRIBUTION STATEMENT A. Approved for public release" and the notice that they do not have the force of law. DoD guides are US government works, so short phrases are quoted; the tables are in the author's own words.
  - The guides rely on 32 CFR 170 (sections 170.15 to 170.21), on NIST SP 800-171 Rev. 2 and 800-171A, and on DFARS 252.204-7012. None of those is pinned here. Anything that rests on them and not on the two guides is marked "outside the pinned sources".
- **Existing import file:** `prisma/seed-data/frameworks/cmmc-level-2-2.0.json` (Framework "CMMC Level 2", version "2.0", licensing QUOTABLE, `strictComplianceRequired: true`, no superseded Framework).
- **Citation form:** "AG p. 22-24 (14-16)" is Assessment Guide PDF pages 22 to 24, printed pages 14 to 16; "SG p. 12 (10)" is Scoping Guide PDF page 12, printed page 10. Assessment objectives are cited by their letter, for example AC.L2-3.1.1 [d]. Control IDs are written in full; "S1" to "S6" are not used in the tables.

### How Level 2 is assessed (rules that decide verdicts)

These rules come from the guides and are applied in every verdict below.

1. **Objective level.** A finding is MET, NOT MET or NOT APPLICABLE per practice, against all assessment objectives of NIST SP 800-171A. One objective NOT MET fails the practice; an objective that does not apply counts as MET (AG p. 18 (10)). "Full" below therefore means one Control covers every applicable objective, parameters included. Several Partial mappings never add up to Full, so a practice split across two Controls is Partial only, even when no objective is left open.
2. **Evidence in final form.** Drafts, working papers and unofficial or unapproved policies do not count (AG p. 17-18 (9-10)).
3. **Periodically** means a regular interval set by the organization that does not exceed one year (AG p. 14 (6)). A Control whose interval is longer, or which has none, does not give Full for a "periodically" practice.
4. **Enduring Exceptions** (GFE, OT, IoT, test equipment, systems that must replicate fielded configurations) are described with their mitigations in the system security plan and assessed MET; no operational plan of action is needed (AG p. 13 (5) and p. 18 (10)). **Temporary deficiencies** are assessed MET only when an operational plan of action holds deficiency reviews and milestones and shows progress (AG p. 14 (6), p. 18 (10)); the guide gives no standard duration. A bare risk acceptance is neither, so a Control that lets a deficiency stand on a risk acceptance does not give Full.
5. **Operational plan of action and POA&M are different documents.** The operational plan of action is the artifact of CA.L2-3.12.2. The POA&M belongs to the assessment: it lists NOT MET requirements, gives a Conditional status and must be closed out, by a C3PAO closeout assessment within 180 days for Final Level 2 (C3PAO) (AG p. 13 (5), p. 14 (6)). Which practices may sit on a POA&M is in 32 CFR 170.21 and is outside the pinned sources (section 5.3).
6. **Scope.** Assets in the Level 2 scope are CUI Assets (assessed against all requirements), Security Protection Assets (assessed against the requirements relevant to their function, for example a SIEM, a hosted VPN or a SOC), Contractor Risk Managed Assets (SSP review and a limited check) and Specialized Assets (GFE, IoT and IIoT, OT, Restricted Information Systems, Test Equipment: SSP review only, and they may be Enduring Exceptions). Out-of-Scope Assets need physical or logical separation, and a VDI client is out of scope (SG p. 5-10 (3-8)). OT explicitly includes physical access control mechanisms, so the locks and readers of PE.L2-3.10.5 are a Specialized Asset category when documented as such.
7. **Enclaves and inheritance.** The requirements may be met by people, processes or technologies that apply to the whole enterprise; the assets in scope may use a centrally deployed tool, but all requirements must be MET for the scope (SG p. 13 (11)). FCI and CUI in the same scope: Level 2 satisfies the Level 1 requirements for that scope (SG p. 13 (11)). A significant architectural or boundary change needs a new assessment; operational changes inside the boundary that follow the SSP are covered by annual affirmations (SG p. 11 (9)).
8. **External Service Providers (ESP).** A cloud service provider that stores, processes or transmits CUI must meet the FedRAMP requirements of DFARS 252.204-7012; one that does not, need not. A non-cloud ESP that handles CUI needs assessment. The ESP's service description and a customer responsibility matrix (CRM) must be documented or referred to in the OSA's SSP, and the OSA's own on-premises infrastructure that connects to the cloud is assessed too. SIEM logs and cold storage kept by an ESP are in scope. HR and accounting SaaS is typically not an ESP (SG p. 11-13 (9-11)). Verdicts below apply this where a Control's scope would otherwise end at the organization's own systems.
9. **Enterprise Control scope.** An Enterprise Control's "in-scope" means the Systems in the Compliance Boundary the Control applies to. A Control is assumed to apply to CUI Assets only through a Compliance Boundary that contains them. CUI is not a Sensitivity Level; the Level 1 crosswalk raised the same point for FCI (decision 3 there), and it is decision 1 here.

## 2. Source inventory and reconciliation against the import file

### 2.1 Enterprise Control inventory

The baseline has 68 Controls: 26 from Document F and 42 local proposals. `public/design/enterprise-library/enterprise-data.js` holds all 68 `CTL-…` entries with statement and parameters. A grep of the IDs in the proposal files finds 67 distinct IDs; the 68th, `CTL-PM-001` (AI system inventory), exists only in `enterprise-data.js` and is the Control that makes the inventory 68. All 68 are covered in section 4. The six Supplementary Controls of the import file (`CMMC-L2-SUP-01` to `-06`) are not part of the 68; they are listed separately in section 2.5 and in the second table of section 4.

### 2.2 Requirement inventory

The Assessment Guide has 110 practices and 320 assessment objectives (the letters [a] onward in each practice; every practice's letters are consecutive, and the total is the sum of the per-practice counts in the section 3 table).

| Family | Practices | Objectives |
| --- | --- | --- |
| Access Control (AC) | 22 | 70 |
| Awareness and Training (AT) | 3 | 9 |
| Audit and Accountability (AU) | 9 | 29 |
| Configuration Management (CM) | 9 | 44 |
| Identification and Authentication (IA) | 11 | 25 |
| Incident Response (IR) | 3 | 14 |
| Maintenance (MA) | 6 | 10 |
| Media Protection (MP) | 9 | 15 |
| Personnel Security (PS) | 2 | 4 |
| Physical Protection (PE) | 6 | 16 |
| Risk Assessment (RA) | 3 | 9 |
| Security Assessment (CA) | 4 | 14 |
| System and Communications Protection (SC) | 16 | 41 |
| System and Information Integrity (SI) | 7 | 20 |
| **Total** | **110** | **320** |

Seventeen practices cite FAR 52.204-21 in their key references (AC.L2-3.1.1, 3.1.2, 3.1.20, 3.1.22; IA.L2-3.5.1, 3.5.2; MP.L2-3.8.3; PE.L2-3.10.1, 3.10.3, 3.10.4, 3.10.5; SC.L2-3.13.1, 3.13.5; SI.L2-3.14.1, 3.14.2, 3.14.4, 3.14.5). They are the 15 Level 1 practices, with the FAR item b.1.ix counted three times. Sixteen of them carry the "[CUI Data]" tag in their heading; AC.L2-3.1.2 has the FAR reference without the tag. Their Level 2 objectives are the 800-171A objectives; the Level 1 crosswalk reviews the same practices at the Level 1 objective split, so objective letters do not carry over between the two documents.

### 2.3 Import file reconciliation

`cmmc-level-2-2.0.json` was compared with the guide, field by field.

- **Count and IDs.** 110 Requirements; every ID matches the guide's, none missing, none extra, in the same order.
- **Sections.** The 14 sections match the 14 families.
- **Titles.** All match, except for the guide's own typos and capitals: "Removeable Media" (MP.L2-3.8.7), "RIsk Assessments" (RA.L2-3.11.1) and "operational Plan of Action" (CA.L2-3.12.2). The import file's spelling is the correct one; no change is needed.
- **Wording.** Each Requirement's text is the 800-171 statement, followed by "(NIST SP 800-171 Rev. 2 x.y.z.)". The statements match the guide. One apparent difference (AT.L2-3.2.1, "system s administrators") is an extraction artifact of the PDF.
- **Objectives.** The import file stores no assessment objectives. This crosswalk records them in section 3; a Requirement in the app is judged on its statement, not on the 320 objectives.
- **Scope.** The import file's mappings are to Annex A base Controls and to the six Supplementary Controls, never to Enterprise Controls: 43 Requirements have at least one FULL mapping and 67 have none; across all 110 there are 43 FULL and 195 PARTIAL mappings. Those verdicts are against the Annex A items, so they are not comparable with the table in section 3.
- **Supplementary Controls.** Each of the six is mapped FULL to exactly one practice; see 2.5.

### 2.4 What the "2.0" label means

"2.0" is the version of the CMMC model (CMMC 2.0, 32 CFR 170), not of a document. The guides the file's codes follow are Version 2.13 (September 2024). The Framework's description calls Level 2 "Advanced"; the Level 2 guides do not use that word (the only hits for "advanced" are the Advanced Encryption Standard), so the label is outside the pinned sources. Recommendation: keep the name "CMMC Level 2" and version "2.0" for the app (it is the model's name), and record in the description that the practice texts follow Assessment Guide Version 2.13, September 2024; see decision 8.

### 2.5 Supplementary Controls: disposition

The six Supplementary Controls cover practices the Annex A base Controls do not. This table says, for each, whether an Enterprise Control replaces it, it should be kept, or a proposal supersedes it.

| Supplementary Control | Practice | Disposition | Reason |
| --- | --- | --- | --- |
| CMMC-L2-SUP-01 Control of CUI on publicly accessible systems | AC.L2-3.1.22 | Keep (proposal 5) | Same text as `CMMC-SUP-01` of Level 1. No Enterprise Control covers who may post, review before and after posting and removal; CTL-SC-005 is technical. Open question: one shared Supplementary Control or two copies (decision 6). |
| CMMC-L2-SUP-02 System use notification for CUI | AC.L2-3.1.9 | Keep | The notices must be taken from the CUI rules and tied to the CUI category; no Enterprise Control carries that. Proposal 9 (CTL-AC-009) does not replace it. |
| CMMC-L2-SUP-03 FIPS-validated cryptography for CUI | SC.L2-3.13.11 | Keep | The list of validated modules and certificates is CUI-specific. Proposal 12 extends CTL-SC-001 so the other cryptography practices (3.13.8, 3.13.16, 3.8.9) have a Control, and references this one for the validation. |
| CMMC-L2-SUP-04 Collaborative computing devices | SC.L2-3.13.12 | Keep | No Enterprise Control. |
| CMMC-L2-SUP-05 Insider threat awareness training | AT.L2-3.2.3 | Keep | CTL-AT-001 is general awareness. Organization scope, a single cell. |
| CMMC-L2-SUP-06 System security plan for systems handling CUI | CA.L2-3.12.4 | Keep | An Enterprise Control for the plan was considered and rejected: the plan is the document the assessor reads first, and only CUI Frameworks require it. Condition: its content matches the minimum content of the guide (AG p. 217 (209)), which section 6 does not change. |

No proposal in section 6 supersedes a Supplementary Control. If the product owner prefers one Control Library with no Framework-origin Controls, each of the six could be promoted to an Enterprise Control with the same wording (alternative in proposal 5).

## 3. Requirement to Enterprise Control

One row per practice, 110 in all, with its 320 assessment objectives (the count in the last bracket of the coverage cell; they sum to 320 over the 110 rows). Verdicts:

- **Full.** One Control covers every applicable objective and its parameters. Conditions that the Control's owner must meet to keep the verdict are in the rationale.
- **Partial only.** At least one Control covers part of the practice. The coverage cell lists, per Control, the objectives it covers, then "open": the objectives no Control covers. "Open: none by objective" means every objective is covered but by more than one Control, or by a Control whose scope is narrower than the practice (the rationale says which); several Partials never add up to Full. "None fully" means the Control is related but covers no objective as written.
- **Gap (no Control).** No Control covers any objective; related Controls are named in the rationale.
- **Pending.** The verdict depends on a product-owner ruling.

Locators give the Assessment Guide page of the practice, PDF page first, printed page in brackets. Parameters quoted are the baseline's. The last column says which proposal in section 6 closes the gap, and what the practice would be after it. "S" Controls are the Supplementary Controls of the import file, written in full.

| Requirement and locator | Control and objectives covered | Verdict | Rationale | Proposed change |
| --- | --- | --- | --- | --- |
| AC.L2-3.1.1 Authorized Access Control [CUI Data]; AG p. 22-24 (14-16) | CTL-AC-005: a, d; CTL-CM-002: c; open: b, e, f (6 objectives) | Partial only | Roles and the role model identify and limit authorized users (a, d); the asset inventory identifies devices (c). No Control identifies processes acting for users or limits access to authorized processes and devices. Managed-device checks of CTL-AC-006 apply to remote access only. | Proposal 1 (new CTL-IA-003) gives Full |
| AC.L2-3.1.2 Transaction & Function Control; AG p. 25-26 (17-18) | CTL-AC-005: a, b (all 2) | Full | Full by CTL-AC-005, with conditions: the role model's permissions must name transactions and functions (not only systems), and Security Protection Assets are assessed only where the practice applies to their function. | None |
| AC.L2-3.1.3 Control CUI Flow; AG p. 27-29 (19-21) | CTL-SC-005: a, b, c, d; open: e (5 objectives) | Partial only | CTL-SC-005 sets approved channels and recipients per classification level and records transfers. Enforcement for CUI is not stated: its DLP blocks only {dlp_block_scope} and alerts on the rest, and CUI is not a named level. | Proposal 11 (extend CTL-RA-001 and CTL-SC-005) gives Full |
| AC.L2-3.1.4 Separation of Duties; AG p. 30-31 (22-23) | CTL-AC-005: a, b, c (all 3) | Full | Full by CTL-AC-005: the segregation-of-duties matrix defines the duties, and conflicting role combinations and workflow steps are blocked, detected or covered by a recorded compensating control. | None |
| AC.L2-3.1.5 Least Privilege; AG p. 32-34 (24-26) | CTL-AC-001: a, b; CTL-AC-005: d; open: c (4 objectives) | Partial only | CTL-AC-001 identifies and limits privileged accounts; CTL-AC-005 grants permissions on least privilege. No Control identifies security functions as a set. | Proposal 17 (extend CTL-AC-001) gives Full |
| AC.L2-3.1.6 Non-Privileged Account Use; AG p. 35-36 (27-28) | none; open: a, b (2 objectives) | Gap (no Control) | No Control requires users to work with a non-privileged account for nonsecurity functions. CTL-AC-001 (time-bound privileged access) is related but does not test this. | Proposal 17 (extend CTL-AC-001) gives Full |
| AC.L2-3.1.7 Privileged Functions; AG p. 37-39 (29-31) | CTL-AC-005: b, c; open: a, d (4 objectives) | Partial only | The role model defines non-privileged users and prevents them from using privileged functions (b, c). Privileged functions are not defined as a set, and their execution is not required to reach the audit log (CTL-CM-004 logs only privileged utilities). | Proposal 17 (extend CTL-AC-001) gives Full |
| AC.L2-3.1.8 Unsuccessful Logon Attempts; AG p. 40-41 (32-33) | none; open: a, b (2 objectives) | Gap (no Control) | No Control limits unsuccessful logon attempts. Phishing-resistant sign-in (CTL-IA-001, CTL-AC-001) does not test lockout. | Proposal 9 (new CTL-AC-009) gives Full |
| AC.L2-3.1.9 Privacy & Security Notices; AG p. 42-43 (34-35) | CMMC-L2-SUP-02: a, b (all 2) | Full | Full by CMMC-L2-SUP-02, which covers identifying the notices the CUI rules require, tying them to the CUI category and displaying them; no Enterprise Control covers this. Condition: a system with no human logon interface needs no notice. | None |
| AC.L2-3.1.10 Session Lock; AG p. 44-45 (36-37) | CTL-AC-007: a, b, c (all 3) | Full | Full by CTL-AC-007, with conditions: screen_lock_timeout (10 minutes) is the defined period, and the lock hides content until sign-in. It covers the device lock; application-session timeouts belong to AC.L2-3.1.11. | None |
| AC.L2-3.1.11 Session Termination; AG p. 46-47 (38-39) | none; open: a, b (2 objectives) | Gap (no Control) | CTL-AC-007 locks the screen; it does not define conditions that terminate a session or terminate it. The guide treats the two practices separately. | Proposal 9 (new CTL-AC-009) gives Full |
| AC.L2-3.1.12 Control Remote Access; AG p. 48-50 (40-42) | CTL-AC-006: a, b, c; open: d (4 objectives) | Partial only | CTL-AC-006 permits, types and controls remote access (a-c). Monitoring of remote sessions is not required (d). | Proposal 14 (extend CTL-AC-006) gives Full |
| AC.L2-3.1.13 Remote Access Confidentiality; AG p. 51-52 (43-44) | CTL-SC-006: a; open: b (2 objectives) | Partial only | CTL-SC-006 requires encryption of VPN tunnels. Other remote methods (Entra sign-in, the jump server) and the FIPS-validated modules the guide requires for remote access sessions are not covered (AG p. 51 (43); see CMMC-L2-SUP-03). | Proposal 14 (extend CTL-AC-006) gives Full |
| AC.L2-3.1.14 Remote Access Routing; AG p. 53-54 (45-46) | CTL-AC-006: a, b (all 2) | Full | Full by CTL-AC-006, with conditions: {remote_access_methods} (Entra ID Conditional Access, the VPN with posture check, the jump server) are the managed access control points and no other inbound path exists. | None |
| AC.L2-3.1.15 Privileged Remote Access; AG p. 55-57 (47-49) | CTL-AC-001: c; open: a, b, d (4 objectives) | Partial only | CTL-AC-001 limits privileged access to authorized individuals, and the jump server is the only remote path to Legacy. Privileged commands and security-relevant information authorized for remote access are not identified. | Proposal 14 (extend CTL-AC-006) gives Full |
| AC.L2-3.1.16 Wireless Access Authorization; AG p. 58-59 (50-51) | none; open: a, b (2 objectives) | Gap (no Control) | No Control identifies wireless access points or authorizes wireless access. CTL-SC-006 lists internet, WAN, DNS, VPN and firewall services, not wireless networks. | Proposal 15 (extend CTL-SC-006) gives Full |
| AC.L2-3.1.17 Wireless Access Protection; AG p. 60-61 (52-53) | none; open: a, b (2 objectives) | Gap (no Control) | No Control requires authentication and encryption of wireless access; CTL-SC-006 names VPN tunnels and site-to-site links only. | Proposal 15 (extend CTL-SC-006) gives Full |
| AC.L2-3.1.18 Mobile Device Connection; AG p. 62-63 (54-55) | CTL-PE-004: a, b; open: c (3 objectives) | Partial only | CTL-PE-004 enrols issued and personal devices in device management (identified, authorized by compliance). Monitoring and logging of their connections is not required. | Proposal 14 (extend CTL-AC-006) gives Full |
| AC.L2-3.1.19 Encrypt CUI on Mobile; AG p. 64-65 (56-57) | CTL-PE-004: a, b (all 2) | Full | Full by CTL-PE-004: portable devices are enrolled and encrypted in full, and personal devices reach data only when enrolled and compliant. Condition: the FIPS-validated encryption the guide ties to this practice is assessed under SC.L2-3.13.11 (CMMC-L2-SUP-03). | None |
| AC.L2-3.1.20 External Connections [CUI Data]; AG p. 66-68 (58-60) | CTL-SC-002: e; CTL-SR-002: d; CTL-SR-001: d; open: a, b, c, f (6 objectives) | Partial only | Inter-zone rules limit connections (e) and the cloud security review verifies cloud use (d). CTL-SR-001 also covers [d] for providers: since #538 it tests that each supplier has a current agreement whose security terms cover "the security requirements and controls the supplier must meet", and the guide lists "terms and conditions for external systems" among the objects to examine; this matches Level 1's AC.L1-b.1.iii. No register of connections to and use of external systems, and nothing for personal, partner or contractor devices and services. The guide counts the company's own networks outside the assessment scope as external (AG p. 61). | Proposal 3 (new CTL-AC-008) gives Full |
| AC.L2-3.1.21 Portable Storage Use; AG p. 69-70 (61-62) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control identifies or limits use of portable storage containing CUI on external systems. CTL-MP-001 governs media on managed devices only. | Proposal 3 (new CTL-AC-008) gives Full |
| AC.L2-3.1.22 Control Public Information [CUI Data]; AG p. 71-72 (63-64) | CMMC-L2-SUP-01: a, b, c, d, e (all 5) | Full | Full by CMMC-L2-SUP-01 (same text as CMMC-SUP-01): who may post, procedures, review before and after posting, and removal. CTL-SC-005 stays a technical support. | Proposal 5 (CMMC-SUP-01 and CMMC-L2-SUP-01) |
| AT.L2-3.2.1 Role-Based Risk Awareness; AG p. 73-75 (65-67) | CTL-AT-001: a, b, c, d (all 4) | Full | Full by CTL-AT-001, with conditions: the training content must cover the CUI risks of the person's activities and the policies of CTL-PM-002 that apply (a, b), for managers, administrators and users alike. | None |
| AT.L2-3.2.2 Role-Based Training; AG p. 76-77 (68-69) | CTL-AT-001: a, b, c (all 3) | Full | Full by CTL-AT-001, with conditions: role training is tied to the roles and duties defined and assigned under CTL-PM-003 (a, b), and completion is tracked (c). | None |
| AT.L2-3.2.3 Insider Threat Awareness; AG p. 78-79 (70-71) | CMMC-L2-SUP-05: a, b (all 2) | Full | Full by CMMC-L2-SUP-05 (insider threat indicators and training of managers and employees). CTL-AT-001 is general awareness and does not cover it. | None |
| AU.L2-3.3.1 System Auditing; AG p. 80-82 (72-74) | CTL-AU-001: c, e, f; open: a, b, d (6 objectives) | Partial only | CTL-AU-001 sends security-relevant events to the central platform and retains them 12 months. It does not specify event types or the content of an audit record, so [a], [b] and [d] are open. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.2 User Accountability; AG p. 83-84 (75-76) | none; open: a, b (2 objectives) | Gap (no Control) | No Control requires audit records to carry the unique user identity that traces an action to a person. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.3 Event Review; AG p. 85-86 (77-78) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control reviews and updates the event types being logged. CTL-AU-002 verifies detection use cases, a different object. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.4 Audit Failure Alerting; AG p. 87-88 (79-80) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control alerts named roles when audit logging fails. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.5 Audit Correlation; AG p. 89-90 (81-82) | CTL-AU-002: a; open: b (2 objectives) | Partial only | CTL-AU-002 defines triage and response for alerts. Correlation of audit review, analysis and reporting is not required. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.6 Reduction & Reporting; AG p. 91-92 (83-84) | none; open: a, b (2 objectives) | Gap (no Control) | No Control provides audit record reduction or on-demand report generation. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.7 Authoritative Time Source; AG p. 93-94 (85-86) | CTL-AU-001: a, b; open: c (3 objectives) | Partial only | CTL-AU-001 requires clocks to be synchronised to a specified time source within a maximum drift (a, b). None of its per-environment cells tests clock synchronisation: they test that events arrive in time. So (c) cannot be shown from the cells alone. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.8 Audit Protection; AG p. 95-96 (87-88) | CTL-AU-001: b, c; open: a, d, e, f (6 objectives) | Partial only | CTL-AU-001 requires integrity protection of retained events (modification, deletion). Access to audit information and protection of the logging tools are not covered. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| AU.L2-3.3.9 Audit Management; AG p. 97-98 (89-90) | none; open: a, b (2 objectives) | Gap (no Control) | No Control limits management of audit logging to a defined subset of privileged users. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |
| CM.L2-3.4.1 System Baselining; AG p. 99-101 (91-93) | CTL-CM-001: a, c; CTL-CM-002: d, f; open: b, e (6 objectives) | Partial only | The baseline is CTL-CM-001 and the inventory CTL-CM-002; no single Control covers both halves. Neither says the baseline and inventory include firmware and documentation. | Stays Partial only: the practice is split between Controls (decision 2) |
| CM.L2-3.4.2 Security Configuration Enforcement; AG p. 102-103 (94-95) | CTL-CM-001: a; open: b (2 objectives) | Partial only | CTL-CM-001 holds the approved baseline and detects deviations within 24 hours (a). Enforcement (b) is not tested in every environment: the SaaS, on-premises and Legacy cells only check or sign off compliance (a weekly scan, a signed checklist), and detection alone is not enforcement. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.3 System Change Management; AG p. 104-105 (96-97) | CTL-CM-003: b, c; open: a, d (4 objectives) | Partial only | CTL-CM-003 requires every production change to be approved by risk class and linked to the artifact (b, c). The Azure platform and workload cells test only that deployments through the pipeline link a merged pull request, so a change made outside the pipeline (in the portal or on a host) is neither tracked nor logged by the test (a, d); only the AWS and SaaS cells compare the audit log with approved changes. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.4 Security Impact Analysis; AG p. 106-107 (98-99) | none; open: a (1 objectives) | Gap (no Control) | CTL-CM-003 approves changes by risk class; it does not require an analysis of the security impact before implementation. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.5 Access Restrictions for Change; AG p. 108-110 (100-102) | CTL-SA-003: e, g, h; open: a, b, c, d, f (8 objectives) | Partial only | CTL-SA-003 restricts, approves and enforces logical access to repositories and pipelines. Physical access restrictions for changes, and documenting the logical restrictions as such, are not covered. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.6 Least Functionality; AG p. 111-112 (103-104) | CTL-CM-001: b; open: a (2 objectives) | Partial only | The baseline configures resources, but no Control defines essential capabilities on the principle of least functionality. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.7 Nonessential Functionality; AG p. 113-115 (105-107) | CTL-CM-004: a, b, c; CTL-SC-002: g, h, i, j, k, l; open: d, e, f, m, n, o (15 objectives) | Partial only | Programs by CTL-CM-004, ports and protocols by the rule base of CTL-SC-002. Essential functions and services are not defined or restricted, and no Control owns all 15 objectives. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.8 Application Execution Policy; AG p. 116-117 (108-109) | CTL-CM-004: a, b; open: c (3 objectives) | Partial only | CTL-CM-004 requires that only software from the approved catalog runs and the catalog specifies what is allowed (a, b). Its Azure and AWS cells only test approved images, AMIs or an approved container registry at deployment. A VM can pass and still run software installed after deployment, so execution of authorized software only (c, AG p. 108) is not enforced at runtime in those environments. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.9 User-Installed Software; AG p. 118-119 (110-111) | CTL-CM-004: a, b; open: c (3 objectives) | Partial only | CTL-CM-004 sets the rule and controls installs. Monitoring of installations by users is not required; only privileged utility use is logged. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| IA.L2-3.5.1 Identification [CUI Data]; AG p. 120-121 (112-113) | CTL-IA-001: a; CTL-CM-002: c; open: b (3 objectives) | Partial only | Users are identified (CTL-IA-001), devices inventoried (CTL-CM-002). Processes acting for users are not identified. | Proposal 1 (new CTL-IA-003) gives Full |
| IA.L2-3.5.2 Authentication [CUI Data]; AG p. 122-124 (114-116) | CTL-IA-001: a; open: b, c (3 objectives) | Partial only | Users are authenticated by multi-factor sign-in. Processes and devices are not required to authenticate before access. | Proposal 1 (new CTL-IA-003) gives Full |
| IA.L2-3.5.3 Multifactor Authentication; AG p. 125-127 (117-119) | CTL-IA-001: a; open: b, c, d (4 objectives) | Partial only | CTL-IA-001's statement requires two factors for every interactive sign-in and phishing-resistant methods for administrators, and identifies administrators through CTL-AC-001 (a). Its per-environment cells are weaker: the on-premises cell allows internal user logon to servers by password with compensating network controls and tests MFA only for remote and administrator logon, and the Legacy cell tests only that application login comes from the jump server. A Full verdict cannot rest on the statement alone, so local and network MFA (b, c, d) are open until the cells are corrected. | Proposal 10 (new CTL-IA-004, correct CTL-IA-001 cells) gives Full |
| IA.L2-3.5.4 Replay-Resistant Authentication; AG p. 128-129 (120-121) | CTL-IA-001: none fully; open: a (1 objectives) | Partial only | Administrator sign-in is phishing-resistant (replay-resistant). Non-privileged network access is MFA only; replay resistance is not required. | Proposal 10 (new CTL-IA-004, correct CTL-IA-001 cells) gives Full |
| IA.L2-3.5.5 Identifier Reuse; AG p. 130-131 (122-123) | none; open: a, b (2 objectives) | Gap (no Control) | No Control sets a period in which an identifier cannot be reused. CTL-AC-002 removes inactive accounts; it does not stop re-issue. | Proposal 1 (new CTL-IA-003) gives Full |
| IA.L2-3.5.6 Identifier Handling; AG p. 132-133 (124-125) | CTL-AC-002: a, b (all 2) | Full | Full by CTL-AC-002: identifiers without sign-in for 90 days are disabled within 7 days. Condition: service and shared identifiers are in scope of the inactivity rule. | None |
| IA.L2-3.5.7 Password Complexity; AG p. 134-135 (126-127) | none; open: a, b, c, d (4 objectives) | Gap (no Control) | No Control sets or enforces minimum password complexity or change of characters. | Proposal 10 (new CTL-IA-004, correct CTL-IA-001 cells) gives Full |
| IA.L2-3.5.8 Password Reuse; AG p. 136-137 (128-129) | none; open: a, b (2 objectives) | Gap (no Control) | No Control prohibits password reuse for a number of generations. | Proposal 10 (new CTL-IA-004, correct CTL-IA-001 cells) gives Full |
| IA.L2-3.5.9 Temporary Passwords; AG p. 138-139 (130-131) | none; open: a (1 objectives) | Gap (no Control) | No Control requires an immediate change of a temporary password. | Proposal 10 (new CTL-IA-004, correct CTL-IA-001 cells) gives Full |
| IA.L2-3.5.10 Cryptographically-Protected Passwords; AG p. 140-141 (132-133) | CTL-SC-001: none fully; open: a, b (2 objectives) | Partial only | CTL-SC-001 encrypts data of a named classification at rest and in transit with TLS, but its scope (confidential and above) is not a named Sensitivity Level and does not say passwords. CTL-IA-002 covers workload secrets only. | Proposal 10 (new CTL-IA-004, correct CTL-IA-001 cells) gives Full; Proposal 12 (extend CTL-SC-001 and CTL-SC-004) gives Full |
| IA.L2-3.5.11 Obscure Feedback; AG p. 142-143 (134-135) | none; open: a (1 objectives) | Gap (no Control) | No Control requires authentication information to be obscured on entry. | Proposal 10 (new CTL-IA-004, correct CTL-IA-001 cells) gives Full |
| IR.L2-3.6.1 Incident Handling; AG p. 144-146 (136-138) | CTL-IR-001: a; open: b, c, d, e, f, g (7 objectives) | Partial only | CTL-IR-001 requires reports to be assessed and incidents handled and closed under an approved process (a). It does not say that the process includes preparation, detection, analysis, containment, recovery and user response, and several cells test only that a playbook or contact exists. | Proposal 20 (extend CTL-IR-001, new CTL-IR-004) gives Full |
| IR.L2-3.6.2 Incident Reporting; AG p. 147-149 (139-141) | CTL-IR-001: a, b, d, f; open: c, e (6 objectives) | Partial only | CTL-IR-001 records incidents and informs internal officials. CTL-IR-002 reports significant incidents to a competent authority within 24 and 72 hours (NIS2). The DoD reporting rule, the authority and the time limits, are not covered (outside the pinned sources: DFARS 252.204-7012). | Proposal 20 (extend CTL-IR-001, new CTL-IR-004) gives Full |
| IR.L2-3.6.3 Incident Response Testing; AG p. 150-151 (142-143) | CTL-IR-001: none fully; open: a (1 objectives) | Partial only | CTL-IR-001's statement requires the process to be exercised every 12 months, but its per-environment cells (SaaS, Azure platform and workload, on-premises) test that a playbook, record or contact exists, not that an exercise took place. Full cannot rest on the statement alone. | Proposal 20 (extend CTL-IR-001, new CTL-IR-004) gives Full |
| MA.L2-3.7.1 Perform Maintenance; AG p. 152-153 (144-145) | CTL-MA-001: a (all 1) | Full | Full by CTL-MA-001: equipment is maintained to {maintenance_schedule}. | None |
| MA.L2-3.7.2 System Maintenance Control; AG p. 154-155 (146-147) | CTL-MA-001: b, c, d; open: a (4 objectives) | Partial only | CTL-MA-001 controls personnel, approval, supervision and remote access per job. Maintenance tools are not required to be approved or inspected. | Proposal 19 (extend CTL-MA-001) gives Full |
| MA.L2-3.7.3 Equipment Sanitization; AG p. 156-157 (148-149) | CTL-MA-001: none fully; open: a (1 objectives) | Partial only | CTL-MA-001 sanitises equipment before it leaves for repair, or lets it go to a supplier under a confidentiality agreement. The second branch does not meet the objective, which requires sanitising of any CUI. | Proposal 19 (extend CTL-MA-001) gives Full |
| MA.L2-3.7.4 Media Inspection; AG p. 158-159 (150-151) | none; open: a (1 objectives) | Gap (no Control) | No Control checks media with diagnostic and test programs for malicious code before use. | Proposal 19 (extend CTL-MA-001) gives Full |
| MA.L2-3.7.5 Nonlocal Maintenance; AG p. 160-162 (152-154) | CTL-MA-001: b; CTL-IA-001: a; open: none by objective (2 objectives) | Partial only | Remote access only for the job (CTL-MA-001) ends with the job (b); MFA at sign-in is CTL-IA-001 (a). Two Controls cover it, none alone. | Proposal 19 (extend CTL-MA-001) gives Full |
| MA.L2-3.7.6 Maintenance Personnel; AG p. 163-164 (155-156) | CTL-MA-001: a (all 1) | Full | Full by CTL-MA-001: a supplier without authorization is supervised on site or given remote access only for the job. | None |
| MP.L2-3.8.1 Media Protection; AG p. 165-166 (157-158) | CTL-MP-001: b, d; open: a, c (4 objectives) | Partial only | CTL-MP-001 covers digital media (locked storage, removal from site recorded). Paper media holding CUI are not covered (CTL-SI-003 covers archives). | Proposal 8 (extend CTL-MP-001) gives Full |
| MP.L2-3.8.2 Media Access; AG p. 167-168 (159-160) | CTL-MP-001: none fully; open: a (1 objectives) | Partial only | CTL-MP-001 limits access to digital media through locked storage and encryption. The objective covers all system media, paper included. | Proposal 8 (extend CTL-MP-001) gives Full |
| MP.L2-3.8.3 Media Disposal [CUI Data]; AG p. 169-170 (161-162) | CTL-MP-001: b; open: a (2 objectives) | Partial only | CTL-MP-001 sanitises digital media before disposal or re-use. Paper destruction is CTL-SI-003 (same gap as Level 1). | Proposal 8 (extend CTL-MP-001) gives Full |
| MP.L2-3.8.4 Media Markings; AG p. 171-172 (163-164) | CTL-RA-001: none fully; open: a, b (2 objectives) | Partial only | CTL-RA-001 labels information under a classification scheme. It does not require CUI category markings or distribution limitations on media. | Proposal 11 (extend CTL-RA-001 and CTL-SC-005) gives Full |
| MP.L2-3.8.5 Media Accountability; AG p. 173-174 (165-166) | CTL-MP-001: a, b (all 2) | Full | Full by CTL-MP-001: access to media is controlled by locked storage and shipments are logged from dispatch to receipt. Condition: transport outside controlled areas follows CTL-SC-005's transfer rules. | None |
| MP.L2-3.8.6 Portable Storage Encryption; AG p. 175-176 (167-168) | CTL-MP-001: a (all 1) | Full | Full by CTL-MP-001: removable media holding in-scope information are encrypted and shipped in tamper-evident packaging. Condition: the cryptography is FIPS-validated (CMMC-L2-SUP-03), as the guide asks (AG p. 175). | None |
| MP.L2-3.8.7 Removeable Media; AG p. 177-178 (169-170) | CTL-MP-001: a (all 1) | Full | Full by CTL-MP-001: removable media are blocked on managed devices except approved_media. | None |
| MP.L2-3.8.8 Shared Media; AG p. 179-180 (171-172) | CTL-MP-001: a (all 1) | Full | Full by CTL-MP-001: removable media are registered individually against a holder, and unregistered devices are blocked. | None |
| MP.L2-3.8.9 Protect Backups; AG p. 181-182 (173-174) | CTL-CP-001: none fully; open: a (1 objectives) | Partial only | CTL-CP-001 stores backups in an isolated location. No Control requires the confidentiality of backup data at the storage location (encryption, access). | Proposal 12 (extend CTL-SC-001 and CTL-SC-004) gives Full |
| PS.L2-3.9.1 Screen Individuals; AG p. 183-184 (175-176) | CTL-PS-001: a (all 1) | Full | Full by CTL-PS-001: screening to the level for the role before any account is enabled. Condition: systems with CUI are in the screening scope. | None |
| PS.L2-3.9.2 Personnel Actions; AG p. 185-187 (177-179) | CTL-AC-004: a, b, c (all 3) | Full | Full by CTL-AC-004: leavers lose access within 24 hours and movers are re-approved within 30 days. Condition: credentials and tokens are returned or revoked under CTL-PS-004. | None |
| PE.L2-3.10.1 Limit Physical Access [CUI Data]; AG p. 188-189 (180-181) | CTL-PE-001: a, b, c, d (all 4) | Full | Full by CTL-PE-001, with CTL-PE-007 for locked racks: zones restrict entry to authorized people and access lists are reviewed. Condition: equipment rooms are zones in the site plan. | None |
| PE.L2-3.10.2 Monitor Facility; AG p. 190-191 (182-183) | CTL-PE-002: a, c; CTL-PE-003: b, d; open: none by objective (4 objectives) | Partial only | CTL-PE-002 protects and monitors the facility; CTL-PE-003 the support infrastructure. Two Controls cover it, none alone. | Stays Partial only: the practice is split between Controls (decision 2) |
| PE.L2-3.10.3 Escort Visitors [CUI Data]; AG p. 192-193 (184-185) | CTL-PE-001: a; open: b (2 objectives) | Partial only | Visitors are identified and escorted (CTL-PE-001). Monitoring of visitor activity is not required (same as Level 1). | Proposal 4 (extend CTL-PE-001) gives Full |
| PE.L2-3.10.4 Physical Access Logs [CUI Data]; AG p. 194-195 (186-187) | CTL-PE-001: a (all 1) | Full | Full by CTL-PE-001: entries of personnel and visitors are recorded and kept for {entry_log_retention}. | None |
| PE.L2-3.10.5 Manage Physical Access [CUI Data]; AG p. 196-197 (188-189) | CTL-PE-001: none fully; open: a, b, c (3 objectives) | Partial only | Badges and keys are issued on approval and recorded (CTL-PE-001); locks, readers and combinations as a set are not identified or managed. Physical access control mechanisms are OT, a Specialized Asset category assessed through the SSP only (SG p. 6). | Proposal 4 (extend CTL-PE-001) gives Full |
| PE.L2-3.10.6 Alternative Work Sites; AG p. 198-199 (190-191) | CTL-AC-006: a; open: b (2 objectives) | Partial only | Alternate-site rules are defined in {remote_working_rules}, and access is limited to managed devices. Enforcement of the non-technical safeguards (screen privacy, paper, storage) is not tested. | Proposal 14 (extend CTL-AC-006) gives Full |
| RA.L2-3.11.1 RIsk Assessments; AG p. 200-202 (192-194) | none; open: a, b (2 objectives) | Gap (no Control) | No Control assesses, at a defined frequency, the risk to operations, assets and individuals from operating a CUI system. CTL-SA-001 covers projects only. | Proposal 21 (new CTL-RA-002) gives Full |
| RA.L2-3.11.2 Vulnerability Scan; AG p. 203-205 (195-197) | CTL-VR-001: a, b; open: c, d, e (5 objectives) | Partial only | Systems are scanned every 7 days (CTL-VR-001). Scans of applications and scans when a new vulnerability is identified are not required. | Proposal 6 (extend CTL-VR-001) gives Full |
| RA.L2-3.11.3 Vulnerability Remediation; AG p. 206-207 (198-199) | CTL-VR-001: a; open: b (2 objectives) | Partial only | Critical and high vulnerabilities are remediated within SLA. Remediation of medium and low by risk is not covered. | Proposal 6 (extend CTL-VR-001) gives Full |
| CA.L2-3.12.1 Security Control Assessment; AG p. 208-210 (200-202) | CTL-CA-001: b; open: a (2 objectives) | Partial only | CTL-CA-001 reviews every control at least once per control_coverage_cycle, but the parameter allows 'a longer risk-based cycle'. The guide defines periodically as no more than one year (AG p. 14), so the frequency (a) is not bounded for CUI Assets. | Proposal 22 (extend CTL-CA-001) gives Full |
| CA.L2-3.12.2 operational Plan of Action; AG p. 211-213 (203-205) | CTL-CA-001: a, b, c; open: none by objective (3 objectives) | Partial only | CTL-CA-001 and CTL-CA-003 track nonconformities and deviations to closure with owner and due date. Vulnerabilities (CTL-VR-001) and assessment findings are separate and no Control states a plan of action with milestones. | Proposal 22 (extend CTL-CA-001) gives Full |
| CA.L2-3.12.3 Security Control Monitoring; AG p. 214-215 (206-207) | None decided; 1 objectives pending | Pending | Pending: CTL-CA-003 checks policies every 6 months, CTL-CM-001 detects drift in 24 hours and CTL-AU-002 monitors alerts. No Control states ongoing monitoring of control effectiveness. Needs a product-owner ruling (decision 4). | Decision 4 |
| CA.L2-3.12.4 System Security Plan; AG p. 216-218 (208-210) | CMMC-L2-SUP-06: a, b, c, d, e, f, g, h (all 8) | Full | Full by CMMC-L2-SUP-06: boundary, environment, implementation method, requirements approved as non-applicable, connections, update frequency (at least annually, AG p. 217). Condition: the plan matches the Statement of Applicability. | None |
| SC.L2-3.13.1 Boundary Protection [CUI Data]; AG p. 219-221 (211-213) | CTL-SC-002: b, e, f; open: a, c, d, g, h (8 objectives) | Partial only | Inter-zone rules control traffic (e, f) and the zone model defines internal boundaries (b). The external boundary is not recorded and no monitoring or protection is required. | Proposal 2 (extend CTL-SC-002) gives Full |
| SC.L2-3.13.2 Security Engineering; AG p. 222-224 (214-216) | None decided; 6 objectives pending | Pending | Pending: CTL-SA-002 covers developed systems (design principles, coding techniques) and CTL-SA-001 acquisitions. Whether two scope-complementary Controls count as Full is decision 3. | Decision 3 |
| SC.L2-3.13.3 Role Separation; AG p. 225-226 (217-218) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control identifies user and system management functionality or separates them. Jump server (CTL-AC-006) and privileged protection (CTL-AC-001) are related. | Proposal 17 (extend CTL-AC-001) gives Full |
| SC.L2-3.13.4 Shared Resource Control; AG p. 227-228 (219-220) | none; open: a (1 objectives) | Gap (no Control) | No Control prevents unauthorized information transfer via shared system resources (residual data, tenant isolation). Normally inherited from the platform and described in the SSP. | None; product owner decision 5 |
| SC.L2-3.13.5 Public-Access System Separation [CUI Data]; AG p. 229-230 (221-222) | CTL-SC-003: none fully; open: a, b (2 objectives) | Partial only | The exposure register covers storage, databases and management interfaces only; there is no register of public components or required separation. | Proposal 2 (extend CTL-SC-002) gives Full |
| SC.L2-3.13.6 Network Communication by Exception; AG p. 231-232 (223-224) | CTL-SC-002: b; open: a (2 objectives) | Partial only | CTL-SC-002 permits inter-zone traffic only by rules in the approved rule base (b). It does not say that the internet and every external connection are zones, so deny by default at the external boundary (a) is not stated; the SaaS cell passes on a vendor report with an optional allow-list. | Proposal 2 (extend CTL-SC-002) gives Full |
| SC.L2-3.13.7 Split Tunneling; AG p. 233-234 (225-226) | none; open: a (1 objectives) | Gap (no Control) | No Control prevents split tunnelling; CTL-SC-006's VPN features do not name it. | Proposal 14 (extend CTL-AC-006) gives Full |
| SC.L2-3.13.8 Data in Transit; AG p. 235-236 (227-228) | CTL-SC-001: none fully; open: a, b, c (3 objectives) | Partial only | CTL-SC-001 requires TLS 1.2 for data of {encryption_scope}, set to confidential and above; CUI is not a named Sensitivity Level, and alternative physical safeguards are not identified. | Proposal 12 (extend CTL-SC-001 and CTL-SC-004) gives Full |
| SC.L2-3.13.9 Connections Termination; AG p. 237-238 (229-230) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control sets an inactivity period or terminates network sessions at their end. | Proposal 9 (new CTL-AC-009) gives Full |
| SC.L2-3.13.10 Key Management; AG p. 239-241 (231-233) | CTL-SC-004: b; open: a (2 objectives) | Partial only | CTL-SC-004 covers keys 'for in-scope data' in an approved key store, rotated per period (b). It does not cover every cryptographic use (VPN, TLS and certificate keys), and its SaaS cell has a classification cutoff (customer-managed key only 'where classification requires', otherwise vendor lifecycle). | Proposal 12 (extend CTL-SC-001 and CTL-SC-004) gives Full |
| SC.L2-3.13.11 CUI Encryption; AG p. 242-243 (234-235) | CMMC-L2-SUP-03: a (all 1) | Full | Full by CMMC-L2-SUP-03 (validated modules and certificates listed). Condition: needed only when CUI is transmitted or stored outside the protected environment (AG p. 242). | None |
| SC.L2-3.13.12 Collaborative Device Control; AG p. 244-245 (236-237) | CMMC-L2-SUP-04: a, b, c (all 3) | Full | Full by CMMC-L2-SUP-04. Condition: dedicated video conferencing activated only by participants is excluded. | None |
| SC.L2-3.13.13 Mobile Code; AG p. 246-247 (238-239) | none; open: a, b (2 objectives) | Gap (no Control) | No Control controls or monitors mobile code. CTL-SC-007 blocks web categories, which is not the same. | Proposal 16 (new CTL-SC-008) gives Full |
| SC.L2-3.13.14 Voice over Internet Protocol; AG p. 248-249 (240-241) | none; open: a, b (2 objectives) | Gap (no Control) | No Control controls or monitors VoIP. | Proposal 16 (new CTL-SC-008) gives Full |
| SC.L2-3.13.15 Communications Authenticity; AG p. 250-251 (242-243) | CTL-SC-001: none fully; open: a (1 objectives) | Partial only | TLS (CTL-SC-001) and VPN authentication (CTL-SC-006) protect session authenticity in part; scope and authenticity checks are not stated. | Proposal 12 (extend CTL-SC-001 and CTL-SC-004) gives Full |
| SC.L2-3.13.16 Data at Rest; AG p. 252-253 (244-245) | CTL-SC-001: none fully; open: a (1 objectives) | Partial only | CTL-SC-001 encrypts data at rest, but only for the {encryption_scope} classification, which has no CUI level. | Proposal 12 (extend CTL-SC-001 and CTL-SC-004) gives Full |
| SI.L2-3.14.1 Flaw Remediation [CUI Data]; AG p. 254-256 (246-248) | CTL-VR-001: a, b; open: c, d, e, f (6 objectives) | Partial only | Scans every 7 days identify flaws; critical and high flaws are corrected within SLA. Reporting flaws, and correcting medium and low flaws, are not covered; a flaw not corrected in time is allowed only as an enduring exception or a temporary deficiency with a plan of action (AG p. 12), not by risk acceptance. | Proposal 6 (extend CTL-VR-001) gives Full |
| SI.L2-3.14.2 Malicious Code Protection [CUI Data]; AG p. 257-259 (249-251) | CTL-SI-001: a; open: b (2 objectives) | Partial only | CTL-SI-001 identifies the locations as every endpoint and server (a). Gateways (email, web) are not locations in its statement, and its Legacy cell substitutes allow-listing and isolation 'where agents cannot run' without limiting that to platforms that cannot run an agent. | Proposal 7 (extend CTL-SI-001, including its Legacy cell) gives Full |
| SI.L2-3.14.3 Security Alerts & Advisories; AG p. 260-261 (252-253) | CTL-SI-002: a, b, c (all 3) | Full | Full by CTL-SI-002: advisories are triaged and each relevant item gets a recorded action. | None |
| SI.L2-3.14.4 Update Malicious Code Protection [CUI Data]; AG p. 262-263 (254-255) | CTL-SI-001: none fully; open: a (1 objectives) | Partial only | CTL-SI-001 requires detections to be updated within 3 days, but its Legacy cell (allow-listing, isolation, IPS) tests no update of the protection mechanism, and the SaaS cell does not apply. | Proposal 7 (extend CTL-SI-001, including its Legacy cell) gives Full |
| SI.L2-3.14.5 System & File Scanning [CUI Data]; AG p. 264-265 (256-257) | CTL-SI-001: none fully; open: a, b, c (3 objectives) | Partial only | CTL-SI-001 keeps the agent running and updated; no scan frequency and no real-time scanning of external files. | Proposal 7 (extend CTL-SI-001, including its Legacy cell) gives Full |
| SI.L2-3.14.6 Monitor Communications for Attacks; AG p. 266-268 (258-260) | CTL-AU-002: a; open: b, c (3 objectives) | Partial only | Alert triage monitors the system. Inbound and outbound traffic monitoring at the boundaries is not required (CTL-SC-007 alerts on server egress only). After proposal 2 the boundary traffic is covered by CTL-SC-002, but the system monitoring (a) stays with CTL-AU-002. | Proposal 2 (extend CTL-SC-002); Stays Partial only: the practice is split between Controls (decision 2) |
| SI.L2-3.14.7 Identify Unauthorized Use; AG p. 269-271 (261-263) | CTL-AU-002: b; CTL-PM-002: a; open: none by objective (2 objectives) | Partial only | Authorized use is defined in the acceptable use rules of CTL-PM-002; unauthorized use is identified by CTL-AU-002. Two Controls cover it. | Proposal 13 (extend CTL-AU-001, new CTL-AU-003) gives Full |

## 4. Enterprise Control to Requirement

All 68 Controls, in the order of the inventory. "Full for" lists practices the Control covers entirely; "Partial for" those it covers in part; "Related only" those whose rationale names the Control without giving it an objective. "No match" means no Level 2 practice maps to the Control; most are Controls of the ISO 27001 management system (policy, supplier, continuity, development, privacy) that no NIST SP 800-171 requirement asks for as such.

| Control | Name | Full for | Partial for | Related only (named in a rationale, covers no objective) |
| --- | --- | --- | --- | --- |
| CTL-AC-001 | Privileged access protection | none | AC.L2-3.1.5, AC.L2-3.1.15 | AC.L2-3.1.6, AC.L2-3.1.8, IA.L2-3.5.3, SC.L2-3.13.3 |
| CTL-IA-001 | Multi-factor authentication | none | IA.L2-3.5.1, IA.L2-3.5.2, IA.L2-3.5.3, IA.L2-3.5.4, MA.L2-3.7.5 | AC.L2-3.1.8 |
| CTL-AC-002 | Inactive account management | IA.L2-3.5.6 | none | IA.L2-3.5.5 |
| CTL-AC-003 | User access review | No match | No match | none |
| CTL-AC-004 | Joiner, mover and leaver deprovisioning | PS.L2-3.9.2 | none | none |
| CTL-IA-002 | Secrets management | No match | No match | IA.L2-3.5.10 |
| CTL-CM-001 | Secure configuration baseline | none | CM.L2-3.4.1, CM.L2-3.4.2, CM.L2-3.4.6 | CA.L2-3.12.3 |
| CTL-CM-002 | System and asset inventory | none | AC.L2-3.1.1, CM.L2-3.4.1, IA.L2-3.5.1 | none |
| CTL-CM-003 | Change management | none | CM.L2-3.4.3 | CM.L2-3.4.4 |
| CTL-CM-004 | Approved software and images | none | CM.L2-3.4.7, CM.L2-3.4.8, CM.L2-3.4.9 | AC.L2-3.1.7 |
| CTL-VR-001 | Vulnerability remediation | none | RA.L2-3.11.2, RA.L2-3.11.3, SI.L2-3.14.1 | CA.L2-3.12.2 |
| CTL-VR-002 | Security testing | No match | No match | none |
| CTL-AU-001 | Centralized security logging | none | AU.L2-3.3.1, AU.L2-3.3.7, AU.L2-3.3.8 | none |
| CTL-AU-002 | Security monitoring and alerting | none | AU.L2-3.3.5, SI.L2-3.14.6, SI.L2-3.14.7 | AU.L2-3.3.3, CA.L2-3.12.3 |
| CTL-SI-001 | Endpoint protection | none | SI.L2-3.14.2, SI.L2-3.14.4, SI.L2-3.14.5 | none |
| CTL-SC-001 | Data encryption | none | IA.L2-3.5.10, SC.L2-3.13.8, SC.L2-3.13.15, SC.L2-3.13.16 | none |
| CTL-SC-002 | Network segmentation | none | AC.L2-3.1.20, CM.L2-3.4.7, SC.L2-3.13.1, SC.L2-3.13.6 | SI.L2-3.14.6 |
| CTL-SC-003 | Public exposure restriction | none | SC.L2-3.13.5 | none |
| CTL-SC-004 | Cryptographic key management | none | SC.L2-3.13.10 | none |
| CTL-CP-001 | Backup | none | MP.L2-3.8.9 | none |
| CTL-CP-002 | Recovery testing | No match | No match | none |
| CTL-IR-001 | Incident response handling | none | IR.L2-3.6.1, IR.L2-3.6.2, IR.L2-3.6.3 | none |
| CTL-IR-002 | Significant incident reporting | No match | No match | IR.L2-3.6.2 |
| CTL-SR-001 | Provider and supplier security assurance | none | AC.L2-3.1.20 (objective d, for providers) | none |
| CTL-PT-001 | Personal data inventory | No match | No match | none |
| CTL-PM-001 | AI system inventory | No match | No match | none |
| CTL-PM-002 | Information security policy framework | none | SI.L2-3.14.7 | AT.L2-3.2.1 |
| CTL-PM-003 | Security roles and responsibilities | No match | No match | AT.L2-3.2.2 |
| CTL-AC-005 | Role-based access and segregation of duties | AC.L2-3.1.2, AC.L2-3.1.4 | AC.L2-3.1.1, AC.L2-3.1.5, AC.L2-3.1.7 | none |
| CTL-SI-002 | Threat intelligence | SI.L2-3.14.3 | none | none |
| CTL-SA-001 | Security requirements in projects and acquisitions | No match | No match | RA.L2-3.11.1, SC.L2-3.13.2 |
| CTL-PS-004 | Return of assets | No match | No match | PS.L2-3.9.2 |
| CTL-RA-001 | Information classification and labelling | none | MP.L2-3.8.4 | none |
| CTL-SC-005 | Information transfer and data leakage prevention | none | AC.L2-3.1.3 | AC.L2-3.1.22, MP.L2-3.8.5 |
| CTL-SR-002 | Cloud service security | none | AC.L2-3.1.20 | none |
| CTL-IR-003 | Post-incident review and evidence handling | No match | No match | none |
| CTL-CP-003 | Security during disruption | No match | No match | none |
| CTL-PM-004 | Legal, regulatory and contractual obligations | No match | No match | none |
| CTL-CM-006 | Intellectual property rights | No match | No match | none |
| CTL-SI-003 | Records retention and information deletion | No match | No match | MP.L2-3.8.1, MP.L2-3.8.3 |
| CTL-CA-001 | Independent review of information security | none | CA.L2-3.12.1, CA.L2-3.12.2 | none |
| CTL-CA-003 | Compliance with policies | No match | No match | CA.L2-3.12.2, CA.L2-3.12.3 |
| CTL-PS-001 | Personnel screening and terms of employment | PS.L2-3.9.1 | none | none |
| CTL-PS-002 | Confidentiality and non-disclosure agreements | No match | No match | none |
| CTL-PS-003 | Disciplinary process | No match | No match | none |
| CTL-AT-001 | Security awareness and training | AT.L2-3.2.1, AT.L2-3.2.2 | none | AT.L2-3.2.3 |
| CTL-AC-006 | Remote working and remote access | AC.L2-3.1.14 | AC.L2-3.1.12, PE.L2-3.10.6 | AC.L2-3.1.1, SC.L2-3.13.3 |
| CTL-PE-001 | Physical perimeter and entry control | PE.L2-3.10.1, PE.L2-3.10.4 | PE.L2-3.10.3, PE.L2-3.10.5 | none |
| CTL-PE-002 | Physical security monitoring | none | PE.L2-3.10.2 | none |
| CTL-PE-003 | Environmental protection and supporting utilities | none | PE.L2-3.10.2 | none |
| CTL-PE-006 | Working in secure areas | No match | No match | none |
| CTL-PE-007 | Equipment siting and protection | No match | No match | PE.L2-3.10.1 |
| CTL-PE-004 | Assets off-premises | AC.L2-3.1.19 | AC.L2-3.1.18 | none |
| CTL-PE-005 | Cabling security | No match | No match | none |
| CTL-MA-001 | Equipment maintenance | MA.L2-3.7.1, MA.L2-3.7.6 | MA.L2-3.7.2, MA.L2-3.7.3, MA.L2-3.7.5 | none |
| CTL-AC-007 | Clear desk and clear screen | AC.L2-3.1.10 | none | AC.L2-3.1.11 |
| CTL-MP-001 | Storage media lifecycle and secure disposal | MP.L2-3.8.5, MP.L2-3.8.6, MP.L2-3.8.7, MP.L2-3.8.8 | MP.L2-3.8.1, MP.L2-3.8.2, MP.L2-3.8.3 | AC.L2-3.1.21 |
| CTL-SA-002 | Secure development lifecycle | No match | No match | SC.L2-3.13.2 |
| CTL-SR-003 | Outsourced development oversight | No match | No match | none |
| CTL-SA-003 | Source code and pipeline protection | none | CM.L2-3.4.5 | none |
| CTL-CM-005 | Separation of environments | No match | No match | none |
| CTL-SA-004 | Test information | No match | No match | none |
| CTL-PT-002 | Data masking | No match | No match | none |
| CTL-CP-004 | Capacity management | No match | No match | none |
| CTL-CP-005 | Redundancy of information processing facilities | No match | No match | none |
| CTL-SC-006 | Network service security | none | AC.L2-3.1.13 | AC.L2-3.1.16, AC.L2-3.1.17, SC.L2-3.13.7, SC.L2-3.13.15 |
| CTL-SC-007 | Web filtering | No match | No match | SC.L2-3.13.13, SI.L2-3.14.6 |
| CTL-CA-002 | Protection of systems during audit testing | No match | No match | none |

### Supplementary Controls of the import file

| Supplementary Control | Full for | Partial for |
| --- | --- | --- |
| CMMC-L2-SUP-01 Control of CUI on publicly accessible systems | AC.L2-3.1.22 | none |
| CMMC-L2-SUP-02 System use notification for CUI | AC.L2-3.1.9 | none |
| CMMC-L2-SUP-03 FIPS-validated cryptography for CUI | SC.L2-3.13.11 | none |
| CMMC-L2-SUP-04 Collaborative computing devices | SC.L2-3.13.12 | none |
| CMMC-L2-SUP-05 Insider threat awareness training | AT.L2-3.2.3 | none |
| CMMC-L2-SUP-06 System security plan for systems handling CUI | CA.L2-3.12.4 | none |

## 5. Obligations beyond technical coverage

Level 2 asks for more than controls that work. Each obligation below has its own evidence. Statements marked "outside the pinned sources" rest on 32 CFR 170 or the DFARS clause, which the two guides cite but do not reproduce; they are from the author's general knowledge and must be checked against the regulation text before the product owner relies on them.

### 5.1 C3PAO certification assessment, or self-assessment where the contract allows

- **Obligation.** Which assessment applies is set by the contract. A Level 2 self-assessment (32 CFR 170.16) is done by the organization and gives Conditional or Final Level 2 (Self); a Level 2 certification assessment (170.17) is done by a Certified Third-Party Assessment Organization (C3PAO) and gives Conditional or Final Level 2 (C3PAO). The requirements and the criteria are the same, the assessor differs, and a self-assessment cannot result in a certification (AG p. 9 (1), p. 12-13 (4-5); SG p. 3 (1)). The status is stored in SPRS and, if a C3PAO assessed, also issued as a Certificate of CMMC Status (AG p. 12 (4)). The guide points to 170.16(b) and 170.17(b) for the contract eligibility rule but does not state it (AG p. 9 (1)); which contracts require which assessment is outside the pinned sources.
- **What the app can and cannot do.** The Framework `strictComplianceRequired: true` is right for both. A System's Compliance Boundary can hold the Level 2 scope; the assessment itself, the C3PAO's evidence requests and the certificate are not in the app. The Statement of Applicability for the Boundary lists the 110 practices, which is the shape of the SSP's requirement table.
- **Evidence needed.** The SSP with at least the minimum content of AG p. 217 (209); the asset inventory and the network diagram of the assessment scope (SG p. 7 (5)); the responsibility matrix with each ESP (SG p. 12 (10)); for every practice, evidence in final form for each objective (AG p. 17-18 (9-10)); the assessment type and date; and for a certification, the C3PAO's report and certificate.

### 5.2 SPRS score and the annual affirmation

- **Obligation.** The results of a Level 2 self-assessment are submitted in the Supplier Performance Risk System (SPRS) to reach Conditional Level 2 (Self), and the status stays in SPRS (AG p. 12-13 (4-5)). The Scoping Guide says operational changes inside the assessed boundary that follow the SSP need no new assessment and are covered by annual affirmations of continuing compliance (SG p. 11 (9)); a significant architectural or boundary change needs a new assessment.
- **Outside the pinned sources.** The scoring method (a score out of 110 with weighted deductions), the minimum score for a Conditional status, who must make the affirmation (a senior official of the organization), what it says and the three-year validity of a status are in 32 CFR 170.16 to 170.18 and the DoD scoring methodology, and are not in the two guides.
- **Evidence needed.** A dated per-practice finding for all 110 practices (the table in section 3 is the starting point and uses the same MET, NOT MET, N/A scale); the score and date of the SPRS entry; the affirmation, signed and dated; and the record of each significant change since, with the decision whether it needed a new assessment.
- **Handling in the app.** As in Level 1 (decision 9 there): a Recurring Internal Audit of the Level 2 Controls each year, with the affirmation as a Document Requirement on the Compliance Boundary. See decision 7.

### 5.3 POA&M rules

- **Obligation.** A requirement found NOT MET can be put on the assessment POA&M only if 32 CFR 170.21 allows it; the POA&M must close out within 180 days of the initial assessment, by a closeout assessment (self-assessment for Final Level 2 (Self); C3PAO for Final Level 2 (C3PAO)) (AG p. 12-13 (4-5)). The Conditional status ends if the closeout does not happen. The operational plan of action of CA.L2-3.12.2 is a different document: it lists temporary deficiencies with milestones and has no 180-day limit; the guide says so (AG p. 14 (6), p. 212 (204)).
- **Outside the pinned sources.** Which practices may be on a POA&M, the minimum score that allows a Conditional status, and the rule that a practice weighted at the highest value, with one named exception, may not be on it, are in 32 CFR 170.21 and are not in the guides. From the author's knowledge: the minimum is 88 of 110 points, and SC.L2-3.13.11 (FIPS-validated cryptography) is the practice with a partial-point exception. Verify this before it is used; it decides which of the gaps below the organization may carry into an assessment, so it decides the order of the proposals in section 6.
- **Evidence needed.** A POA&M for every NOT MET requirement, with the reason, the remediation, the owner and the close-out date; proof the date is within 180 days of the initial assessment; and the closeout assessment record.
- **Handling in the app.** The Statement of Applicability marks a Requirement's status per System; the app has no POA&M. A Level 2 Control's finding with an action and a due date (the Document F finding and action) is the nearest object. Proposal 22 makes that link explicit for the operational plan of action. The assessment POA&M stays outside the app (decision 9).

### 5.4 FedRAMP-equivalent cloud for CUI (DFARS 252.204-7012)

- **Obligation.** A cloud service provider (CSP) that stores, processes or transmits CUI for the organization must meet the FedRAMP requirements of DFARS 252.204-7012 (the guide says "FedRAMP requirements"; whether Moderate or an equivalent is required is outside the pinned sources). A CSP that does not handle CUI need not. Every ESP service used to meet a requirement is in the assessment scope, and the OSA's own infrastructure that connects to the cloud is assessed too (SG p. 12 (10)). A non-cloud ESP that handles CUI is assessed as part of the scope.
- **What the Enterprise Controls do.** CTL-SR-002 requires a security review, an agreement on data locations and incident notice, a recorded split of responsibilities and an exit plan for every in-scope cloud service; CTL-SR-001 keeps an assurance record per provider and, since #538, tests that each supplier agreement has security terms. Neither requires the provider to hold a FedRAMP authorization, and neither names CUI. The split of responsibilities is the CRM the guide asks for, if it is kept for the practice-level requirements of this Level, and is therefore evidence for the SSP.
- **Gap and proposal.** No Control ties the cloud rule to CUI, and none of the proposals in section 6 changes that. Recommended: a parameter of CTL-SR-002, `cloud_assurance_for_cui = FedRAMP authorization or equivalent, per DFARS 252.204-7012`, applied when the service handles CUI (decision 10).
- **Evidence needed.** For every cloud service that handles CUI: the FedRAMP marketplace listing or authorization letter, the service's customer responsibility matrix and the SSP entry that includes it; for an ESP that is not a CSP, its assessment result; and an inventory of ESPs with the decision whether each is an ESP.

### 5.5 Flow-down to subcontractors

- **Obligation.** The guide's purpose is to protect information flow with subcontractors in a multi-tier supply chain (AG p. 10 (2)), and it says the eligibility rules of 170.16(b) and 170.17(b) apply to contracts and subcontracts (AG p. 9 (1)). The clause that makes the prime pass the requirement on (DFARS 252.204-7012(m) and 32 CFR 170.23) is outside the pinned sources.
- **What the Enterprise Controls do.** CTL-SR-001 and CTL-SR-002 manage provider assurance, and since #538 CTL-SR-001 tests that every in-scope supplier has a current agreement whose security terms include "conditions for subcontracting, with the same security terms passed on to subcontractors"; CTL-PS-002 sets confidentiality terms for external parties; CTL-PM-004 records contractual obligations. The #538 term is in the organization's agreement with its supplier and makes that supplier pass the same terms on. It does not say that the clause of DFARS 252.204-7012(m) must be in the organization's own subcontracts for a subcontractor that receives CUI, and nothing checks that the subcontractor holds a CMMC status at the level the prime contract requires.
- **Evidence needed.** A list of subcontractors that receive CUI, with the CMMC status each holds (or the evidence that none is required), the contract clause that flows the requirement down, and the date of the last check. The CUI that flows to the subcontractor is part of the information flow of AC.L2-3.1.3 (proposal 11).
- **Handling in the app.** Partly covered since #538: each supplier agreement must carry security terms and a subcontracting term. Still not covered: the DFARS clause in the organization's subcontracts and the CMMC status check; a gap of obligation, not of a practice. Recommended: extend the assurance record of CTL-SR-001 with a "CMMC status required and held" field for providers that receive CUI (decision 10, with 5.4).

### 5.6 Contract-specific and other obligations (outside the pinned sources)

DFARS 252.204-7012 also sets the incident reporting rule that IR.L2-3.6.2 relies on (reporting to DoD within 72 hours of discovery, image preservation for 90 days, malware submission, a medium assurance certificate to report). The guide does not state them, so proposal 20 marks them as outside the pinned sources. Marking of CUI follows the CUI registry and the contract; the guide's practices require markings but do not give the format (MP.L2-3.8.4).

## 6. Proposed changes

Twenty-two proposals. Proposals 1 to 8 are the Level 1 proposals ([cmmc-level-1.md](cmmc-level-1.md), proposals 1 to 8, same order), reused because the same change closes a Level 2 gap; each states what Level 2 adds to the Level 1 wording. Proposals 9 to 22 are new to Level 2. Each prefers a mapping correction or an extension of an existing Control (same owner, trigger and evidence, decidable in one test) before a new Control; new Controls are proposed where no existing owner and test fit. IDs of new Controls are provisional: the sibling crosswalks (#531, #532) may propose the same Control, and #525 merges duplicates into one proposal per Control. Parameter values are illustrative, as in the A.5-A.8 proposals. Extensions of Document F Controls (proposals 2, 6, 7, 12, 17 and 18, which touch CTL-SC-002, CTL-VR-001, CTL-SI-001, CTL-SC-001, CTL-AC-001, CTL-CM-001, CTL-CM-003 and CTL-CM-004) follow the product-owner decision in the README: applied locally and fed back to Document F's authors in [document-f-feedback.md](../document-f-feedback.md). "Test and evidence" is what a self-assessor or C3PAO would look at, and what the Control's owner keeps.

### Proposal 1. New Control: identification and authentication of users, processes and devices (Level 1 proposal 1)

- **Gap and Requirements.** No Control identifies processes acting for users, limits access to authorized processes and devices, or requires processes and devices to authenticate. AC.L2-3.1.1 [b], [e], [f]; IA.L2-3.5.1 [b]; IA.L2-3.5.2 [b], [c]; and, added at Level 2, IA.L2-3.5.5 [a], [b] (no period in which an identifier cannot be reused).
- **Affected Controls.** New `CTL-IA-003`, wording as in Level 1 proposal 1 (unique identifiers for every user, process and device recorded in `{identity_register}` against an owner; access refused without that authorization; authentication by a non-default credential or certificate; reconciliation with the directory, the service account list and the inventory of CTL-CM-002). Related and unchanged: CTL-IA-001, CTL-IA-002, CTL-AC-002, CTL-AC-005, CTL-CM-002.
- **Added at Level 2.** One clause: "an identifier that has been removed is not assigned to another person, process or device within `{identifier_reuse_period}`". Parameter: identifier_reuse_period = 3 years (illustrative; the guide leaves the period to the organization, AG p. 131 (123)).
- **Test and evidence.** Directory, service account and device exports; authentication configuration; a sample of each kind of identity; the reconciliation record; the list of reused identifiers (none).
- **Expected coverage after.** AC.L2-3.1.1, IA.L2-3.5.1, IA.L2-3.5.2 and IA.L2-3.5.5 Full.
- **Impact on mappings.** None on Annex A; other Frameworks may map to it.
- **Rationale and alternatives.** As in Level 1: device and process identity need different evidence and a different sample from CTL-IA-001; reuse of identifiers belongs with the register that holds the identifiers.

### Proposal 2. Extend CTL-SC-002: boundaries, public subnetworks and boundary monitoring (Level 1 proposal 2)

- **Gap and Requirements.** SC.L2-3.13.1 [a]-[d], [g], [h]: no definition of the external boundary, no monitoring or protection at boundaries; SC.L2-3.13.5 [a], [b]: no register of publicly accessible components and no required separation; SI.L2-3.14.6 [b], [c]: inbound and outbound traffic monitoring.
- **Affected Controls.** `CTL-SC-002` (Document F). References, unchanged: CTL-SC-003, CTL-AU-001, CTL-AU-002, CTL-SC-001, CTL-SC-006.
- **Proposed statement.** The addition of Level 1 proposal 2 (external boundary and each key internal boundary recorded in `{boundary_register}`, deny by default at every boundary including the external one, logging and alert triage, encryption across untrusted networks, every publicly reachable component in `{boundary_register}` and in a separated subnetwork), plus, added at Level 2: "inbound and outbound traffic at the external boundary and at each key internal boundary is monitored for attacks and indicators of attacks (firewall and flow records, intrusion detection or network detection), with alerts triaged under CTL-AU-002". Parameters added: boundary_register (as in Level 1), boundary_monitoring = firewall logs plus network detection at the external boundary, flow records at the key internal boundaries. Cells: the SaaS cell may no longer pass on a provider report alone; the customer allow-list (IP allow-list or Conditional Access named locations) is required, so deny by default holds at the external boundary of a SaaS service too.
- **Test and evidence.** Boundary diagram and register; rule base; firewall and detection configuration; a sample of boundary alerts and their triage; the separation of the public subnetwork.
- **Expected coverage after.** SC.L2-3.13.1 Full, SC.L2-3.13.5 Full (N/A when there is no public component, AG p. 18 (10)), SC.L2-3.13.6 Full (today Partial only, because the external boundary and the SaaS cell are not covered). SI.L2-3.14.6 stays Partial only: boundary traffic is CTL-SC-002's, system monitoring [a] CTL-AU-002's (decision 2).
- **Impact on mappings.** A.8.22 stays on CTL-SC-002; no Annex A item moves. Other Frameworks that map to CTL-SC-002 are checked at merge, since the statement is longer.
- **Rationale and alternatives.** As in Level 1: same owner (network engineering) and evidence; alternative a separate new Boundary protection Control (ID to be assigned in #525, since proposal 16 here uses `CTL-SC-008`).

### Proposal 3. New Control: external systems, with portable storage on external systems (Level 1 proposal 3)

- **Gap and Requirements.** No Control identifies and verifies connections to and use of external systems: AC.L2-3.1.20 [a]-[f]. Added at Level 2: AC.L2-3.1.21 [a]-[c], limits on portable storage devices that hold CUI when used on external systems.
- **Affected Controls.** New `CTL-AC-008`, wording as in Level 1 proposal 3 (an external-systems register with owner, purpose and approver; verification before enabling and at least every `{external_review_period}`; blocking or rule-based limiting of anything not in the register). Related and unchanged: CTL-SR-001, CTL-SR-002, CTL-AC-006, CTL-SC-002, CTL-SC-005, CTL-MP-001.
- **Added at Level 2.** One clause: "a portable storage device that holds CUI is used on an external system only as `{portable_storage_external_rules}` permit, which name the external systems allowed and require the device to be organization-issued and encrypted under CTL-MP-001, and every such use is recorded in the register". Parameter: portable_storage_external_rules = no use on any external system, except on systems of an organization with a signed agreement and with the device encrypted.
- **Test and evidence.** The register; firewall rules; agreements; device compliance reports; the record of portable storage use on external systems (none, or each use).
- **Expected coverage after.** AC.L2-3.1.20 Full; AC.L2-3.1.21 Full. The guide counts the company's own networks outside the assessment scope as external (AG p. 61 (53)); the register must list them.
- **Impact on mappings.** No Annex A item moves.
- **Rationale and alternatives.** As in Level 1. Portable storage on external systems is the use case of the same register, and a separate Control would duplicate the owner and test.

### Proposal 4. Extend CTL-PE-001: visitor monitoring and physical access devices (Level 1 proposal 4)

- **Gap and Requirements.** PE.L2-3.10.3 [b] visitor activity monitored; PE.L2-3.10.5 [a]-[c] physical access devices identified, controlled and managed as a set.
- **Affected Controls.** `CTL-PE-001` (local proposal #223). Wording as in Level 1 proposal 4 (visitor badge and monitoring by escort, camera or review of the visitor record; an inventory of keys, locks, combinations, door codes, badges and readers with the zone each opens; a lost device deactivated within `{access_device_sla}`; the inventory checked against the access lists every `{physical_access_review_period}`). Parameter: access_device_sla = 1 working day for badges, 5 for locks and combinations.
- **Test and evidence.** Access system, key and badge register, visitor log, camera sample, the last inventory check.
- **Expected coverage after.** PE.L2-3.10.3 Full; PE.L2-3.10.5 Full, subject to decision 11 (the readers and locks are OT, a Specialized Asset, which the assessor reviews through the SSP and does not assess against the practice; the inventory is still the evidence).
- **Impact on mappings.** None on Annex A (A.7.1-A.7.3 stay).
- **Rationale and alternatives.** As in Level 1.

### Proposal 5. Keep CMMC-SUP-01 as the Control for public information (Level 1 proposal 5)

- **Gap and Requirements.** No Enterprise Control states who may post, a review before posting, a review of published content or a removal procedure: AC.L2-3.1.22 [a]-[e].
- **Affected Controls.** `CMMC-L2-SUP-01` (import file of Level 2; PER_SYSTEM, mandatory) and `CMMC-SUP-01` (import file of Level 1). The texts are the same word for word apart from FCI and CUI. No Enterprise Control changes; CTL-SC-005 (Partial) stays a technical support.
- **Proposed change.** A mapping decision: map AC.L2-3.1.22 to `CMMC-L2-SUP-01` Full, as the import file does. Checked against AG p. 33-35 (25-27): the description covers who posts ([a]), procedures that keep CUI off public systems ([b]), review before posting ([c]), review of posted content ([d]) and removal and handling ([e]).
- **Expected coverage after.** AC.L2-3.1.22 Full (already Full by the Supplementary Control; no change to the verdict).
- **Impact on mappings.** None on Annex A. A Supplementary Control belongs to the Framework whose import file defines it, and a code owned by another Framework makes an import file invalid, so Level 1 cannot map to `CMMC-L2-SUP-01` nor Level 2 to `CMMC-SUP-01`. The Level 1 crosswalk advised #530 to reuse its Control; that is not possible without promoting the Control (decision 6).
- **Rationale and alternatives.** (a) Keep two Supplementary Controls with the same text, one per Framework (what exists, and a duplicate answer by the same owner for a System in both scopes, which CONTEXT.md's Compliance Boundary would then ask twice). (b) Promote one to an Enterprise Control (for example `CTL-SC-009`, Public information control), mapped by both Frameworks; recommended, and it is the same alternative the Level 1 crosswalk named. (c) Extend CTL-SC-005: rejected, as in Level 1.

### Proposal 6. Extend CTL-VR-001: flaw reporting, all severities, applications and triggered scans (Level 1 proposal 6)

- **Gap and Requirements.** SI.L2-3.14.1 [c]-[f]: no time to report flaws, no correction time for medium and low flaws; RA.L2-3.11.2 [c]-[e]: scans of applications, and scans when a new vulnerability is identified; RA.L2-3.11.3 [b]: remediation by risk for all ratings.
- **Affected Controls.** `CTL-VR-001` (Document F). References: CTL-CM-001, CTL-SI-002, new CTL-RA-002 (proposal 21).
- **Proposed statement.** The wording of Level 1 proposal 6 (every flaw from scans, advisories, drift reports and security tests reported within `{flaw_report_sla}`; corrected within `{remediation_sla}` by rating; a flaw that cannot be corrected in time allowed only as an enduring exception with documented mitigations, or as a temporary deficiency with a plan of action that shows corrective progress, AG p. 18 (10); a bare risk acceptance does not meet the Control), plus, added at Level 2: "the in-scope applications are scanned (application and dependency scanning) with the systems at least every `{scan_interval}`; a scan of the affected assets starts within `{new_vulnerability_scan_sla}` of a new vulnerability being identified for software they run; and the rating of a vulnerability follows the risk assessment of CTL-RA-002". Cutoffs removed explicitly: the critical-and-high-only remediation SLA of the current statement is replaced by the all-rating SLA below, and the Legacy cell no longer accepts "risk accepted by owner" as a pass; a vulnerability that cannot be fixed is an enduring exception with mitigations or a temporary deficiency with a plan of action (AG p. 12), and the cell's test checks for that entry. The SaaS, Azure, AWS and on-premises cell tests are extended to cover medium and low findings and application scans. Parameters: scan_interval = 7 days (unchanged); flaw_report_sla = 2 working days; remediation_sla = 14 days critical, 30 high, 90 medium, 180 low; new_vulnerability_scan_sla = 3 working days.
- **Test and evidence.** Scan reports for systems and applications, the triggered scan record for a recent advisory, flaw reports, patch records, plan-of-action entries for open flaws.
- **Expected coverage after.** SI.L2-3.14.1, RA.L2-3.11.2 and RA.L2-3.11.3 Full.
- **Impact on mappings.** A.8.8 stays on CTL-VR-001; other Frameworks get longer deadlines for lower severities, checked at merge.
- **Rationale and alternatives.** As in Level 1: same owner, trigger and evidence; the application scan is the same tool class and report.

### Proposal 7. Extend CTL-SI-001: scheduled scans and real-time scanning of external files (Level 1 proposal 7)

- **Gap and Requirements.** SI.L2-3.14.5 [a]-[c]: no scan frequency and no real-time scanning of files from external sources.
- **Affected Controls.** `CTL-SI-001` (Document F). Reference: CTL-MP-001.
- **Proposed statement.** As Level 1 proposal 7: "performs a full scan at least every `{full_scan_interval}`, and scans in real time every file from an external source (a download, an email attachment, a removable medium, a cloud sync) as it is downloaded, opened or executed". Parameter: full_scan_interval = 7 days. Added for SI.L2-3.14.2 and SI.L2-3.14.4 (both Partial only today): (1) the designated locations include the email and web gateways of CTL-SC-007 as well as every endpoint and server; (2) the Legacy cell's allow-listing, isolation and IPS substitute applies only to a platform on which no agent can run (not to a system for which an agent is merely inconvenient), is recorded per system in the exceptions record, and its test shows that the allow-list or IPS signature content is updated within `{agent_update_age}`; (3) the SaaS cell requires a compliant managed device for every user of the tenant, not only for administrators.
- **Test and evidence.** Agent console, scan results, a test file (EICAR) on download and on open.
- **Expected coverage after.** SI.L2-3.14.2, SI.L2-3.14.4 and SI.L2-3.14.5 Full.
- **Impact on mappings.** A.8.7 and A.8.1 stay on CTL-SI-001.
- **Rationale and alternatives.** As in Level 1.

### Proposal 8. Extend CTL-MP-001 to paper and other non-digital media (Level 1 proposal 8, needs decision 2 of that document)

- **Gap and Requirements.** MP.L2-3.8.1 [a], [c]: paper media holding CUI are physically controlled and securely stored; MP.L2-3.8.2 [a]: access to CUI on system media (paper included) limited to authorized users; MP.L2-3.8.3 [a]: paper is destroyed before disposal. CTL-MP-001 covers storage media; CTL-SI-003 covers paper archives and destruction but not control and storage of paper in use.
- **Affected Controls.** `CTL-MP-001`; reference `CTL-SI-003`.
- **Proposed change.** The clause of Level 1 proposal 8 ("paper and other non-digital media holding in-scope information are destroyed or redacted before disposal to the `{paper_destruction_standard}` of CTL-SI-003, with the destruction record kept") plus, added at Level 2: "and are kept under the same `{media_handling_rules}` as digital media (locked storage by Sensitivity Level, removal from site authorized and recorded, access limited to authorized users)".
- **Test and evidence.** A sample of paper stores and the destruction record; the media handling rules.
- **Expected coverage after.** MP.L2-3.8.1, MP.L2-3.8.2 and MP.L2-3.8.3 Full.
- **Impact on mappings.** As in Level 1: A.7.10, A.7.14 stay on CTL-MP-001, A.5.33 and A.8.10 on CTL-SI-003; it adds a cross-reference and does not move ownership of paper disposal.
- **Rationale and alternatives.** As in Level 1 (the extension; keep Partial and record a gap, which at Level 2 fails three practices; map to CTL-SI-003; a third Control).

### Proposal 9. New Control: logon and session controls

- **Gap and Requirements.** AC.L2-3.1.8 [a], [b] no limit on unsuccessful logon attempts; AC.L2-3.1.11 [a], [b] no defined conditions that end a user session and no automatic termination; SC.L2-3.13.9 [a]-[c] no inactivity period and no termination of network sessions.
- **Affected Controls.** New `CTL-AC-009` (provisional ID, family AC after CTL-AC-008; NIST AC-7, AC-12, SC-10). Related and unchanged: CTL-IA-001, CTL-AC-007 (the device lock of AC.L2-3.1.10 stays there), `CMMC-L2-SUP-02` (the notice).
- **Proposed content.**
  - Name: Logon and session controls.
  - Statement: Every in-scope system that authenticates users refuses further attempts for `{lockout_duration}`, or until an administrator unlocks the account, after `{logon_attempt_limit}` unsuccessful logon attempts within `{logon_attempt_window}`; a user session ends automatically on `{session_end_conditions}`; and the network connection of a communications session ends when the session ends or after `{network_inactivity_timeout}` of inactivity.
  - Parameters: logon_attempt_limit = 5; logon_attempt_window = 15 minutes; lockout_duration = 30 minutes; session_end_conditions = inactivity of 30 minutes for applications that hold CUI, the end of the working day for administrative sessions, and loss of device compliance; network_inactivity_timeout = 30 minutes (VPN, remote desktop and administrative sessions).
  - Behaviour PREVENTIVE; domain group Identity and access; owner Head of identity and access management; NIST SP 800-53 Rev. 5 AC-7, AC-12, SC-10; NIS2 Art. 21(2) point (i) (to verify).
- **Test and evidence.** Lockout settings exported per platform; a test account locked out and unlocked; the session and VPN timeout settings; a sample of sessions ended.
- **Expected coverage after.** AC.L2-3.1.8, AC.L2-3.1.11 and SC.L2-3.13.9 Full.
- **Impact on mappings.** No Annex A item moves (A.8.5 stays on CTL-IA-001).
- **Rationale and alternatives.** Extending CTL-IA-001 was rejected: it tests the strength of the factors, not the failure and session rules, and the evidence is a platform setting. Extending CTL-AC-007 was rejected: it owns the device lock (AC.L2-3.1.10) and the clear desk rule, not account and network sessions. Remaining gap: none.

### Proposal 10. New Control: authenticator management

- **Gap and Requirements.** IA.L2-3.5.4 [a] replay-resistant authentication for network access to all accounts; IA.L2-3.5.7 [a]-[d] password complexity and change of characters; IA.L2-3.5.8 [a], [b] reuse; IA.L2-3.5.9 [a] temporary passwords; IA.L2-3.5.10 [a], [b] passwords cryptographically protected in storage and transit; IA.L2-3.5.11 [a] obscured feedback.
- **Affected Controls.** New `CTL-IA-004` (provisional ID, family IA after CTL-IA-003 of proposal 1; NIST IA-5, IA-2(8), IA-6). Related and unchanged: CTL-IA-001, CTL-IA-002, CTL-SC-001.
- **Proposed content.**
  - Name: Authenticator management.
  - Statement: Passwords and other authenticators of in-scope systems meet `{password_rules}` (a minimum length and complexity, at least `{changed_characters}` characters changed in a new password, and no reuse of the last `{password_history}` passwords); a temporary password must be changed at first use; passwords are stored only as salted hashes from an approved algorithm and sent only over an encrypted channel; the entry of an authenticator is obscured on screen; and network access to every account, privileged or not, uses a replay-resistant mechanism from `{replay_resistant_methods}`.
  - Parameters: password_rules = at least 14 characters, or a passphrase; a blocklist of known-breached passwords; changed_characters = 4; password_history = 24; replay_resistant_methods = phishing-resistant passkeys or smart cards, or protocols with a nonce or timestamp (for example Kerberos, TLS client certificates).
  - Behaviour PREVENTIVE; owner Head of identity and access management; NIST IA-5, IA-2(8), IA-6; NIS2 Art. 21(2) point (j) (to verify).
- **Cell correction to CTL-IA-001 (IA.L2-3.5.3).** The on-premises cell is changed so that interactive logon to servers uses MFA (no password-only internal logon with compensating network controls), and its test covers local and network logon of privileged accounts and network logon of non-privileged accounts; the Legacy cell's test also requires MFA at the jump server for every privileged and non-privileged network session. Fed back to Document F's authors. IA.L2-3.5.3 is Partial only today because these two cells are weaker than the statement.
- **Test and evidence.** Password policy export per directory; a new-password test that fails the rule; the stored hash type; the temporary password test; sign-in screens; the replay-resistance of each method.
- **Expected coverage after.** IA.L2-3.5.3, 3.5.4, 3.5.7, 3.5.8, 3.5.9, 3.5.10 and 3.5.11 Full.
- **Impact on mappings.** No Annex A item moves; A.5.17 stays with its current Control.
- **Rationale and alternatives.** Extending CTL-IA-001 (sign-in factors) mixes two tests; CTL-IA-002 is workload secrets. The password rules are one platform setting set and one evidence file. Note on parameters: a published guideline that departs from composition rules exists (NIST SP 800-63B); the practice text still asks for complexity, so the parameter keeps a minimum complexity and the blocklist. Remaining gap: none. Needs decision 12 (parameter values).

### Proposal 11. Extend CTL-RA-001 and CTL-SC-005: CUI markings and CUI flow

- **Gap and Requirements.** AC.L2-3.1.3 [e]: the flow of CUI is enforced to its approved sources and destinations (CTL-SC-005's DLP blocks only `{dlp_block_scope}` and alerts on the rest); MP.L2-3.8.4 [a], [b]: media marked with CUI markings and distribution limitations (CTL-RA-001 labels by classification, not by CUI category).
- **Affected Controls.** `CTL-RA-001` (local proposal) and `CTL-SC-005` (local proposal). References, unchanged: CTL-MP-001, CTL-SC-002, CTL-AC-005.
- **Proposed statement.** CTL-RA-001 adds: "information that is CUI is marked with its CUI category and the distribution limitation the contract or the CUI registry requires, on the item and on any medium that holds it, under `{cui_marking_rules}`". CTL-SC-005 adds: "the flow of CUI is limited to the sources and destinations (networks, people, devices and interconnected systems) listed with their authorizations in `{cui_flow_register}`, and data leakage prevention blocks, not only alerts, on CUI sent to any other destination or channel, whatever the Sensitivity Level of the item (the `{dlp_block_scope}` and `{dlp_scope}` cutoffs, which stop at the highest level or at Sensitive and above, do not limit CUI)". Parameters: cui_marking_rules = the marking guide for the CUI categories in the contract; cui_flow_register = the register kept with the transfer register of CTL-SC-005. Both depend on decision 1 (how CUI is classified).
- **Test and evidence.** The marking guide; a sample of marked documents and media; the flow register; a DLP block test with a CUI sample.
- **Expected coverage after.** AC.L2-3.1.3 Full; MP.L2-3.8.4 Full.
- **Impact on mappings.** A.5.12, A.5.13 stay on CTL-RA-001; A.5.14, A.8.12 on CTL-SC-005. Other Frameworks get a longer statement on two Controls.
- **Rationale and alternatives.** The marking is a labelling rule; the flow is a transfer rule; each stays with its owner. A single new "CUI handling" Control was considered and rejected: it would duplicate the labelling owner and the DLP owner and its test would cover two disciplines.

### Proposal 12. Extend CTL-SC-001: CUI scope, FIPS-validated cryptography, backups and session authenticity

- **Gap and Requirements.** SC.L2-3.13.8 [a]-[c] cryptographic mechanisms or alternative physical safeguards for CUI in transit; SC.L2-3.13.15 [a] authenticity of sessions; SC.L2-3.13.16 [a] CUI at rest; MP.L2-3.8.9 [a] confidentiality of backup CUI at the storage location. CTL-SC-001's `encryption_scope = confidential and above` is not a Sensitivity Level name, as in decision 3 of the Level 1 crosswalk.
- **Affected Controls.** `CTL-SC-001` and `CTL-SC-004` (Document F). Related: CTL-CP-001, `CMMC-L2-SUP-03`.
- **Proposed statement.** Current: Data classified {encryption_scope} is encrypted at rest with approved algorithms and in transit with TLS version {min_tls} or higher. Proposed: add "including its backups at the storage location; where the data is CUI the cryptographic modules are those recorded as FIPS-validated under CMMC-L2-SUP-03; transmission that is not encrypted is allowed only where an alternative physical safeguard listed in `{physical_safeguards}` protects it; and the authenticity of each session is protected by validated certificates or mutual authentication". Cutoff removed explicitly: encryption_scope = all CUI and its backups, whatever its Sensitivity Level (not 'confidential and above'; decision 1). CTL-SC-004 is extended so its statement covers keys for every cryptographic use of in-scope systems (VPN, TLS and certificate keys included) and its SaaS cell loses the classification cutoff ('where classification requires'); the cells of CTL-SC-001 are extended to test backup encryption (Azure and AWS backup vaults, the enterprise backup platform, tape), and the Legacy cell's TLS-terminating proxy counts only if the segment is listed as an alternative physical safeguard in `{physical_safeguards}`, otherwise it is an enduring exception with mitigations. Parameters: encryption_scope as above; physical_safeguards = a protected distribution system or a locked room for a cable between two secured rooms.
- **Test and evidence.** Encryption settings and the backup encryption setting; the cipher list on a sample endpoint; the certificate validation test; the list of alternative safeguards, if any.
- **Expected coverage after.** SC.L2-3.13.8, SC.L2-3.13.10, SC.L2-3.13.15, SC.L2-3.13.16 and MP.L2-3.8.9 Full. SC.L2-3.13.11 stays with the Supplementary Control.
- **Impact on mappings.** A.8.24 stays on CTL-SC-004 and A.8.1, A.5.14 on their Controls. Feed back to Document F's authors.
- **Rationale and alternatives.** One owner (platform or security engineering) and a single test: the encryption settings. Alternative: promote `CMMC-L2-SUP-03` to an Enterprise Control and map these four to it (decision 6 covers the same question for SUP-01).

### Proposal 13. Audit records: extend CTL-AU-001, add CTL-AU-003

- **Gap and Requirements.** AU.L2-3.3.1 [a], [b], [d] no event types or record content specified; AU.L2-3.3.2 [a], [b] no user attribution; AU.L2-3.3.3 [a]-[c] no review and update of logged events; AU.L2-3.3.4 [a]-[c] no alert when logging fails; AU.L2-3.3.5 [b] no correlation; AU.L2-3.3.6 [a], [b] no reduction and reporting; AU.L2-3.3.8 [a], [d]-[f] no protection of access to audit information and tools; AU.L2-3.3.9 [a], [b] no limit on managing logging; SI.L2-3.14.7 [a] authorized use not defined for the identification of unauthorized use.
- **Affected Controls.** `CTL-AU-001` (Document F) extended; new `CTL-AU-003` (provisional ID, family AU after CTL-AU-002; NIST AU-3, AU-5, AU-6, AU-7, AU-9, AU-12). Related, unchanged: CTL-AU-002, CTL-PM-002, CTL-SC-002.
- **Proposed content.**
  - CTL-AU-001 adds: "the event types to be logged are specified per system in `{audit_event_types}`, and every audit record carries the unique identity of the user or process, the event type, the date and time, the source and the outcome". Parameter: audit_event_types = sign-ins, privilege use, account and permission changes, security configuration changes, access to CUI and the events of security functions.
  - CTL-AU-003, name Audit review, protection and management. Statement: Audit logs and logging tools of in-scope systems are protected from unauthorized access, modification and deletion; management of audit logging (switching it off, changing what is logged, deleting records) is limited to the members of `{audit_admin_group}`; the logged event types are reviewed at least every `{event_review_interval}` and updated after an incident, a new threat or a system change; the owner is alerted within `{logging_failure_alert_sla}` when a log source stops sending or the log platform fails; the platform reduces and reports on audit records on demand and correlates records from different sources for review; and use of the system outside `{authorized_use_rules}` is identified from them.
  - Cutoff removed explicitly: the high-severity-only triage SLA of CTL-AU-002 does not limit CTL-AU-003, whose review covers audit records and alerts of every severity. Cells: the per-environment tests of CTL-AU-001 are extended to compare a sample of system clocks with `{time_source}` (AU.L2-3.3.7 is Partial only today because no cell tests synchronisation). Parameters: audit_admin_group = a named group of the security operations team; event_review_interval = 12 months; logging_failure_alert_sla = 1 hour; authorized_use_rules = the acceptable use rules of CTL-PM-002.
  - Behaviour DETECTIVE; domain group Protection; owner Head of security operations; NIST AU-3, AU-5, AU-6, AU-7, AU-9; NIS2 Art. 21(2) points (b), (f) (to verify).
- **Test and evidence.** Audit policy export; a sample record with all fields; log platform permissions; a test of a stopped source and the alert; a correlation search; a report.
- **Expected coverage after.** AU.L2-3.3.1, AU.L2-3.3.2 and AU.L2-3.3.7 Full by CTL-AU-001; AU.L2-3.3.3, 3.3.4, 3.3.5, 3.3.6, 3.3.8, 3.3.9 and SI.L2-3.14.7 Full by CTL-AU-003.
- **Impact on mappings.** A.8.15 stays on CTL-AU-001, A.8.16 on CTL-AU-002; no Annex A item moves. CTL-AU-001 integrity protection and CTL-AU-003 access protection overlap on AU.L2-3.3.8 [b], [c]; the Control for the practice is CTL-AU-003.
- **Rationale and alternatives.** CTL-AU-002 (owner: security operations) tests alert triage and use cases, not the log platform's protection and management; adding all of this to CTL-AU-001 would make it a seven-part Control with two owners. Remaining gap: none.

### Proposal 14. Extend CTL-AC-006: remote access monitoring, privileged remote commands, split tunnelling, mobile devices and alternate sites

- **Gap and Requirements.** AC.L2-3.1.12 [d] remote sessions monitored; AC.L2-3.1.13 [a], [b] encryption for every remote method with FIPS-validated modules (AG p. 51 (43)); AC.L2-3.1.15 [a]-[d] privileged commands and security-relevant information authorized for remote use; AC.L2-3.1.18 [c] mobile device connections monitored and logged; PE.L2-3.10.6 [b] safeguards for CUI at alternate work sites enforced; SC.L2-3.13.7 [a] split tunnelling.
- **Affected Controls.** `CTL-AC-006` (local proposal). Related, unchanged: CTL-PE-004, CTL-AC-001, CTL-SC-006, CTL-AU-001, `CMMC-L2-SUP-03`.
- **Proposed statement.** Add to the statement: "every remote access session is encrypted with the FIPS-validated modules recorded under CMMC-L2-SUP-03 and is logged to CTL-AU-001 and monitored for use outside the remote working rules; privileged commands and security-relevant information that may be run or read remotely are listed in `{remote_privileged_scope}` and authorized per person; a remote device cannot keep a connection to in-scope systems and to the internet at the same time (split tunnelling disabled); each connection of a mobile device is authorized by its device compliance and logged; and the safeguards for CUI at an alternate work site in `{remote_working_rules}` (screen privacy, no printing, paper locked away, no personal storage) are acknowledged by the person and spot-checked at least every `{alt_site_check_interval}`". Parameters: remote_privileged_scope = administration of identity, firewall, logging and backup systems, and read access to security configuration and logs, only through the jump server; alt_site_check_interval = 12 months (a check of the home work set-up, by questionnaire or by video).
- **Test and evidence.** VPN and gateway logs, the monitoring rule, the remote privileged list, the VPN configuration showing no split tunnel, mobile device compliance logs, the acknowledgements and the spot checks.
- **Expected coverage after.** AC.L2-3.1.12, 3.1.13, 3.1.15, 3.1.18, PE.L2-3.10.6 and SC.L2-3.13.7 Full. AC.L2-3.1.14 stays Full.
- **Impact on mappings.** A.6.7 and A.8.20 stay on their Controls; no Annex A item moves. The A.5-A.8 proposals' own review of CTL-AC-006 (#225) is unchanged.
- **Rationale and alternatives.** Same owner and the same remote path: every item is a property of the remote session, which is the evidence. Alternatives: a separate remote privileged access Control (rejected: the jump server of CTL-AC-001 is the same path); extending CTL-PE-004 for mobile devices (rejected: its test is device enrolment, not the connection log).

### Proposal 15. Extend CTL-SC-006: wireless access

- **Gap and Requirements.** AC.L2-3.1.16 [a], [b] wireless access points identified and access authorized; AC.L2-3.1.17 [a], [b] wireless access protected with authentication and encryption.
- **Affected Controls.** `CTL-SC-006` (local proposal). Related: CTL-SC-002, CTL-AC-006.
- **Proposed statement.** Add: "wireless networks that reach in-scope systems are listed with their access points in `{network_service_baseline}`, each is authorized by the network owner before use, and each requires authentication (WPA2 or WPA3 Enterprise, or certificates) and encryption". Parameter: wireless_standard = WPA3 Enterprise, or WPA2 Enterprise with AES, with certificate validation by the client.
- **Test and evidence.** The access point list, controller configuration, a scan for unauthorized access points, the authorization record.
- **Expected coverage after.** AC.L2-3.1.16 and AC.L2-3.1.17 Full. Guest wireless that is separated from the in-scope networks is out of scope for these two practices (SG p. 10 (8)).
- **Impact on mappings.** A.8.20 stays on CTL-SC-003 and A.8.21 on CTL-SC-006.
- **Rationale and alternatives.** Wireless is a network service with the same owner, record and monitoring as the services already named in CTL-SC-006.

### Proposal 16. New Control: mobile code and VoIP

- **Gap and Requirements.** SC.L2-3.13.13 [a], [b] mobile code controlled and monitored; SC.L2-3.13.14 [a], [b] VoIP controlled and monitored.
- **Affected Controls.** New `CTL-SC-008` (provisional ID, family SC after CTL-SC-007; NIST SC-18, SC-19). Related: CTL-SC-007 (web filtering), CTL-SC-002, CTL-AU-001, CTL-SC-006.
- **Proposed content.**
  - Name: Mobile code and voice over IP.
  - Statement: The mobile code technologies (scripts and active content in browsers, documents and email; macros; browser extensions) and the VoIP technologies that in-scope systems use are listed with the types allowed in `{mobile_code_and_voip_register}`; types not on it are blocked; their use is monitored by logs sent to CTL-AU-001; VoIP runs on a separate voice network or is encrypted, and its call servers are recorded as boundary components under CTL-SC-002; and the register is reviewed at least every `{mobile_code_review_period}`.
  - Parameters: register = the mobile code and VoIP register; mobile_code_review_period = 12 months.
  - Behaviour PREVENTIVE; owner Head of network engineering; NIST SC-18, SC-19; NIS2 Art. 21(2) point (e) (to verify).
- **Test and evidence.** The register, the macro and script policy, the VoIP network design, a blocked sample from the logs.
- **Expected coverage after.** SC.L2-3.13.13 and SC.L2-3.13.14 Full.
- **Impact on mappings.** None on Annex A; CTL-SC-007 stays web filtering.
- **Rationale and alternatives.** A Control has to have one owner and one test; mobile code and VoIP are different technologies with one control pattern (list, allow, block, log), and no existing Control has that. Two Controls were considered, and rejected for two practices of two objectives each.

### Proposal 17. Extend CTL-AC-001: security functions, non-privileged accounts and management separation

- **Gap and Requirements.** AC.L2-3.1.5 [c], [d] security functions identified and access authorized; AC.L2-3.1.6 [a], [b] non-privileged accounts for nonsecurity functions; AC.L2-3.1.7 [a], [d] privileged functions defined, and their execution captured in audit logs; SC.L2-3.13.3 [a]-[c] user functionality separated from system management functionality.
- **Affected Controls.** `CTL-AC-001` (Document F). References: CTL-AC-005, CTL-AU-001, CTL-AC-006.
- **Proposed statement.** Current: Privileged access is granted only to authorized individuals, is time-bound, requires phishing-resistant authentication, and is reviewed at least every {review_period}. Proposed: add "privileged access includes access to the security functions of in-scope systems and to the privileged functions listed in `{security_functions}`; every holder of privileged access also has an ordinary account and uses it for everything that is not a security function; management interfaces are reachable only from the management network or the jump server, separate from user functionality; and execution of privileged functions is logged under CTL-AU-001". The per-environment tests of CTL-AC-001 are extended to check each administrator's second, ordinary account and the reachability of management interfaces, in the Legacy cell through the jump server. Parameter: security_functions = administration of identity, logging, endpoint protection, firewall and key management, and the creation of accounts and permissions.
- **Test and evidence.** The security function list; a sample of administrators and their two accounts; management interface reachability test; log sample of privileged function use.
- **Expected coverage after.** AC.L2-3.1.5, 3.1.6, 3.1.7 and SC.L2-3.13.3 Full.
- **Impact on mappings.** A.8.2 stays on CTL-AC-001. Feed back to Document F's authors.
- **Rationale and alternatives.** One Control, owner and test: privileged use. CTL-AC-005 stays the role model for ordinary access.

### Proposal 18. Extend CTL-CM-001, CTL-CM-003 and CTL-CM-004: least functionality, change security impact and access, user-installed software

- **Gap and Requirements.** CM.L2-3.4.4 [a] security impact analysis before a change; CM.L2-3.4.5 [a]-[d], [f] physical and logical access restrictions for changes defined, documented, approved and enforced (CTL-SA-003 covers part of the logical side); CM.L2-3.4.6 [a] essential capabilities defined; CM.L2-3.4.7 [d]-[f], [m]-[o] essential functions and services defined and the rest restricted; CM.L2-3.4.9 [c] installation of software by users monitored.
- **Affected Controls.** `CTL-CM-001`, `CTL-CM-003`, `CTL-CM-004` (Document F). References: CTL-SA-003, CTL-PE-001, CTL-SC-002.
- **Proposed statement.** CTL-CM-001 adds: "the baseline defines the essential programs, functions, ports, protocols and services of each resource, and nonessential ones are disabled or blocked". CTL-CM-003 adds: "the security impact of every change is analysed before approval, and the physical and logical access restrictions for making changes are defined, documented, approved and enforced `{change_access_rules}`". CTL-CM-004 adds: "software installation by users is controlled by `{user_install_policy}`, and every attempt is logged and reviewed". For CM.L2-3.4.2 (Partial only today): CTL-CM-001 adds "deviations from the baseline are corrected or blocked, not only detected"; the SaaS, on-premises and Legacy cells' tests show enforcement (policy deny, automatic reapplication or a blocking control) instead of a scan or a signed checklist, and where the Legacy platform cannot enforce, the deviation is an enduring exception with mitigations in the security plan. For CM.L2-3.4.8 and CM.L2-3.4.3 (Partial only today): the Azure and AWS cells of CTL-CM-004 enforce an application execution policy at runtime, not only a deployment-time image or registry check (Defender for Cloud adaptive application controls, Azure Policy guest configuration or an application-control policy such as App Control or AppLocker on VMs, an SSM-distributed allow-list or equivalent on EC2, and an admission or runtime policy on containers), and their tests sample running processes against the approved catalog; the cells of CTL-CM-003 add detection of changes made outside the pipeline (Azure Activity Log and Resource Graph compared with pipeline runs, as the AWS cell already does with CloudTrail), tested on a sample of resources. The same runtime tests carry CM.L2-3.4.7 and CM.L2-3.4.9 [c] (installs monitored). Parameters: change_access_rules = who may make a change to what, from where and in which window; user_install_policy = administrators only, or a catalog of approved applications users can install themselves.
- **Test and evidence.** Baseline exports showing disabled services; a change record with its impact analysis; the change access rules; the install policy and the install attempt log.
- **Expected coverage after.** CM.L2-3.4.4, 3.4.5, 3.4.6, 3.4.7 and 3.4.9 Full, and CM.L2-3.4.2, CM.L2-3.4.3 and CM.L2-3.4.8 Full. CM.L2-3.4.1 stays Partial only (baseline in CTL-CM-001, inventory in CTL-CM-002; decision 2).
- **Impact on mappings.** A.8.9, A.8.32 stay on CTL-CM-001 and CTL-CM-003; feed back to Document F's authors.
- **Rationale and alternatives.** Each addition is in the owner's existing scope and the same evidence file. A single "least functionality" Control was considered and rejected: it would duplicate the baseline.

### Proposal 19. Extend CTL-MA-001: maintenance tools, diagnostic media, CUI sanitising and nonlocal maintenance

- **Gap and Requirements.** MA.L2-3.7.2 [a] maintenance tools controlled; MA.L2-3.7.3 [a] equipment that leaves for repair is sanitised of CUI (CTL-MA-001 allows a supplier under a confidentiality agreement instead, which does not meet the objective); MA.L2-3.7.4 [a] media with diagnostic and test programs checked for malicious code; MA.L2-3.7.5 [a], [b] MFA to start a nonlocal maintenance session and its end.
- **Affected Controls.** `CTL-MA-001`. References: CTL-MP-001, CTL-IA-001, CTL-SI-001, CTL-PS-002.
- **Proposed statement.** Add: "maintenance tools and diagnostic media are approved before use, inspected for modification and checked for malicious code before they are connected to in-scope systems; equipment that holds CUI is sanitised to `{sanitisation_standard}` before it leaves for repair, and a confidentiality agreement is not an alternative for CUI; and a remote maintenance session starts only after multi-factor sign-in under CTL-IA-001 and ends with removal of the access when the job is complete".
- **Test and evidence.** The approved tool list, the malware check record, a repair record with the sanitisation result, the remote session log.
- **Expected coverage after.** MA.L2-3.7.2, 3.7.3, 3.7.4 and 3.7.5 Full.
- **Impact on mappings.** A.7.13 stays on CTL-MA-001.
- **Rationale and alternatives.** Same owner, trigger (a maintenance job) and evidence.

### Proposal 20. New Control: reporting of incidents that affect CUI

- **Gap and Requirements.** IR.L2-3.6.2 [c], [e]: the authorities to be told of an incident that affects CUI, and notifying them. CTL-IR-002 reports significant incidents to a competent authority within 24 hours (early warning) and 72 hours (notification), the NIS2 pattern, with a "significant incident" test; the DoD rule is a different trigger (any incident that affects covered information), a different authority and its own obligations.
- **Affected Controls.** New `CTL-IR-004` (provisional ID, family IR after CTL-IR-003) and an extension of `CTL-IR-001` (Document F; fed back). Related and unchanged: CTL-IR-002, CTL-IR-003 (its post-incident review applies to high severity only, so it is not used for CUI incidents).
- **Extension of CTL-IR-001 (IR.L2-3.6.1 and IR.L2-3.6.3, Partial only today).** Add to the statement: "the approved incident process includes preparation, detection, analysis, containment, recovery and user response activities, and the exercise every `{ir_exercise_interval}` covers an incident that affects in-scope CUI". The cells of the SaaS, Azure platform and workload and on-premises environments are changed so that their test requires the exercise record in the period, not only an existing playbook, record or contact.
- **Proposed content.**
  - Name: Reporting of incidents that affect CUI.
  - Statement: Every incident that affects CUI is recorded, tracked and documented in the incident record; the authorities (for a DoD contract, DoD through its reporting portal, and the contracting officer where the contract says so) and the officials to be told are listed in `{incident_reporting_register}`; they are told within `{contract_reporting_deadline}` of discovery; the report, and where the contract requires them the images and malware samples, are kept for `{evidence_retention_period}`; and the register is reviewed at least every `{reporting_review_period}` and when a contract changes.
  - Parameters: contract_reporting_deadline = 72 hours of discovery; evidence_retention_period = 90 days; reporting_review_period = 12 months. The two values come from DFARS 252.204-7012(c), which is outside the pinned sources, as are the requirement for a medium assurance certificate to report and the submission of malicious software; check them against the contract.
  - Behaviour CORRECTIVE; owner Head of security operations; NIST SP 800-53 Rev. 5 IR-6; NIS2: none.
- **Test and evidence.** The reporting register, the incident record of an exercise (a CUI scenario) with the time of discovery and the time of report, the retained images.
- **Expected coverage after.** IR.L2-3.6.1, IR.L2-3.6.2 and IR.L2-3.6.3 Full.
- **Impact on mappings.** CTL-IR-002 and its NIS2 mapping stay as they are; the two Controls share the incident record of CTL-IR-001.
- **Rationale and alternatives.** Extending CTL-IR-002 would put a contract-based trigger and a statutory one in one statement with different owners of the deadline. Alternative: a parameter set for CTL-IR-002 per contract, rejected because its "significant incident" test would exclude the incidents the DoD requires reported.

### Proposal 21. New Control: risk assessment of in-scope systems

- **Gap and Requirements.** RA.L2-3.11.1 [a], [b]: no Control sets the frequency and assesses the risk to operations, assets and individuals from operating a CUI system. CTL-SA-001 records a risk assessment at project start only.
- **Affected Controls.** New `CTL-RA-002` (provisional ID, family RA after CTL-RA-001). Related: CTL-SA-001, CTL-PM-003 (risk owners), CTL-IR-003, CTL-VR-001 (proposal 6 uses its ratings).
- **Proposed content.**
  - Name: Risk assessment of in-scope systems.
  - Statement: The risk to operations (mission, functions, image and reputation), assets and individuals from operating each in-scope system is assessed at least every `{risk_assessment_interval}` and after a significant change, by `{risk_method}`, against the system boundary of its security plan; each risk has an owner and a recorded decision, and the results are reported to `{risk_report_recipients}`.
  - Parameters: risk_assessment_interval = 12 months; risk_method = the approved risk method of the ISMS (the Risk Analysis of the System); risk_report_recipients = the ISMS management review.
  - Behaviour PROACTIVE; owner Chief information security officer; NIST SP 800-53 Rev. 5 RA-3; ISO/IEC 27001:2022 clauses 6.1.2 and 8.2 (outside Annex A); NIS2 Art. 21(2) point (a) (to verify).
- **Test and evidence.** The risk assessment of a sample System and its date, the risk register entries with owners, the management review minutes.
- **Expected coverage after.** RA.L2-3.11.1 Full.
- **Impact on mappings.** None on Annex A; the app's System-level Risk Analysis is the natural evidence and its link to a Control is the question for #525.
- **Rationale and alternatives.** ISO 27001 treats risk assessment as a management system clause, not an Annex A control, so the base Control Library has none; the NIST requirement is a periodic activity with an owner and a test, which is what a Control is. Alternative: map RA.L2-3.11.1 to a Supplementary Control; rejected as the same Control in a different place.

### Proposal 22. Extend CTL-CA-001: the operational plan of action

- **Gap and Requirements.** CA.L2-3.12.2 [a]-[c]: deficiencies and vulnerabilities identified, a plan of action developed and implemented. CTL-CA-001 tracks the nonconformities its reviews find; CTL-CA-003 tracks policy deviations; vulnerabilities are CTL-VR-001's. No Control states a plan of action with milestones that covers all of them.
- **Affected Controls.** `CTL-CA-001` (local proposal #221). References: CTL-CA-003, CTL-VR-001, CTL-IR-003.
- **Proposed statement.** Add: "every nonconformity, assessment finding, policy deviation and vulnerability not corrected within its deadline has an entry in the operational plan of action with its cause, milestones, owner, status and the date of its last review; an entry open longer than `{poa_review_interval}` is reviewed by `{review_recipient}`; an entry is closed only when the correction is verified; and a deficiency that cannot be corrected is recorded as an enduring exception with its mitigations in the security plan, not as a risk acceptance alone". Parameter: poa_review_interval = 90 days. For CA.L2-3.12.1 (Partial only today): the parameter control_coverage_cycle is at most 12 months for every control that protects CUI Assets, and the 'longer risk-based cycle' option does not apply to them (periodically means at most one year, AG p. 14).
- **Test and evidence.** The plan of action with milestones and the progress of a sample of entries; the closure verification; the enduring exception entries in the security plan.
- **Expected coverage after.** CA.L2-3.12.1 and CA.L2-3.12.2 Full. The operational plan of action is not the assessment POA&M and has no 180-day limit (section 5.3).
- **Impact on mappings.** A.5.35 and A.5.36 stay on CTL-CA-001; the Level 1 flaw rule (proposal 6) uses the same entries.
- **Rationale and alternatives.** CTL-CA-001 already tracks nonconformities to closure with an owner; the change widens the sources and adds the milestones. A new Control was considered and rejected as a second tracker.

## 7. Counts

### 7.1 Requirements (practices)

| Verdict | Practices |
| --- | --- |
| Full | 25 (19 by an Enterprise Control, 6 by a Supplementary Control) |
| Partial only | 58 |
| Gap (no Control) | 25 |
| Pending | 2 |
| **Total** | **110** |

The import file's own verdicts (43 practices with a FULL mapping) are against Annex A items and are not comparable; section 2.3.

By family:

| Family | Practices | Full | Partial only | Gap | Pending | Objectives |
| --- | --- | --- | --- | --- | --- | --- |
| AC Access Control | 22 | 7 | 9 | 6 | 0 | 70 |
| AT Awareness and Training | 3 | 3 | 0 | 0 | 0 | 9 |
| AU Audit and Accountability | 9 | 0 | 4 | 5 | 0 | 29 |
| CM Configuration Management | 9 | 0 | 8 | 1 | 0 | 44 |
| IA Identification and Authentication | 11 | 1 | 5 | 5 | 0 | 25 |
| IR Incident Response | 3 | 0 | 3 | 0 | 0 | 14 |
| MA Maintenance | 6 | 2 | 3 | 1 | 0 | 10 |
| MP Media Protection | 9 | 4 | 5 | 0 | 0 | 15 |
| PS Personnel Security | 2 | 2 | 0 | 0 | 0 | 4 |
| PE Physical Protection | 6 | 2 | 4 | 0 | 0 | 16 |
| RA Risk Assessment | 3 | 0 | 2 | 1 | 0 | 9 |
| CA Security Assessment | 4 | 1 | 2 | 0 | 1 | 14 |
| SC System and Communications Protection | 16 | 2 | 7 | 6 | 1 | 41 |
| SI System and Information Integrity | 7 | 1 | 6 | 0 | 0 | 20 |
| **Total** | **110** | **25** | **58** | **25** | **2** | **320** |

### 7.2 Assessment objectives

| Objectives | Count |
| --- | --- |
| In Full practices | 61 |
| Covered, in Partial-only practices | 94 |
| Open, in Partial-only practices | 107 |
| In Gap practices | 51 |
| In Pending practices | 7 |
| **Total** | **320** |

Only the objectives in Full practices count toward a MET practice; covered objectives in a Partial-only practice do not, because one open objective fails the practice. The total of 320 equals the sum of the per-practice counts in section 3 (320).

### 7.3 Controls

| Enterprise Controls | Count |
| --- | --- |
| Full for at least one practice | 12 |
| Partial for at least one practice, Full for none | 26 |
| No match | 30 |
| **Total** | **68** |

The six Supplementary Controls are each Full for one practice (section 4); they are not in the 68.

### 7.4 After the proposals

If all 22 proposals in section 6 are accepted and the decisions in section 8 go as recommended, 104 practices are Full, 3 stay Partial only because the practice is split between two Controls and no proposal merges them (CM.L2-3.4.1, PE.L2-3.10.2 and SI.L2-3.14.6; decision 2), 1 stays a Gap (SC.L2-3.13.4, shared resources, decision 5) and 2 stay pending (CA.L2-3.12.3 and SC.L2-3.13.2). The count assumes the proposed wording is adopted unchanged; each proposal states the expected coverage of its practices. Of the 22, eight are the Level 1 proposals reused (1 to 8) and 14 are new to Level 2 (9 to 22).

## 8. Open product-owner decisions

Each decision names the section that depends on it. Until it is made, the practices named stay at the verdict shown in section 3. Recommendations are the author's.

1. **How CUI is classified.** CUI is a category of information defined by the contract and the CUI registry, not a Sensitivity Level, and Enterprise Controls scope themselves by Sensitivity Level (for example CTL-SC-001's `encryption_scope`). Affects proposals 11 and 12 and every statement that says "CUI". Options: (a) add a Sensitivity Level or an Information Type attribute "CUI" that Controls can scope to; (b) treat CUI as the content of a Compliance Boundary and let a Control apply to everything in it; (c) leave it to wording. Recommendation: (b) now, with (a) revisited when the Level 1 decision on FCI is made, so that FCI and CUI share one answer.
2. **Practices split between two Controls.** CM.L2-3.4.1, PE.L2-3.10.2 and SI.L2-3.14.6 are covered by two Controls that each own part of the objectives, and the rule is that Partials never add up. Options: (a) accept Partial only and record that the Framework cannot reach Full without merging; (b) extend one Control to carry both halves (for example the inventory into CTL-CM-001); (c) allow a Requirement to map to a pair of Controls as one Full. Recommendation: (b) for CM.L2-3.4.1 and PE.L2-3.10.2, where the owner is the same team; keep (a) for SI.L2-3.14.6, whose halves have different owners. Sections 3 and 7 count all three as Partial only.
3. **Whether two scope-complementary Controls count as Full (SC.L2-3.13.2).** CTL-SA-002 covers developed systems and CTL-SA-001 acquisitions; together they cover the practice, separately neither does. Options: (a) Partial only; (b) Full when the two scopes are complementary and the mapping says so; (c) a new Control that states engineering principles for all systems. Recommendation: (c) if (b) is rejected as contrary to the strictness rule; it needs a Control with one owner and one test. The practice is Pending in section 7.
4. **Ongoing monitoring of control effectiveness (CA.L2-3.12.3).** No Control states that the effectiveness of the security controls is monitored on an ongoing basis, with the results reported. Options: (a) extend CTL-CA-003 with a monitoring clause; (b) a new Control; (c) accept that the Recurring Internal Audit of the Controls is the evidence. Recommendation: (a), after the product owner confirms that a periodic audit counts as ongoing at the frequency the guide's "periodically" (at most one year) allows. Pending in section 7.
5. **Shared resource control (SC.L2-3.13.4).** Residual data and tenant isolation are normally inherited from the platform. Options: (a) leave the Gap and describe the inheritance in the SSP; (b) a Control for cloud and virtualization platform isolation with the provider's evidence; (c) map it to CTL-SR-002 as a provider duty. Recommendation: (a), with (b) if a C3PAO asks for more than the inheritance statement. The Gap stays in section 7.
6. **Supplementary Controls and the duplicate of CMMC-SUP-01.** A Supplementary Control belongs to one Framework, so `CMMC-L2-SUP-01` repeats `CMMC-SUP-01` for the same System in both scopes; the same applies to the other five. Options: (a) keep one per Framework; (b) promote the shared ones to Enterprise Controls (for example public information and FIPS-validated cryptography) mapped by both Frameworks; (c) let a Supplementary Control be shared by two Frameworks. Recommendation: (b) for SUP-01 (proposal 5) and SUP-03; (a) for the tailored CUI ones.
7. **Annual affirmation and the Level 2 assessment cycle.** Section 5.2. Options: (a) a Recurring Internal Audit of the Level 2 Controls each year, with the affirmation as a Document Requirement on the Compliance Boundary; (b) nothing in the app. Recommendation: (a), the same as the Level 1 decision, and the status stays in SPRS.
8. **Framework name and version label.** The file says "2.0" and calls the level "Advanced"; the guides are v2.13 and do not use the word (section 2.4). Options: (a) keep the label and add the guide version to the description; (b) change the version to 2.13. Recommendation: (a).
9. **POA&M outside the app.** The assessment POA&M, its 180-day close-out and the practices that may be on it (section 5.3) are not modelled. Options: (a) keep them outside and link the SSP and the operational plan of action (proposal 22); (b) add a POA&M object. Recommendation: (a). Verify the 32 CFR 170.21 rules and the minimum score before the first assessment.
10. **Cloud and flow-down obligations.** Section 5.4 and 5.5. Narrowed by #538: CTL-SR-001 now tests the security terms and a subcontracting term in each supplier agreement; what stays open is the FedRAMP parameter of CTL-SR-002 and the "CMMC status required and held" field. Options: (a) add parameters to CTL-SR-002 (FedRAMP authorization or equivalent for CUI) and a "CMMC status required and held" field to CTL-SR-001; (b) new Controls; (c) leave to contracts. Recommendation: (a).
11. **Physical access devices in OT.** PE.L2-3.10.5 covers readers and locks that are OT (Specialized Assets). Options: (a) include them in the inventory of proposal 4; (b) exclude them as Specialized Assets, with the SSP describing them. Recommendation: (a) for the inventory, since it is the evidence either way.
12. **Parameter values.** The values in proposals 9, 10, 13, 14, 16 and 22 (lockout, session, password, log and review intervals) are illustrative. Options: (a) accept as defaults; (b) the product owner sets them. Recommendation: (b), and note that a guideline such as NIST SP 800-63B departs from composition rules while the practice text asks for complexity.

# Crosswalk: Enterprise Controls to CMMC Level 2

Part of #525, issue #530. Follows the [Framework mapping guide](../framework-mapping-guide.md). Documentation only: nothing here changes the Control Library, the A.5-A.8 proposals or the Framework import file. Level 2 is reviewed on its own, as the 110 practices of NIST SP 800-171 Rev. 2 that CMMC assesses, at the level of the assessment objectives. The Level 1 sibling ([cmmc-level-1.md](cmmc-level-1.md), #529) reviews the 15 FAR 52.204-21 practices; where a Level 2 gap is the same gap, this document reuses that proposal rather than making a second one.

## 1. Header

- **Baseline commit:** `a25423c` (the Enterprise Control baseline: 68 Controls, 26 from Document F and 42 new).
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
| AC.L2-3.1.13 Remote Access Confidentiality; AG p. 51-52 (43-44) | CTL-SC-006: a; open: b (2 objectives) | Partial only | CTL-SC-006 requires encryption of VPN tunnels. Other remote methods (Entra sign-in, the jump server) and the FIPS-validated modules the guide requires for remote access sessions are not covered (AG p. 51 (43); see CMMC-L2-SUP-03). | Proposal 12 (extend CTL-SC-001) gives Full; Proposal 14 (extend CTL-AC-006) gives Full |
| AC.L2-3.1.14 Remote Access Routing; AG p. 53-54 (45-46) | CTL-AC-006: a, b (all 2) | Full | Full by CTL-AC-006, with conditions: {remote_access_methods} (Entra ID Conditional Access, the VPN with posture check, the jump server) are the managed access control points and no other inbound path exists. | None |
| AC.L2-3.1.15 Privileged Remote Access; AG p. 55-57 (47-49) | CTL-AC-001: c; open: a, b, d (4 objectives) | Partial only | CTL-AC-001 limits privileged access to authorized individuals, and the jump server is the only remote path to Legacy. Privileged commands and security-relevant information authorized for remote access are not identified. | Proposal 14 (extend CTL-AC-006) gives Full |
| AC.L2-3.1.16 Wireless Access Authorization; AG p. 58-59 (50-51) | none; open: a, b (2 objectives) | Gap (no Control) | No Control identifies wireless access points or authorizes wireless access. CTL-SC-006 lists internet, WAN, DNS, VPN and firewall services, not wireless networks. | Proposal 15 (extend CTL-SC-006) gives Full |
| AC.L2-3.1.17 Wireless Access Protection; AG p. 60-61 (52-53) | none; open: a, b (2 objectives) | Gap (no Control) | No Control requires authentication and encryption of wireless access; CTL-SC-006 names VPN tunnels and site-to-site links only. | Proposal 15 (extend CTL-SC-006) gives Full |
| AC.L2-3.1.18 Mobile Device Connection; AG p. 62-63 (54-55) | CTL-PE-004: a, b; open: c (3 objectives) | Partial only | CTL-PE-004 enrols issued and personal devices in device management (identified, authorized by compliance). Monitoring and logging of their connections is not required. | Proposal 14 (extend CTL-AC-006) gives Full |
| AC.L2-3.1.19 Encrypt CUI on Mobile; AG p. 64-65 (56-57) | CTL-PE-004: a, b (all 2) | Full | Full by CTL-PE-004: portable devices are enrolled and encrypted in full, and personal devices reach data only when enrolled and compliant. Condition: the FIPS-validated encryption the guide ties to this practice is assessed under SC.L2-3.13.11 (CMMC-L2-SUP-03). | None |
| AC.L2-3.1.20 External Connections [CUI Data]; AG p. 66-68 (58-60) | CTL-SC-002: e; CTL-SR-002: d; open: a, b, c, f (6 objectives) | Partial only | Inter-zone rules limit connections (e) and the cloud security review verifies cloud use (d). No register of connections to and use of external systems, and nothing for personal, partner or contractor devices and services. The guide counts the company's own networks outside the assessment scope as external (AG p. 61). | Proposal 3 (new CTL-AC-008) gives Full |
| AC.L2-3.1.21 Portable Storage Use; AG p. 69-70 (61-62) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control identifies or limits use of portable storage containing CUI on external systems. CTL-MP-001 governs media on managed devices only. | Proposal 3 (new CTL-AC-008) gives Full |
| AC.L2-3.1.22 Control Public Information [CUI Data]; AG p. 71-72 (63-64) | CMMC-L2-SUP-01: a, b, c, d, e (all 5) | Full | Full by CMMC-L2-SUP-01 (same text as CMMC-SUP-01): who may post, procedures, review before and after posting, and removal. CTL-SC-005 stays a technical support. | Proposal 5 (CMMC-SUP-01 and CMMC-L2-SUP-01) |
| AT.L2-3.2.1 Role-Based Risk Awareness; AG p. 73-75 (65-67) | CTL-AT-001: a, b, c, d (all 4) | Full | Full by CTL-AT-001, with conditions: the training content must cover the CUI risks of the person's activities and the policies of CTL-PM-002 that apply (a, b), for managers, administrators and users alike. | None |
| AT.L2-3.2.2 Role-Based Training; AG p. 76-77 (68-69) | CTL-AT-001: a, b, c (all 3) | Full | Full by CTL-AT-001, with conditions: role training is tied to the roles and duties defined and assigned under CTL-PM-003 (a, b), and completion is tracked (c). | None |
| AT.L2-3.2.3 Insider Threat Awareness; AG p. 78-79 (70-71) | CMMC-L2-SUP-05: a, b (all 2) | Full | Full by CMMC-L2-SUP-05 (insider threat indicators and training of managers and employees). CTL-AT-001 is general awareness and does not cover it. | None |
| AU.L2-3.3.1 System Auditing; AG p. 80-82 (72-74) | CTL-AU-001: c, e, f; open: a, b, d (6 objectives) | Partial only | CTL-AU-001 sends security-relevant events to the central platform and retains them 12 months. It does not specify event types or the content of an audit record, so [a], [b] and [d] are open. | Proposal 13 (new CTL-AU-003) gives Full |
| AU.L2-3.3.2 User Accountability; AG p. 83-84 (75-76) | none; open: a, b (2 objectives) | Gap (no Control) | No Control requires audit records to carry the unique user identity that traces an action to a person. | Proposal 13 (new CTL-AU-003) gives Full |
| AU.L2-3.3.3 Event Review; AG p. 85-86 (77-78) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control reviews and updates the event types being logged. CTL-AU-002 verifies detection use cases, a different object. | Proposal 13 (new CTL-AU-003) gives Full |
| AU.L2-3.3.4 Audit Failure Alerting; AG p. 87-88 (79-80) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control alerts named roles when audit logging fails. | Proposal 13 (new CTL-AU-003) gives Full |
| AU.L2-3.3.5 Audit Correlation; AG p. 89-90 (81-82) | CTL-AU-002: a; open: b (2 objectives) | Partial only | CTL-AU-002 defines triage and response for alerts. Correlation of audit review, analysis and reporting is not required. | Proposal 13 (new CTL-AU-003) gives Full |
| AU.L2-3.3.6 Reduction & Reporting; AG p. 91-92 (83-84) | none; open: a, b (2 objectives) | Gap (no Control) | No Control provides audit record reduction or on-demand report generation. | Proposal 13 (new CTL-AU-003) gives Full |
| AU.L2-3.3.7 Authoritative Time Source; AG p. 93-94 (85-86) | CTL-AU-001: a, b, c (all 3) | Full | Full by CTL-AU-001: clocks of managed systems are synchronised to {time_source} within {max_clock_drift}, and the provider's source is recorded for provider-managed clocks. Condition: the time source is the authoritative one named in the SSP. | None |
| AU.L2-3.3.8 Audit Protection; AG p. 95-96 (87-88) | CTL-AU-001: b, c; open: a, d, e, f (6 objectives) | Partial only | CTL-AU-001 requires integrity protection of retained events (modification, deletion). Access to audit information and protection of the logging tools are not covered. | Proposal 13 (new CTL-AU-003) gives Full |
| AU.L2-3.3.9 Audit Management; AG p. 97-98 (89-90) | none; open: a, b (2 objectives) | Gap (no Control) | No Control limits management of audit logging to a defined subset of privileged users. | Proposal 13 (new CTL-AU-003) gives Full |
| CM.L2-3.4.1 System Baselining; AG p. 99-101 (91-93) | CTL-CM-001: a, c; CTL-CM-002: d, f; open: b, e (6 objectives) | Partial only | The baseline is CTL-CM-001 and the inventory CTL-CM-002; no single Control covers both halves. Neither says the baseline and inventory include firmware and documentation. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.2 Security Configuration Enforcement; AG p. 102-103 (94-95) | CTL-CM-001: a, b (all 2) | Full | Full by CTL-CM-001: resources conform to the approved baseline, which holds the security configuration settings, and deviations are detected within 24 hours. Condition: the baseline is enforced, not only detected. | None |
| CM.L2-3.4.3 System Change Management; AG p. 104-105 (96-97) | CTL-CM-003: a, b, c, d (all 4) | Full | Full by CTL-CM-003: every production change is recorded, approved by risk class and linked to the artifact. | None |
| CM.L2-3.4.4 Security Impact Analysis; AG p. 106-107 (98-99) | none; open: a (1 objectives) | Gap (no Control) | CTL-CM-003 approves changes by risk class; it does not require an analysis of the security impact before implementation. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.5 Access Restrictions for Change; AG p. 108-110 (100-102) | CTL-SA-003: e, g, h; open: a, b, c, d, f (8 objectives) | Partial only | CTL-SA-003 restricts, approves and enforces logical access to repositories and pipelines. Physical access restrictions for changes, and documenting the logical restrictions as such, are not covered. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.6 Least Functionality; AG p. 111-112 (103-104) | CTL-CM-001: b; open: a (2 objectives) | Partial only | The baseline configures resources, but no Control defines essential capabilities on the principle of least functionality. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.7 Nonessential Functionality; AG p. 113-115 (105-107) | CTL-CM-004: a, b, c; CTL-SC-002: g, h, i, j, k, l; open: d, e, f, m, n, o (15 objectives) | Partial only | Programs by CTL-CM-004, ports and protocols by the rule base of CTL-SC-002. Essential functions and services are not defined or restricted, and no Control owns all 15 objectives. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| CM.L2-3.4.8 Application Execution Policy; AG p. 116-117 (108-109) | CTL-CM-004: a, b, c (all 3) | Full | Full by CTL-CM-004: only software from the approved catalog runs (deny-all, permit-by-exception) and the catalog specifies what is allowed. | None |
| CM.L2-3.4.9 User-Installed Software; AG p. 118-119 (110-111) | CTL-CM-004: a, b; open: c (3 objectives) | Partial only | CTL-CM-004 sets the rule and controls installs. Monitoring of installations by users is not required; only privileged utility use is logged. | Proposal 18 (extend CTL-CM-001, CTL-CM-003, CTL-CM-004) gives Full |
| IA.L2-3.5.1 Identification [CUI Data]; AG p. 120-121 (112-113) | CTL-IA-001: a; CTL-CM-002: c; open: b (3 objectives) | Partial only | Users are identified (CTL-IA-001), devices inventoried (CTL-CM-002). Processes acting for users are not identified. | Proposal 1 (new CTL-IA-003) gives Full |
| IA.L2-3.5.2 Authentication [CUI Data]; AG p. 122-124 (114-116) | CTL-IA-001: a; open: b, c (3 objectives) | Partial only | Users are authenticated by multi-factor sign-in. Processes and devices are not required to authenticate before access. | Proposal 1 (new CTL-IA-003) gives Full |
| IA.L2-3.5.3 Multifactor Authentication; AG p. 125-127 (117-119) | CTL-IA-001: a, b, c, d (all 4) | Full | Full by CTL-IA-001, with conditions: mfa_factors = 2 for every interactive sign-in (local and network, privileged and non-privileged); administrators are identified through CTL-AC-001; the in-scope systems include the CUI Assets. | None |
| IA.L2-3.5.4 Replay-Resistant Authentication; AG p. 128-129 (120-121) | CTL-IA-001: none fully; open: a (1 objectives) | Partial only | Administrator sign-in is phishing-resistant (replay-resistant). Non-privileged network access is MFA only; replay resistance is not required. | Proposal 10 (new CTL-IA-004) gives Full |
| IA.L2-3.5.5 Identifier Reuse; AG p. 130-131 (122-123) | none; open: a, b (2 objectives) | Gap (no Control) | No Control sets a period in which an identifier cannot be reused. CTL-AC-002 removes inactive accounts; it does not stop re-issue. | Proposal 1 (new CTL-IA-003) gives Full |
| IA.L2-3.5.6 Identifier Handling; AG p. 132-133 (124-125) | CTL-AC-002: a, b (all 2) | Full | Full by CTL-AC-002: identifiers without sign-in for 90 days are disabled within 7 days. Condition: service and shared identifiers are in scope of the inactivity rule. | None |
| IA.L2-3.5.7 Password Complexity; AG p. 134-135 (126-127) | none; open: a, b, c, d (4 objectives) | Gap (no Control) | No Control sets or enforces minimum password complexity or change of characters. | Proposal 10 (new CTL-IA-004) gives Full |
| IA.L2-3.5.8 Password Reuse; AG p. 136-137 (128-129) | none; open: a, b (2 objectives) | Gap (no Control) | No Control prohibits password reuse for a number of generations. | Proposal 10 (new CTL-IA-004) gives Full |
| IA.L2-3.5.9 Temporary Passwords; AG p. 138-139 (130-131) | none; open: a (1 objectives) | Gap (no Control) | No Control requires an immediate change of a temporary password. | Proposal 10 (new CTL-IA-004) gives Full |
| IA.L2-3.5.10 Cryptographically-Protected Passwords; AG p. 140-141 (132-133) | CTL-SC-001: none fully; open: a, b (2 objectives) | Partial only | CTL-SC-001 encrypts data of a named classification at rest and in transit with TLS, but its scope (confidential and above) is not a named Sensitivity Level and does not say passwords. CTL-IA-002 covers workload secrets only. | Proposal 10 (new CTL-IA-004) gives Full; Proposal 12 (extend CTL-SC-001) gives Full |
| IA.L2-3.5.11 Obscure Feedback; AG p. 142-143 (134-135) | none; open: a (1 objectives) | Gap (no Control) | No Control requires authentication information to be obscured on entry. | Proposal 10 (new CTL-IA-004) gives Full |
| IR.L2-3.6.1 Incident Handling; AG p. 144-146 (136-138) | CTL-IR-001: a, b, c, d, e, f, g (all 7) | Full | Full by CTL-IR-001, with conditions: the incident process must cover preparation, detection, analysis, containment, recovery and user response, and be exercised every 12 months. | None |
| IR.L2-3.6.2 Incident Reporting; AG p. 147-149 (139-141) | CTL-IR-001: a, b, d, f; open: c, e (6 objectives) | Partial only | CTL-IR-001 records incidents and informs internal officials. CTL-IR-002 reports significant incidents to a competent authority within 24 and 72 hours (NIS2). The DoD reporting rule, the authority and the time limits, are not covered (outside the pinned sources: DFARS 252.204-7012). | Proposal 20 (new CTL-IR-004) gives Full |
| IR.L2-3.6.3 Incident Response Testing; AG p. 150-151 (142-143) | CTL-IR-001: a (all 1) | Full | Full by CTL-IR-001: the incident process is exercised at least every ir_exercise_interval (12 months). | None |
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
| MP.L2-3.8.9 Protect Backups; AG p. 181-182 (173-174) | CTL-CP-001: none fully; open: a (1 objectives) | Partial only | CTL-CP-001 stores backups in an isolated location. No Control requires the confidentiality of backup data at the storage location (encryption, access). | Proposal 12 (extend CTL-SC-001) gives Full |
| PS.L2-3.9.1 Screen Individuals; AG p. 183-184 (175-176) | CTL-PS-001: a (all 1) | Full | Full by CTL-PS-001: screening to the level for the role before any account is enabled. Condition: systems with CUI are in the screening scope. | None |
| PS.L2-3.9.2 Personnel Actions; AG p. 185-187 (177-179) | CTL-AC-004: a, b, c (all 3) | Full | Full by CTL-AC-004: leavers lose access within 24 hours and movers are re-approved within 30 days. Condition: credentials and tokens are returned or revoked under CTL-PS-004. | None |
| PE.L2-3.10.1 Limit Physical Access [CUI Data]; AG p. 188-189 (180-181) | CTL-PE-001: a, b, c, d (all 4) | Full | Full by CTL-PE-001, with CTL-PE-007 for locked racks: zones restrict entry to authorized people and access lists are reviewed. Condition: equipment rooms are zones in the site plan. | None |
| PE.L2-3.10.2 Monitor Facility; AG p. 190-191 (182-183) | CTL-PE-002: a, c; CTL-PE-003: b, d; open: none by objective (4 objectives) | Partial only | CTL-PE-002 protects and monitors the facility; CTL-PE-003 the support infrastructure. Two Controls cover it, none alone. | Proposal 4 (extend CTL-PE-001) gives Full |
| PE.L2-3.10.3 Escort Visitors [CUI Data]; AG p. 192-193 (184-185) | CTL-PE-001: a; open: b (2 objectives) | Partial only | Visitors are identified and escorted (CTL-PE-001). Monitoring of visitor activity is not required (same as Level 1). | Proposal 4 (extend CTL-PE-001) gives Full |
| PE.L2-3.10.4 Physical Access Logs [CUI Data]; AG p. 194-195 (186-187) | CTL-PE-001: a (all 1) | Full | Full by CTL-PE-001: entries of personnel and visitors are recorded and kept for {entry_log_retention}. | None |
| PE.L2-3.10.5 Manage Physical Access [CUI Data]; AG p. 196-197 (188-189) | CTL-PE-001: none fully; open: a, b, c (3 objectives) | Partial only | Badges and keys are issued on approval and recorded (CTL-PE-001); locks, readers and combinations as a set are not identified or managed. Physical access control mechanisms are OT, a Specialized Asset category assessed through the SSP only (SG p. 6). | Proposal 4 (extend CTL-PE-001) gives Full |
| PE.L2-3.10.6 Alternative Work Sites; AG p. 198-199 (190-191) | CTL-AC-006: a; open: b (2 objectives) | Partial only | Alternate-site rules are defined in {remote_working_rules}, and access is limited to managed devices. Enforcement of the non-technical safeguards (screen privacy, paper, storage) is not tested. | Proposal 14 (extend CTL-AC-006) gives Full |
| RA.L2-3.11.1 RIsk Assessments; AG p. 200-202 (192-194) | none; open: a, b (2 objectives) | Gap (no Control) | No Control assesses, at a defined frequency, the risk to operations, assets and individuals from operating a CUI system. CTL-SA-001 covers projects only. | Proposal 21 (new CTL-RA-002) gives Full |
| RA.L2-3.11.2 Vulnerability Scan; AG p. 203-205 (195-197) | CTL-VR-001: a, b; open: c, d, e (5 objectives) | Partial only | Systems are scanned every 7 days (CTL-VR-001). Scans of applications and scans when a new vulnerability is identified are not required. | Proposal 6 (extend CTL-VR-001) gives Full |
| RA.L2-3.11.3 Vulnerability Remediation; AG p. 206-207 (198-199) | CTL-VR-001: a; open: b (2 objectives) | Partial only | Critical and high vulnerabilities are remediated within SLA. Remediation of medium and low by risk is not covered. | Proposal 6 (extend CTL-VR-001) gives Full |
| CA.L2-3.12.1 Security Control Assessment; AG p. 208-210 (200-202) | CTL-CA-001: a, b (all 2) | Full | Full by CTL-CA-001: every control is reviewed at least every {control_coverage_cycle}. Condition: the review is an assessment of effectiveness, and covers the CUI Assets. | None |
| CA.L2-3.12.2 operational Plan of Action; AG p. 211-213 (203-205) | CTL-CA-001: a, b, c; open: none by objective (3 objectives) | Partial only | CTL-CA-001 and CTL-CA-003 track nonconformities and deviations to closure with owner and due date. Vulnerabilities (CTL-VR-001) and assessment findings are separate and no Control states a plan of action with milestones. | Proposal 22 (extend CTL-CA-001) gives Full |
| CA.L2-3.12.3 Security Control Monitoring; AG p. 214-215 (206-207) | None decided; 1 objectives pending | Pending | Pending: CTL-CA-003 checks policies every 6 months, CTL-CM-001 detects drift in 24 hours and CTL-AU-002 monitors alerts. No Control states ongoing monitoring of control effectiveness. Needs a product-owner ruling (decision 4). | Decision 4 |
| CA.L2-3.12.4 System Security Plan; AG p. 216-218 (208-210) | CMMC-L2-SUP-06: a, b, c, d, e, f, g, h (all 8) | Full | Full by CMMC-L2-SUP-06: boundary, environment, implementation method, requirements approved as non-applicable, connections, update frequency (at least annually, AG p. 217). Condition: the plan matches the Statement of Applicability. | None |
| SC.L2-3.13.1 Boundary Protection [CUI Data]; AG p. 219-221 (211-213) | CTL-SC-002: b, e, f; open: a, c, d, g, h (8 objectives) | Partial only | Inter-zone rules control traffic (e, f) and the zone model defines internal boundaries (b). The external boundary is not recorded and no monitoring or protection is required. | Proposal 2 (extend CTL-SC-002) gives Full |
| SC.L2-3.13.2 Security Engineering; AG p. 222-224 (214-216) | None decided; 6 objectives pending | Pending | Pending: CTL-SA-002 covers developed systems (design principles, coding techniques) and CTL-SA-001 acquisitions. Whether two scope-complementary Controls count as Full is decision 3. | Decision 3 |
| SC.L2-3.13.3 Role Separation; AG p. 225-226 (217-218) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control identifies user and system management functionality or separates them. Jump server (CTL-AC-006) and privileged protection (CTL-AC-001) are related. | Proposal 17 (extend CTL-AC-001) gives Full |
| SC.L2-3.13.4 Shared Resource Control; AG p. 227-228 (219-220) | none; open: a (1 objectives) | Gap (no Control) | No Control prevents unauthorized information transfer via shared system resources (residual data, tenant isolation). Normally inherited from the platform and described in the SSP. | None; product owner decision 5 |
| SC.L2-3.13.5 Public-Access System Separation [CUI Data]; AG p. 229-230 (221-222) | CTL-SC-003: none fully; open: a, b (2 objectives) | Partial only | The exposure register covers storage, databases and management interfaces only; there is no register of public components or required separation. | Proposal 2 (extend CTL-SC-002) gives Full |
| SC.L2-3.13.6 Network Communication by Exception; AG p. 231-232 (223-224) | CTL-SC-002: a, b (all 2) | Full | Full by CTL-SC-002, with conditions: the zone model includes the internet and every external connection as a zone, so deny-by-default applies at the external boundary too. | Proposal 2 (extend CTL-SC-002) |
| SC.L2-3.13.7 Split Tunneling; AG p. 233-234 (225-226) | none; open: a (1 objectives) | Gap (no Control) | No Control prevents split tunnelling; CTL-SC-006's VPN features do not name it. | Proposal 14 (extend CTL-AC-006) gives Full |
| SC.L2-3.13.8 Data in Transit; AG p. 235-236 (227-228) | CTL-SC-001: none fully; open: a, b, c (3 objectives) | Partial only | CTL-SC-001 requires TLS 1.2 for data of {encryption_scope}, set to confidential and above; CUI is not a named Sensitivity Level, and alternative physical safeguards are not identified. | Proposal 12 (extend CTL-SC-001) gives Full |
| SC.L2-3.13.9 Connections Termination; AG p. 237-238 (229-230) | none; open: a, b, c (3 objectives) | Gap (no Control) | No Control sets an inactivity period or terminates network sessions at their end. | Proposal 9 (new CTL-AC-009) gives Full |
| SC.L2-3.13.10 Key Management; AG p. 239-241 (231-233) | CTL-SC-004: a, b (all 2) | Full | Full by CTL-SC-004: keys are generated, stored and rotated in an approved key store. Condition: the key store covers every cryptographic use, VPN and TLS keys included. | None |
| SC.L2-3.13.11 CUI Encryption; AG p. 242-243 (234-235) | CMMC-L2-SUP-03: a (all 1) | Full | Full by CMMC-L2-SUP-03 (validated modules and certificates listed). Condition: needed only when CUI is transmitted or stored outside the protected environment (AG p. 242). | None |
| SC.L2-3.13.12 Collaborative Device Control; AG p. 244-245 (236-237) | CMMC-L2-SUP-04: a, b, c (all 3) | Full | Full by CMMC-L2-SUP-04. Condition: dedicated video conferencing activated only by participants is excluded. | None |
| SC.L2-3.13.13 Mobile Code; AG p. 246-247 (238-239) | none; open: a, b (2 objectives) | Gap (no Control) | No Control controls or monitors mobile code. CTL-SC-007 blocks web categories, which is not the same. | Proposal 16 (new CTL-SC-008) gives Full |
| SC.L2-3.13.14 Voice over Internet Protocol; AG p. 248-249 (240-241) | none; open: a, b (2 objectives) | Gap (no Control) | No Control controls or monitors VoIP. | Proposal 16 (new CTL-SC-008) gives Full |
| SC.L2-3.13.15 Communications Authenticity; AG p. 250-251 (242-243) | CTL-SC-001: none fully; open: a (1 objectives) | Partial only | TLS (CTL-SC-001) and VPN authentication (CTL-SC-006) protect session authenticity in part; scope and authenticity checks are not stated. | Proposal 12 (extend CTL-SC-001) gives Full |
| SC.L2-3.13.16 Data at Rest; AG p. 252-253 (244-245) | CTL-SC-001: none fully; open: a (1 objectives) | Partial only | CTL-SC-001 encrypts data at rest, but only for the {encryption_scope} classification, which has no CUI level. | Proposal 12 (extend CTL-SC-001) gives Full |
| SI.L2-3.14.1 Flaw Remediation [CUI Data]; AG p. 254-256 (246-248) | CTL-VR-001: a, b; open: c, d, e, f (6 objectives) | Partial only | Scans every 7 days identify flaws; critical and high flaws are corrected within SLA. Reporting flaws, and correcting medium and low flaws, are not covered; a flaw not corrected in time is allowed only as an enduring exception or a temporary deficiency with a plan of action (AG p. 12), not by risk acceptance. | Proposal 6 (extend CTL-VR-001) gives Full |
| SI.L2-3.14.2 Malicious Code Protection [CUI Data]; AG p. 257-259 (249-251) | CTL-SI-001: a, b (all 2) | Full | Full by CTL-SI-001, with conditions: the designated locations are every endpoint and server (and gateways under CTL-SC-007). | None |
| SI.L2-3.14.3 Security Alerts & Advisories; AG p. 260-261 (252-253) | CTL-SI-002: a, b, c (all 3) | Full | Full by CTL-SI-002: advisories are triaged and each relevant item gets a recorded action. | None |
| SI.L2-3.14.4 Update Malicious Code Protection [CUI Data]; AG p. 262-263 (254-255) | CTL-SI-001: a (all 1) | Full | Full by CTL-SI-001: detections are updated within agent_update_age (3 days). | None |
| SI.L2-3.14.5 System & File Scanning [CUI Data]; AG p. 264-265 (256-257) | CTL-SI-001: none fully; open: a, b, c (3 objectives) | Partial only | CTL-SI-001 keeps the agent running and updated; no scan frequency and no real-time scanning of external files. | Proposal 7 (extend CTL-SI-001) gives Full |
| SI.L2-3.14.6 Monitor Communications for Attacks; AG p. 266-268 (258-260) | CTL-AU-002: a; open: b, c (3 objectives) | Partial only | Alert triage monitors the system. Inbound and outbound traffic monitoring at the boundaries is not required (CTL-SC-007 alerts on server egress only). | Proposal 2 (extend CTL-SC-002) gives Full |
| SI.L2-3.14.7 Identify Unauthorized Use; AG p. 269-271 (261-263) | CTL-AU-002: b; CTL-PM-002: a; open: none by objective (2 objectives) | Partial only | Authorized use is defined in the acceptable use rules of CTL-PM-002; unauthorized use is identified by CTL-AU-002. Two Controls cover it. | Proposal 13 (new CTL-AU-003) gives Full |

## 4. Enterprise Control to Requirement

All 68 Controls, in the order of the inventory. "Full for" lists practices the Control covers entirely; "Partial for" those it covers in part; "Related only" those whose rationale names the Control without giving it an objective. "No match" means no Level 2 practice maps to the Control; most are Controls of the ISO 27001 management system (policy, supplier, continuity, development, privacy) that no NIST SP 800-171 requirement asks for as such.

| Control | Name | Full for | Partial for | Related only (named in a rationale, covers no objective) |
| --- | --- | --- | --- | --- |
| CTL-AC-001 | Privileged access protection | none | AC.L2-3.1.5, AC.L2-3.1.15 | AC.L2-3.1.6, AC.L2-3.1.8, IA.L2-3.5.3, SC.L2-3.13.3 |
| CTL-IA-001 | Multi-factor authentication | IA.L2-3.5.3 | IA.L2-3.5.1, IA.L2-3.5.2, IA.L2-3.5.4, MA.L2-3.7.5 | AC.L2-3.1.8 |
| CTL-AC-002 | Inactive account management | IA.L2-3.5.6 | none | IA.L2-3.5.5 |
| CTL-AC-003 | User access review | No match | No match | none |
| CTL-AC-004 | Joiner, mover and leaver deprovisioning | PS.L2-3.9.2 | none | none |
| CTL-IA-002 | Secrets management | No match | No match | IA.L2-3.5.10 |
| CTL-CM-001 | Secure configuration baseline | CM.L2-3.4.2 | CM.L2-3.4.1, CM.L2-3.4.6 | CA.L2-3.12.3 |
| CTL-CM-002 | System and asset inventory | none | AC.L2-3.1.1, CM.L2-3.4.1, IA.L2-3.5.1 | none |
| CTL-CM-003 | Change management | CM.L2-3.4.3 | none | CM.L2-3.4.4 |
| CTL-CM-004 | Approved software and images | CM.L2-3.4.8 | CM.L2-3.4.7, CM.L2-3.4.9 | AC.L2-3.1.7 |
| CTL-VR-001 | Vulnerability remediation | none | RA.L2-3.11.2, RA.L2-3.11.3, SI.L2-3.14.1 | CA.L2-3.12.2 |
| CTL-VR-002 | Security testing | No match | No match | none |
| CTL-AU-001 | Centralized security logging | AU.L2-3.3.7 | AU.L2-3.3.1, AU.L2-3.3.8 | none |
| CTL-AU-002 | Security monitoring and alerting | none | AU.L2-3.3.5, SI.L2-3.14.6, SI.L2-3.14.7 | AU.L2-3.3.3, CA.L2-3.12.3 |
| CTL-SI-001 | Endpoint protection | SI.L2-3.14.2, SI.L2-3.14.4 | SI.L2-3.14.5 | none |
| CTL-SC-001 | Data encryption | none | IA.L2-3.5.10, SC.L2-3.13.8, SC.L2-3.13.15, SC.L2-3.13.16 | none |
| CTL-SC-002 | Network segmentation | SC.L2-3.13.6 | AC.L2-3.1.20, CM.L2-3.4.7, SC.L2-3.13.1 | none |
| CTL-SC-003 | Public exposure restriction | none | SC.L2-3.13.5 | none |
| CTL-SC-004 | Cryptographic key management | SC.L2-3.13.10 | none | none |
| CTL-CP-001 | Backup | none | MP.L2-3.8.9 | none |
| CTL-CP-002 | Recovery testing | No match | No match | none |
| CTL-IR-001 | Incident response handling | IR.L2-3.6.1, IR.L2-3.6.3 | IR.L2-3.6.2 | none |
| CTL-IR-002 | Significant incident reporting | No match | No match | IR.L2-3.6.2 |
| CTL-SR-001 | Provider and supplier security assurance | No match | No match | none |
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
| CTL-CA-001 | Independent review of information security | CA.L2-3.12.1 | CA.L2-3.12.2 | none |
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
| CTL-SC-007 | Web filtering | No match | No match | SC.L2-3.13.13, SI.L2-3.14.2, SI.L2-3.14.6 |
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
- **What the Enterprise Controls do.** CTL-SR-002 requires a security review, an agreement on data locations and incident notice, a recorded split of responsibilities and an exit plan for every in-scope cloud service; CTL-SR-001 keeps an assurance record per provider. Neither requires the provider to hold a FedRAMP authorization, and neither names CUI. The split of responsibilities is the CRM the guide asks for, if it is kept for the practice-level requirements of this Level, and is therefore evidence for the SSP.
- **Gap and proposal.** No Control ties the cloud rule to CUI, and none of the proposals in section 6 changes that. Recommended: a parameter of CTL-SR-002, `cloud_assurance_for_cui = FedRAMP authorization or equivalent, per DFARS 252.204-7012`, applied when the service handles CUI (decision 10).
- **Evidence needed.** For every cloud service that handles CUI: the FedRAMP marketplace listing or authorization letter, the service's customer responsibility matrix and the SSP entry that includes it; for an ESP that is not a CSP, its assessment result; and an inventory of ESPs with the decision whether each is an ESP.

### 5.5 Flow-down to subcontractors

- **Obligation.** The guide's purpose is to protect information flow with subcontractors in a multi-tier supply chain (AG p. 10 (2)), and it says the eligibility rules of 170.16(b) and 170.17(b) apply to contracts and subcontracts (AG p. 9 (1)). The clause that makes the prime pass the requirement on (DFARS 252.204-7012(m) and 32 CFR 170.23) is outside the pinned sources.
- **What the Enterprise Controls do.** CTL-SR-001 and CTL-SR-002 manage provider assurance; CTL-PS-002 sets confidentiality terms for external parties; CTL-PM-004 records contractual obligations. None says that the clause must reach a subcontractor that receives CUI, or checks that the subcontractor holds a CMMC status at the level the prime contract requires.
- **Evidence needed.** A list of subcontractors that receive CUI, with the CMMC status each holds (or the evidence that none is required), the contract clause that flows the requirement down, and the date of the last check. The CUI that flows to the subcontractor is part of the information flow of AC.L2-3.1.3 (proposal 11).
- **Handling in the app.** Not covered by any Control; a gap of obligation, not of a practice. Recommended: extend the assurance record of CTL-SR-001 with a "CMMC status required and held" field for providers that receive CUI (decision 10, with 5.4).

### 5.6 Contract-specific and other obligations (outside the pinned sources)

DFARS 252.204-7012 also sets the incident reporting rule that IR.L2-3.6.2 relies on (reporting to DoD within 72 hours of discovery, image preservation for 90 days, malware submission, a medium assurance certificate to report). The guide does not state them, so proposal 20 marks them as outside the pinned sources. Marking of CUI follows the CUI registry and the contract; the guide's practices require markings but do not give the format (MP.L2-3.8.4).


## 7. Counts

### 7.1 Requirements (practices)

| Verdict | Practices |
| --- | --- |
| Full | 37 (31 by an Enterprise Control, 6 by a Supplementary Control) |
| Partial only | 46 |
| Gap (no Control) | 25 |
| Pending | 2 |
| **Total** | **110** |

The import file's own verdicts (43 practices with a FULL mapping) are against Annex A items and are not comparable; section 2.3.

By family:

| Family | Practices | Full | Partial only | Gap | Pending | Objectives |
| --- | --- | --- | --- | --- | --- | --- |
| AC Access Control | 22 | 7 | 9 | 6 | 0 | 70 |
| AT Awareness and Training | 3 | 3 | 0 | 0 | 0 | 9 |
| AU Audit and Accountability | 9 | 1 | 3 | 5 | 0 | 29 |
| CM Configuration Management | 9 | 3 | 5 | 1 | 0 | 44 |
| IA Identification and Authentication | 11 | 2 | 4 | 5 | 0 | 25 |
| IR Incident Response | 3 | 2 | 1 | 0 | 0 | 14 |
| MA Maintenance | 6 | 2 | 3 | 1 | 0 | 10 |
| MP Media Protection | 9 | 4 | 5 | 0 | 0 | 15 |
| PS Personnel Security | 2 | 2 | 0 | 0 | 0 | 4 |
| PE Physical Protection | 6 | 2 | 4 | 0 | 0 | 16 |
| RA Risk Assessment | 3 | 0 | 2 | 1 | 0 | 9 |
| CA Security Assessment | 4 | 2 | 1 | 0 | 1 | 14 |
| SC System and Communications Protection | 16 | 4 | 5 | 6 | 1 | 41 |
| SI System and Information Integrity | 7 | 3 | 4 | 0 | 0 | 20 |
| **Total** | **110** | **37** | **46** | **25** | **2** | **320** |

### 7.2 Assessment objectives

| Objectives | Count |
| --- | --- |
| In Full practices | 94 |
| Covered, in Partial-only practices | 81 |
| Open, in Partial-only practices | 87 |
| In Gap practices | 51 |
| In Pending practices | 7 |
| **Total** | **320** |

Only the objectives in Full practices count toward a MET practice; covered objectives in a Partial-only practice do not, because one open objective fails the practice. The total of 320 equals the sum of the per-practice counts in section 3 (320).

### 7.3 Controls

| Enterprise Controls | Count |
| --- | --- |
| Full for at least one practice | 22 |
| Partial for at least one practice, Full for none | 15 |
| No match | 31 |
| **Total** | **68** |

The six Supplementary Controls are each Full for one practice (section 4); they are not in the 68.

### 7.4 After the proposals

If all 22 proposals in section 6 are accepted and the decisions in section 8 go as recommended, 107 practices are Full, 1 stays a Gap (SC.L2-3.13.4, shared resources, decision 5) and 2 stay pending (CA.L2-3.12.3 and SC.L2-3.13.2). The count assumes the proposed wording is adopted unchanged; each proposal states the expected coverage of its practices. Of the 22, eight are the Level 1 proposals reused (1 to 8) and 14 are new to Level 2 (9 to 22).


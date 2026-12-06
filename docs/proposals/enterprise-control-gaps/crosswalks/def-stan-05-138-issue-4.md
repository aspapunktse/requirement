# Crosswalk: Enterprise Controls to DEF STAN 05-138 Issue 4, Levels 0 to 3

Issue #532, part of #525. Documentation only: no Control Library, import file or Enterprise Control data is changed here. Method: [framework-mapping-guide.md](../framework-mapping-guide.md). Baseline: [README.md](../README.md).

- **Baseline commit.** `a25423c` (Feed back Document F's five multi-control Annex A mappings, #527). Updated for the CTL-SR-001 supplier agreement clause (#538, #543); other mappings are still against baseline a25423c. The Enterprise Control inventory is the 68 `CTL-…` entries of `public/design/enterprise-library/enterprise-data.js` at that commit: 26 from Document F (including `CTL-PM-001`, which has no Annex A mapping) and 42 local proposals. Each Control was assessed on its statement and reference parameter values; the parameters are illustrative, as the README says.
- **Framework, edition and levels.** DEF STAN 05-138 (Defence Standard 05-138) Issue 4, "Cyber Security Standard for Suppliers", dated 14 May 2024, published for the Ministry of Defence by UK Defence Standardization (DStan). It supersedes Issue 3. The four Cyber Risk Profiles are Level 0 Basic, Level 1 Foundational, Level 2 Advanced and Level 3 Expert (cl. 2.2, p. 6). Every row below carries its level membership.
- **Official source and locators.** `Defence_Standard_05-138__Issue_4_-_cyber_security_for_defence_suppliers.pdf`, 37 pages, SHA-256 `6b3b17f991b88691224429e2b7b684155765a3517d25df8b586d983fe4e1c810`, downloaded from the gov.uk publication page (asset `669923b249b9c0597fdaff90`). Page numbers `p. N` are PDF pages; the standard's own printed page number is N minus 3 (PDF p. 7 is printed 2-4). The Requirements are in Table 1, PDF pp. 7 to 30; scope and profiles are in clauses 1 and 2, pp. 5 and 6. The standard has no assessment objectives, no scoring and no separate scoping guide: clause 2.4 asks, for each control requirement, for a documented and implemented control with auditable evidence. No corrections to Issue 4 were looked for beyond the pinned file.
- **Existing import files.** `prisma/seed-data/frameworks/def-stan-05-138-issue-4-level-0.json`, `-level-1.json`, `-level-2.json` and `-level-3.json` (one Framework per level, version "Issue 4"). They map to base Controls (Annex A items and the ISO 27001 clause Controls `ISMS-…`) and to five Supplementary Controls `DEFSTAN-SUP-01` to `-05`, not to Enterprise Controls; their current coverage is shown for comparison in section 3.
- **Reading the tables.** Verdicts follow the guide: Full only when one Control covers the whole Requirement; Partial otherwise, with what is left named; Gap when nothing covers it; Pending when a question stops a verdict. Several Partials never add up to Full. In the Control column, `(F)` is a Full and `(P)` a Partial mapping. The last column names the proposal in section 6 and the verdict expected if it is adopted. A Requirement is quoted by short ID and title only; the text is paraphrased.

## 1. Summary

- 148 distinct Requirements. Today: 23 Full, 95 Partial-only, 29 Gap, 1 Pending. The 68 Controls cover the standard's governance, access, physical, logging, incident and personnel requirements in part, but few reach Full because the standard fixes parameters (lockout, 90-day software review, weekly log review, 30-day lessons learned, AES-256 and FIPS) that the reference values do not state.
- 35 proposals (section 6) would lift the result to 116 Full (of which 5 through the import file's Supplementary Controls), 26 Partial and 1 Pending, with 0 Gap. Most are parameter or wording extensions of existing Controls; three reuse the import file's Supplementary Controls, one asks only for a decision (PR-33), and two new Controls are offered (`CTL-RA-002`, `CTL-SC-008`), both with an alternative.
- 13 of the 68 Controls have no match (section 4), covering the AI inventory, project and development security, intellectual property, non-disclosure agreements, secure areas, equipment siting, cabling, data masking and audit testing, which the standard does not ask for.
- The Level 0 profile has three Requirements and none is Full: certification (obligation), personal data (Partial) and resilience (Partial).
- The largest open question is whether the ISO 27001 clause Controls stay beside the 68 (decision 1).


## 2. Source inventory and reconciliation against the import files

The Requirement table is Table 1 (Cyber Risk Profile Requirements Table, pp. 7 to 30). Each row has a four-digit Control ID, a short name, the levels it applies to (marks under L0 to L3) and the requirement text. The text extraction of the PDF loses the column of each mark, so the marks were read from their position on the page and cross-checked against the standard's own per-level counts.

| Level | Stated in cl. 2.2 (p. 6) | Marks counted in Table 1 | Import file | Difference |
| --- | --- | --- | --- | --- |
| Level 0 (Basic) | 3 | 3 | 3 | none |
| Level 1 (Foundational) | 101 | 101 | 101 | none |
| Level 2 (Advanced) | 139 | 139 | 139 | none |
| Level 3 (Expert) | 144 | 144 | 144 | none |
| Distinct IDs | not stated | 148 | 148 | none |

**IDs and level membership.** Every ID and every level membership in each import file matches Table 1; no ID is missing or extra at any level. The same code carries the same title, text and mappings in every file it appears in.

**The levels are not cumulative.** Table 1 gives 3 Requirements at all four levels (0001, 2314, 2500), 94 at Levels 1 to 3, 41 at Levels 2 and 3 only, 3 at Level 1 only (2300 Data security, 2502 Resilience preparation, 2504 Backups), 1 at Levels 1 and 2 only (3101 Monitor security controls) and 6 at Level 3 only (1204, 2209, 2415, 2425, 3102, 4202). So Level 1 is not a subset of Level 2 (2300, 2502 and 2504 drop out, replaced by 2301, 2503 and 2505), and Level 2 is not a subset of Level 3 (3101 is replaced by 3102). The import files' descriptions say the same ("a stronger version replaces them"); there is no discrepancy, but a tool must not assume that a higher level contains the lower one.

**Wording.** The Requirement text in each import file equals Table 1 word for word, apart from punctuation marks (typographic quotes) and the page footer that sits inside some table rows in the extraction; no wording difference was found. The import files describe the text as "quoted" and set licensing `QUOTABLE` (see D6).

**Differences and points to settle**

- **D1. Section label.** The import files put 0001 and 0002 under a section "Certification". The standard has no such heading: they sit above "Objective A" without a heading (p. 7). Cosmetic.
- **D2. Section count.** The import sections are Objective A (19 Requirements), B (101), C (16), D (10), plus 2 certification: 148. The standard's four objectives are on pp. 7, 10, 25 and 28; Objective B holds the resilience and personnel requirements 2500 to 2704.
- **D3. Title wording inside the standard.** 2314 is titled "Ensure UK GDPR compliance" but its text says the General Data Protection Regulation (p. 14). 2701 carries an asterisk in its title that points to a footnote on vetting after contract award (p. 25). The import copies both as written.
- **D4. Source quirks the import copies.** 2210's text is garbled ("authorised transactions. users, and processes", p. 11); 2412 says "should" where the rest say "shall" (p. 19); 2604 items vii and viii repeat the same topic (p. 24); 2300, 2502 and 2504 are marked for Level 1 only.
- **D5. Mapping targets.** The import files map to Annex A items (A.5.x to A.8.x), to 14 ISO 27001 clause Controls (ISMS-4.4 to ISMS-10.2) and to the five Supplementary Controls. The clause Controls are not among the 68 Enterprise Controls and are affected by decision 1. Today the import files give 82 Requirements a Full mapping and 66 Partial only, with no Gap; the Enterprise Controls give fewer Full results (section 3), mostly because the standard fixes parameters and sub-requirements that the reference values do not state.
- **D6. Licence.** The files set `QUOTABLE` and say the text is quoted, but the standard is Crown copyright, "Copying Only as Agreed with DStan" (p. 37, and standard clause e, p. 3). The guide and the import README ask for paraphrase of licensed text; this file paraphrases. See decision 7.
- **D7. Scope.** Clause 1.1 puts the Supplier's whole corporate or enterprise environment in scope, not only the contracted output, and clause 1.4 lets a contract ask for more (for example in a Security Aspects Letter). The import files are per level and per System; the standard's scope is enterprise-wide. Controls in the 68 that apply per environment cover every in-scope system, so enterprise scope is a Boundary question, not a Control one.
- **D8. Removed material.** Issue 4 drops Issue 3's incident reporting clause (duplicated by DEFCON 658) and the MOD identifiable information annex (p. 36). Reporting to the MOD therefore sits in the contract, not in Table 1: see section 5.


## 3. Requirement to Enterprise Control

One row per distinct Requirement (148), in ID order. The first column gives the ID, the short title, the levels it belongs to and the source locator (Table 1 page). "Import" mappings for comparison are listed after the table.

| Requirement ID, levels and source locator | Enterprise Control ID | Full, Partial, gap or pending | Rationale, scope and evidence; what is left uncovered | Proposed change or decision |
| --- | --- | --- | --- | --- |
| 0001 Cyber Essentials<br>L0–L3, Table 1, p. 7 | None | Gap | Certification by an accredited body is not a technical Control; no Enterprise Control tests holding a certificate or its scope. The technical content of Cyber Essentials is reviewed separately in the #531 crosswalk and does not substitute for the certificate. Treated as obligation O1 (section 5). | PR-04 → Supplementary Control |
| 0002 Cyber Essentials Plus<br>L2–L3, Table 1, p. 7 | None | Gap | As 0001, for Cyber Essentials Plus (hands-on verification by the certification body). Obligation O2 (section 5). | PR-04 → Supplementary Control |
| 1100 Governance<br>L1–L3, Table 1, p. 7 | CTL-PM-002 (F); CTL-PM-003 (P) | Full | CTL-PM-002 has top management approve the policy set, publish it, have it acknowledged and reviewed at least every 12 months, which is the management policies and processes the clause asks for. Evidence: approved policy framework, acknowledgement and review records. Condition: scope is the Supplier's enterprise environment (cl. 1.1, p. 5), so the policy set must not be limited to one contract. |  |
| 1101 Board direction<br>L2–L3, Table 1, p. 7 | CTL-PM-002 (P); CTL-PM-003 (P) | Partial | CTL-PM-002 has top management approve the information security policy; CTL-PM-003 names a security lead reporting to top management. Not covered: that security management is led at board level (a board member who directs it and receives reports); top management need not be the board. | PR-28 → Partial |
| 1102 Roles and responsibilities<br>L1–L3, Table 1, p. 7 | CTL-PM-003 (P) | Partial | CTL-PM-003 documents roles at all levels and assigns each to a named person who has acknowledged it. Not covered: clear channels for communicating and escalating risks. | PR-28 → Full |
| 1103 Decision-making<br>L2–L3, Table 1, p. 7 | CTL-PM-003 (P) | Partial | CTL-PM-003 gives a named security lead reporting to top management, and owners for every Control, System and open Risk. Not covered: delegation of decision-making authority, and weighing security risks against other organisational risks (no Enterprise Control assesses risk). | PR-01, PR-28 → Partial |
| 1200 Risk management<br>L1–L3, Table 1, p. 8 | None | Gap | No Enterprise Control identifies, assesses and remediates security risks at organisation level. CTL-SA-001 covers project risk assessments only; CTL-CA-003 only has a Risk owner accept exceptions. Today the import file maps this to the ISO 27001 clause Controls ISMS-6.1.1 to 6.1.3, which are outside the 68 Controls (decision 1). | PR-01 → Full |
| 1201 Risk management process<br>L2–L3, Table 1, p. 8 | None | Gap | As 1200: no Enterprise Control defines the risk management process or how its activities and results are communicated. The import file maps it to ISMS-6.1.2, ISMS-6.1.3 and ISMS-8.2. | PR-01 → Full |
| 1202 Periodically assess risk<br>L1–L3, Table 1, p. 8 | None | Gap | As 1200: no Enterprise Control requires a periodic assessment of risk to operations, assets and individuals from operating the systems and processing Data. The import file maps it to ISMS-6.1.2 and ISMS-8.2. | PR-01 → Full |
| 1203 Network diagrams<br>L1–L3, Table 1, p. 8 | None | Gap | No Enterprise Control requires network diagrams. CTL-SC-002 holds the zone model and rule base but does not require diagrams of boundaries, internal and external connections and systems, or keeping them up to date. | PR-03 → Full |
| 1204 Threat intelligence capabilities<br>L3, Table 1, p. 8 | CTL-SI-002 (P) | Partial | CTL-SI-002 keeps threat intelligence sources, triages each item and records a detection, vulnerability, test or risk action. Not covered: using the intelligence as an input to risk assessment, system and architecture development, selection of security solutions, threat hunting and recovery planning. | PR-01, PR-09 → Partial |
| 1205 Assurance<br>L2–L3, Table 1, p. 8 | CTL-CA-001 (P) | Partial | CTL-CA-001 has an independent competent party review the ISMS and the implementation of controls across people, processes and technologies, at least every 12 months. Not covered: a conclusion on effectiveness (it tests implementation), and validation of effectiveness of technology outside the periodic cycle. | PR-28 → Full |
| 1206 Internal controls assurance<br>L2–L3, Table 1, p. 8 | CTL-CA-003 (P); CTL-CA-001 (P) | Partial | CTL-CA-003 has owners check compliance with policies every 6 months, record and track deviations with an owner and due date, and report them to the management review and internal audit. Not covered: monitoring controls on an ongoing basis for continued effectiveness (it checks policy compliance, not control operation), and mitigation within agreed timeframes beyond a due date. | PR-28 → Full |
| 1300 Asset management<br>L1–L3, Table 1, p. 8 | CTL-CM-002 (P); CTL-PE-003 (P) | Partial | CTL-CM-002 records every in-scope system and asset with an owner. Not covered: people as things the functions depend on, and supporting infrastructure (CTL-PE-003 covers power and cooling risk but does not inventory them). | PR-31 → Full |
| 1301 Automated asset inventory management<br>L2–L3, Table 1, p. 9 | CTL-CM-002 (P) | Partial | CTL-CM-002 reconciles inventory sources within a tolerance, which implies discovery sources, and records an owner. Not covered: automated discovery and management tools as a requirement, and an inventory of data and people. | PR-31 → Partial |
| 1400 Supply chain<br>L1–L3, Table 1, p. 9 | CTL-SR-001 (P); CTL-SR-002 (P) | Partial | CTL-SR-001 keeps a current assurance record for every in-scope provider, reviewed every 12 months, and (since #538) tests that every in-scope supplier has a current agreement whose security terms cover "the security requirements and controls the supplier must meet", "the right to audit the supplier or to receive independent assurance" and "conditions for subcontracting, with the same security terms passed on to subcontractors", checked at signature or renewal. That meets "appropriate measures ... where third party services are used" for the contract side. CTL-SR-002 covers cloud services. Not covered: understanding and managing the security risk to Functions and Data that each dependency causes (no risk assessment of a dependency before use or on change), and flowing down the requirements that apply to the data the Supplier handles. The subcontracting term is a term in the Supplier's agreement with its own supplier, which that supplier must pass on to its subcontractors; no Control tests that the Supplier's own sub-contracts carry the requirements that the Authority or DEFCON 658 puts on the Supplier. | PR-29 (narrowed by #538) → Full |
| 1401 External provider trusted relationships<br>L1–L3, Table 1, p. 9 | CTL-SR-001 (P) | Partial | CTL-SR-001 maps each provider's assurance to the responsibilities it supports and (since #538) tests that each supplier's agreement states its security terms ("the security requirements and controls the supplier must meet"), checked at signature or renewal and kept current by the 12-month assurance review. That documents and maintains the security half of the trust relationship. Not covered: the privacy requirements, because {supplier_agreement_terms} leaves data protection terms to CTL-PM-004 (A5 section on CTL-SR-001); and a single documented trust relationship per external provider that ties the stated requirements to the assurance record. | PR-29 (narrowed by #538) → Full |
| 1500 Physical access controls<br>L1–L3, Table 1, p. 9 | CTL-PE-001 (P); CTL-PE-002 (P) | Partial | CTL-PE-001 restricts entry to each zone to authorised persons, escorts visitors, records entries for 12 months and reviews zone access lists. CTL-PE-002 monitors for unauthorised entry and reviews physical access logs and visitor records. Each covers part: CTL-PE-001 does not monitor or review logs; CTL-PE-002 reviews logs of secure areas only, while the clause covers every facility where Data is stored or processed. The legal carve-out (unless prohibited by law) needs no change. | PR-25 → Partial |
| 1501 Physical access device management<br>L1–L3, Table 1, p. 9 | CTL-PE-001 (F) | Full | CTL-PE-001 issues badges and keys only on the zone owner's recorded approval and records each against its holder. Evidence: the issue record. Condition: the record also carries each device's unique identifier (card number, fob or key ID). |  |
| 1502 Physical access restrictions<br>L1–L3, Table 1, p. 9 | CTL-PE-001 (F) | Full | CTL-PE-001 restricts entry to each zone to authorised persons, keeps an access list per zone and reviews it every 90 days for secure areas. The per-zone access lists are the inventory of staff with privileged physical access. |  |
| 1503 Visitor access management<br>L1–L3, Table 1, p. 10 | CTL-PE-001 (P) | Partial | CTL-PE-001 identifies visitors on arrival, escorts them beyond reception and records their entries. Not covered: logging exit, visitor badges that look different from staff badges and are worn at all times, escort at all times in all areas, and return of badges at the end of the day. | PR-25 → Full |
| 2100 Resilience policy and process development<br>L1–L3, Table 1, p. 10 | CTL-PM-002 (F) | Full | CTL-PM-002 requires approved, published, acknowledged policies and procedures reviewed at least every 12 months and after a significant change. Evidence: policy register and review records. |  |
| 2101 Policy and process implementation<br>L2–L3, Table 1, p. 10 | CTL-CA-003 (P) | Partial | CTL-CA-003 checks every 6 months that policies are followed. Not covered: showing the continuing security benefit of the policies and processes (their effect, not only compliance). | PR-28 → Partial |
| 2200 Identity and access control<br>L1–L3, Table 1, p. 10 | CTL-AC-005 (P); CTL-AC-003 (P); CTL-AC-004 (P); CTL-IA-001 (P) | Partial | The clause spans several Controls and no single one covers it: CTL-AC-005 creates access through approved roles, CTL-AC-003 reviews it, CTL-AC-004 disables leavers, CTL-IA-001 authenticates users. Not covered by any: access to removable media and devices as a managed access type, and verification and authentication of system and automated accounts (CTL-IA-002 covers workload secrets only). | PR-20 → Partial |
| 2201 Access control - multi-factor authentication<br>L2–L3, Table 1, p. 10 | CTL-IA-001 (F) | Full | CTL-IA-001 requires at least two factors for every interactive sign-in to an in-scope system, wider than the clause (critical or sensitive systems). Evidence: identity provider sign-in policy and sampled sign-in logs. |  |
| 2202 Device management<br>L2–L3, Table 1, p. 10 | CTL-AC-006 (P); CTL-CM-002 (P) | Partial | CTL-AC-006 limits interactive remote access to managed devices that meet the compliance policy; CTL-CM-002 inventories systems and assets. Not covered: knowing and trusting devices that connect from inside the network. | PR-17 → Full |
| 2203 Privileged user management<br>L2–L3, Table 1, p. 10 | CTL-AC-001 (P) | Partial | CTL-AC-001 grants privileged access only to authorised individuals, time-bound, with phishing-resistant authentication, reviewed at least every review_period. Not covered: closely managing privileged actions (session logging and review); CTL-CM-004 records privileged utility use only. | PR-08 → Full |
| 2204 Principle of least functionality<br>L1–L3, Table 1, p. 11 | CTL-CM-001 (P); CTL-CM-004 (P) | Partial | CTL-CM-001 requires conformance to an approved baseline and CTL-CM-004 limits software to the approved catalog. Not covered: a requirement that the baseline limits ports, protocols and services to essential functions; the content of the baseline is not specified. | PR-19 → Full |
| 2205 Least privilege<br>L1–L3, Table 1, p. 11 | CTL-AC-005 (F) | Full | CTL-AC-005 grants access only through roles approved on least privilege, need-to-know and need-to-use, or a recorded direct grant, and reviews the role model every 12 months. CTL-AC-003 reviews the resulting rights. |  |
| 2206 Least privilege - audit system<br>L1–L3, Table 1, p. 11 | CTL-AU-001 (P) | Partial | CTL-AU-001 retains logs with integrity protection. Not covered: restricting access to log data and logging functionality to privileged groups with a confirmed need. | PR-08 → Full |
| 2207 Separation of duties<br>L1–L3, Table 1, p. 11 | CTL-AC-005 (F) | Full | CTL-AC-005 keeps a segregation-of-duties matrix that blocks, detects or compensates conflicting duties for role combinations and workflow steps, with a role model that covers standard and privileged roles. Evidence: matrix, role model, exception register. |  |
| 2208 Identity and Access Management (IdAM)<br>L2–L3, Table 1, p. 11 | CTL-AC-005 (P); CTL-IA-002 (P) | Partial | CTL-AC-005 manages access for users and administrators through roles; CTL-IA-002 covers workload credentials. Not covered: identity and access control for devices and for systems as parties to access. | PR-20 → Full |
| 2209 Limit access to authorised entities<br>L3, Table 1, p. 11 | CTL-AC-004 (P); CTL-AC-002 (P) | Partial | CTL-AC-004 disables leaver accounts within 24 hours and CTL-AC-002 disables inactive accounts. Not covered: automated mechanisms for managing system accounts, and accounts of processes acting for users. | PR-20 → Full |
| 2210 Limit to authorised transactions<br>L1–L3, Table 1, p. 11 | CTL-AC-004 (P); CTL-AC-003 (P) | Partial | CTL-AC-004 revokes leaver access and CTL-AC-003 audits rights. Not covered: issuing and verifying identities and credentials, and auditing credentials themselves. | PR-05 → Partial |
| 2211 Secure first-time password management<br>L1–L3, Table 1, p. 11 | None | Gap | No Enterprise Control covers user passwords. CTL-IA-002 covers workload credentials only. | PR-05 → Full |
| 2212 Automated password management<br>L2–L3, Table 1, p. 11 | CTL-IA-002 (P) | Partial | CTL-IA-002 stores workload credentials in an approved secret store and rotates them every 90 days, covering systems. Not covered: staff passwords, and automated generation, cryptographic protection and transmission. | PR-05, PR-20 → Partial |
| 2213 Automated password quality check<br>L1–L3, Table 1, p. 12 | None | Gap | No Enterprise Control sets credential quality rules (length, complexity, reuse history, banned words). | PR-05 → Full |
| 2214 Repeated unsuccessful logon handling<br>L1–L3, Table 1, p. 12 | None | Gap | No Enterprise Control sets lockout after failed sign-ins. The standard fixes at most ten failed attempts and a lockout of at least 15 minutes that lengthens on repeats. | PR-05 → Full |
| 2215 Replay-resistant authentication<br>L1–L3, Table 1, p. 12 | CTL-IA-001 (P) | Partial | CTL-IA-001 requires phishing-resistant methods for administrator sign-in, which resist replay. Not covered: replay resistance for standard users and for non-interactive authentication. | PR-05 → Full |
| 2216 Privilege failure handling<br>L2–L3, Table 1, p. 12 | CTL-AC-001 (P); CTL-CM-004 (P) | Partial | CTL-AC-001 limits privileged access to authorised people. CTL-CM-004 restricts privileged utilities and records their use. Not covered: capturing in audit logs the attempts by non-privileged users to run privileged functions. | PR-08 → Full |
| 2217 Service accounts<br>L1–L3, Table 1, p. 12 | None | Gap | No Enterprise Control inventories generic, service and system accounts or gives each a single named owner. CTL-IA-002 covers the credentials those accounts use, not the accounts. | PR-20 → Full |
| 2218 System users and processes<br>L1–L3, Table 1, p. 12 | CTL-IA-001 (P) | Partial | CTL-IA-001 authenticates interactive users. Not covered: identifying processes acting on behalf of users and devices. | PR-20 → Full |
| 2300 Data security<br>L1, Table 1, p. 12 | CTL-SC-001 (P); CTL-AC-005 (P) | Partial | Level 1 only. CTL-SC-001 encrypts data classified confidential and above at rest and in transit; CTL-AC-005 restricts access. Not covered: protection against modification and deletion as a stated aim, and protecting information that helps an attacker (network and system design details). | PR-32 → Partial |
| 2301 Understanding data<br>L2–L3, Table 1, p. 12 | CTL-RA-001 (P); CTL-SC-005 (P) | Partial | CTL-RA-001 classifies each repository by confidentiality, integrity and availability needs and labels items; CTL-SC-005 records transfers to external parties. Not covered: recording where data travels, and a consolidated view of data released to third parties. Protective markings on media are covered through labelling of physical items. | PR-32 → Full |
| 2302 Data in transit<br>L2–L3, Table 1, p. 13 | CTL-SC-001 (P); CTL-SC-005 (P) | Partial | CTL-SC-001 encrypts data in transit with TLS 1.2 or higher, for data classified confidential and above; CTL-SC-005 sets transfer channels and recorded agreements for external transfers. Neither covers both the control and the encryption of all important data in transit. | PR-14, PR-32 → Partial |
| 2303 Management of established network connections<br>L1–L3, Table 1, p. 13 | None | Gap | No Enterprise Control ends network connections at the end of a session or after inactivity. CTL-AC-007 locks devices but does not terminate network sessions. | PR-19 → Full |
| 2304 Wireless network access control<br>L1–L3, Table 1, p. 13 | CTL-SC-006 (P) | Partial | CTL-SC-006 requires security features of network services to be enabled and monitored, including authentication and encryption. Not covered: wireless networks are not named in network_service_baseline; the standard asks for authorised and authenticated users and devices and WPA2 or above. | PR-16 → Full |
| 2305 Remote Access - VPN (Virtual Private Network)<br>L1–L3, Table 1, p. 13 | CTL-AC-006 (P); CTL-IA-001 (P); CTL-SC-006 (P) | Partial | CTL-AC-006 allows remote access only through listed methods; CTL-IA-001 requires multi-factor sign-in; CTL-SC-006 requires VPN tunnels to be authenticated and encrypted. No single Control covers all three parts. Not covered by any: disabling split tunnelling. | PR-17 → Full |
| 2306 Remote access sessions<br>L1–L3, Table 1, p. 13 | CTL-SC-006 (P); CTL-AC-006 (P) | Partial | CTL-SC-006 requires encrypted VPN tunnels and site-to-site links; CTL-AC-006 limits remote access methods. Not covered: cryptographic protection of remote access sessions that do not use a VPN (for example remote desktop gateways). | PR-16 → Full |
| 2307 Managed access control points<br>L1–L3, Table 1, p. 13 | CTL-AC-006 (F) | Full | CTL-AC-006 allows interactive remote access only through the listed methods, in the reference values Entra Conditional Access, the corporate VPN and the jump server, and blocks any other path. |  |
| 2308 Stored data<br>L2–L3, Table 1, p. 13 | CTL-SC-001 (P); CTL-AC-007 (P); CTL-SI-003 (P) | Partial | CTL-SC-001 encrypts soft copies at confidential and above; CTL-AC-007 locks paper away when not in use; CTL-SI-003 covers paper archives. No Control covers confidentiality of both soft and hard copies for all Functions. | PR-32 → Partial |
| 2309 Mobile data<br>L2–L3, Table 1, p. 13 | CTL-PE-004 (F) | Full | CTL-PE-004 enrols every issued portable device in device management, encrypts it in full and can lock and wipe it remotely; personal devices reach data only when enrolled and compliant. Evidence: device management compliance report. |  |
| 2310 Removable media<br>L1–L3, Table 1, p. 14 | CTL-MP-001 (F) | Full | CTL-MP-001 records removable media individually against a holder, blocks removable media except approved_media, encrypts removable media holding in-scope information, and approved_media are hardware-encrypted devices registered by ID. Evidence: media register and endpoint policy. |  |
| 2311 Authorised working locations<br>L1–L3, Table 1, p. 14 | CTL-AC-006 (P) | Partial | CTL-AC-006 uses the remote working rules to say who may work remotely and from where. Not covered: a maintained list of authorised non-premises working locations that is communicated to all employees and contractors. | PR-17 → Full |
| 2312 Security at alternate working locations<br>L1–L3, Table 1, p. 14 | CTL-AC-006 (P); CTL-AC-007 (P); CTL-PE-004 (P) | Partial | CTL-AC-006 limits remote access to managed devices; CTL-PE-004 encrypts portable devices; CTL-AC-007 has personnel working elsewhere confirm the rules in awareness training. The clause needs technical controls and user education together and no one Control holds both; the technical options listed are examples, not a fixed set. | PR-17 → Partial |
| 2313 Media/equipment sanitisation<br>L2–L3, Table 1, p. 14 | CTL-MP-001 (F) | Full | CTL-MP-001 sanitises or destroys every storage medium and every device that contains one before disposal, re-use or return, verifies the result and keeps a record. |  |
| 2314 Ensure UK GDPR compliance<br>L0–L3, Table 1, p. 14 | CTL-PT-001 (P); CTL-PM-004 (P) | Partial | CTL-PT-001 keeps the record of processing activities; CTL-PM-004 records legal obligations and who is responsible. Not covered: demonstrating compliance of processing as a whole (lawful basis, data subject rights, impact assessments, breach notification). Source wording: the title says UK GDPR but the text says General Data Protection Regulation. | PR-33 → Partial |
| 2315 Email authentication methods<br>L1–L3, Table 1, p. 15 | None | Gap | No Enterprise Control covers email authentication. CTL-SC-006 names DNS but not the SPF, DKIM and DMARC records. | PR-15 → Full |
| 2316 Personal and/or Personally Identifiable Information (PII) processing/transparency - control flow<br>L1–L3, Table 1, p. 15 | CTL-SC-005 (P); CTL-PT-001 (P) | Partial | CTL-SC-005 controls transfers and applies data leakage prevention by classification level; CTL-PT-001 records where personal data is processed. Not covered: monitoring the flow of personal data and government information through the whole lifecycle against approved authorisations, and the OFFICIAL-and-above marking, which is not a level of the Sensitivity scale in CTL-RA-001. | PR-32 → Partial |
| 2317 Endpoint encryption<br>L1–L3, Table 1, p. 15 | CTL-PE-004 (P); CTL-SC-001 (P) | Partial | CTL-PE-004 encrypts every issued portable device in full; CTL-SC-001 encrypts data at rest at confidential and above. Not covered: full-disk encryption of all endpoints (desktops, fixed workstations), and the stated strength (AES-256 or FIPS equivalent). | PR-14 → Full |
| 2318 Approved cryptographic methods<br>L1–L3, Table 1, p. 15 | CTL-SC-001 (P) | Partial | CTL-SC-001 requires approved algorithms for data at confidential and above. Not covered: protection of all Data, and that approved means nationally or departmentally approved (FIPS 140-2 or comparable). | PR-14 → Full |
| 2319 Securely manage cryptographic keys<br>L1–L3, Table 1, p. 15 | CTL-SC-004 (P) | Partial | CTL-SC-004 generates, stores and rotates keys in an approved key store every 365 days. Not covered: that the key solution is nationally or departmentally approved (FIPS 140-2 or comparable). | PR-14 → Full |
| 2320 Data Loss Prevention (DLP)<br>L2–L3, Table 1, p. 15 | CTL-SC-005 (P); CTL-MP-001 (P); CTL-SC-007 (P) | Partial | CTL-SC-005 applies data leakage prevention to the channels in dlp_channels; CTL-MP-001 blocks removable media; CTL-SC-007 filters web access. Not covered: a single set of tooling that monitors and restricts access and use of removable media, external websites and email together; the email channel is not named in dlp_channels today. | PR-15, PR-32 → Partial |
| 2321 Publicly accessible data<br>L1–L3, Table 1, p. 15 | None | Gap | No Enterprise Control covers who may publish information, their training, review before posting and periodic review of published content. CTL-SC-005 covers transfers to external parties, not publication. | PR-07 → Supplementary Control |
| 2322 Mobile devices/Bring Your Own Device (BYOD)<br>L1–L3, Table 1, p. 16 | CTL-PE-004 (F) | Full | CTL-PE-004 enrols personal and issued devices in device management and requires compliance under CTL-AC-006 before data access, never app protection alone. |  |
| 2323 Secure destruction<br>L1–L3, Table 1, p. 16 | CTL-SI-003 (P); CTL-MP-001 (P) | Partial | CTL-SI-003 deletes data by a method suited to its classification, including from backups and service providers, and keeps evidence; CTL-MP-001 sanitises media before disposal. CTL-SR-001 (since #538) requires each supplier agreement to cover "return or deletion of the organization's information at the end of the agreement", which is item iii for third parties engaged to process the Data, in part: it is tied to the end of the agreement, not to the moment the Data is no longer needed. Not covered: the trigger at expiry or termination of the Supplier's own Agreement with the Authority, attestation of destruction to the Authority where the contract specifies it, and third parties disposing of Data as soon as it is no longer needed to provide the service. | PR-21 (narrowed by #538) → Full |
| 2400 System security<br>L1–L3, Table 1, p. 16 | CTL-CM-001 (P) | Partial | Umbrella outcome. CTL-CM-001 covers protection through a secure baseline; the full outcome is met only by the sub-requirements 2401 to 2430. Not covered: choosing measures from an organisational understanding of risk to Functions and Data. | PR-01 → Partial |
| 2401 Secure configuration<br>L1–L3, Table 1, p. 16 | CTL-CM-001 (F) | Full | CTL-CM-001 requires in-scope resources to conform to the approved configuration baseline and detects drift within 24 hours. Evidence: baseline, compliance scan results. |  |
| 2402 Vulnerability management<br>L1–L3, Table 1, p. 16 | CTL-VR-001 (P) | Partial | CTL-VR-001 scans in-scope assets at least every 7 days (tighter than monthly) and remediates critical and high findings within 14 and 30 days. Not covered: scans during major system or application updates, prioritising patches by CVSS v3, and a Risk Treatment Plan for vulnerabilities not fixed in time. | PR-10 → Full |
| 2403 Penetration testing<br>L1–L3, Table 1, p. 17 | CTL-VR-002 (P) | Partial | CTL-VR-002 tests each in-scope application and the external attack surface every 12 months and tracks critical findings to closure. Not covered: testing described as penetration testing by subject matter experts to an industry standard, timely remediation of high and medium findings, and the record (scope and method, counts of critical, high and medium findings, tester name, date, remediation plan). | PR-11 → Full |
| 2404 Change management<br>L1–L3, Table 1, p. 17 | CTL-CM-003 (P); CTL-CM-005 (P) | Partial | CTL-CM-003 records each production change, approves it by risk class and links it to the artifact before deployment. Not covered: a change procedure reviewed every 12 months with defined change types (including emergency) and roles; acceptance criteria; business impact analysis and back-out procedure; a full audit trail including testing; security impact analysis. CTL-CM-005 relies on an emergency class CTL-CM-003 does not define (Document F feedback 6). | PR-12 → Full |
| 2405 Patch management<br>L1–L3, Table 1, p. 18 | CTL-VR-001 (P) | Partial | CTL-VR-001 remediates critical and high findings within 14 and 30 days. Not covered: a patch programme that explicitly covers endpoints, network devices and software and identifies, assesses and tests patches, and a process for out-of-band emergency patching and mitigating actions. | PR-10 → Full |
| 2406 Privacy warning notices - prior to access<br>L2–L3, Table 1, p. 18 | None | Gap | No Enterprise Control requires users to accept a warning notice before access. The import file covers this with the Supplementary Control DEFSTAN-SUP-05. | PR-06 → Supplementary Control |
| 2407 Privacy warning notices - specific handling<br>L1–L3, Table 1, p. 18 | None | Gap | No Enterprise Control requires a notice for information with specific UK or International Partner handling requirements, shown only to authenticated users. The import file covers this with DEFSTAN-SUP-03. | PR-06 → Supplementary Control |
| 2408 Screen locking/timeouts<br>L1–L3, Table 1, p. 18 | CTL-AC-007 (F) | Full | CTL-AC-007 locks organisation-issued and enrolled personal devices after at most 10 minutes of inactivity and hides the content until the user signs in again. Condition: device lock stands for user sessions; application sessions on shared kiosks, if any, need their own setting. |  |
| 2409 Identify allowed programs<br>L1–L3, Table 1, p. 18 | CTL-CM-004 (F) | Full | CTL-CM-004 allows only software and images from the approved catalog to run on in-scope systems, which is block by default, permit by exception. Evidence: application control policy and approved catalog. Condition: enforced technically, not by policy alone. |  |
| 2410 Review the list of approved software<br>L1–L3, Table 1, p. 18 | CTL-CM-004 (P) | Partial | CTL-CM-004 keeps the approved software and image register. Not covered: reviewing it at least every 90 days. | PR-13 → Full |
| 2411 Secured Internet access<br>L1–L3, Table 1, p. 19 | CTL-SC-007 (P); CTL-SI-001 (P) | Partial | CTL-SC-007 blocks malicious and undesirable web categories on managed devices and filters server egress; CTL-SI-001 runs endpoint protection. Not covered: blocking downloads that have not been sandboxed and scanned, preventing code launch from the browser, automatic blocking of suspicious traffic, ending idle connections, enabled auditing with operator notification, and the compensating model for exceptions. | PR-18 → Full |
| 2412 Voice over Internet Protocol (VoIP)<br>L1–L3, Table 1, p. 19 | None | Gap | No Enterprise Control covers Voice over IP. CTL-SC-006 covers network services in general but does not list VoIP and has no usage restrictions or authorisation for it. Source wording uses should rather than shall. | PR-16 → Full |
| 2413 Mobile code management<br>L1–L3, Table 1, p. 19 | None | Gap | No Enterprise Control defines acceptable and unacceptable mobile code (browser scripts, macros, applets) or controls its use. CTL-CM-004 covers installed software and images. | PR-13 → Full |
| 2414 Communication authenticity protection<br>L1–L3, Table 1, p. 19 | CTL-SC-001 (P); CTL-SC-006 (P) | Partial | CTL-SC-001 requires TLS 1.2 or higher in transit for data at confidential and above; CTL-SC-006 requires authentication and encryption for VPN and site-to-site links. Not covered: secure protocols for network management and session authenticity across all sessions. | PR-16 → Partial |
| 2415 Automatically identify and address misconfigurations and unauthorised components<br>L3, Table 1, p. 19 | CTL-CM-001 (P); CTL-CM-002 (P) | Partial | CTL-CM-001 detects configuration drift within 24 hours; CTL-CM-002 reconciles inventory sources. Not covered: automated detection of unauthorised components. | PR-19, PR-31 → Partial |
| 2416 Shared system resources<br>L2–L3, Table 1, p. 19 | None | Pending | No Enterprise Control covers information transfer through shared system resources (registers, cache, memory, disks), which is mostly a provider or platform property. CTL-SR-002 records the split of responsibilities for cloud services but does not test it. | PR-19 → Partial |
| 2417 Authorise remote execution of privileged commands<br>L1–L3, Table 1, p. 19 | CTL-AC-001 (F); CTL-AC-006 (P) | Full | CTL-AC-001 grants privileged access only to authorised individuals, which includes access made over remote sessions. Condition: privileged access by remote users runs under the same grant, not a separate route. |  |
| 2418 Baseline configurations and inventories<br>L1–L3, Table 1, p. 20 | CTL-CM-001 (P) | Partial | CTL-CM-001 requires conformance to an approved baseline and drift detection. Not covered: documented hardening procedures, baselines for all IT products, and restricting user actions and unsupported software and hardware. | PR-19 → Full |
| 2419 Obscure authentication information<br>L1–L3, Table 1, p. 20 | None | Gap | No Enterprise Control requires systems to hide passwords while they are entered. | PR-05 → Full |
| 2420 Authentication feedback<br>L1–L3, Table 1, p. 20 | None | Gap | No Enterprise Control requires failed sign-ins to give no information that helps an attacker, such as saying which part of the credentials was wrong. | PR-05 → Full |
| 2421 Network Time Protocol (NTP)<br>L1–L3, Table 1, p. 20 | CTL-AU-001 (F) | Full | CTL-AU-001 synchronises the clock of every in-scope system the organisation manages to an approved NTP hierarchy fed by at least two independent authoritative upstream sources, within 1 second. Condition: network devices are in the in-scope systems. |  |
| 2422 Physical and logical access restrictions<br>L1–L3, Table 1, p. 20 | CTL-CM-005 (P); CTL-PE-001 (P) | Partial | CTL-CM-005 limits write and administrative access to production, time-bound through CTL-AC-001, and routes changes through the pipeline; CTL-PE-001 restricts physical entry. Not covered: restrictions defined, documented and approved for changes, including physical access tied to a change. | PR-12 → Partial |
| 2423 Trusted source repository<br>L1–L3, Table 1, p. 20 | CTL-CM-002 (P); CTL-PT-001 (P) | Partial | CTL-CM-002 records every system and asset with an owner; CTL-PT-001 records the storage location of personal data. Not covered: automated tooling for the register, and data location for all Data. | PR-31 → Full |
| 2424 Implement audit for stored credentials outside policy<br>L2–L3, Table 1, p. 20 | CTL-IA-002 (P); CTL-AC-001 (P) | Partial | CTL-IA-002 requires workload credentials to be in an approved secret store; CTL-AC-001 protects privileged access. Not covered: storage of administrator credentials in an approved mechanism, and quarterly audits that credentials are not stored outside policy. | PR-20 → Full |
| 2425 Use integrity verification tools<br>L3, Table 1, p. 20 | None | Gap | No Enterprise Control verifies the integrity of web-facing and critical software and firmware or triggers incident response from a mismatch. CTL-CM-001 detects drift of configuration, not of software or firmware. | PR-13 → Full |
| 2426 Anti-malware capabilities<br>L1–L3, Table 1, p. 21 | CTL-SI-001 (P) | Partial | CTL-SI-001 runs the approved endpoint protection agent on every endpoint and server with detections updated within 3 days. Not covered: regular audits that it works (real-time and periodic scans), reports detections, and updates the software itself. | PR-34 → Full |
| 2427 Monitor/protect communications at boundaries<br>L1–L3, Table 1, p. 21 | CTL-SC-002 (P); CTL-SC-007 (P) | Partial | CTL-SC-002 segments networks by zone with an approved rule base; CTL-SC-007 filters egress. Not covered: monitoring communications at external and key internal boundaries, including for remote workers. | PR-03 → Full |
| 2428 Verify/limit access to external system connections<br>L1–L3, Table 1, p. 21 | CTL-SC-007 (P) | Partial | CTL-SC-007 limits production servers to an approved allowlist of destinations. Not covered: allowlist control of connections from other systems and user devices (they use a block list). | PR-18 → Full |
| 2429 Verify/limit access from external system connections<br>L1–L3, Table 1, p. 21 | CTL-SC-002 (P); CTL-SC-003 (P) | Partial | CTL-SC-002 permits inter-zone traffic only by rules in the approved rule base; CTL-SC-003 stops storage, databases and management interfaces being internet-reachable unless recorded. Not covered: approval of each inbound rule by an authorised person with a recorded business need. | PR-03 → Full |
| 2430 External system connection review<br>L2–L3, Table 1, p. 21 | None | Gap | No Enterprise Control reviews rules or removes those that are no longer needed; CTL-SC-002 holds the rule base but sets no removal. | PR-03 → Full |
| 2500 Resilient networks and systems<br>L0–L3, Table 1, p. 21 | CTL-CP-005 (P) | Partial | Umbrella outcome; at Level 0 it is the only resilience requirement. CTL-CP-005 removes single points of failure for systems at Availability Impact Level High or higher. Not covered: resilience against cyber attack in design and operation, and systems below that level. | PR-35 → Partial |
| 2501 Design for resilience<br>L1–L3, Table 1, p. 21 | CTL-CP-005 (P); CTL-SC-002 (P); CTL-CP-004 (P) | Partial | CTL-CP-005 covers redundancy, CTL-SC-002 segregation, CTL-CP-004 resource limits. Each is one part of the design requirement and none covers resilience to cyber incidents generally; CTL-CP-005 applies only at High availability and above. | PR-35 → Partial |
| 2502 Resilience preparation<br>L1, Table 1, p. 21 | CTL-CP-002 (P) | Partial | Level 1 only. CTL-CP-002 tests restoration from backup against the recovery time objective. Not covered: documented recovery plans for all systems that deliver Functions and protect Data. | PR-27 → Full |
| 2503 Resilience preparation with testing<br>L2–L3, Table 1, p. 21 | CTL-CP-002 (P) | Partial | CTL-CP-002 tests restoration every 12 months for critical systems. Not covered: recovery plans for all systems, annual testing of all of them, and recording, risk assessing and resolving deficiencies within defined timelines. | PR-27 → Full |
| 2504 Backups<br>L1, Table 1, p. 22 | CTL-CP-001 (P) | Partial | Level 1 only. CTL-CP-001 backs up every 24 hours to an isolated location with 35 days retention. Not covered: encryption of backups and integrity validation; accessibility is implied by retention and restore. | PR-27 → Full |
| 2505 Resilient backups<br>L2–L3, Table 1, p. 22 | CTL-CP-001 (P); CTL-CP-002 (P) | Partial | CTL-CP-001 stores backups in an isolated location; CTL-CP-002 tests restoration. Not covered: encryption, integrity validation, and a secure off-site copy that supports availability needs. The recovery testing sits in a second Control, so no single one holds all four parts. | PR-27 → Partial |
| 2506 Physical transport of backups<br>L2–L3, Table 1, p. 22 | CTL-MP-001 (P) | Partial | CTL-MP-001 logs each shipment of media from dispatch to receipt on a channel the transfer rules allow for its level. Not covered: locked container, certified backup courier, tracking records for drives and cryptographic protection of media in transit. | PR-27 → Full |
| 2507 Deny traffic by default at interfaces<br>L1–L3, Table 1, p. 22 | CTL-SC-002 (P) | Partial | CTL-SC-002 permits traffic only by rules in the approved rule base, which is deny by default. Not covered: that the Change Advisory Board authorises each path, and removal of exceptions without a business need. | PR-03 → Full |
| 2508 Separate public and internal subnetworks<br>L1–L3, Table 1, p. 22 | CTL-SC-002 (F) | Full | CTL-SC-002 segments networks by zone and permits traffic between zones only by approved rules. Condition: the zone model includes a zone for publicly accessible components (a demilitarised zone) separate from internal zones. |  |
| 2509 Managed email filtering<br>L1–L3, Table 1, p. 22 | None | Gap | No Enterprise Control detects, blocks and reports malicious or spam email. CTL-SI-001 covers endpoints and CTL-SC-007 web access. | PR-15 → Full |
| 2510 Diagnostic programmes<br>L1–L3, Table 1, p. 22 | None | Gap | No Enterprise Control checks media with diagnostic or test programs for malicious code before use. CTL-MA-001 checks equipment after maintenance, not the programs. | PR-30 → Full |
| 2511 Maintenance activities<br>L1–L3, Table 1, p. 23 | CTL-MA-001 (P) | Partial | CTL-MA-001 limits maintenance to the authorised list and approves each job beforehand. Not covered: that the tools, techniques and mechanisms maintenance staff use are authorised or provided. | PR-30 → Full |
| 2512 MFA for remote maintenance activities<br>L1–L3, Table 1, p. 23 | CTL-IA-001 (P); CTL-MA-001 (P) | Partial | CTL-IA-001 requires multi-factor sign-in to in-scope systems; CTL-MA-001 gives a supplier remote access only for the job. Neither alone covers MFA and ending the session when maintenance finishes. | PR-30 → Full |
| 2513 Maintenance personnel supervision<br>L1–L3, Table 1, p. 23 | CTL-MA-001 (P) | Partial | CTL-MA-001 supervises a supplier on site. Not covered: designating suitably qualified and experienced supervisors for maintenance staff without the physical access authorisation. | PR-30 → Full |
| 2600 Staff awareness and training<br>L1–L3, Table 1, p. 23 | CTL-AT-001 (F) | Full | CTL-AT-001 requires awareness training and role training within 30 days of joining and every 12 months, with follow-up of overdue people. Evidence: completion records. |  |
| 2601 Cyber security culture<br>L2–L3, Table 1, p. 23 | None | Gap | No Enterprise Control builds or measures a positive security culture or rewards security behaviour. | PR-22 → Full |
| 2602 Cyber security training<br>L2–L3, Table 1, p. 23 | CTL-AT-001 (P) | Partial | CTL-AT-001 repeats awareness training every 12 months and reviews content every 12 months. Not covered: the four named topics (social engineering and phishing, advanced persistent threats, suspected breaches, suspicious behaviours), a range of approaches, and updating content when the threat changes. | PR-22 → Full |
| 2603 Staff risk awareness<br>L1–L3, Table 1, p. 24 | CTL-AT-001 (P) | Partial | CTL-AT-001 trains all personnel on policies every 12 months. Not covered: making managers, administrators and users aware of the security risks of their activities, updated when the organisation or threat changes significantly. | PR-22 → Full |
| 2604 Acceptable Use Policy<br>L1–L3, Table 1, p. 24 | CTL-PM-002 (P); CTL-AC-007 (P); CTL-SC-007 (P) | Partial | CTL-PM-002 covers acceptable use and handling rules; CTL-AC-007 covers clear desk and screen. Not covered: the eight listed restrictions as content (social media, posting on public sites, organisation identifiers on external sites, handling assets outside the office, locations, remote activation of collaboration devices) and their enforcement. Source wording: items vii and viii repeat the same topic. | PR-23 → Full |
| 2605 Annual threat focused training feedback<br>L2–L3, Table 1, p. 24 | None | Gap | No Enterprise Control requires practical, threat-aligned awareness exercises with feedback to the individual and supervisor. | PR-22 → Full |
| 2700 Personnel pre-employment checks<br>L1–L3, Table 1, p. 24 | CTL-PS-001 (P) | Partial | CTL-PS-001 screens every employee and contractor before the start date to a level set per role. Not covered: the named checks in the screening_level value (credentials, employment history, qualifications, BPSS), which are not in the reference value. The legal carve-out matches the standard. | PR-24 → Full |
| 2701 Personnel security vetting*<br>L1–L3, Table 1, p. 25 | CTL-PS-001 (P) | Partial | CTL-PS-001 re-screens sensitive roles and screens movers to the higher level. Not covered: a policy for applying BPSS and National Security Vetting by role, and the willingness to vet staff after award (the footnote). | PR-24 → Full |
| 2702 Joiners, movers and leavers<br>L1–L3, Table 1, p. 25 | CTL-AC-004 (P); CTL-PS-004 (P) | Partial | CTL-AC-004 disables leavers within 24 hours and re-approves movers within 30 days; CTL-PS-004 recovers hardware. Not covered: a joiner step (Document F feedback 4) and software returned or revoked as part of the policy. | PR-24 → Full |
| 2703 Whistleblowing<br>L1–L3, Table 1, p. 25 | CTL-IR-001 (P); CTL-PS-003 (P); CTL-AT-001 (P) | Partial | CTL-IR-001 publishes a reporting channel for suspected violations; CTL-PS-003 defines a graduated disciplinary process. Not covered: training for staff and contractors to recognise and report, and protection from recrimination for those who report. | PR-26 → Full |
| 2704 Environmental controls<br>L1–L3, Table 1, p. 25 | CTL-PE-003 (F) | Full | CTL-PE-003 records a protection measure for each applicable threat (fire, temperature and humidity, power and cooling failure), requires the measures in place and tests utilities, which is the environmental controls the clause lists where appropriate. Evidence: site risk assessment, test records. |  |
| 3100 Security monitoring<br>L1–L3, Table 1, p. 25 | CTL-AU-002 (P) | Partial | CTL-AU-002 triages security alerts and verifies detection coverage every 90 days. Not covered: tracking the ongoing effectiveness of protective measures from monitoring. | PR-09 → Full |
| 3101 Monitor security controls<br>L1–L2, Table 1, p. 26 | CTL-AU-002 (P) | Partial | Levels 1 and 2 only (replaced by 3102 at Level 3). CTL-AU-002 uses approved use cases and a 4-hour triage. Not covered: a documented monitoring scope that states events, frequency, roles and an escalation matrix. | PR-09 → Full |
| 3102 Continuously monitor security controls<br>L3, Table 1, p. 26 | CTL-AU-002 (P) | Partial | Level 3 only. CTL-AU-002 triages alerts within 4 hours for high severity. Not covered: 24x7x365 monitoring of all systems in production and non-production, and documented tools for monitoring and correlation. CTL-PE-002 is 24/7 for physical monitoring only. | PR-09 → Full |
| 3103 Securing logs<br>L2–L3, Table 1, p. 26 | CTL-AU-001 (P) | Partial | CTL-AU-001 retains logs 12 months with integrity protection. Not covered: read access limited to accounts with a business need, protection of audit tools, and deletion after the documented retention period. | PR-08 → Full |
| 3104 Security event triage<br>L2–L3, Table 1, p. 26 | CTL-AU-002 (F) | Full | CTL-AU-002 triages alerts within 4 hours (high severity) and verifies detection coverage, which is the evidence from the monitoring tool that alerts are reliable. Evidence: alert triage records. |  |
| 3105 Identifying security incidents<br>L2–L3, Table 1, p. 26 | CTL-AU-002 (P); CTL-IR-001 (P) | Partial | CTL-AU-002 triages alerts; CTL-IR-001 assesses reports and runs the incident process. Not covered: adding knowledge of the threat and the systems to alerts, and a defined hand-off to incident response for confirmed or unconfirmed incidents. | PR-09 → Full |
| 3106 Monitoring tools and skills<br>L2–L3, Table 1, p. 26 | None | Gap | No Enterprise Control sets the skills, tools and roles of monitoring staff, including outsourced monitoring, or their contextual knowledge of Functions. | PR-09 → Full |
| 3107 Create, retain and correlate audit logs<br>L1–L3, Table 1, p. 27 | CTL-AU-001 (P) | Partial | CTL-AU-001 centralises logs within 15 minutes with UTC timestamps, a single NTP source and 12 months retention with integrity protection on a separate platform. Not covered: the minimum fields (user ID, device accessed, port), key event types, weekly review of logs, 6-monthly review of event types, alerting on logging failures, and making logs available on request. | PR-08 → Full |
| 3108 Audit reduction and report generation<br>L1–L3, Table 1, p. 27 | CTL-AU-001 (P) | Partial | CTL-AU-001 protects the integrity of stored events. Not covered: an audit record reduction and report generation capability for on-demand review and after-the-fact investigation that leaves the original content and time order untouched. | PR-08 → Full |
| 3109 Integration of records with incident management<br>L1–L3, Table 1, p. 27 | CTL-AU-002 (P); CTL-IR-001 (P) | Partial | CTL-AU-002 triages alerts and CTL-IR-001 handles incidents. Not covered: integration of audit record review, analysis and reporting with the governance and incident management structure. | PR-09 → Full |
| 3110 Monitor alerts/advisories and take action<br>L2–L3, Table 1, p. 27 | CTL-SI-002 (F) | Full | CTL-SI-002 keeps an approved list of intelligence sources, which include vendor security advisories, triages every item within a set time and records an action for each relevant one. Evidence: triage and action records. |  |
| 3200 Proactive security event discovery<br>L1–L3, Table 1, p. 28 | CTL-AU-002 (P) | Partial | CTL-AU-002 verifies detection coverage of approved use cases. Not covered: detection of malicious activity that evades signature-based tools, such as hunting or behaviour analytics. | PR-09 → Full |
| 3201 System abnormalities for attack detection<br>L1–L3, Table 1, p. 28 | CTL-AU-002 (P) | Partial | CTL-AU-002 detects the approved use cases. Not covered: defining examples of abnormal system behaviour and acting on them. | PR-09 → Full |
| 3202 Proactive attack discovery<br>L2–L3, Table 1, p. 28 | CTL-AU-002 (F) | Full | CTL-AU-002 triages alerts and verifies at least every 90 days that detection covers the approved use cases, which is reasonable, proportionate detection of malicious activity. CTL-SI-001 adds endpoint detection. |  |
| 3203 Use indicators of compromise from alerts<br>L1–L3, Table 1, p. 28 | CTL-SI-002 (P) | Partial | CTL-SI-002 acts on advisories and indicators from approved sources; CTL-SC-007 ingests indicator feeds into the web filter. Not covered: a list of agreed and managed indicators of compromise used to act on system alerts. | PR-09 → Full |
| 3204 Presence of unauthorised system components<br>L1–L3, Table 1, p. 28 | CTL-CM-002 (P); CTL-CM-004 (P) | Partial | CTL-CM-002 reconciles inventory sources and CTL-CM-004 limits software to the approved catalog. Not covered: tooling to detect unauthorised hardware, software and firmware, and the response (disable network access, isolate, notify administrators). | PR-31 → Full |
| 4100 Response and recovery planning<br>L1–L3, Table 1, p. 28 | CTL-IR-001 (P) | Partial | CTL-IR-001 runs a defined incident process exercised every 12 months. Not covered: tested incident processes tied to continuity of Functions and Data, and mitigation activities designed and automated to contain impact. | PR-26 → Partial |
| 4101 Response plan<br>L2–L3, Table 1, p. 28 | CTL-IR-001 (P) | Partial | CTL-IR-001 has an approved incident process. Not covered: a plan based on a risk assessment, covering a range of scenarios and kept current. | PR-26 → Full |
| 4102 Response and recovery capability<br>L2–L3, Table 1, p. 29 | CTL-IR-001 (P); CTL-CP-003 (P) | Partial | CTL-IR-001 handles and closes incidents; CTL-CP-003 keeps minimum security in force in degraded operation. Not covered: access to information sources for decisions, and coordination of incident handling with contingency planning. | PR-26 → Partial |
| 4103 Testing and exercising<br>L2–L3, Table 1, p. 29 | CTL-IR-001 (P); CTL-IR-003 (P) | Partial | CTL-IR-001 exercises the process at least every 12 months, which matches the interval. Not covered: scenarios drawn from past incidents (of the organisation and others), threat intelligence and risk assessments. | PR-26 → Full |
| 4104 Incident handling capability<br>L1–L3, Table 1, p. 29 | CTL-IR-001 (P); CTL-IR-002 (P); CTL-IR-003 (P) | Partial | CTL-IR-001 classifies, handles and closes incidents; CTL-IR-002 reports significant incidents to the competent authority; CTL-IR-003 handles evidence. Not covered: a single capability with forensic analysis and containment steps and reporting to officials and authorities for all incidents. | PR-26 → Partial |
| 4105 Exfiltration tests<br>L2–L3, Table 1, p. 29 | None | Gap | No Enterprise Control tests data exfiltration at network boundaries. CTL-VR-002 tests applications and the external attack surface; CTL-SC-005 monitors leakage but is not a test. | PR-11 → Full |
| 4106 Attempted unauthorised connections from staff<br>L1–L3, Table 1, p. 29 | None | Gap | No Enterprise Control audits the identity of internal users behind denied communications. CTL-SC-007 alerts on unexpected outbound connections from servers but names no user. | PR-18 → Full |
| 4200 Lessons learned<br>L1–L3, Table 1, p. 29 | CTL-IR-003 (P) | Partial | CTL-IR-003 reviews high severity incidents within 10 working days, records whether the risk assessment, procedures or training must change and tracks actions with an owner and due date. Not covered: root cause analysis as a stated step, review of all incidents (others get trend reviews only), and implementation within 30 days of the analysis. | PR-26 → Full |
| 4201 Business Continuity Risk Assessments<br>L2–L3, Table 1, p. 29 | None | Gap | No Enterprise Control assesses business continuity risks or records them in a risk register with the mitigations. CTL-CP-003 and CTL-CP-005 set procedures and redundancy but do not assess risk. | PR-02 → Full |
| 4202 Operation resilience for equipment<br>L3, Table 1, p. 30 | CTL-CP-005 (P) | Partial | Level 3 only. CTL-CP-005 lists single points of failure, including network connections and provider links, for systems at Availability Impact Level High or higher. Not covered: assessing the need for redundant networking and telecommunications for all Functions, and protecting them where required. | PR-35 → Full |

## 4. Enterprise Control to Requirement

All 68 Controls of the baseline. Each Requirement is shown with its levels.

| Enterprise Control ID | Matching Requirement IDs | No match or pending notes |
| --- | --- | --- |
| CTL-AC-001 Privileged access protection | Full: 2417 (L1–L3). Partial: 2203 (L2–L3), 2216 (L2–L3), 2424 (L2–L3). | |
| CTL-IA-001 Multi-factor authentication | Full: 2201 (L2–L3). Partial: 2200 (L1–L3), 2215 (L1–L3), 2218 (L1–L3), 2305 (L1–L3), 2512 (L1–L3). | |
| CTL-AC-002 Inactive account management | Partial: 2209 (L3). | |
| CTL-AC-003 User access review | Partial: 2200 (L1–L3), 2210 (L1–L3). | |
| CTL-AC-004 Joiner, mover and leaver deprovisioning | Partial: 2200 (L1–L3), 2209 (L3), 2210 (L1–L3), 2702 (L1–L3). | |
| CTL-IA-002 Secrets management | Partial: 2208 (L2–L3), 2212 (L2–L3), 2424 (L2–L3). | |
| CTL-CM-001 Secure configuration baseline | Full: 2401 (L1–L3). Partial: 2204 (L1–L3), 2400 (L1–L3), 2415 (L3), 2418 (L1–L3). | |
| CTL-CM-002 System and asset inventory | Partial: 1300 (L1–L3), 1301 (L2–L3), 2202 (L2–L3), 2415 (L3), 2423 (L1–L3), 3204 (L1–L3). | |
| CTL-CM-003 Change management | Partial: 2404 (L1–L3). | |
| CTL-CM-004 Approved software and images | Full: 2409 (L1–L3). Partial: 2204 (L1–L3), 2216 (L2–L3), 2410 (L1–L3), 3204 (L1–L3). | |
| CTL-VR-001 Vulnerability remediation | Partial: 2402 (L1–L3), 2405 (L1–L3). | |
| CTL-VR-002 Security testing | Partial: 2403 (L1–L3). | |
| CTL-AU-001 Centralized security logging | Full: 2421 (L1–L3). Partial: 2206 (L1–L3), 3103 (L2–L3), 3107 (L1–L3), 3108 (L1–L3). | |
| CTL-AU-002 Security monitoring and alerting | Full: 3104 (L2–L3), 3202 (L2–L3). Partial: 3100 (L1–L3), 3101 (L1–L2), 3102 (L3), 3105 (L2–L3), 3109 (L1–L3), 3200 (L1–L3), 3201 (L1–L3). | |
| CTL-SI-001 Endpoint protection | Partial: 2411 (L1–L3), 2426 (L1–L3). | |
| CTL-SC-001 Data encryption | Partial: 2300 (L1), 2302 (L2–L3), 2308 (L2–L3), 2317 (L1–L3), 2318 (L1–L3), 2414 (L1–L3). | |
| CTL-SC-002 Network segmentation | Full: 2508 (L1–L3). Partial: 2427 (L1–L3), 2429 (L1–L3), 2501 (L1–L3), 2507 (L1–L3). | |
| CTL-SC-003 Public exposure restriction | Partial: 2429 (L1–L3). | |
| CTL-SC-004 Cryptographic key management | Partial: 2319 (L1–L3). | |
| CTL-CP-001 Backup | Partial: 2504 (L1), 2505 (L2–L3). | |
| CTL-CP-002 Recovery testing | Partial: 2502 (L1), 2503 (L2–L3), 2505 (L2–L3). | |
| CTL-IR-001 Incident response handling | Partial: 2703 (L1–L3), 3105 (L2–L3), 3109 (L1–L3), 4100 (L1–L3), 4101 (L2–L3), 4102 (L2–L3), 4103 (L2–L3), 4104 (L1–L3). | |
| CTL-IR-002 Significant incident reporting | Partial: 4104 (L1–L3). | |
| CTL-SR-001 Provider and supplier security assurance | Partial: 1400 (L1–L3), 1401 (L1–L3), 2323 (L1–L3). | Since #538 the Control also tests supplier agreements (A.5.20). |
| CTL-PT-001 Personal data inventory | Partial: 2314 (L0–L3), 2316 (L1–L3), 2423 (L1–L3). | |
| CTL-PM-001 AI system inventory | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-PM-002 Information security policy framework | Full: 1100 (L1–L3), 2100 (L1–L3). Partial: 1101 (L2–L3), 2604 (L1–L3). | |
| CTL-PM-003 Security roles and responsibilities | Partial: 1100 (L1–L3), 1101 (L2–L3), 1102 (L1–L3), 1103 (L2–L3). | |
| CTL-AC-005 Role-based access and segregation of duties | Full: 2205 (L1–L3), 2207 (L1–L3). Partial: 2200 (L1–L3), 2208 (L2–L3), 2300 (L1). | |
| CTL-SI-002 Threat intelligence | Full: 3110 (L2–L3). Partial: 1204 (L3), 3203 (L1–L3). | |
| CTL-SA-001 Security requirements in projects and acquisitions | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-PS-004 Return of assets | Partial: 2702 (L1–L3). | |
| CTL-RA-001 Information classification and labelling | Partial: 2301 (L2–L3). | |
| CTL-SC-005 Information transfer and data leakage prevention | Partial: 2301 (L2–L3), 2302 (L2–L3), 2316 (L1–L3), 2320 (L2–L3). | |
| CTL-SR-002 Cloud service security | Partial: 1400 (L1–L3). | |
| CTL-IR-003 Post-incident review and evidence handling | Partial: 4103 (L2–L3), 4104 (L1–L3), 4200 (L1–L3). | |
| CTL-CP-003 Security during disruption | Partial: 4102 (L2–L3). | |
| CTL-PM-004 Legal, regulatory and contractual obligations | Partial: 2314 (L0–L3). | |
| CTL-CM-006 Intellectual property rights | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-SI-003 Records retention and information deletion | Partial: 2308 (L2–L3), 2323 (L1–L3). | |
| CTL-CA-001 Independent review of information security | Partial: 1205 (L2–L3), 1206 (L2–L3). | |
| CTL-CA-003 Compliance with policies | Partial: 1206 (L2–L3), 2101 (L2–L3). | |
| CTL-PS-001 Personnel screening and terms of employment | Partial: 2700 (L1–L3), 2701 (L1–L3). | |
| CTL-PS-002 Confidentiality and non-disclosure agreements | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-PS-003 Disciplinary process | Partial: 2703 (L1–L3). | |
| CTL-AT-001 Security awareness and training | Full: 2600 (L1–L3). Partial: 2602 (L2–L3), 2603 (L1–L3), 2703 (L1–L3). | |
| CTL-AC-006 Remote working and remote access | Full: 2307 (L1–L3). Partial: 2202 (L2–L3), 2305 (L1–L3), 2306 (L1–L3), 2311 (L1–L3), 2312 (L1–L3), 2417 (L1–L3). | |
| CTL-PE-001 Physical perimeter and entry control | Full: 1501 (L1–L3), 1502 (L1–L3). Partial: 1500 (L1–L3), 1503 (L1–L3), 2422 (L1–L3). | |
| CTL-PE-002 Physical security monitoring | Partial: 1500 (L1–L3). | |
| CTL-PE-003 Environmental protection and supporting utilities | Full: 2704 (L1–L3). Partial: 1300 (L1–L3). | |
| CTL-PE-006 Working in secure areas | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-PE-007 Equipment siting and protection | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-PE-004 Assets off-premises | Full: 2309 (L2–L3), 2322 (L1–L3). Partial: 2312 (L1–L3), 2317 (L1–L3). | |
| CTL-PE-005 Cabling security | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-MA-001 Equipment maintenance | Partial: 2511 (L1–L3), 2512 (L1–L3), 2513 (L1–L3). | |
| CTL-AC-007 Clear desk and clear screen | Full: 2408 (L1–L3). Partial: 2308 (L2–L3), 2312 (L1–L3), 2604 (L1–L3). | |
| CTL-MP-001 Storage media lifecycle and secure disposal | Full: 2310 (L1–L3), 2313 (L2–L3). Partial: 2320 (L2–L3), 2323 (L1–L3), 2506 (L2–L3). | |
| CTL-SA-002 Secure development lifecycle | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-SR-003 Outsourced development oversight | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-SA-003 Source code and pipeline protection | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-CM-005 Separation of environments | Partial: 2404 (L1–L3), 2422 (L1–L3). | |
| CTL-SA-004 Test information | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-PT-002 Data masking | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
| CTL-CP-004 Capacity management | Partial: 2501 (L1–L3). | |
| CTL-CP-005 Redundancy of information processing facilities | Partial: 2500 (L0–L3), 2501 (L1–L3), 4202 (L3). | |
| CTL-SC-006 Network service security | Partial: 2304 (L1–L3), 2305 (L1–L3), 2306 (L1–L3), 2414 (L1–L3). | |
| CTL-SC-007 Web filtering | Partial: 2320 (L2–L3), 2411 (L1–L3), 2427 (L1–L3), 2428 (L1–L3), 2604 (L1–L3). | |
| CTL-CA-002 Protection of systems during audit testing | No match | No Requirement of DEF STAN 05-138 Issue 4 maps to it, at any level. |
## 5. Obligations beyond technical coverage

None of these is a technical Control; each needs its own evidence in addition to the Requirement rows.

| ID | Obligation and source | Evidence it needs | How it is handled today or proposed |
| --- | --- | --- | --- |
| O1 | Cyber Essentials certification covering the scope of all aspects of the contract, kept for the contract's duration (0001, p. 7). Levels 0 to 3. | Current certificate from an accredited body; scope statement naming the Systems or environments; renewal date and plan. | `DEFSTAN-SUP-01` in the import file; PR-04. The #531 crosswalk shows technical coverage of Cyber Essentials, which is not the certificate. |
| O2 | Cyber Essentials Plus certification, same scope and duration (0002, p. 7). Levels 2 and 3. | Current Plus certificate; scope; renewal plan; the certification body's technical verification report. | `DEFSTAN-SUP-02`; PR-04. |
| O3 | The Cyber Risk Profile is assigned by the CSM Risk Assessment Process (cl. 2.1, p. 6) and the level that applies comes from the contract, not from the Supplier's choice (cl. 2.8, p. 6). | The contract or tender document naming the Level; the Cyber Risk Assessment record; for each Boundary, the Framework (level) in scope. | Not a Control. The Boundary holds the level (CONTEXT.md, Compliance Boundary). The standard does not describe the Cyber Risk Assessment itself, so its content cannot be checked here. |
| O4 | Supplier Assurance Questionnaire. The standard does not mention it; it belongs to the wider CSM process the standard refers to (cl. 0.1 and 2.1). | The completed questionnaire and the submission record, and consistency between its answers and the Control Assessments. | Not verifiable from this source; treat as a contract-specific obligation. Open item for the product owner (decision 8). |
| O5 | For every control requirement, a documented and implemented control with auditable evidence (cl. 2.4, p. 6). | For each Requirement: the document, the implementation and an evidence record a third party can audit. | This is what a Control Assessment with evidence provides; nothing is added to the 68 Controls. |
| O6 | Where a control is inappropriate or impractical, document it and flag it to the Authority at bid time, or immediately if found during the contract (cl. 2.5, p. 6). | The documented deviation, the date and the message to the Authority, and its acknowledgement. | The app's gap acceptance records the first; the flag to the Authority is outside the Library. |
| O7 | Contract documents prevail for the definition of Functions and Data: DEFCON 658 and the Security Aspects Letter where issued (cl. 2.6 to 2.8, p. 6); contracts may require more than the standard (cl. 1.4, p. 5); the standard does not reduce other contractual or legal requirements (cl. 1.6). | The contract clauses and the Security Aspects Letter, mapped to the Systems and Data in scope. | Links to CTL-PM-004 (obligations register). |
| O8 | Reporting incidents to the MOD. Issue 3's reporting clause was removed because it duplicated DEFCON 658 (p. 36); 4104 asks for reporting to officials and authorities (p. 29). | DEFCON 658 timelines, the incident report to the MOD, and its acknowledgement. | CTL-IR-002 reports significant incidents to a competent authority with 24, 72 hour and one-month deadlines; the DEFCON 658 deadlines are not in the pinned source and may differ. Open item (decision 8). |
| O9 | Flow-down to sub-contractors and suppliers. The standard has no clause that says it explicitly; it follows from managing supply chain risk (1400, 1401, p. 8 and 9), from encrypting transfers to third parties (2302) and from third-party disposal (2323 item iii, p. 16). DEFCON 658 may impose it by contract. | The sub-contract clauses, the supplier's declared Level, and evidence that the supplier meets it. | PR-29 (CTL-SR-001), narrowed by #538: CTL-SR-001 now tests that each supplier agreement has security terms and a subcontracting term with the same terms passed on. That is a term in the agreement with the supplier, not the Supplier flowing the standard's Level down in its own sub-contracts; the second half is still not tested. The DEFCON 658 text was not available. |
| O10 | Attestation of destruction to the Authority where the contract specifies it (2323 item ii, p. 16). | The certificate or statement of destruction and the contract clause that asked for it. | PR-21. |
| O11 | National Security Vetting: willingness to vet staff after award within the time agreed with the project delivery team (2701 footnote, p. 25). | A vetting policy, staff lists with the required level, and the agreed timescale. | PR-24. |
| O12 | Compliance with law and contract does not follow from compliance with the standard (standard clauses d, p. 3, and cl. 1.6, p. 5). | Legal register entries for UK GDPR and other duties. | CTL-PM-004; PR-33. |

## 6. Proposed changes

These are proposals only. The Control Library, `enterprise-data.js` and the import files stay unchanged until they are reviewed. Where the extended Control is a Document F control, the change is applied locally and added to the feedback for Document F's authors, as README decision 3 does for the three agreed extensions; if a later crosswalk proposes the same change, the cross-Framework summary on #525 merges them. Wording is illustrative, as the library's own parameters are. Indicative NIST references are to be verified before use. A proposal reaches Full only if it also removes any parameter, severity, class or scope cutoff in the existing Control that is narrower than the Requirement (for example the severity gate of CTL-IR-003, the Availability Impact Level cutoff of CTL-CP-005 and the encryption scope of CTL-SC-001); PR-09, PR-14, PR-26, PR-32 and PR-35 state that removal explicitly. Each proposal's "Expected coverage after" lists, per Requirement, the verdict now and the verdict if every proposal named on that row is adopted.

### PR-01 Information security risk assessment and treatment

- **Gap and Requirement IDs.** 1103, 1200, 1201, 1202, 1204, 2400.
- **Affected Enterprise Control IDs.** New CTL-RA-002 (owner Chief information security officer), or keep the ISO 27001 clause Controls (decision 1).
- **Proposed change.** Option A: leave the 68 unchanged; DEF STAN risk requirements map to the base clause Controls ISMS-6.1.2, ISMS-6.1.3 and ISMS-8.2, as the import file does now. Option B: add CTL-RA-002 "Information security risk assessment and treatment" with the statement: "Security risks to in-scope systems, information and individuals are identified, analysed and evaluated under {risk_method} at least every {risk_assessment_interval} and after a significant change or incident; every risk above {risk_acceptance_threshold} has a treatment decision, an owner and a due date; the results are communicated to {risk_recipients}; and risks to security are weighed with the organization's other risks in {enterprise_risk_register}." Parameters: risk_assessment_interval = 12 months; risk_acceptance_threshold set in the risk method. Indicative mappings, to verify: NIST SP 800-53 Rev. 5 RA-3, RA-7, PM-9; ISO 27001 clauses 6.1.2, 6.1.3, 8.2, 8.3 (not Annex A); NIS2 Art. 21(2)(a). Threat intelligence from CTL-SI-002 is a stated input (1204); the control-selection link covers 2400.
- **Expected coverage after.** 1103 (Partial → Partial, with PR-28); 1200 (Gap → Full); 1201 (Gap → Full); 1202 (Gap → Full); 1204 (Partial → Partial, with PR-09); 2400 (Partial → Partial).
- **Effect on other mappings, ownership and assessment.** No Annex A item changes (the clauses are not Annex A items). Under Option B the base clause Controls ISMS-6.1.2, ISMS-6.1.3 and ISMS-8.2 would either be retired or kept as overlapping Controls; the ISO 27001, CMMC and CSA CCM import files map to them today.
- **Rationale and remaining gaps.** The Enterprise Control baseline has no organisation-level risk assessment because Annex A has none, yet three Level 1 requirements and one at Level 2 depend on it. This is the one place where the choice between keeping the clause Controls and replacing them matters (decision 1).

### PR-02 Business continuity risk assessment

- **Gap and Requirement IDs.** 4201.
- **Affected Enterprise Control IDs.** Extend CTL-CP-003 Security during disruption (same owner, Head of IT operations).
- **Proposed change.** Add to the statement: "; and a business continuity risk assessment of the risks, threats, likelihood and impact of a service outage or data breach for each in-scope business service is recorded in the risk register at least every {bc_risk_review_period}, with the controls or procedures that mitigate or remove each risk". Parameter: bc_risk_review_period = 12 months. Indicative NIST: RA-3, CP-2.
- **Expected coverage after.** 4201 (Gap → Full).
- **Effect on other mappings, ownership and assessment.** Adds RA-3 to the NIST field; Annex A A.5.29 unchanged. If PR-01 Option B is chosen, the register can be the one PR-01 defines.
- **Rationale and remaining gaps.** The disruption procedures already have the owner and trigger; the assessment is the input that decides what they must cover.

### PR-03 Network boundary: diagrams, boundary monitoring and rule lifecycle

- **Gap and Requirement IDs.** 1203, 2427, 2429, 2430, 2507.
- **Affected Enterprise Control IDs.** Extend CTL-SC-002 Network segmentation (Head of network engineering).
- **Proposed change.** Add: network diagrams of boundaries, internal and external connections and systems are kept up to date and reviewed at least every {diagram_review_period} (1203); communications at external and key internal boundaries, remote workers included, are monitored (2427); each rule in the rule base has an authorised approver (the Change Advisory Board for new paths) and a recorded business need (2429, 2507); and rules without a current business need are removed within {rule_removal_sla} of being found, found by a review at least every {rule_review_period} (2430, 2507). Parameters: diagram_review_period = 12 months; rule_review_period = 6 months; rule_removal_sla = 30 days. State that the zone model includes a zone for publicly accessible components (2508).
- **Expected coverage after.** 1203 (Gap → Full); 2427 (Partial → Full); 2429 (Partial → Full); 2430 (Gap → Full); 2507 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** No Annex A change (A.8.22 stays). Adds NIST SC-7(5), SC-7(12), CM-2 (indicative). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** One owner, one rule base and one test (a rule-base review) cover all five requirements.

### PR-04 Cyber Essentials and Cyber Essentials Plus certification

- **Gap and Requirement IDs.** 0001, 0002.
- **Affected Enterprise Control IDs.** Reuse the import file's Supplementary Controls DEFSTAN-SUP-01 and DEFSTAN-SUP-02; no Enterprise Control.
- **Proposed change.** Keep the certification as a per-System Supplementary Control (certificate scope covers the System, renewal plan), as the import files do. No Enterprise Control is added. Obligations O1 and O2 in section 5 carry the evidence.
- **Expected coverage after.** 0001 (Gap → Supplementary Control); 0002 (Gap → Supplementary Control).
- **Effect on other mappings, ownership and assessment.** None to Annex A or the 68 Controls. The #531 crosswalk maps the technical content of Cyber Essentials; it cannot stand in for the certificate.
- **Rationale and remaining gaps.** A certificate is an attestation by an external body, not an operating Control; the guide treats such obligations separately from technical coverage.

### PR-05 User authentication hygiene

- **Gap and Requirement IDs.** 2210, 2211, 2212, 2213, 2214, 2215, 2419, 2420.
- **Affected Enterprise Control IDs.** Extend CTL-IA-001 Multi-factor authentication (Head of identity and access management); IA-001 owner and evidence (identity provider sign-in policy) are the same.
- **Proposed change.** Rename to "Authentication of users" and add: the identity provider enforces credential quality ({credential_policy}: length, complexity or banned-password screening, reuse history, banned words and patterns); locks an account after at most {lockout_attempts} failed sign-ins for at least {lockout_duration}, doubling on repeats; delivers first-time and one-time passwords through a secure channel, stored securely until used and changed at first sign-in; shows nothing in clear text while credentials are typed; gives no failure feedback that says which part was wrong; and protects authentication against replay for standard users as well as administrators. Parameters from DEF STAN: lockout_attempts = 10; lockout_duration = 15 minutes. Indicative NIST: IA-5, IA-6, IA-2(8), AC-7.
- **Expected coverage after.** 2210 (Partial → Partial); 2211 (Gap → Full); 2212 (Partial → Partial, with PR-20); 2213 (Gap → Full); 2214 (Gap → Full); 2215 (Partial → Full); 2419 (Gap → Full); 2420 (Gap → Full).
- **Effect on other mappings, ownership and assessment.** A.8.5 stays; A.5.17 (authentication information) is currently mapped to CTL-IA-002, which covers workload credentials only, so this also closes that gap in the Annex A crosswalk. Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** All the settings are read from the same place and verified in the same test, so an extension fits better than a new Control. Alternative: a new CTL-IA-003 if the owner wants the MFA test kept small (decision 4).

### PR-06 Warning notices before access

- **Gap and Requirement IDs.** 2406, 2407.
- **Affected Enterprise Control IDs.** Reuse DEFSTAN-SUP-05 (general warning) and DEFSTAN-SUP-03 (specific handling); alternative is a new Control.
- **Proposed change.** Keep both as per-System Supplementary Controls. If the product owner prefers an Enterprise Control, a new CTL-AC-008 "Warning notice before access" (owner Head of end-user computing, role to define) with: "Before access to an in-scope information system users accept a notice that use is monitored, recorded and audited, that unauthorised use is prohibited and subject to criminal and civil penalties, and that continuing means consent; systems that hold information with specific handling requirements imposed by the UK or its International Partners show authenticated users an additional notice, including export controls."
- **Expected coverage after.** 2406 (Gap → Supplementary Control); 2407 (Gap → Supplementary Control).
- **Effect on other mappings, ownership and assessment.** No Annex A item (ISO 27001 has no pre-access notice).
- **Rationale and remaining gaps.** The notice is a per-System setting, which is how the Supplementary Controls already model it; no other framework in this review needs it yet.

### PR-07 Publicly accessible information

- **Gap and Requirement IDs.** 2321.
- **Affected Enterprise Control IDs.** Reuse DEFSTAN-SUP-04; alternative is a new Control.
- **Proposed change.** Keep as a per-System Supplementary Control (named publishers, trained, pre-posting review, periodic review and take-down). If an Enterprise Control is preferred: new CTL-SC-009 with owner Head of information management (role to define).
- **Expected coverage after.** 2321 (Gap → Supplementary Control).
- **Effect on other mappings, ownership and assessment.** No Annex A item.
- **Rationale and remaining gaps.** Publication is a different trigger and evidence from transfers to external parties (CTL-SC-005), so extending it was rejected.

### PR-08 Logging: content, access and review

- **Gap and Requirement IDs.** 2203, 2206, 2216, 3103, 3107, 3108.
- **Affected Enterprise Control IDs.** Extend CTL-AU-001 Centralized security logging (Head of security operations).
- **Proposed change.** Add to the statement: read access to log data and to logging configuration is limited to {log_access_groups} on a recorded need, audit tools are protected from change and deletion (2206, 3103); each event records at least date, time, user ID, device and port and covers {key_event_types} (3107); logs are reviewed at least every {log_review_interval} and the event types reviewed every {event_type_review_interval}; a failure of logging raises an alert; logs are deleted after the documented retention period (3103); records can be reduced and reported on demand without changing their content or order (3108); and every use of a privileged function by a non-privileged user is logged (2216), and privileged actions are recorded (2203). Parameters: log_review_interval = 7 days; event_type_review_interval = 6 months; key_event_types = critical file access, account creation, repeated failed sign-ins, logging failures, events on internet-connected systems.
- **Expected coverage after.** 2203 (Partial → Full); 2206 (Partial → Full); 2216 (Partial → Full); 3103 (Partial → Full); 3107 (Partial → Full); 3108 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.15 and A.8.17 stay. Adds NIST AU-3, AU-6, AU-7, AU-9, AU-5 (indicative; AU-9 is already a to-verify item, Document F feedback 9). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** The requirements describe one logging chain with one owner and one test. Document F's 15 minutes and 12 months already meet the DEF STAN thresholds.

### PR-09 Security monitoring: scope, hours, skills, hand-off

- **Gap and Requirement IDs.** 1204, 3100, 3101, 3102, 3105, 3106, 3109, 3200, 3201, 3203.
- **Affected Enterprise Control IDs.** Extend CTL-AU-002 Security monitoring and alerting (Head of security operations).
- **Proposed change.** Add: a documented monitoring scope states the events covered, the frequency, roles and an escalation matrix, reviewed every {monitoring_review_period} (3101); for systems at {continuous_monitoring_class} the monitoring runs 24x7x365 in production and non-production, with the tools for monitoring and correlation documented (3102); monitoring staff, internal or outsourced, hold the skills, tools and roles that match the threats and systems and the contextual knowledge of the Functions (3106); alerts are enriched with threat and system context and hand off to CTL-IR-001 (3105, 3109); detection includes behaviour-based use cases and defined examples of abnormal behaviour (3200, 3201); and the indicators of compromise acted on are agreed and managed (3203). Also state a triage_sla for every severity (4 hours for high, 1 working day for the rest), so no alert falls outside the triage commitment (3105, 3109). Parameters: monitoring_review_period = 12 months; continuous_monitoring_class = all in-scope systems at the Level 3 profile.
- **Expected coverage after.** 1204 (Partial → Partial, with PR-01); 3100 (Partial → Full); 3101 (Partial → Full); 3102 (Partial → Full); 3105 (Partial → Full); 3106 (Gap → Full); 3109 (Partial → Full); 3200 (Partial → Full); 3201 (Partial → Full); 3203 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.16 stays. Adds NIST SI-4, IR-4(1), AU-6(1) (indicative). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Level 3 asks for 24x7; making it a parameter of the same Control avoids a second monitoring Control.

### PR-10 Vulnerability and patch management

- **Gap and Requirement IDs.** 2402, 2405.
- **Affected Enterprise Control IDs.** Extend CTL-VR-001 Vulnerability remediation (Head of security operations).
- **Proposed change.** Add: assets are also scanned after a major system or application update; findings are rated on CVSS v3 or later and patches prioritised by it; a finding not fixed within its SLA has a Risk Treatment Plan with owner and date; the patch programme names endpoints, network devices and software and has a process for out-of-band emergency patching and mitigations. Existing 7-day scan and 14 and 30 day SLAs stay (they exceed the standard's monthly scan).
- **Expected coverage after.** 2402 (Partial → Full); 2405 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.8 stays. Adds NIST RA-5(2), SI-2 (indicative). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Same owner, trigger and evidence.

### PR-11 Penetration and exfiltration testing

- **Gap and Requirement IDs.** 2403, 4105.
- **Affected Enterprise Control IDs.** Extend CTL-VR-002 Security testing (Head of security operations).
- **Proposed change.** Add: the test of the external attack surface is a penetration test by qualified testers to an industry standard, with a record of scope and method, counts of critical, high and medium findings, tester name, date and remediation plan, and findings are remediated in line with risk; and data exfiltration is tested at the network boundaries at least every {exfiltration_test_interval} over both authorised and covert channels. Parameter: exfiltration_test_interval = 12 months.
- **Expected coverage after.** 2403 (Partial → Full); 4105 (Gap → Full).
- **Effect on other mappings, ownership and assessment.** A.8.29 stays. Adds NIST CA-8, SC-7 (indicative). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Same owner and cadence; the exfiltration test is another test type in the same programme.

### PR-12 Change procedure content

- **Gap and Requirement IDs.** 2404, 2422.
- **Affected Enterprise Control IDs.** Extend CTL-CM-003 Change management (Head of IT service management).
- **Proposed change.** Add: the change procedure is documented, published and reviewed at least every {change_policy_review_period}, defines change types including an emergency class (deployed before approval, approved afterwards within {emergency_approval_period}) and the roles that raise and approve changes; each change has acceptance criteria, a business impact analysis, a back-out procedure, a security impact analysis with mitigations, and a full audit trail of request, testing, approvals and outcome; and the access restrictions tied to a change are defined and approved with it (2422). Parameters: change_policy_review_period = 12 months; emergency_approval_period = 5 working days.
- **Expected coverage after.** 2404 (Partial → Full); 2422 (Partial → Partial).
- **Effect on other mappings, ownership and assessment.** A.8.32 stays. This is the same change as Document F feedback 6 (emergency class), so the two are decided together.
- **Rationale and remaining gaps.** Resolves the emergency-class gap that CTL-CM-005 already relies on.

### PR-13 Software catalog: review, mobile code, integrity

- **Gap and Requirement IDs.** 2410, 2413, 2425.
- **Affected Enterprise Control IDs.** Extend CTL-CM-004 Approved software and images (Head of platform engineering).
- **Proposed change.** Add: the approved catalog is reviewed at least every {catalog_review_period} (2410); acceptable and unacceptable mobile code is defined and its use identified, authorised, monitored and controlled (2413); and an integrity verification tool detects unauthorised changes to web-facing and critical software and firmware and triggers CTL-IR-001 on a mismatch (2425). Parameter: catalog_review_period = 90 days.
- **Expected coverage after.** 2410 (Partial → Full); 2413 (Gap → Full); 2425 (Gap → Full).
- **Effect on other mappings, ownership and assessment.** A.8.19 and A.8.18 stay. Adds NIST CM-7(5), SC-18, SI-7 (indicative). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Mobile code and integrity checks are further properties of what is allowed to run.

### PR-14 Cryptography and endpoint encryption

- **Gap and Requirement IDs.** 2302, 2317, 2318, 2319.
- **Affected Enterprise Control IDs.** Parameter and scope changes to CTL-SC-001, CTL-SC-004, CTL-PE-004.
- **Proposed change.** CTL-SC-001: add a clause that every endpoint is encrypted at rest in full (AES-256 or a FIPS-approved equivalent) and set encryption_scope = all information, for every level of this Framework (2317 and 2318 apply from Level 1), removing the reference confidential-and-above cutoff; define approved algorithms as nationally or departmentally approved (for example FIPS 140-2 or comparable), and require TLS 1.2 or higher for all session types. CTL-SC-004: define the approved key store as one that meets the same national or departmental approval. CTL-PE-004 keeps portable devices.
- **Expected coverage after.** 2302 (Partial → Partial, with PR-32); 2317 (Partial → Full); 2318 (Partial → Full); 2319 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.24 stays. Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Parameter values decide whether the existing Controls reach Full; no new Control is needed.

### PR-15 Email security

- **Gap and Requirement IDs.** 2315, 2320, 2509.
- **Affected Enterprise Control IDs.** New CTL-SC-008 Email security (Head of network engineering); alternative is extending CTL-SC-007 to "Web and email filtering".
- **Proposed change.** New statement: "Every mail domain the organization sends from publishes SPF, DKIM and DMARC records and DMARC is enforced at {dmarc_policy}; inbound email passes through filtering that detects, blocks and reports malicious and spam messages, with detections reviewed at least every {email_filter_review_interval}." Parameters: dmarc_policy = quarantine, moving to reject; email_filter_review_interval = 30 days. NIST SC-7, SI-8 (indicative). Add email to dlp_channels of CTL-SC-005 (2320).
- **Expected coverage after.** 2315 (Gap → Full); 2320 (Partial → Partial, with PR-32); 2509 (Gap → Full).
- **Effect on other mappings, ownership and assessment.** Annex A: A.8.20 or A.8.23 (to decide); the 68 Controls would grow to 69.
- **Rationale and remaining gaps.** Email has its own owner evidence (DNS records, gateway policy), so it does not fit the web filter's test; the alternative is cheaper but mixes two tests.

### PR-16 Network services: wireless, VoIP, remote sessions

- **Gap and Requirement IDs.** 2304, 2306, 2412, 2414.
- **Affected Enterprise Control IDs.** Extend CTL-SC-006 Network service security (Head of network engineering).
- **Proposed change.** Extend network_service_baseline: wireless networks require authorised and authenticated users and devices and WPA2 or above encryption (2304); VoIP has usage restrictions and implementation guidance and its use is authorised, monitored and controlled (2412); all remote access sessions, not only VPN, use cryptographic protection (2306); and network management and communication protocols protect session authenticity (2414).
- **Expected coverage after.** 2304 (Partial → Full); 2306 (Partial → Full); 2412 (Gap → Full); 2414 (Partial → Partial).
- **Effect on other mappings, ownership and assessment.** A.8.21 stays. Adds NIST AC-18, SC-8, SC-23 (indicative).
- **Rationale and remaining gaps.** The baseline parameter is the place the Control already uses for per-service features.

### PR-17 Remote working and access

- **Gap and Requirement IDs.** 2202, 2305, 2311, 2312.
- **Affected Enterprise Control IDs.** Extend CTL-AC-006 Remote working and remote access (Head of end-user computing, role to define).
- **Proposed change.** Add to remote_access_methods: multi-factor sign-in before the connection, encryption of all data over the connection and split tunnelling disabled (2305); add a maintained and communicated list of authorised working locations (2311); require the technical controls and the user education of 2312 (always-on VPN or equivalent, privacy screen, USB restriction, full disk encryption; training topics on public Wi-Fi, calls, shoulder surfing, unattended devices); and apply device trust to devices on the network as well (2202).
- **Expected coverage after.** 2202 (Partial → Full); 2305 (Partial → Full); 2311 (Partial → Full); 2312 (Partial → Partial).
- **Effect on other mappings, ownership and assessment.** A.6.7 stays. Adds NIST AC-17, AC-20 (indicative).
- **Rationale and remaining gaps.** One Control already owns remote access and its device policy.

### PR-18 Internet access controls

- **Gap and Requirement IDs.** 2411, 2428, 4106.
- **Affected Enterprise Control IDs.** Extend CTL-SC-007 Web filtering (Head of network engineering).
- **Proposed change.** Add: downloads from the internet reach a corporate host only after sandboxing and anti-malware scanning; code launch from browsing is prevented; suspicious traffic is blocked automatically; idle connections end after {idle_timeout}; the controls are audited and operators notified of attempts; exceptions are covered by monitoring and allow or block listing (2411); connections to external systems from user devices are controlled by an allow-list at the boundary (2428); and the identity of internal users behind denied communications is audited (4106).
- **Expected coverage after.** 2411 (Partial → Full); 2428 (Partial → Full); 4106 (Gap → Full).
- **Effect on other mappings, ownership and assessment.** A.8.23 stays. Adds NIST SC-7, SI-3, AU-12 (indicative).
- **Rationale and remaining gaps.** Same owner, same gateway, one test.

### PR-19 Baseline content

- **Gap and Requirement IDs.** 2204, 2303, 2415, 2416, 2418.
- **Affected Enterprise Control IDs.** Extend CTL-CM-001 Secure configuration baseline (Head of platform engineering).
- **Proposed change.** Require that {baseline_version} includes: only essential ports, protocols, programs and services (2204); automatic end of network sessions after inactivity (2303); documented hardening procedures, baselines for all IT products and restrictions on unsupported software and hardware (2418); detection of misconfigured and unauthorised components by automated means within {drift_detection_period} (2415); and protection against residual information transfer through shared resources where the platform is ours, or provider evidence under CTL-SR-001 where it is not (2416).
- **Expected coverage after.** 2204 (Partial → Full); 2303 (Gap → Full); 2415 (Partial → Partial, with PR-31); 2416 (Pending → Partial); 2418 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.9 stays. Adds NIST CM-6, CM-7, CM-8(3), SC-10, SC-4 (indicative). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** The baseline is where each of these settings belongs; it lifts 2204 and 2418 to Full.

### PR-20 Accounts and identities of systems and processes

- **Gap and Requirement IDs.** 2200, 2208, 2209, 2212, 2217, 2218, 2424.
- **Affected Enterprise Control IDs.** Extend CTL-IA-002 Secrets management (Head of platform engineering).
- **Proposed change.** Add: every generic, service and system account is inventoried, has a single named owner and its credentials are in the secret store; administrator credentials are stored only in an approved mechanism, and a quarterly audit checks that none is stored elsewhere; accounts of systems and processes are managed by automated mechanisms and the identities of devices, systems and processes are established; and documented access to removable media and devices is part of access management (2200). Parameter: credential_audit_interval = 3 months.
- **Expected coverage after.** 2200 (Partial → Partial); 2208 (Partial → Full); 2209 (Partial → Full); 2212 (Partial → Partial, with PR-05); 2217 (Gap → Full); 2218 (Partial → Full); 2424 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.5.17 stays. Adds NIST AC-2(1), IA-9, IA-5(7) (indicative). Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Owner and evidence (secret store, account inventory) are the same.

### PR-21 Data destruction at the end of a contract

- **Gap and Requirement IDs.** 2323.
- **Affected Enterprise Control IDs.** Extend CTL-SI-003 Records retention and information deletion (Head of information management, role to define).
- **Status.** Partly satisfied by #538: CTL-SR-001 now tests that each supplier agreement covers return or deletion of the organization's information at the end of the agreement.
- **Proposed change (what is left).** Add: when a contract ends, or on the Authority's instruction, the data held for it is deleted within {contract_end_deletion_sla}, with a certificate of destruction provided to the Authority where the contract specifies, and every third party that processes the data is required, by its agreement, to dispose of it when no longer needed (the #538 term covers disposal at the end of the agreement, not as soon as the data is no longer needed). Parameter: contract_end_deletion_sla = 30 days (the Control's own deletion_sla).
- **Expected coverage after.** 2323 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.5.33 and A.8.10 stay.
- **Rationale and remaining gaps.** The trigger is new but the deletion, method and evidence are the same.

### PR-22 Awareness and training content

- **Gap and Requirement IDs.** 2601, 2602, 2603, 2605.
- **Affected Enterprise Control IDs.** Extend CTL-AT-001 Security awareness and training (Chief information security officer).
- **Proposed change.** Add: content covers social engineering and phishing, advanced persistent threats, suspected breaches and suspicious behaviours, uses more than one delivery method, is updated within {threat_update_period} of a significant change in threat, and makes managers, administrators and users aware of the security risks of their own activities (2602, 2603); an annual practical exercise aligned to current threat scenarios gives feedback to the individual and their supervisor (2605); and a positive security culture is promoted and good practice recognised (2601). Parameter: threat_update_period = 30 days.
- **Expected coverage after.** 2601 (Gap → Full); 2602 (Partial → Full); 2603 (Partial → Full); 2605 (Gap → Full).
- **Effect on other mappings, ownership and assessment.** A.6.3 stays.
- **Rationale and remaining gaps.** The culture requirement is difficult to test; decision 6 asks whether to accept it as an unmapped gap.

### PR-23 Acceptable use content

- **Gap and Requirement IDs.** 2604.
- **Affected Enterprise Control IDs.** Parameter change to CTL-PM-002 required_procedures and the acceptable use rules.
- **Proposed change.** State that the acceptable use rules cover and enforce: social media and external sites; posting organisation information on public sites; use of organisation identifiers and secrets on external sites; clear desk and clear screen; handling assets outside the office; locations for work; and remote activation of collaboration devices (prohibited, with an indication of devices in use).
- **Expected coverage after.** 2604 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.5.10 stays.
- **Rationale and remaining gaps.** Content change to a policy the Control already tests for existence, approval and acknowledgement.

### PR-24 Screening, vetting and joiners, movers, leavers

- **Gap and Requirement IDs.** 2700, 2701, 2702.
- **Affected Enterprise Control IDs.** Parameter and scope change to CTL-PS-001; joiner step in CTL-AC-004.
- **Proposed change.** CTL-PS-001: add to screening_level the verification of credentials, employment history, qualifications and the Baseline Personnel Security Standard (UK); add a policy for National Security Vetting by role, with the footnote's willingness to vet after contract award. CTL-AC-004: add a joiner step (accounts enabled after approval and not before the start date) as Document F feedback 4 already asks.
- **Expected coverage after.** 2700 (Partial → Full); 2701 (Partial → Full); 2702 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.6.1, A.6.2, A.5.16 stay. CTL-AC-004: Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Parameter values are UK specific; they can be set only for the UK contract profile (decision 5).

### PR-25 Physical access and visitors

- **Gap and Requirement IDs.** 1500, 1503.
- **Affected Enterprise Control IDs.** Extend CTL-PE-001 (visitors) and CTL-PE-002 (scope), same owner Head of facilities.
- **Proposed change.** CTL-PE-001: visitor exit is logged, visitor badges differ from staff badges and are worn at all times, visitors are escorted at all times and badges are returned at the end of the day (1503). CTL-PE-002: review physical access logs for every facility where Data is stored or processed, not only secure areas (1500).
- **Expected coverage after.** 1500 (Partial → Partial); 1503 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.7.1 to A.7.4 stay.
- **Rationale and remaining gaps.** Even after both changes 1500 stays Partial on two Controls; see decision 2 on composite coverage.

### PR-26 Incident management detail

- **Gap and Requirement IDs.** 2703, 4100, 4101, 4102, 4103, 4104, 4200.
- **Affected Enterprise Control IDs.** Extend CTL-IR-001 and CTL-IR-003.
- **Proposed change.** CTL-IR-001: the incident plan is based on a risk assessment, covers a range of scenarios and is kept current; exercises use past incidents (own and others) and threat intelligence scenarios; handling includes forensic analysis and containment, with automated mitigations where possible; and reporting to officials and authorities covers all incidents of the severity {authority_reporting_severity}; it also provides staff and contractor training to report suspicious behaviour and protection against recrimination for reporters (2703). CTL-IR-003: record root cause analysis and implement the improvements within 30 days of the analysis, for every security incident. This removes the severity gate: set pir_severity = low (every incident gets an individual post-incident review with root cause analysis and tracked improvements, not only a quarterly trend review), keeping pir_deadline = 10 working days after closure.
- **Expected coverage after.** 2703 (Partial → Full); 4100 (Partial → Partial); 4101 (Partial → Full); 4102 (Partial → Partial); 4103 (Partial → Full); 4104 (Partial → Partial); 4200 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.5.24 to A.5.28 and A.6.8 stay. Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Same owner and process.

### PR-27 Backup, recovery plans and media transport

- **Gap and Requirement IDs.** 2502, 2503, 2504, 2505, 2506.
- **Affected Enterprise Control IDs.** Extend CTL-CP-001, CTL-CP-002 and CTL-MP-001.
- **Proposed change.** CTL-CP-001: backups are encrypted and integrity checked and a secure off-site copy supports availability. CTL-CP-002: recovery plans exist for every system; restoration is tested at least every 12 months for all systems that deliver Functions; deficiencies are recorded, risk assessed and fixed within {deficiency_fix_period}. CTL-MP-001: backup media move in locked containers by a certified courier with chain of custody, tracking and cryptographic protection. Parameter: deficiency_fix_period = 30 days.
- **Expected coverage after.** 2502 (Partial → Full); 2503 (Partial → Full); 2504 (Partial → Full); 2505 (Partial → Partial); 2506 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.13, A.5.30, A.7.10 stay. Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Parameter and scope changes to existing Controls.

### PR-28 Governance and assurance

- **Gap and Requirement IDs.** 1101, 1102, 1103, 1205, 1206, 2101.
- **Affected Enterprise Control IDs.** Extend CTL-PM-002, CTL-PM-003, CTL-CA-001 and CTL-CA-003.
- **Proposed change.** CTL-PM-003: a board member is accountable for security and receives reports at least every {board_report_interval}; decision authority is delegated in writing; risk escalation channels are published. CTL-CA-001: the independent review concludes on the effectiveness of technology, people and processes. CTL-CA-003: add ongoing monitoring of control effectiveness, with reporting to leadership, and a measure of the benefit of policies. Parameter: board_report_interval = 6 months.
- **Expected coverage after.** 1101 (Partial → Partial); 1102 (Partial → Full); 1103 (Partial → Partial, with PR-01); 1205 (Partial → Full); 1206 (Partial → Full); 2101 (Partial → Partial).
- **Effect on other mappings, ownership and assessment.** A.5.2, A.5.35, A.5.36 stay.
- **Rationale and remaining gaps.** Same owners; the changes widen what the existing tests conclude.

### PR-29 Supplier security flow-down

- **Gap and Requirement IDs.** 1400, 1401.
- **Affected Enterprise Control IDs.** Extend CTL-SR-001 Provider and supplier security assurance (Head of procurement and vendor risk).
- **Status.** Partly satisfied by #538, which added to CTL-SR-001 a test that every in-scope supplier has a current agreement whose security terms cover {supplier_agreement_terms}, including the security requirements and controls the supplier must meet and a subcontracting term with the same terms passed on, checked when the agreement is signed or renewed.
- **Proposed change (what is left).** Add: the security risk of each dependency is assessed before use and when it changes; the agreement also states the privacy requirements the supplier must meet (the #538 terms leave data protection terms to CTL-PM-004) and the Supplier flows down, in its own sub-contracts, the requirements that apply to the data the supplier handles; and the trust relationship is documented and reviewed with the assurance record. The parts of the original change that #538 settled (the agreement states the security requirements the supplier must meet; the agreement exists and is current) are dropped.
- **Expected coverage after.** 1400 (Partial → Full); 1401 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.5.19 to A.5.22 stay. Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Closes the supply chain requirements and covers flow-down in O9. After #538 the open items are the dependency risk assessment, privacy requirements in the agreement, and flow-down in the Supplier's own sub-contracts.

### PR-30 Maintenance

- **Gap and Requirement IDs.** 2510, 2511, 2512, 2513.
- **Affected Enterprise Control IDs.** Extend CTL-MA-001 Equipment maintenance (Head of IT operations).
- **Proposed change.** Add: tools and techniques used by maintenance staff are authorised or supplied; media with diagnostic or test programs are scanned for malicious code before use; remote maintenance sessions require multi-factor authentication and end when the job is done; and supervisors of maintenance staff are designated, qualified and experienced.
- **Expected coverage after.** 2510 (Gap → Full); 2511 (Partial → Full); 2512 (Partial → Full); 2513 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.7.13 stays.
- **Rationale and remaining gaps.** Same owner and trigger.

### PR-31 Asset and component inventory

- **Gap and Requirement IDs.** 1300, 1301, 2415, 2423, 3204.
- **Affected Enterprise Control IDs.** Extend CTL-CM-002 System and asset inventory (Head of IT operations).
- **Proposed change.** Add: the inventory covers data location, people and supporting infrastructure; it is kept by automated discovery tools; and unauthorised hardware, software and firmware components are detected with tooling and, when found, cut off from the network, isolated and reported to administrators or security operations.
- **Expected coverage after.** 1300 (Partial → Full); 1301 (Partial → Partial); 2415 (Partial → Partial, with PR-19); 2423 (Partial → Full); 3204 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.5.9 stays. Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Same inventory; the response is the detective part.

### PR-32 Data classification, flow and protection

- **Gap and Requirement IDs.** 2300, 2301, 2302, 2308, 2316, 2320.
- **Affected Enterprise Control IDs.** Extend CTL-RA-001, CTL-SC-005 and CTL-SC-001.
- **Proposed change.** CTL-RA-001: record where each class of data is stored and travels, including data released to third parties; allow a mapping of the Sensitivity scale to the UK Government Security Classification (OFFICIAL and above). CTL-SC-005: monitor the flow of personal data and government information through its lifecycle against recorded authorisations, at every classification level and not only at dlp_scope (Sensitive and above); add removable media, external websites and email to dlp_channels. CTL-SC-001: protect against modification and deletion as well as disclosure, and protect design details of networks and systems.
- **Expected coverage after.** 2300 (Partial → Partial); 2301 (Partial → Full); 2302 (Partial → Partial, with PR-14); 2308 (Partial → Partial); 2316 (Partial → Partial); 2320 (Partial → Partial, with PR-15).
- **Effect on other mappings, ownership and assessment.** A.5.12, A.5.13, A.5.14, A.8.12 stay.
- **Rationale and remaining gaps.** Decision 5 covers the classification mapping.

### PR-33 Data protection compliance

- **Gap and Requirement IDs.** 2314.
- **Affected Enterprise Control IDs.** No change proposed; decision needed.
- **Proposed change.** Requirement 2314 asks that processing of personal data complies with the UK GDPR, which is a legal outcome. CTL-PT-001 (record of processing) and CTL-PM-004 (obligations register) cover parts. Option: extend CTL-PT-001 with a recorded lawful basis, data subject request handling, impact assessments and breach notification, or leave as Partial.
- **Expected coverage after.** 2314 (Partial → Partial).
- **Effect on other mappings, ownership and assessment.** A.5.34 and A.5.31 stay.
- **Rationale and remaining gaps.** Wording differs inside the source (title UK GDPR, text GDPR); see section 2.

### PR-34 Anti-malware assurance

- **Gap and Requirement IDs.** 2426.
- **Affected Enterprise Control IDs.** Extend CTL-SI-001 Endpoint protection (Head of security operations).
- **Proposed change.** Add: at least every {antimalware_audit_interval} an audit checks that the agent is current, functional (real-time and periodic scans), managed, reports detections and updates both signatures and software. Parameter: antimalware_audit_interval = 90 days.
- **Expected coverage after.** 2426 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.7 stays. Document F control: apply locally and feed back to its authors, as for the three agreed extensions (README decision 3).
- **Rationale and remaining gaps.** Same owner and evidence.

### PR-35 Resilient design

- **Gap and Requirement IDs.** 2500, 2501, 4202.
- **Affected Enterprise Control IDs.** Extend CTL-CP-005, CTL-CP-004 and CTL-SC-002 scope.
- **Proposed change.** Remove the Availability Impact Level cutoff for the redundant networking and telecommunications assessment (4202): set availability_class = Low for this assessment, so that every in-scope system that delivers Functions or holds Data is assessed, with no system below the cutoff; the High default stays for the wider redundancy design if the owner wants it; add resilience to cyber incidents to the design review.
- **Expected coverage after.** 2500 (Partial → Partial); 2501 (Partial → Partial); 4202 (Partial → Full).
- **Effect on other mappings, ownership and assessment.** A.8.14, A.8.6 stay.
- **Rationale and remaining gaps.** Parameter change; the standard asks for resilience of all systems that support Functions.

## 7. Counts

A Requirement counts in every level it belongs to, so the levels overlap; the last row is the distinct total. Verdict per Requirement: Full if any Control is a Full mapping; Partial-only if there are Partial mappings and no Full; Gap if there is no mapping; Pending if a question blocks a verdict (2416). "After" assumes every proposal named on the row is adopted; "Supp" is Full through a Supplementary Control from the import file, not an Enterprise Control.

| Level | Requirements | Full | Partial-only | Gap (unmapped) | Pending | After: Full | After: Supp | After: Partial | After: Gap | After: Pending |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L0 | 3 | 0 | 2 | 1 | 0 | 0 | 1 | 2 | 0 | 0 |
| L1 | 101 | 17 | 65 | 19 | 0 | 84 | 3 | 14 | 0 | 0 |
| L2 | 139 | 23 | 87 | 28 | 1 | 110 | 5 | 23 | 0 | 1 |
| L3 | 144 | 23 | 91 | 29 | 1 | 113 | 5 | 25 | 0 | 1 |
| Distinct | 148 | 23 | 95 | 29 | 1 | 116 | 5 | 26 | 0 | 1 |

Reconciliation:

- **Requirements.** Section 3 has 148 rows, one per distinct code, equal to the 148 distinct codes in the pinned source (section 2) and to the union of the four import files. Level counts: 3, 101, 139, 144 as in the standard. Each row's total is Full + Partial-only + Gap + Pending.
- **Controls.** Section 4 has 68 rows, one per Control of the baseline: 55 Controls have at least one matching Requirement (17 of them with at least one Full mapping) and 13 have No match: CTL-PM-001, CTL-SA-001, CTL-CM-006, CTL-PS-002, CTL-PE-005, CTL-PE-006, CTL-PE-007, CTL-SA-002, CTL-SR-003, CTL-SA-003, CTL-SA-004, CTL-PT-002 and CTL-CA-002.
- **Import files for comparison.** 82 Requirements have a Full mapping to a base Control (Annex A or clause) and 66 Partial only, 0 unmapped. The two sets are different bases (Annex A items against the 68 Enterprise Controls), so the figures are not a regression.
- **Pending.** 2416 only: it depends on whether provider-inherited isolation can be shown through CTL-SR-001 and CTL-SR-002. If the evidence is accepted as a Partial it moves to Partial-only; if not, to Gap.

## 8. Open product-owner decisions

1. **ISO 27001 clause Controls beside the 68.** The import files, and the CMMC and CSA CCM files, map to 14 clause Controls (`ISMS-…`) that are not Annex A items and are not among the 68. Without them, risk assessment (1200 to 1202), assurance (1205, 1206), management review and lessons learned (4200) lose their base Control. Option A: keep the clause Controls and map those Requirements to them; no new Enterprise Control (PR-01 Option A). Option B: add `CTL-RA-002` and absorb the others in existing Controls (PR-01 Option B). Recommendation: Option A, because the clause requirements are management-system rules the baseline did not intend to replace (decision 2 speaks of Annex A items only), and confirm it in the README.
2. **Composite coverage.** Several Requirements are covered whole by two Controls that are each Partial (for example 1500 by CTL-PE-001 and CTL-PE-002, 2305 by CTL-AC-006, CTL-IA-001 and CTL-SC-006). Options: keep the guide's rule, so they stay Partial; or add a "Full by combination" status the app would have to support. Recommendation: keep the rule and use the proposals to move the missing parts into one Control where owner and evidence allow, as PR-17 does for 2305.
3. **Certification, notices and public information as Supplementary Controls or Enterprise Controls (PR-04, PR-06, PR-07).** Options: reuse the import file's five Supplementary Controls; or add Enterprise Controls. Recommendation: reuse them; none of the other Frameworks reviewed so far needs these, and they are per-System settings.
4. **User authentication hygiene (PR-05).** Extend CTL-IA-001 (one test over identity provider settings) or add CTL-IA-003. Recommendation: extend, because owner and evidence are identical.
5. **UK-specific parameter values.** PR-05, PR-24 and PR-32 use values or terms specific to the UK (a 10-attempt, 15-minute lockout; the Baseline Personnel Security Standard and National Security Vetting; OFFICIAL and above). Options: set them as the global reference values; or only where the UK profile is in scope. Recommendation: scope them to the Framework, and keep the global reference values as they are.
6. **Requirements to accept as gaps.** Security culture (2601), shared system resources (2416) and compliance with the UK GDPR as a whole (2314) are hard to test or depend on a provider. Options: accept them as Partial or Gap with a stated reason; or add the proposed wording (PR-22, PR-19, PR-33). Recommendation: accept 2601 and 2416 and adopt PR-33 only if the data protection owner wants it.
7. **Licensing of the DEF STAN import files.** The files set `QUOTABLE`, but the standard says copying only as agreed with DStan (p. 37). Options: change to `PARAPHRASE_ONLY` and rewrite the text; or obtain DStan's agreement. Recommendation: switch to `PARAPHRASE_ONLY` until agreement exists; this file already paraphrases.
8. **Contract-specific obligations.** The Supplier Assurance Questionnaire, DEFCON 658 reporting deadlines and flow-down are not in the pinned source (O4, O8, O9). Narrowed by #538: CTL-SR-001 now tests the security terms of each supplier agreement, including a subcontracting term; what stays open is the Supplier's own sub-contract flow-down of the Authority's requirements. Options: add DEFCON 658 and the Security Aspects Letter model text as sources for a later pass; or record them only as obligations with evidence. Recommendation: obtain DEFCON 658 and check CTL-IR-002's deadlines before adopting PR-26 and PR-29.
9. **Feedback for Document F's authors.** PR-03, PR-05, PR-08 to PR-14, PR-19, PR-20, PR-26, PR-27, PR-29, PR-31 and PR-34 extend Document F controls. Options: apply locally and feed back each; or apply locally only. Recommendation: wait for the cross-Framework summary on #525 so that one change per Control is sent.

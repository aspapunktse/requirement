# Feedback on Document F, the Hybrid Control Matrix (GERA-006)

**To:** the authors of Document F, through the GERA review project.
**From:** the Enterprise Control Library proposal (aspapunktse/requirement).
**Date:** 2026-12-06. **Status:** all 11 items are agreed by the product owner and ready to act on.
**Document reviewed:** [F. Hybrid Control Matrix](https://www.aspa.se/grc/f-hybrid-control-matrix.html), draft of 2026-10-08. It defines 26 Enterprise Controls (`CTL-…`) and their per-environment cells and tests (`TST-…`).

## How to read this

The Enterprise Control Library builds on Document F's 26 controls. It also proposes 42 controls of its own, so that all 93 ISO/IEC 27001:2022 Annex A items are covered. Doing that work turned up the points below about Document F's own controls.

Each item uses the same fields:

- **Control:** the Document F control, or the controls, the item is about.
- **Ask:** what kind of change is requested. *Extension* means adding a clause to the statement. *Gap* means the statement misses something its name or mapping implies. *Mapping* and *Scope* are what they say. *Wording* means a term needs defining.
- **Document F today:** the current text, quoted from Document F.
- **Proposed:** the change. Wording marked "suggested" is a starting point, and the authors may phrase it differently.
- **Why:** the reason for the change.
- **See:** a section of an attachment (listed below) with the full analysis.

**Please reply per item** with one of: *accepted*, *accepted with changes* (give the wording), or *not accepted* (give the reason). Items 1 to 4 already apply in the library as local extensions. If an answer differs from what the library applies, the library is changed to follow it.

## Attachments

The library's proposal documents, pinned to the version this feedback was written against. Each control has its own section, headed `### CTL-XX-NNN`.

| Ref | Document | Raw file |
|---|---|---|
| A5 | Proposals for Annex A.5 Organizational controls | https://raw.githubusercontent.com/aspapunktse/requirement/5229c9faff71d32927bf9e06b586688f4cd831e0/docs/proposals/enterprise-control-gaps/a5-organizational.md |
| A6 | Proposals for Annex A.6 People controls | https://raw.githubusercontent.com/aspapunktse/requirement/5229c9faff71d32927bf9e06b586688f4cd831e0/docs/proposals/enterprise-control-gaps/a6-people.md |
| A7 | Proposals for Annex A.7 Physical controls | https://raw.githubusercontent.com/aspapunktse/requirement/5229c9faff71d32927bf9e06b586688f4cd831e0/docs/proposals/enterprise-control-gaps/a7-physical.md |
| A8 | Proposals for Annex A.8 Technological controls | https://raw.githubusercontent.com/aspapunktse/requirement/5229c9faff71d32927bf9e06b586688f4cd831e0/docs/proposals/enterprise-control-gaps/a8-technological.md |

## Library controls named in this feedback

These controls are the library's own proposals; Document F doesn't define them. Each line says what the control does and why it matters here.

| Control | What it tests | Where |
|---|---|---|
| CTL-PS-001 Personnel screening and terms of employment | Screening and signed terms are completed before the start date and before any account is enabled. This is the joiner gate in item 5. | A6 |
| CTL-AT-001 Security awareness and training | Awareness and role training within a deadline after joining or taking up a role (item 6). | A6 |
| CTL-CM-005 Separation of environments | Development, test and production are kept separate, and changes reach production only through the pipeline, except emergency changes "recorded and approved under CTL-CM-003" (item 7). It leaves the protection of non-production environments to CTL-CM-001 and CTL-VR-001 (item 10). | A8 |
| CTL-SA-002 Secure development lifecycle | Design review, code review and pipeline scanning for code the organization develops. It relies on CTL-IA-002 for credentials in source code (item 8). | A8 |
| CTL-SA-003 Source code and pipeline protection | Access to repositories and pipelines, and branch protection. Its bypass route records production changes under CTL-CM-003 (item 7). It relies on CTL-IA-002 for credentials in source code (item 8), and on CTL-AU-001 to log the source platform (item 10). | A8 |
| CTL-SR-003 Outsourced development | Development-specific terms and oversight of outsourced development. It leaves general supplier-agreement terms to CTL-SR-001 (item 4). | A8 |
| CTL-SC-005 Information transfer and data leakage prevention | Transfer rules, the transfer register and DLP. It leaves "whether a supplier agreement exists" to CTL-SR-001 (item 4), and grades information on the Sensitivity Level scale (item 11). | A5 |

## Extensions to control statements

### 1. CTL-IR-001 Incident response handling: event reporting by personnel (A.6.8)

- **Ask:** extension. Add A.6.8 *Information security event reporting* to the mapping, plus test pass criteria for it.
- **Document F today:** "Security incidents are classified, handled and closed under the approved incident process, and the process is exercised at least every {ir_exercise_interval}."
- **Proposed statement:** "{reporting_channel} is published to all personnel and relevant external parties for reporting observed or suspected security events, including suspected violations of information security policies and security weaknesses; every report is recorded, acknowledged to the reporter within {report_ack_sla} and assessed with a recorded decision whether it is a security incident; security incidents are classified, handled and closed under the approved incident process; and the process is exercised at least every {ir_exercise_interval}."
- **Added parameters (illustrative):**
  - reporting_channel = the service desk security category, the phishing report button and the 24/7 security on-call number for urgent reports.
  - report_ack_sla = 1 working day, and 1 hour for reports through the on-call number.
- **Mapping:**
  - Annex A: adds A.6.8.
  - NIST SP 800-53 Rev. 5: adds IR-6 (a, reporting by personnel).
  - NIS2 Art. 21(2): unchanged, (b).
- **Test pass criteria:** the ITSM-based cells TST-IR-002 (Azure platform) and TST-IR-005 (on-premises) pass today when "every sampled incident has classification, owner and closure". Add "sampled reports recorded, acknowledged and assessed within report_ack_sla", or nothing tests the new clause. For reports through the phishing button, the email security tool's record counts as evidence.
- **Why:** reporting by personnel is the entry point of the incident process this control already tests (A.5.24 to A.5.26). The same owner and records serve both, so one sample of the period's reports tests A.6.8 and leads into the incident sample. CTL-IR-002 keeps reporting to the competent authority (IR-6 b).
- **See:** A6, section CTL-IR-001.

### 2. CTL-AU-001 Centralized security logging: clock synchronisation (A.8.17)

- **Ask:** extension. Add A.8.17 *Clock synchronisation* to the mapping, plus test pass criteria for it.
- **Document F today:** "Security-relevant events of every in-scope system are sent to the central log platform within {log_latency} and retained for {log_retention} with integrity protection."
- **Proposed statement:** "The clock of every in-scope system the organization manages is synchronised to {time_source} and kept within {max_clock_drift} of it, and for services whose clock the provider manages the provider's time source is recorded and events timestamped later than their arrival on the platform are flagged; security-relevant events of every in-scope system are sent to the central log platform within {log_latency}, with timestamps in UTC or carrying their UTC offset, and retained for {log_retention} with integrity protection."
- **Added parameters (illustrative):**
  - time_source = the approved NTP hierarchy, fed by at least two independent authoritative upstream sources (national time service or GNSS), or the cloud provider's time service.
  - max_clock_drift = 1 second.
- **Mapping:**
  - Annex A: adds A.8.17.
  - NIST SP 800-53 Rev. 5: adds AU-8, SC-45 and SC-45(1).
  - NIS2 Art. 21(2): Document F says "to verify". A.8.17 adds no point, and (b) is the likely value.
- **Test pass criteria:**
  - TST-AU-002 to TST-AU-005 (Azure platform, Azure workload, AWS, on-premises): add "every managed source reported synchronisation to a source in time_source and an offset within max_clock_drift in the last 24 hours".
  - TST-AU-001 (SaaS): add "provider time source recorded; events timestamped later than their arrival flagged".
  - TST-AU-006 (Legacy): add "a manual clock check against time_source is recorded for each legacy system in the period".
- **Why:** clocks are synchronised so that events from different systems can be correlated, and that happens on the central log platform this control already tests. Correct clocks are also what make the existing {log_latency} measurement valid. A baseline setting (CTL-CM-001) was considered and rejected: a setting doesn't show that the clock is right, because the source can be unreachable or wrong.
- **See:** A8, section CTL-AU-001.

### 3. CTL-CM-004 Approved software and images: privileged utility programs (A.8.18)

- **Ask:** extension. Add A.8.18 *Use of privileged utility programs* to the mapping, plus test pass criteria for it. Also: settle the NIS2 value, and replace a retired feature in one cell.
- **Document F today:** "Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems."
- **Proposed statement:** "Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems; utility programs that can override system or application controls, listed in {privileged_utilities}, are installed or enabled only on the systems named for them there, can be run only by members of {privileged_utility_groups}, and every use of them is recorded as a security-relevant event for CTL-AU-001."
- **Added parameters (illustrative):**
  - privileged_utilities = the entries in {approved_catalog} flagged as privileged utilities, built-in tools included, each with the systems or images where it may be present and enabled. Examples: script hosts in full language mode, registry and disk editors, debuggers and memory tools, sudo and su, remote shells, container exec and debug, database consoles that bypass the application, and cloud run-command and serial console features.
  - privileged_utility_groups = named administrator groups or roles per platform, each one a privileged role under CTL-AC-001.
- **Mapping:**
  - Annex A: adds A.8.18.
  - NIST SP 800-53 Rev. 5: adds AC-6(9) and AC-6(10).
  - NIS2 Art. 21(2): adds (i), access control policies, for who may run privileged utilities. Document F's base value is still "to verify"; please settle it, (i) or (e).
- **Test pass criteria (suggested):**
  - Cells TST-CM-020 to TST-CM-024: add "on the sampled systems, every listed privileged utility is present or enabled only where {privileged_utilities} names it, can be run only by {privileged_utility_groups}, and its use in the period was recorded".
  - TST-CM-019 (SaaS): n/a for this clause, because tenant admin tools are admin roles under CTL-AC-001.
- **Azure platform cell:** its mechanism names Defender for Cloud "adaptive controls". Microsoft deprecated adaptive application controls in September 2024, along with the Log Analytics agent. Please replace the feature, for example with WDAC or AppLocker allow-listing deployed through policy, or Defender for Endpoint.
- **Why:** utilities that can override controls are software, which this control already governs. They are flagged in the same catalog, restricted by the same execution controls (allow-listing, sudo rules, platform role rules) and checked on the same sample of systems. CTL-AC-001 controls who is privileged, not which tools they can run.
- **See:** A8, section CTL-CM-004.

### 4. CTL-SR-001 Provider and supplier security assurance: no test that a supplier agreement exists (A.5.20)

- **Ask:** extension. The library applies it locally.
- **Document F today:** "Every in-scope provider has a current assurance record (security report, certificate or attestation) mapped to the responsibilities it supports, reviewed at least every {provider_review_period}." The control maps A.5.19 to A.5.22.
- **The gap:** A.5.20 *Addressing information security within supplier agreements* is mapped here, but the statement tests only assurance records. Nothing in Document F tests that an agreement with security terms exists. Two library controls, CTL-SC-005 and CTL-SR-003, rely on CTL-SR-001 for exactly that test.
- **Proposed statement:** "Every in-scope provider has a current assurance record (security report, certificate or attestation) mapped to the responsibilities it supports, reviewed at least every {provider_review_period}; and every in-scope supplier has a current agreement whose security terms cover {supplier_agreement_terms}, checked when the agreement is signed or renewed, with any term missing from an existing agreement added within {agreement_gap_period} of being found missing, or by its next renewal if that is earlier."
- **Added parameters (illustrative):**
  - supplier_agreement_terms = the information to be protected and its classification; the security requirements and controls the supplier must meet; notification of security incidents, with a time limit; the right to audit the supplier or to receive independent assurance; conditions for subcontracting, with the same security terms passed on to subcontractors; return or deletion of the organization's information at the end of the agreement; and confidentiality.
  - agreement_gap_period = 12 months.
- **Mapping:**
  - Annex A: no change, because A.5.20 is already mapped.
  - NIST SP 800-53 Rev. 5: adds SA-4 (security requirements in the agreement) and SR-5 (contract terms against supply chain risk). SA-9 (a) and SR-3 are already mapped.
  - NIS2 Art. 21(2): unchanged, (d).
- **Why:** without the clause, A.5.20 is mapped but not tested.
- **See:** A5, section CTL-SC-005 (Rationale); A8, section CTL-SR-003 (Rationale).

## Gaps in control statements

### 5. CTL-AC-004 Joiner, mover and leaver deprovisioning: no joiner step

- **Ask:** gap.
- **Document F today:** "Access of a leaver is disabled within {leaver_sla} of the HR termination date and access of a mover is re-approved within {mover_sla}."
- **The gap:** the control's name includes joiners, but the statement tests only leavers and movers. Nothing tests when a joiner's access is enabled.
- **Proposed (suggested):** add a joiner step, for example "a joiner's accounts are enabled only after the access request is approved and not before the start date". Or remove "Joiner" from the name.
- **Why:** until this changes, the library tests the joiner gate in CTL-PS-001: screening and signed terms are dated before the start date, and before the first account is enabled in the identity provider.
- **See:** A6, section CTL-PS-001.

### 6. CTL-AC-001 Privileged access protection: role training before privileged access

- **Ask:** gap.
- **Document F today:** "Privileged access is granted only to authorized individuals, is time-bound, requires phishing-resistant authentication, and is reviewed at least every {review_period}."
- **Proposed clause:** "privileged roles are granted only after the role training is recorded".
- **Why:** NIST AT-3 asks for role training before privileged access is granted. The library's CTL-AT-001 sets a deadline after joining or taking up the role, because a gate at the moment of access would need CTL-AC-004's access records. The gate belongs where privileged access is granted, which is this control.
- **See:** A6, section CTL-AT-001.

### 7. CTL-CM-003 Change management: no emergency change class

- **Ask:** gap.
- **Document F today:** "Every production change is recorded, approved according to its risk class and linked to the deployed artifact before deployment."
- **The gap:** the statement has no class for emergency changes. Two library controls rely on CTL-CM-003 for them:
  - CTL-CM-005 allows emergency changes "made with time-bound access and recorded and approved under CTL-CM-003".
  - CTL-SA-003's branch-protection bypass records production changes under CTL-CM-003.
- **Proposed (suggested):** add an emergency change class: a change that may be deployed before approval, with time-bound access, and is recorded, linked to the deployed artifact and approved afterwards within a set period.
- **See:** A8, sections CTL-CM-005 and CTL-SA-003.

### 8. CTL-IA-002 Secrets management: developer tokens in scope

- **Ask:** gap (scope of the statement).
- **Document F today:** "Credentials, keys and tokens used by workloads are stored in an approved secret store, rotated at least every {rotation_period} and never present in source code."
- **The gap:** "used by workloads" leaves out the tokens and keys of developers. CTL-SA-002, CTL-SA-003 and CTL-SR-003 rely on CTL-IA-002 for all credentials in source code, so a developer's personal access token committed to a repository is tested nowhere.
- **Proposed:** say whether developer credentials are in scope. The library's preference is "never present in source code" for every credential, tested by repository and pipeline secret scanning.
- **See:** A8, sections CTL-SA-002 and CTL-SA-003 (Rationale).

## Mapping, scope and wording

### 9. Five Annex A items mapped to more than one control

- **Ask:** mapping.
- **Document F today:**

  | Annex A item | Document F controls |
  |---|---|
  | A.5.18 Access rights | CTL-AC-002 Inactive account management; CTL-AC-003 User access review; CTL-AC-004 Joiner, mover and leaver deprovisioning |
  | A.5.24 Information security incident management planning and preparation | CTL-IR-001 Incident response handling; CTL-IR-002 Significant incident reporting |
  | A.5.26 Response to information security incidents | CTL-IR-001 Incident response handling; CTL-IR-002 Significant incident reporting |
  | A.8.13 Information backup | CTL-CP-001 Backup; CTL-CP-002 Recovery testing |
  | A.8.24 Use of cryptography | CTL-IA-002 Secrets management (marked "to verify"); CTL-SC-001 Data encryption; CTL-SC-004 Cryptographic key management |

- **Proposed:** for each item, either name one primary control and have the others cite it as supporting, or state that the split is intended and which part of the item each control covers.
- **Why:** the library maps each Annex A item, whole, to exactly one Enterprise Control, so its crosswalk stays one-to-many. All its own proposals keep that rule. Until the authors answer, the library shows these five items as Document F maps them.

### 10. Non-production environments in scope: CTL-CM-001, CTL-VR-001 and CTL-AU-001

- **Ask:** scope.
- **Document F today:**
  - CTL-CM-001: "In-scope resources conform to the approved configuration baseline {baseline_version} and deviations are detected within {drift_detection_period}."
  - CTL-VR-001: "In-scope assets are scanned at least every {scan_interval} and vulnerabilities rated critical or high are remediated within {remediation_sla}."
  - CTL-AU-001: "Security-relevant events of every in-scope system are sent to the central log platform …"
- **The gap:** none of the three says whether development and test environments are in scope.
- **Proposed:**
  - Count non-production environments as in scope for CTL-CM-001 and CTL-VR-001, and consider NIST CM-2(6), *Development and Test Environments*, for their baselines.
  - Make CTL-AU-001's scope include non-production environments and the source code platform.
- **Why:** the library's CTL-CM-005 leaves the protection of non-production environments (secure configuration, patching) to CTL-CM-001 and CTL-VR-001. CTL-CM-005 and CTL-SA-003 rely on CTL-AU-001 to log non-production environments and the source platform.
- **See:** A8, sections CTL-CM-005 and CTL-SA-003.

### 11. CTL-SC-001 Data encryption: which classification "confidential" refers to

- **Ask:** wording.
- **Document F today:** "Data classified {encryption_scope} is encrypted at rest with approved algorithms and in transit with TLS version {min_tls} or higher", with encryption_scope = "confidential and above".
- **The gap:** Document F doesn't say which classification scheme "confidential" belongs to. The library grades information on one Sensitivity Level scale: Public, Internal, Sensitive, Highly Sensitive, Critical Sensitivity. Its CTL-SC-005, for example, uses "Sensitive and above on the Sensitivity Level scale".
- **Proposed:** name the classification scheme behind "confidential", or express encryption_scope on a scale that other controls can compare against.
- **See:** A5, section CTL-SC-005.

## Not sent

The review rounds suggested these points as well. The product owner decided on 2026-12-06 not to send them:

- **CTL-VR-002 tests run under an audit-testing plan.** The library's CTL-CA-002 already names security tests under CTL-VR-002 in its statement, so nothing in CTL-VR-002 has to change.
- **Attributes in the CTL-CM-002 asset inventory** (an IP-protected marking, the holder of issued assets, removable media, the location of equipment). The library controls that need these attributes (CTL-CM-006, CTL-PS-004, CTL-MP-001) state and test them themselves, so CTL-CM-002's statement doesn't need to change.
- **CTL-SC-003 and A.8.3** (information access restriction mapped to public exposure restriction). The A.5 review noted the overlap with role-based access rules but proposed no change.
- **CTL-AU-001's NIST field order.** The library lists the same codes as item 2, so reordering adds nothing.

## Local record

This section is for the library's own repository; the authors can ignore it.

- Decisions: product-owner decision 3 in this folder's [README](README.md#product-owner-decisions) (2026-12-05), and the decision sheet on issue #528 (2026-12-06).
- Item 4's wording was added by #538 after the first delivery, so send it to the GERA review project as a follow-up.
- Earlier item numbers, as used in the review files and in #528: 1→1, 2→2, 3→3, 4→5, 5→6, 6→7, 7→9, 11→8, 12→10, 15→4, 16→11. Earlier items 8, 9 and 10 (cell pass criteria) are merged into items 1, 2 and 3, and the scope part of earlier item 9 into item 10. Earlier items 13, 14 and part of 16 are under "Not sent".
- Proposals from the Framework crosswalks (`crosswalks/`) that would change further Document F controls are not part of this feedback. They are open decisions collected in #525.

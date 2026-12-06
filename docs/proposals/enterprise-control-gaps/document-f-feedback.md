# Feedback for Document F's authors

Document F, the [Hybrid Control Matrix](https://www.aspa.se/grc/f-hybrid-control-matrix.html), is an external draft (GERA-006). It defines the 26 Enterprise Controls that the Enterprise Control Library proposal is built from. This file is the local list of feedback for its authors, agreed by the product owner on 2026-12-05 ([README decision 3](README.md#product-owner-decisions)).

Each item says whether it is **agreed by the product owner** or only **suggested by the review rounds**. Only the seven items in the first part are agreed. The extensions in items 1 to 3 already apply in this library; the other items do not change any proposed control.

## Agreed by the product owner

### 1. CTL-IR-001 Incident response handling: event reporting by personnel (A.6.8)

Status: agreed by the product owner (2026-12-05).

What is proposed: the statement and mapping are extended so that the control also covers reporting of security events by personnel, the entry point of the incident process.

Proposed statement: "{reporting_channel} is published to all personnel and relevant external parties for reporting observed or suspected security events, including suspected violations of information security policies and security weaknesses; every report is recorded, acknowledged to the reporter within {report_ack_sla} and assessed with a recorded decision whether it is a security incident; security incidents are classified, handled and closed under the approved incident process; and the process is exercised at least every {ir_exercise_interval}."

- Added parameters (illustrative): reporting_channel = the service desk security category, the phishing report button and the 24/7 security on-call number for urgent reports; report_ack_sla = 1 working day, and 1 hour for reports through the on-call number.
- Added Annex A: A.6.8.
- NIST SP 800-53 Rev. 5: adds IR-6 (a, reporting by personnel).
- NIS2: unchanged ((b)).

Recorded in: [a6-people.md, CTL-IR-001](a6-people.md#ctl-ir-001).

### 2. CTL-AU-001 Centralized security logging: clock synchronisation (A.8.17)

Status: agreed by the product owner (2026-12-05).

What is proposed: the statement and mapping are extended so that the control tests the clock of each source, on the platform where timestamps are correlated.

Proposed statement: "The clock of every in-scope system the organization manages is synchronised to {time_source} and kept within {max_clock_drift} of it, and for services whose clock the provider manages the provider's time source is recorded and events timestamped later than their arrival on the platform are flagged; security-relevant events of every in-scope system are sent to the central log platform within {log_latency}, with timestamps in UTC or carrying their UTC offset, and retained for {log_retention} with integrity protection."

- Added parameters (illustrative): time_source = the approved NTP hierarchy, fed by at least two independent authoritative upstream sources (national time service or GNSS), or the cloud provider's time service; max_clock_drift = 1 second.
- Added Annex A: A.8.17.
- NIST SP 800-53 Rev. 5: adds AU-8; SC-45; SC-45(1).
- NIS2: unchanged. Document F's own value is "to verify"; A.8.17 adds no point, and (b) is the likely value.

Recorded in: [a8-technological.md, CTL-AU-001](a8-technological.md#ctl-au-001).

### 3. CTL-CM-004 Approved software and images: privileged utility programs (A.8.18)

Status: agreed by the product owner (2026-12-05).

What is proposed: the statement and mapping are extended so that utilities that can override system or application controls are flagged in the approved catalog and restricted to named groups.

Proposed statement: "Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems; utility programs that can override system or application controls, listed in {privileged_utilities}, are installed or enabled only on the systems named for them there, can be run only by members of {privileged_utility_groups}, and every use of them is recorded as a security-relevant event for CTL-AU-001."

- Added parameters (illustrative): privileged_utilities = the entries in {approved_catalog} flagged as privileged utilities, built-in tools included, each with the systems or images where it may be present and enabled; privileged_utility_groups = named administrator groups or roles per platform, each one a privileged role under CTL-AC-001.
- Added Annex A: A.8.18.
- NIST SP 800-53 Rev. 5: adds AC-6(9); AC-6(10).
- NIS2: adds (i) (access control policies, for who may run privileged utilities). Document F's own value stays "to verify".

Recorded in: [a8-technological.md, CTL-CM-004](a8-technological.md#ctl-cm-004).

### 4. CTL-AC-004 Joiner, mover and leaver deprovisioning: no joiner step

Status: agreed by the product owner (2026-12-05).

What is missing: the control's name includes joiners, but its statement ("Access of a leaver is disabled within {leaver_sla} of the HR termination date and access of a mover is re-approved within {mover_sla}.") tests only leavers and movers. Nothing tests when a joiner's access is enabled.

Suggested fix: add a joiner step to the statement, for example that a joiner's accounts are enabled only after the access request is approved and not before the start date, or remove "Joiner" from the name. Meanwhile the proposed CTL-PS-001 tests the joiner gate: screening and signed terms are dated before the start date and before the first account is enabled in the identity provider.

Recorded in: [reviews/2026-12-a6-review-round.md](reviews/2026-12-a6-review-round.md) (open question 4 and CTL-PS-001 finding R2); [a6-people.md, CTL-PS-001](a6-people.md#ctl-ps-001).

### 5. CTL-AC-001 Privileged access protection: role training before privileged access

Status: agreed by the product owner (2026-12-05).

What is proposed: NIST AT-3 asks for role training before privileged access is granted. The proposed CTL-AT-001 keeps a deadline after joining or taking up the role instead, because a gate at access would need CTL-AC-004's access records. The gate belongs on privileged access.

Proposed clause for CTL-AC-001: "privileged roles are granted only after the role training is recorded".

Recorded in: [reviews/2026-12-a6-review-round.md](reviews/2026-12-a6-review-round.md) (open question 2); [a6-people.md, CTL-AT-001](a6-people.md#ctl-at-001).

### 6. CTL-CM-003 Change management: no emergency change class

Status: agreed by the product owner (2026-12-05).

What is missing: the statement ("Every production change is recorded, approved according to its risk class and linked to the deployed artifact before deployment.") has no class for emergency changes. The proposed CTL-CM-005 allows emergency changes "made with time-bound access and recorded and approved under CTL-CM-003", and CTL-SA-003's protection bypass also records production changes under CTL-CM-003.

Suggested fix: add an emergency change class, for example a change that may be deployed before approval, with time-bound access, and is recorded, linked to the deployed artifact and approved afterwards within a set period. This wording is a suggestion; the review rounds did not settle it.

Recorded in: [reviews/2026-12-a8-review-round.md](reviews/2026-12-a8-review-round.md) (open question 7); [a8-technological.md, CTL-CM-005](a8-technological.md#ctl-cm-005).

### 7. Five Annex A items mapped by more than one Enterprise Control

Status: agreed by the product owner (2026-12-06).

The library maps each Annex A item whole to exactly one Enterprise Control ([README conventions](README.md)), so the crosswalk stays one-to-many. The local proposals keep that rule, but Document F maps five items to two or three of its own controls:

| Annex A item | Document F controls |
|---|---|
| A.5.18 Access rights | CTL-AC-002 Inactive account management; CTL-AC-003 User access review; CTL-AC-004 Joiner, mover and leaver deprovisioning |
| A.5.24 Information security incident management planning and preparation | CTL-IR-001 Incident response handling; CTL-IR-002 Significant incident reporting |
| A.5.26 Response to information security incidents | CTL-IR-001 Incident response handling; CTL-IR-002 Significant incident reporting |
| A.8.13 Information backup | CTL-CP-001 Backup; CTL-CP-002 Recovery testing |
| A.8.24 Use of cryptography | CTL-IA-002 Secrets management (marked "to verify"); CTL-SC-001 Data encryption; CTL-SC-004 Cryptographic key management |

Ask the authors to name one primary control for each item, with the others citing it as supporting, or to state that a split mapping is intended and which part of the item each control covers. Until then the library prototype shows the five items as Document F maps them.

Found in: the coverage check for #518 (PR #524).

## Suggested by the review rounds

These points come from the "Follow-ups for other issues" sections of the review files. The product owner has not agreed them as feedback; they are kept here so they are not lost.

### 8. CTL-IR-001: pass criteria for the ITSM-based cells

Status: suggested by the review rounds.

The ITSM-based cells (TST-IR-002, TST-IR-005) need "sampled reports recorded, acknowledged and assessed within SLA" in their pass criteria, so that they test the A.6.8 extension (item 1). Reports through the phishing button are evidenced by the email security tool. The review also offered an organization-wide cell as an alternative; README decision 1 gives Organization cells to the proposed organization-wide controls, not to Document F's own.

Recorded in: [reviews/2026-12-a6-review-round.md](reviews/2026-12-a6-review-round.md), "Follow-ups for other issues".

### 9. CTL-AU-001: cell pass criteria, NIST field and scope

Status: suggested by the review rounds.

- Cells TST-AU-002 to TST-AU-005 gain "every managed source reported synchronisation to a source in time_source and an offset within max_clock_drift in the last 24 hours".
- TST-AU-001 gains "provider time source recorded; events timestamped later than their arrival flagged".
- TST-AU-006 gains "a manual clock check against time_source is recorded for each legacy system in the period".
- The NIST field becomes "AU-2; AU-12; AU-11; AU-8; SC-45; SC-45(1) (to verify: AU-9)".
- The control's scope should include the source platform (relied on by the proposed CTL-SA-003) and non-production environments (relied on by CTL-CM-005).
- The base NIS2 value: (b) is likely (see item 2).

Recorded in: [reviews/2026-12-a8-review-round.md](reviews/2026-12-a8-review-round.md), "Follow-ups for other issues".

### 10. CTL-CM-004: cell pass criteria and base NIS2 value

Status: suggested by the review rounds.

Add cell pass criteria for the privileged utility clause (item 3). Settle the base NIS2 value ((i) asset management or (e)). Check the Azure platform cell's "adaptive controls".

Recorded in: [reviews/2026-12-a8-review-round.md](reviews/2026-12-a8-review-round.md), "Follow-ups for other issues".

### 11. CTL-IA-002 Secrets management: developer tokens in scope

Status: suggested by the review rounds.

The statement covers credentials "used by workloads". Say whether developer tokens in repositories are in scope, since the proposed CTL-SA-002 and CTL-SA-003 rely on CTL-IA-002 for all credentials in source code.

Recorded in: [reviews/2026-12-a8-review-round.md](reviews/2026-12-a8-review-round.md), "Follow-ups for other issues".

### 12. CTL-CM-001 and CTL-VR-001: non-production environments in scope

Status: suggested by the review rounds.

Count non-production environments as in scope, because the proposed CTL-CM-005 leaves their protection (secure configuration, patching) to these controls. Consider CM-2(6) for development and test baselines.

Recorded in: [reviews/2026-12-a8-review-round.md](reviews/2026-12-a8-review-round.md), "Follow-ups for other issues"; [a8-technological.md, CTL-CM-005](a8-technological.md#ctl-cm-005).

### 13. CTL-VR-002 Security testing: tests run under an audit-testing plan

Status: suggested by the review rounds.

Note that its tests also run under a plan of the proposed CTL-CA-002 (protection of systems during audit testing).

Recorded in: [reviews/2026-12-a8-review-round.md](reviews/2026-12-a8-review-round.md), "Follow-ups for other issues".

### 14. CTL-CM-002: attributes in the asset inventory

Status: suggested by the review rounds.

The proposed controls rely on the CTL-CM-002 inventory for more than it records today: an "IP-protected" marking and an owner for the organization's own IP (CTL-CM-006); the holder of issued assets, including keys, badges and enrolled personal devices (CTL-PS-004); removable media individually against a holder (CTL-MP-001); and a location for fixed equipment (CTL-PE-007).

Recorded in: [reviews/2026-12-a5-review-round.md](reviews/2026-12-a5-review-round.md) and [reviews/2026-12-a7-review-round.md](reviews/2026-12-a7-review-round.md), "Follow-ups for other issues".

### 15. CTL-SR-001: whether a supplier agreement exists

Status: suggested by the review rounds.

The proposed CTL-SC-005 leaves "whether a supplier agreement exists" to CTL-SR-001, but CTL-SR-001's statement does not test it. Either add it to CTL-SR-001 or fix the boundary on the library side.

Recorded in: [reviews/2026-12-a6-review-round.md](reviews/2026-12-a6-review-round.md), "Follow-ups for other issues".

### 16. CTL-SC-001 and CTL-SC-003: classification wording and A.8.3

Status: suggested by the review rounds.

CTL-SC-001 says "confidential"; align it with the Sensitivity Level scale if the two are to be compared. Document F maps A.8.3 (information access restriction) to CTL-SC-003 (public exposure restriction); the A.5 review noted the overlap with the role-based access rules of the proposed CTL-AC-005 but proposed no change.

Recorded in: [reviews/2026-12-a5-review-round.md](reviews/2026-12-a5-review-round.md), "Follow-ups for other issues" and CTL-AC-005 finding R8.

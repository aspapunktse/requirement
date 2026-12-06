# Enterprise Control proposals: A.5 Organizational controls

Follow-up to #219. The Enterprise Control Library proposal (`/design/enterprise-library/proposal-a.html`, from [Document F, Hybrid Control Matrix](https://www.aspa.se/grc/f-hybrid-control-matrix.html)) leaves 62 ISO/IEC 27001:2022 Annex A items without an Enterprise Control. This document proposes how to cover the **23 uncovered A.5 items**: with a new Enterprise Control, or by extending one of Document F's 26. One Enterprise Control may absorb several Annex A items, and every mapping decision has a rationale.

This is a proposal for review by the product owner, not a change to the app, the database or the design prototype. Like Document F, every parameter, owner role, environment note and mapping marked "to verify" is illustrative. The conventions and the product-owner decisions that apply to all four themes are in [README.md](README.md).

## Summary

- 23 uncovered items in A.5.
- 16 new Enterprise Controls proposed here: CTL-PM-002, CTL-PM-003, CTL-AC-005, CTL-SI-002, CTL-SA-001, CTL-PS-004, CTL-RA-001, CTL-SC-005, CTL-SR-002, CTL-IR-003, CTL-CP-003, CTL-PM-004, CTL-CM-006, CTL-SI-003, CTL-CA-001, CTL-CA-003.
- 1 Document F control extended here: CTL-SR-001.

## Mapping decisions

| Annex A item | Mapped to | Decision | Why |
| --- | --- | --- | --- |
| A.5.1 Policies for information security | [CTL-PM-002](#ctl-pm-002) | New Enterprise Control | The core of the control: an approved, communicated and periodically reviewed policy set. |
| A.5.2 Information security roles and responsibilities | [CTL-PM-003](#ctl-pm-003) | New Enterprise Control | Defined and allocated roles are directly testable: every role in the approved catalog, and every System, Control and Risk owner field, has a named, current holder who has acknowledged the role's responsibilities. |
| A.5.3 Segregation of duties | [CTL-AC-005](#ctl-ac-005) | New Enterprise Control | Segregation of duties is a property of the same role model: the conflict matrix is checked by the same team against the same role assignments in the same identity systems, and against the workflow approval rules of the System's applications. |
| A.5.4 Management responsibilities | [CTL-CA-003](#ctl-ca-003) | New Enterprise Control | Managers requiring their people to follow the policies is shown by the same recorded checks, which each people manager makes for the personnel they lead. The other duties ISO 27002 gives management are tested where their evidence lives: security responsibilities stated in signed terms before access in CTL-PS-001 (and for security role holders in CTL-PM-003), awareness and training with the manager following up anyone overdue in CTL-AT-001, and reporting of security events, including suspected policy breaches, in CTL-IR-001 (A.6.8). A separate A.5.4 control would only repeat these tests. |
| A.5.6 Contact with special interest groups | [CTL-SI-002](#ctl-si-002) | New Enterprise Control | Contact with special interest groups keeps a flow of security information and expertise, above all early warnings, advisories and threat information; memberships are recorded in {interest_groups} and the test checks that each listed group is active. |
| A.5.7 Threat intelligence | [CTL-SI-002](#ctl-si-002) | New Enterprise Control | Collecting and analysing threat information is the control itself. |
| A.5.8 Information security in project management | [CTL-SA-001](#ctl-sa-001) | New Enterprise Control | Security in project management is evidenced by the screening, risk assessment and gate records of every project. |
| A.5.10 Acceptable use of information and other assets | [CTL-PM-002](#ctl-pm-002) | New Enterprise Control | Acceptable use rules and the handling rules for each classification level are topic-specific policies with the same approve, publish and review lifecycle and the same evidence (document register, read receipts). Personnel sign the acceptable use rules on joining under CTL-PS-001; that signature counts as their first acknowledgement of those rules, and acknowledgement of later versions and of the other policies is tested here. |
| A.5.11 Return of assets | [CTL-PS-004](#ctl-ps-004) | New Enterprise Control | Return of assets, and removal of organizational information from personal devices, when employment, contract or agreement ends and on a role change, tested by reconciling HR and contractor end and mover events against the asset register. |
| A.5.12 Classification of information | [CTL-RA-001](#ctl-ra-001) | New Enterprise Control | Classification is the first half of the statement. In this app, the Information Types catalogue (each type with its Sensitivity Level) and each System's Sensitivity Level and Integrity and Availability Impact Levels, declared by the System's owner, are part of the evidence. |
| A.5.13 Labelling of information | [CTL-RA-001](#ctl-ra-001) | New Enterprise Control | Labelling is how a classification becomes visible and machine-enforceable (it drives CTL-SC-005, data leakage prevention). Separating them would leave a label control without a scheme to test against. |
| A.5.14 Information transfer | [CTL-SC-005](#ctl-sc-005) | New Enterprise Control | Rules and agreements for transfer define the allowed channels, recipients and external flows; the transfer rules and the transfer register with linked agreements are the evidence. Document F's CTL-SC-001 covers only encryption in transit. Physical media in transit is enforced through CTL-MP-001 (A.7.10). |
| A.5.15 Access control | [CTL-AC-005](#ctl-ac-005) | New Enterprise Control | A.5.15 asks for access rules based on business and security requirements. Document F tests the lifecycle around access (privileged access, reviews, joiners and leavers) but not the rule set itself; the role model is that rule set. |
| A.5.23 Information security for use of cloud services | [CTL-SR-002](#ctl-sr-002) | New Enterprise Control | A.5.23 covers acquiring, using, configuring, managing and exiting cloud services. Assurance of the provider itself is already CTL-SR-001; this control tests the customer side: acquisition review against set criteria, agreement terms (data location, incident and change notification), responsibility split, configuration in CTL-CM-001's scope, and exit. |
| A.5.27 Learning from information security incidents | [CTL-IR-003](#ctl-ir-003) | New Enterprise Control | A review of each serious incident and a periodic trend review of the rest. Each review records whether the risk assessment, procedures or training must change, and its actions are tracked to closure. |
| A.5.28 Collection of evidence | [CTL-IR-003](#ctl-ir-003) | New Enterprise Control | Evidence for incidents flagged for possible legal or disciplinary action is identified, collected and preserved under a recorded chain of custody. The flag and the custody log sit in the same case record as the review, so one sample of the period's incidents tests both items, with the same owner. |
| A.5.29 Information security during disruption | [CTL-CP-003](#ctl-cp-003) | New Enterprise Control | Keeping security at the agreed level during a disruption, with compensating measures where a control cannot be kept. CTL-CP-002 (A.5.30) tests restoring from backup, not operating securely while degraded. |
| A.5.31 Legal, statutory, regulatory and contractual requirements | [CTL-PM-004](#ctl-pm-004) | New Enterprise Control | Identifying, recording and keeping current the requirements and the approach to meet each one is the register itself. Other controls (CTL-SI-003, CTL-SR-001, CTL-PT-001) take requirements from it but don't test it. |
| A.5.32 Intellectual property rights | [CTL-CM-006](#ctl-cm-006) | New Enterprise Control | Intellectual property rights, both directions: others' IP used within licence terms (measured by reconciliation and the pipeline licence check), and the organization's own IP identified in the asset inventory and released only under approved licence terms. |
| A.5.33 Protection of records | [CTL-SI-003](#ctl-si-003) | New Enterprise Control | Protection of records is the retention half: every category scheduled, kept for the required time, protected against loss, falsification and unauthorized deletion, access or release, and kept readable. |
| A.5.35 Independent review of information security | [CTL-CA-001](#ctl-ca-001) | New Enterprise Control | Independent review at planned intervals and after significant change. |
| A.5.36 Compliance with policies, rules and standards | [CTL-CA-003](#ctl-ca-003) | New Enterprise Control | Compliance with policies, rules and standards: the recorded checks and the register of deviations and exceptions are the evidence. |
| A.5.37 Documented operating procedures | [CTL-PM-002](#ctl-pm-002) | New Enterprise Control | Operating procedures are the lowest tier of the same document hierarchy. One register and one review cycle test all three; a separate control would duplicate the evidence. The required-procedure list makes a missing procedure a failure. |

## Proposed new Enterprise Controls

### CTL-PM-002

**Information security policy framework**

| Field | Value |
| --- | --- |
| Statement | The information security policy, the topic-specific policies (including the acceptable use and handling rules for each level of {classification_scheme}) and the operating procedures for security-relevant activities, both for in-scope systems and organization-wide (for example screening, physical entry and evidence handling) and including every procedure on the {required_procedures} list, are approved by {policy_approver}, published to the personnel and {external_parties} they apply to, with each policy acknowledged by them within {acknowledgement_period} of the person starting, of publication or of a significant change, and reviewed at least every {policy_review_period} and after a significant change. |
| Parameters (illustrative) | policy_approver = top management for the information security policy; the CISO or the manager who owns the topic for topic-specific policies; the System owner for System procedures and the process owner for organization-wide procedures; policy_review_period = 12 months; acknowledgement_period = 30 days; classification_scheme = as in CTL-RA-001; required_procedures = the list of required procedures kept in the register, covering at least backup and restore, incident handling, evidence collection, media handling, log review, change deployment, and restart and recovery for Systems classified high availability; external_parties = contractors, consultants and suppliers with access to in-scope information, who acknowledge through agreement terms that reference the policies that apply to them |
| Control behaviour | PREVENTIVE |
| Domain group | Governance and assurance |
| Owner role | Chief information security officer |
| ISO 27001 Annex A | A.5.1; A.5.10; A.5.37 |
| NIST SP 800-53 Rev. 5 | PM-1; PL-4; the -1 "Policy and Procedures" control of every family except PM (AC-1 to SR-1); SA-5 |
| NIS2 Art. 21(2) point (other articles named) | (a); (i) |
| Environments (illustrative) | Organization-wide: one record, no per-environment cells. System procedures are entries in the same register, linked to their System; they do not get environment cells. |

Why each Annex A item maps here:

- **A.5.1 Policies for information security.** The core of the control: an approved, communicated and periodically reviewed policy set.
- **A.5.10 Acceptable use of information and other assets.** Acceptable use rules and the handling rules for each classification level are topic-specific policies with the same approve, publish and review lifecycle and the same evidence (document register, read receipts). Personnel sign the acceptable use rules on joining under CTL-PS-001; that signature counts as their first acknowledgement of those rules, and acknowledgement of later versions and of the other policies is tested here.
- **A.5.37 Documented operating procedures.** Operating procedures are the lowest tier of the same document hierarchy. One register and one review cycle test all three; a separate control would duplicate the evidence. The required-procedure list makes a missing procedure a failure.

**Rationale.** Document F leaves policies out because they are not implemented per environment. They still have a single testable property, "approved, published, acknowledged and current", with one owner and one evidence source, which is what an Enterprise Control needs. Grouping the three document tiers keeps the library from carrying three controls that share a register, an approve-publish-review workflow and a test. Topic-specific policies that other controls rely on (for example on information transfer, remote working and assets off-premises) are in this register; this control tests that they are approved, acknowledged and current, and those controls test that they are followed. Whether the policies are followed in general is tested under CTL-CA-003.

### CTL-PM-003

**Security roles and responsibilities**

| Field | Value |
| --- | --- |
| Statement | The role catalog is approved by {role_approver} and every information security role in it, including a named information security lead who reports to {role_approver}, the roles the policy set requires, and the owner of every Enterprise Control, every in-scope System and every open Risk, has its responsibilities documented and is assigned to a named person who has acknowledged them; a role left vacant by a leaver or mover is reassigned within {role_reassignment_period}; and the catalog is reviewed at least every {role_review_period} and after a significant change to the organization or a significant incident. |
| Parameters (illustrative) | role_approver = top management; role_reassignment_period = 30 days; role_review_period = 12 months |
| Control behaviour | PREVENTIVE |
| Domain group | Governance and assurance |
| Owner role | Chief information security officer |
| ISO 27001 Annex A | A.5.2 |
| NIST SP 800-53 Rev. 5 | PM-2; PS-9; PM-29 |
| NIS2 Art. 21(2) point (other articles named) | (a) |
| Environments (illustrative) | Organization-wide. |

Why each Annex A item maps here:

- **A.5.2 Information security roles and responsibilities.** Defined and allocated roles are directly testable: every role in the approved catalog, and every System, Control and Risk owner field, has a named, current holder who has acknowledged the role's responsibilities.

**Rationale.** In this app the owner fields of Systems, Controls and Risks already hold part of the evidence, so the test can be partly automated (no empty or departed owner past the reassignment deadline). Approval by top management is in because it shows the roles are allocated to the organization's needs; competence of role holders is out, because it is ISMS clause 7.2 and role-based training is tested in CTL-AT-001. CTL-CM-002 tests that a System has an owner recorded; this control tests that the owner is a current, named person who has acknowledged the role's responsibilities. CTL-PS-001 covers the general responsibilities in terms of employment, signed before access; this control covers the specific roles. Management responsibility (A.5.4) was first grouped here; after review it went to CTL-CA-003, because its evidence is the managers' compliance checks, not the role catalog. NIS2 Art. 20 (management accountability) went with it.

### CTL-AC-005

**Role-based access and segregation of duties**

| Field | Value |
| --- | --- |
| Statement | Access to in-scope systems is granted only through roles in a role model whose permissions are approved by {role_model_approver} on least privilege, need-to-know and need-to-use, or through a direct grant recorded in {access_exception_register}; the role model and {sod_matrix} are reviewed at least every {role_model_review_period}; and the conflicting duties listed in {sod_matrix}, both role combinations in systems and steps of business workflows such as raising and approving a payment, are blocked by the system or workflow, or detected within {sod_detection_period} and then removed, or covered by a compensating control recorded in {access_exception_register}, within {sod_resolution_period}. |
| Parameters (illustrative) | role_model_approver = the System owner for the System's roles, the information owner for business data roles; role_model_review_period = 12 months; sod_matrix = the segregation-of-duties matrix, approved by the CISO with the business process owners; access_exception_register = the access exception register, where each entry (a direct grant, or a compensating control such as independent review of the conflicting activity) has a reason, is approved by the System owner, and expires after at most 12 months unless re-approved; sod_detection_period = 7 days; sod_resolution_period = 30 days |
| Control behaviour | PREVENTIVE |
| Domain group | Identity and access |
| Owner role | Head of identity and access management |
| ISO 27001 Annex A | A.5.3; A.5.15 |
| NIST SP 800-53 Rev. 5 | AC-3 (incl. AC-3(7)); AC-5; AC-6 |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | All six columns. SaaS and the Azure columns via Entra roles and vendor RBAC; AWS via IAM Identity Center permission sets; on-premises via Active Directory groups; Legacy via native roles, often COMPENSATING (a conflict report run at least every {sod_detection_period}, with direct grants in {access_exception_register}). In every column, application-level roles of the System's software are part of the role model, and role membership may be assigned by rule (dynamic groups, attribute tags) if the rule is part of the approved role model. |

Why each Annex A item maps here:

- **A.5.3 Segregation of duties.** Segregation of duties is a property of the same role model: the conflict matrix is checked by the same team against the same role assignments in the same identity systems, and against the workflow approval rules of the System's applications.
- **A.5.15 Access control.** A.5.15 asks for access rules based on business and security requirements. Document F tests the lifecycle around access (privileged access, reviews, joiners and leavers) but not the rule set itself; the role model is that rule set.

**Rationale.** A.5.15 is the umbrella that CTL-AC-001 to CTL-AC-004 implement in part, so mapping it to any one of them would overstate that control. A new control for the role model and its conflict rules closes the gap with a concrete test: assignments are evaluated against the matrix. The access control topic-specific policy is approved and reviewed under CTL-PM-002, and the physical side of A.5.15 (entry restricted to authorized persons) is enforced and tested under CTL-PE-001; this control tests the logical rule set and its conflict rules. Separation of developer and production duties and second-person code review are enforced and tested under CTL-CM-005 and CTL-SA-003; the matrix can reference them rather than test them again.

### CTL-SI-002

**Threat intelligence**

| Field | Value |
| --- | --- |
| Statement | The organization keeps active contact with the special interest groups, forums and CSIRTs listed in {interest_groups} (current membership or a named contact) and keeps an approved list of threat intelligence sources {ti_sources}, both confirmed at least every {contact_review_period}; every {ti_item} from these sources is triaged with a recorded relevance decision within {ti_triage_sla} of receipt (within {urgent_ti_sla} for items that meet {urgent_criteria}); and each relevant item has a recorded detection, vulnerability, security test or risk action, or for strategic items a briefing to management and the affected risk owners, within {ti_action_sla} of receipt (within {urgent_ti_sla} for urgent items). |
| Parameters (illustrative) | interest_groups = national CSIRT, sector ISAC, a regional security forum; ti_sources = interest_groups, vendor security advisories, commercial threat feed; contact_review_period = 12 months; ti_item = an advisory, alert or threat report (indicator feeds count as triaged when they are ingested automatically into the detection or blocking tools under an approved ingestion rule); ti_triage_sla = 5 working days; urgent_criteria = an actively exploited vulnerability in technology the organization uses, or a threat targeting the organization or its sector; urgent_ti_sla = 1 working day; ti_action_sla = 10 working days |
| Control behaviour | PROACTIVE |
| Domain group | Logging and detection |
| Owner role | Head of security operations |
| ISO 27001 Annex A | A.5.6; A.5.7 |
| NIST SP 800-53 Rev. 5 | SI-5; PM-16; PM-15 |
| NIS2 Art. 21(2) point (other articles named) | (a); (e); Art. 29 (voluntary cybersecurity information-sharing arrangements) supports the A.5.6 half |
| Environments (illustrative) | Organization-wide process; the resulting actions land in the per-environment cells of CTL-AU-002, CTL-VR-001, CTL-VR-002 and CTL-SC-007. |

Why each Annex A item maps here:

- **A.5.6 Contact with special interest groups.** Contact with special interest groups keeps a flow of security information and expertise, above all early warnings, advisories and threat information; memberships are recorded in {interest_groups} and the test checks that each listed group is active.
- **A.5.7 Threat intelligence.** Collecting and analysing threat information is the control itself.

**Rationale.** Both items feed the same intake and the same owner, and the source lists and the triage log form one record that one test can judge. Measuring "intelligence turned into action" makes the control testable instead of a list of memberships. A recorded relevance decision for every item lets a tester tell an item judged irrelevant from one that was missed; indicator feeds are judged by their ingestion rule, not item by item, so the triage test stays practical. An urgent tier keeps the early-warning purpose of A.5.6. The SLA only requires the follow-up to be recorded; completing it is tested by the control that owns it (CTL-AU-002, CTL-VR-001, CTL-VR-002, the risk process). Contact with authorities as such (A.5.5) stays with Document F's CTL-IR-002; national CSIRTs appear here only as threat information sources.

### CTL-SA-001

**Security requirements in projects and acquisitions**

| Field | Value |
| --- | --- |
| Statement | Every project is screened at start against {project_screening_criteria} and the result is recorded, and every project in scope (a new or changed system, but also process, facility, supplier and organizational changes) names who is responsible for security in the project, records at start a risk assessment and security requirements derived from {security_requirements_baseline} and approved by the business or information owner, reviews the risk assessment at each phase gate of the project method and when the project's scope changes, and passes a security gate before go-live or completion in which every requirement is met or has a time-limited exception approved by {exception_approver}; outside projects, every application acquisition records approved security requirements and passes the same gate before use, and application changes that meet {security_relevant_change_criteria} record their security requirements as acceptance criteria, which are checked before release and referenced in the change record of CTL-CM-003. |
| Parameters (illustrative) | project_screening_criteria = the project start checklist: processes personal data or information at or above the classification level set under CTL-RA-001; changes a System in scope; gives a supplier access to information or systems; changes a facility that holds information or systems; changes a security role or responsibility. security_requirements_baseline = the System's applicable Controls in this app plus the application security requirements catalog (identity and access, data protection by classification, logging, input validation, legal and contractual requirements, and for transactional services authentication, integrity, non-repudiation and confidentiality of transactions). exception_approver = the business owner, and the CISO for residual risk above the risk appetite; exceptions expire after at most 12 months. security_relevant_change_criteria = changes to authentication, authorization, data flows, external interfaces, the classification of the data processed, or a new third-party component. project_method_owner = organization-defined: the role that owns the project method (for example the head of the project management office). |
| Control behaviour | PREVENTIVE |
| Domain group | Governance and assurance |
| Owner role | {project_method_owner} |
| ISO 27001 Annex A | A.5.8; A.8.26 |
| NIST SP 800-53 Rev. 5 | SA-3; SA-4; RA-3 |
| NIS2 Art. 21(2) point (other articles named) | (e) |
| Environments (illustrative) | Per System and project rather than per environment: the gate runs once per project or application acquisition, and the acceptance criteria check runs once per security-relevant release. |

Why each Annex A item maps here:

- **A.5.8 Information security in project management.** Security in project management is evidenced by the screening, risk assessment and gate records of every project.
- **A.8.26 Application security requirements.** Application security requirements are the content of the same gate: they are identified when a system is developed or acquired. One gate, one record and one owner cover both, so they share a control. Listed by reference in the A.8 issue.

**Rationale.** One gate record serves both items. A.5.8 asks for security in every project. A.8.26 asks for approved application security requirements when an application is developed or acquired. The head of enterprise architecture is an evidence holder for the application security requirements, not a co-owner (one owner per control; product owner, 2026-12-05). The project gate is where both are decided, so grouping them avoids testing the same gate twice. The System's applicable Controls in this app form part of the requirements baseline. Project screening, risk assessments, gate decisions and exceptions come from the project portfolio tool, and release acceptance criteria come from the change records of CTL-CM-003. The gate decides on test evidence from CTL-SA-002, CTL-VR-002 and, for outsourced work, CTL-SR-003; it does not claim A.8.29. When a cloud service is also an application acquisition, this gate record and CTL-SR-002's acquisition review are one record: this control tests that the requirements were approved and met, and SR-002 tests the cloud-specific content.

### CTL-PS-004

**Return of assets**

| Field | Value |
| --- | --- |
| Statement | Assets issued to a person (devices, tokens, smartcards, keys, badges, paper files, specialist equipment) are recorded against the holder in the asset register, and within {asset_return_sla} of the end of their employment, contract or agreement, or of a role change for assets their line manager confirms the new role no longer needs, each asset is returned or, if not recovered, recorded as lost and neutralised (wiped, revoked or rekeyed), and organizational information on their personally owned devices is removed by selective wipe, as shown by reconciling HR and contractor end and mover events against the asset register every {asset_reconciliation_period}. |
| Parameters (illustrative) | asset_return_sla = the last working day; 5 working days after it where the asset is returned by courier; asset_reconciliation_period = 1 month |
| Control behaviour | CORRECTIVE |
| Domain group | Asset and configuration |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.5.11 |
| NIST SP 800-53 Rev. 5 | PS-4; PS-5; PS-7 |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | Organization-wide, evidenced by the asset register, which also records keys, badges and enrolled personal devices against the holder, and by HR and contractor end and mover events; wipe, selective wipe and badge revocation records come from endpoint management and the physical access system of each site or environment. |

Why each Annex A item maps here:

- **A.5.11 Return of assets.** Return of assets, and removal of organizational information from personal devices, when employment, contract or agreement ends and on a role change, tested by reconciling HR and contractor end and mover events against the asset register.

**Rationale.** First proposed as an extension of CTL-AC-004 (joiner, mover and leaver deprovisioning), which shares the HR trigger. Codex review on #225 pointed out that it needs a second evidence source (the asset register) and owner, which breaks the grouping rule, and that movers were left out. A control of its own covers both. The asset register is the inventory of CTL-CM-002; this control adds custody (the holder) and tests return, and it needs keys, badges and enrolled personal devices to be recorded in that register so one reconciliation decides the test. Disabling accounts stays in CTL-AC-004; the remote wipe capability of devices used off-premises is CTL-PE-004; sanitising returned media before re-use is CTL-MP-001. Selective wipe relies on personal devices being enrolled in app or device management (CTL-AC-006 for remote access; BYOD rules under A.8.1 in CTL-SI-001); transferring data off a personal device before the wipe, and knowledge handover (27002 guidance), are left to the line manager's leaver checklist, because they have no asset-register evidence.

### CTL-RA-001

**Information classification and labelling**

| Field | Value |
| --- | --- |
| Statement | Every in-scope system and information repository has a classification under the approved scheme {classification_scheme}, assigned and confirmed by its information owner, based on the confidentiality, integrity and availability needs of the information and the requirements of relevant interested parties, legal and contractual ones included, at least every {classification_review_period} and when its content or use changes; information in each repository, electronic or physical, is labelled under the labelling procedure {labelling_procedure}, and fewer than {unlabelled_tolerance} of the non-exempt items created in it in the last {label_sample_window} are unlabelled; and any item found by content inspection to fall within {dlp_scope} that is unlabelled or labelled below the level its content requires counts as a failure, not as part of the tolerance. |
| Parameters (illustrative) | classification_scheme = the Sensitivity Level scale (Public, Internal, Sensitive, Highly Sensitive, Critical Sensitivity) for confidentiality, with Impact Levels (Low to Critical) for integrity and availability, as declared on each System and on each Information Type; classification_review_period = 12 months; labelling_procedure = labels named after the five Sensitivity Levels: sensitivity labels with an automatic default label in Microsoft 365, classification tags on cloud resources enforced by policy, a printed or physical marking on paper documents and removable media; Public information exempt; unlabelled_tolerance = 5%, for information below the DLP scope only; label_sample_window = 90 days; dlp_scope = as in CTL-SC-005 (Sensitive and above on the Sensitivity Level scale) |
| Control behaviour | PREVENTIVE |
| Domain group | Asset and configuration |
| Owner role | Head of information management (role to define) |
| ISO 27001 Annex A | A.5.12; A.5.13 |
| NIST SP 800-53 Rev. 5 | RA-2; MP-3; AC-16 |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | SaaS (sensitivity labels), Azure platform and workload and AWS (classification tags on resources, enforced by policy), on-premises (file server classification, often COMPENSATING), Legacy (COMPENSATING: classification recorded at System level, and access restricted to the System's level, where content cannot carry labels). |

Why each Annex A item maps here:

- **A.5.12 Classification of information.** Classification is the first half of the statement. In this app, the Information Types catalogue (each type with its Sensitivity Level) and each System's Sensitivity Level and Integrity and Availability Impact Levels, declared by the System's owner, are part of the evidence.
- **A.5.13 Labelling of information.** Labelling is how a classification becomes visible and machine-enforceable (it drives CTL-SC-005, data leakage prevention). Separating them would leave a label control without a scheme to test against.

**Rationale.** The two items are always implemented together. The test unit is the repository: one sample checks its classification record, its label coverage and its content-inspection results, so the two items share one test. A ratio of unlabelled content gives an automatable PASS/FAIL criterion for electronic repositories, which Document F asks of every control; paper and removable media are tested by sample. The labelling procedure's approval and review are tested by CTL-PM-002; this control tests that it is applied.

### CTL-SC-005

**Information transfer and data leakage prevention**

| Field | Value |
| --- | --- |
| Statement | The transfer rules {transfer_rules} set the approved channels and recipients for each classification level, for electronic, physical-media and verbal transfer, and are reviewed at least every {transfer_rules_review_period}; every recurring or bulk transfer of in-scope information to or from an external party is recorded in the transfer register with its approved channel and the agreement whose terms cover {transfer_terms}; data leakage prevention on {dlp_channels} blocks {dlp_block_scope} information, unless an approved exception applies, and alerts on other {dlp_scope} information, identified by label or by content inspection, when it is sent to a destination or over a channel that the transfer rules do not allow for its level; and every alert is triaged within {dlp_triage_sla}. |
| Parameters (illustrative) | transfer_rules = the topic-specific policy on information transfer; transfer_rules_review_period = 12 months, and when channels or the classification scheme change; transfer_terms = protection per classification level, permitted recipients and onward transfer, traceability, incident notification; dlp_channels = email, web upload, collaboration and external sharing, endpoint (removable media, print, personal cloud sync); dlp_block_scope = the highest level of the classification scheme; dlp_scope = Sensitive and above on the Sensitivity Level scale; dlp_triage_sla = 1 working day |
| Control behaviour | PREVENTIVE |
| Domain group | Protection |
| Owner role | Head of security operations |
| ISO 27001 Annex A | A.5.14; A.8.12 |
| NIST SP 800-53 Rev. 5 | SC-7(10); AC-4; CA-3 |
| NIS2 Art. 21(2) point (other articles named) | (i); (j) |
| Environments (illustrative) | SaaS (Microsoft Purview DLP, including endpoint DLP), on-premises (mail and web gateway DLP), Azure platform and AWS (DLP on storage and data services), Azure workload (inherited), Legacy (COMPENSATING: no content inspection; server egress filtering in CTL-SC-007 and the transfer register). |

Why each Annex A item maps here:

- **A.5.14 Information transfer.** Rules and agreements for transfer define the allowed channels, recipients and external flows; the transfer rules and the transfer register with linked agreements are the evidence. Document F's CTL-SC-001 covers only encryption in transit. Physical media in transit is enforced through CTL-MP-001 (A.7.10).
- **A.8.12 Data leakage prevention.** Data leakage prevention is the technical enforcement of the same rules, by label and by content inspection, on the channels that remain open. Blocking removable media is CTL-MP-001. Listed by reference in the A.8 issue.

**Rationale.** A.5.14 without enforcement is a policy, and A.8.12 without the rules has nothing to enforce. One control with one test covers both: check that the transfer rules are current, sample the transfer register and the terms of linked agreements, send test transfers on each DLP channel, and check alert triage times. It depends on CTL-RA-001 for its labels and supplies the content inspection that CTL-RA-001 relies on. Information owners approve register entries for their information. Whether a supplier agreement with security terms exists is tested in CTL-SR-001, and whether a non-disclosure agreement exists in CTL-PS-002; this control tests the transfer terms of the agreement that a register entry links to. Rules for flows between network zones are tested in CTL-SC-002 and server egress in CTL-SC-007; this control tests content-aware enforcement on the transfer channels.

### CTL-SR-002

**Cloud service security**

| Field | Value |
| --- | --- |
| Statement | Every in-scope cloud service is acquired only after a security review against {cloud_selection_criteria}, has an agreement that confirms its data processing and storage locations and obliges the provider to notify security incidents and changes that affect security (including new subprocessors or processing locations), has a recorded split of security responsibilities between provider and customer for each applicable Enterprise Control, has its customer-side configuration in the scope of the configuration baseline of CTL-CM-001, and has an exit plan that is reviewed at least every {exit_review_period}; when a service is exited, data export, revocation of access and provider-confirmed deletion are completed and recorded. |
| Parameters (illustrative) | cloud_selection_criteria = the cloud criteria in the cloud services policy (single sign-on with the corporate identity provider, encryption at rest, security log export, a current assurance record under CTL-SR-001); exit_review_period = 24 months, and at contract renewal |
| Control behaviour | PROACTIVE |
| Domain group | Supplier and provider assurance |
| Owner role | Head of procurement and vendor risk |
| ISO 27001 Annex A | A.5.23 |
| NIST SP 800-53 Rev. 5 | SR-5 (acquisition against cloud selection criteria and contract terms); SA-9 (responsibility split; SA-9(5) data location); SA-4 (security terms in the agreement); SR-8 (provider notification of incidents); no direct control for exit planning |
| NIS2 Art. 21(2) point (other articles named) | (d); (e); Art. 21(3) |
| Environments (illustrative) | SaaS: C (per service). Azure platform and AWS: C (the platform agreement, exit plan and responsibility split). Azure workload: inherited from Azure platform, plus its own review for each additional PaaS or marketplace service. n/a on-premises and Legacy. |

Why each Annex A item maps here:

- **A.5.23 Information security for use of cloud services.** A.5.23 covers acquiring, using, configuring, managing and exiting cloud services. Assurance of the provider itself is already CTL-SR-001; this control tests the customer side: acquisition review against set criteria, agreement terms (data location, incident and change notification), responsibility split, configuration in CTL-CM-001's scope, and exit.

**Rationale.** Mapping A.5.23 into CTL-SR-001 was considered and rejected: SR-001 tests a provider's evidence, not the customer's side of the shared responsibility or the exit. The configuration of each cloud service is tested by CTL-CM-001, which already has SaaS, Azure and AWS cells; this control checks only that each service is in that control's scope, so the configuration evidence is not collected twice and the control keeps one owner (SaaS settings without an API stay NOT_OBSERVABLE under CTL-CM-001). For SaaS, the cloud review can be recorded in the CTL-SA-001 gate record: this control tests the cloud-specific criteria and CTL-SA-001 tests that the gate happened; for IaaS and PaaS this review is the only acquisition gate. The ID keeps the SR family, as Document F's CTL-SR-001 does for provider services; SR-5 is listed first. Much of the evidence has a home in this app: a System's vendor and contract details record its Data Location, Data Processing Agreement status, contract renewal date and notice period. For an internal platform such as a landing zone, the responsibility split is the Provider's Control Offerings (Full or Shared, ADR 0008); for an external provider, it is the provider's shared-responsibility matrix annotated for the service, which CTL-SR-001 then maps the provider's assurance to.

### CTL-IR-003

**Post-incident review and evidence handling**

| Field | Value |
| --- | --- |
| Statement | Every security incident of severity {pir_severity} or higher has a post-incident review within {pir_deadline} of its closure, the other security incidents are reviewed together for trends and recurring causes at least every {incident_trend_review_interval}, each review records whether the risk assessment, the incident procedures or awareness training must change and its actions are tracked to closure with an owner and a due date, and every security incident flagged, at triage or later in handling, as possibly leading to legal or disciplinary action has its evidence identified, collected and preserved under the evidence handling procedure, with its integrity protected and a recorded chain of custody until the related matter is closed. |
| Parameters (illustrative) | pir_severity = high; pir_deadline = 10 working days; incident_trend_review_interval = quarterly |
| Control behaviour | CORRECTIVE |
| Domain group | Incident management |
| Owner role | Head of security operations |
| ISO 27001 Annex A | A.5.27; A.5.28 |
| NIST SP 800-53 Rev. 5 | IR-4 (c, lessons learned); IR-8; AU-10(3) (to verify: nearest control; no Rev. 5 control covers evidence collection directly) |
| NIS2 Art. 21(2) point (other articles named) | (b) |
| Environments (illustrative) | Organization-wide process. Evidence sources differ per environment (Sentinel, CloudTrail, EDR, on-premises SIEM), which Document F's logging controls already cover. |

Why each Annex A item maps here:

- **A.5.27 Learning from information security incidents.** A review of each serious incident and a periodic trend review of the rest. Each review records whether the risk assessment, procedures or training must change, and its actions are tracked to closure.
- **A.5.28 Collection of evidence.** Evidence for incidents flagged for possible legal or disciplinary action is identified, collected and preserved under a recorded chain of custody. The flag and the custody log sit in the same case record as the review, so one sample of the period's incidents tests both items, with the same owner.

**Rationale.** Extending CTL-IR-001 was considered. For A.5.27 it does not fit: the review happens after closure and needs its own PASS/FAIL, which "handled and closed under the process" does not give. A.5.28 shares CTL-IR-001's trigger, since evidence is collected during handling. But its test needs its own population (incidents flagged for possible legal or disciplinary action) and its own record (the custody log), and CTL-IR-001's test looks at neither. Because the same case records and owner already serve the A.5.27 test, it is kept here. Integrity protection can be, for example, hashes of forensic copies. The evidence handling procedure itself is approved and reviewed under CTL-PM-002. Cases that reach HR are sampled under CTL-PS-003, and every one of them should carry the flag. Log integrity stays with CTL-AU-001. Reporting significant incidents to the authority, including the final report, stays with CTL-IR-002. A review here can feed that report.

### CTL-CP-003

**Security during disruption**

| Field | Value |
| --- | --- |
| Statement | Every in-scope system has disruption procedures that keep a defined minimum security baseline in force in emergency and degraded operation, with a named compensating measure for each baseline control that may become unavailable; the baseline includes at least emergency and break-glass access that does not depend on the identity or MFA services the disruption may take down and is authenticated, logged and reviewed within {break_glass_review_sla} of each use, and collection of and alerting on security events during failover and recovery, kept or covered by their named compensating measure; and the procedures are exercised at least every {disruption_exercise_interval} in a recovery test, a failover test or a tabletop exercise that includes a break-glass sign-in whose events are confirmed in security monitoring. |
| Parameters (illustrative) | disruption_exercise_interval = 12 months for systems at or above {availability_class} (as in CTL-CP-005, where availability_class = high), 24 months otherwise; break_glass_review_sla = 2 working days |
| Control behaviour | PROACTIVE |
| Domain group | Resilience |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.5.29 |
| NIST SP 800-53 Rev. 5 | CP-2; CP-4; AC-2; SI-4 |
| NIS2 Art. 21(2) point (other articles named) | (c) |
| Environments (illustrative) | All six. Break-glass accounts per platform (Entra, AWS root and break-glass roles, Active Directory), evidenced by the identity team; monitoring by CTL-AU-002, evidenced by security operations. The exercise can be held together with the restore test of CTL-CP-002 or the failover test of CTL-CP-005, so there is one evidence trail. |

Why each Annex A item maps here:

- **A.5.29 Information security during disruption.** Keeping security at the agreed level during a disruption, with compensating measures where a control cannot be kept. CTL-CP-002 (A.5.30) tests restoring from backup, not operating securely while degraded.

**Rationale.** A.5.29 applies to every system that keeps running during a disruption, not only highly available ones. Redundancy (A.8.14) was first grouped here; Codex review on #225 pointed out that the availability threshold excluded lower-class systems from the security requirements, so redundancy is now CTL-CP-005 and keeps that threshold. Document F already treats break-glass accounts as monitored exceptions to CTL-AC-001 (time-bound access) and CTL-IA-001 (the MFA policy); this control tests what those exceptions assume: the accounts still work when normal sign-in fails, and each use is authenticated, logged and reviewed.

### CTL-PM-004

**Legal, regulatory and contractual obligations**

| Field | Value |
| --- | --- |
| Statement | The legal, statutory, regulatory and contractual information security requirements that apply to the organization and to its in-scope systems, in each country where it operates or its information is processed, including rules on the use, import and export of cryptography, are recorded in the obligations register with the approach to meet each one and who is responsible for it; the register is updated within {obligations_update_period} of a law or regulation that applies being adopted or changed, or a contract with security requirements being signed or amended, and reviewed at least every {obligations_review_period}. |
| Parameters (illustrative) | obligations_update_period = 30 days; obligations_review_period = 12 months |
| Control behaviour | DETECTIVE |
| Domain group | Governance and assurance |
| Owner role | Head of legal and compliance |
| ISO 27001 Annex A | A.5.31 |
| NIST SP 800-53 Rev. 5 | PM-1 and the -1 policy and procedure control of each other family, partial (NIST's ISO/IEC 27001:2013 crosswalk maps the predecessor A.18.1.1 to all -1 controls); SC-13 for cryptography regulation (predecessor A.18.1.5) (to verify) |
| NIS2 Art. 21(2) point (other articles named) | no direct point (NIS2 and its national transposition, such as Cybersäkerhetslagen, are entries in the register) |
| Environments (illustrative) | Organization-wide. |

Why each Annex A item maps here:

- **A.5.31 Legal, statutory, regulatory and contractual requirements.** Identifying, recording and keeping current the requirements and the approach to meet each one is the register itself. Other controls (CTL-SI-003, CTL-SR-001, CTL-PT-001) take requirements from it but don't test it.

**Rationale.** In this app, the Frameworks in each System's Framework Scope and each System's contract details (contract reference, Data Processing Agreement, Data Location) are part of the register; once Compliance Boundaries are built, the Frameworks a Boundary brings in for a contract are too. Contract clauses and laws that no Framework models are kept in the register itself. The countries to cover are taken from the Systems' Data Location and the processing locations confirmed under CTL-SR-002. Records retention obligations (for example bookkeeping, archive and contract retention terms) are recorded here and set the periods in CTL-SI-003's retention schedule. Intellectual property (A.5.32) was first grouped here with a licence reconciliation; on our own re-check against the grouping rule it got its own control (CTL-CM-006), because the reconciliation has a different owner and evidence from the register.

### CTL-CM-006

**Intellectual property rights**

| Field | Value |
| --- | --- |
| Statement | Software, open-source components and third-party content used in in-scope systems are acquired from legitimate sources with proof of entitlement kept and are used within their licence terms: licence use is reconciled with entitlements at least every {licence_reconciliation_period} and every shortfall is closed, by buying licences or removing use, within {licence_shortfall_sla}; open-source licences are checked in the build pipeline against {oss_licence_policy}, and a disallowed licence blocks release; and the organization's own intellectual property held in or produced by in-scope systems (source code, designs, documentation and published material) is marked as IP-protected, with its owner, in the asset inventory of CTL-CM-002 and is released outside the organization only under licence terms approved by {ip_release_approver}. |
| Parameters (illustrative) | licence_reconciliation_period = 12 months; licence_shortfall_sla = 30 days; oss_licence_policy = the approved open-source licence list (permissive licences allowed, strong copyleft only with legal approval); ip_release_approver = legal and compliance for open-source and public releases, the System owner for documentation shared with customers |
| Control behaviour | DETECTIVE |
| Domain group | Asset and configuration |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.5.32 |
| NIST SP 800-53 Rev. 5 | CM-10; CM-10(1); no direct control for protecting own intellectual property |
| NIS2 Art. 21(2) point (other articles named) | no direct point; (i) asset management, for the licence inventory |
| Environments (illustrative) | SaaS (admin portal licence counts), on-premises and the endpoint fleet (software inventory of CTL-CM-002), Azure and AWS (marketplace and bring-your-own licences), build pipelines (open-source licence scan); own IP: IP-protected marking in the asset inventory of CTL-CM-002, and releases through the source platform and publishing channels. |

Why each Annex A item maps here:

- **A.5.32 Intellectual property rights.** Intellectual property rights, both directions: others' IP used within licence terms (measured by reconciliation and the pipeline licence check), and the organization's own IP identified in the asset inventory and released only under approved licence terms.

**Rationale.** CTL-CM-004 (approved software) was considered, but it tests what may run, not whether its use is licensed. Kept apart from CTL-PM-004 because licence counts and pipeline scans are IT evidence, not a legal register. Own IP is identified here. Its protections are tested where they live: classification in CTL-RA-001, access to source code in CTL-SA-003, confidentiality agreements in CTL-PS-002. Managing registered IP (trademark and patent registrations and renewals) and enforcing own IP against infringement are legal tasks outside A.5.32's compliance purpose, so they are left out.

### CTL-SI-003

**Records retention and information deletion**

| Field | Value |
| --- | --- |
| Statement | Every category of records held in in-scope systems, on paper or in physical archives has a retention period in the approved retention schedule {retention_schedule}, based on the requirements recorded under CTL-PM-004 and on business needs; records are kept for that period, protected against loss, falsification and unauthorized deletion, with access and release limited to what their classification allows, and kept readable; when the period ends, or on a valid deletion request, they are deleted or destroyed by a method suited to their classification within {deletion_sla}, and from backups when that backup's retention expires (and again after any restore), unless a legal hold or another retention requirement applies, and evidence of each deletion is kept, including from service providers; other in-scope information (exports, caches, uploads, temporary files; test data is CTL-SA-004) is deleted when no longer needed and at the latest after {temporary_data_max_age}; and printed in-scope information, records and other printouts alike, is disposed of only through locked confidential-waste containers or shredders that meet {paper_destruction_standard}, with a certificate of destruction kept for each collection by a shredding service. |
| Parameters (illustrative) | retention_schedule = the approved records retention schedule, one entry per records category; deletion_sla = 30 days; temporary_data_max_age = 90 days; paper_destruction_standard = cross-cut shredding to DIN 66399 P-4 for Sensitive and P-5 for Highly Sensitive and above, on site or by a certified shredding service that empties the containers and issues a certificate of destruction for each collection. Accepted deletion evidence: deletion log, destruction certificate, provider confirmation, or the retention or lifecycle policy with its execution record |
| Control behaviour | CORRECTIVE |
| Domain group | Data protection and AI |
| Owner role | Head of information management (role to define) |
| ISO 27001 Annex A | A.5.33; A.8.10 |
| NIST SP 800-53 Rev. 5 | SI-12; SI-12(3); MP-6 (paper) |
| NIS2 Art. 21(2) point (other articles named) | (i) (asset management); GDPR Art. 5(1)(e) and Art. 17 for personal data |
| Environments (illustrative) | SaaS (retention policies), Azure and AWS (lifecycle and immutability policies on storage), on-premises (backup and archive platform), Legacy (often COMPENSATING: manual deletion runs). Paper and physical archives: the single Organization cell (README decision 1). Paper disposal: the confidential-waste containers and the shredding service's certificates of destruction, held by facilities as evidence holder. |

Why each Annex A item maps here:

- **A.5.33 Protection of records.** Protection of records is the retention half: every category scheduled, kept for the required time, protected against loss, falsification and unauthorized deletion, access or release, and kept readable.
- **A.8.10 Information deletion.** Information deletion is the other end of the same schedule. A retention policy that is never enforced at the end is the most common audit finding, so testing both ends in one control is intended. Listed by reference in the A.8 issue.

**Rationale.** One schedule drives both items. Secure disposal of media (A.7.10, A.7.14) was kept out: it is about the device, not the record, and is CTL-MP-001, which sanitises or destroys the device or medium that held electronic records. Paper is tested here from end to end: when records are destroyed, and how all printed in-scope information is destroyed and the route it takes, because records and other printouts go into the same confidential-waste containers (product owner, 2026-12-05; CTL-MP-001 held the route and method before). Facilities run the containers and hold the certificates of destruction as evidence holder; the head of information management (role to define) stays the only owner. Keeping records readable includes file formats, storage media and keeping decryption keys for the whole period; key generation and rotation are CTL-SC-004, and encryption at rest is CTL-SC-001. Deleted data leaves backups when the backup's own retention ends (CTL-CP-001 for routine backups), because immutable backups cannot drop single records. Legal holds override both deletion triggers, including holds on incident evidence kept under CTL-IR-003. Legal and compliance place and lift them in a hold register, which the test samples. Audit logs are records under the schedule, but their retention is tested under CTL-AU-001, which carries the AU-11 mapping. Test data deletion is tested under CTL-SA-004.

### CTL-CA-001

**Independent review of information security**

| Field | Value |
| --- | --- |
| Statement | The information security management system and the implementation of its controls (people, processes and technologies) are reviewed by a competent party independent of the area under review, the management system as a whole at least every {independent_review_interval} and every control at least once every {control_coverage_cycle}, and also after each {significant_change_trigger}; the results are reported to {review_recipient}, and every nonconformity found is tracked to closure. |
| Parameters (illustrative) | independent_review_interval = 12 months; control_coverage_cycle = 12 months (the app's "due for audit" rule), or a longer risk-based cycle the organization sets; significant_change_trigger = a change of ISMS scope, a reorganization, merger or acquisition, an incident classified at the highest severity under CTL-IR-001, or a new law or regulation recorded under CTL-PM-004 that changes the security requirements; review_recipient = top management (the management body under NIS2 Art. 20) |
| Control behaviour | DETECTIVE |
| Domain group | Governance and assurance |
| Owner role | Head of internal audit |
| ISO 27001 Annex A | A.5.35 |
| NIST SP 800-53 Rev. 5 | CA-2; CA-2(1); CA-5 |
| NIS2 Art. 21(2) point (other articles named) | (f); Art. 20 (management accountability) applies as well |
| Environments (illustrative) | Organization-wide. |

Why each Annex A item maps here:

- **A.5.35 Independent review of information security.** Independent review at planned intervals and after significant change.

**Rationale.** In this app, Internal Audits (ad hoc or recurring) and their evaluated Check-ups evidence the control-level review, each Check-up records who evaluated it, and a Nonconformity's Risk shows tracking to closure. The review of the management system as a whole, and any review by an external party, is evidenced by its report outside the app. The first-line compliance checks (A.5.36) were first grouped here; Codex review on #225 pointed out that an audit report cannot show that every owner did their check, and the reverse, so they are now CTL-CA-003. Protection of systems during audit testing (A.8.34) is CTL-CA-002 (#224), because it constrains how tests are run.

### CTL-CA-003

**Compliance with policies**

| Field | Value |
| --- | --- |
| Statement | At least every {compliance_check_interval}, every people manager, for the personnel they lead, and the owner of every Enterprise Control and in-scope System, for that control or System, checks that the policies, rules and standards in the CTL-PM-002 policy framework that apply to them are followed and records the result; each deviation is either recorded with its cause, an owner and a due date and tracked until the fix is verified as effective, or accepted as an exception by its Risk owner with an expiry of at most {exception_max_duration}; and the results are reported to {compliance_report_recipients} at least every {compliance_check_interval}. |
| Parameters (illustrative) | compliance_check_interval = 6 months; exception_max_duration = 12 months; compliance_report_recipients = ISMS management review and the head of internal audit |
| Control behaviour | DETECTIVE |
| Domain group | Governance and assurance |
| Owner role | Chief information security officer |
| ISO 27001 Annex A | A.5.4; A.5.36 |
| NIST SP 800-53 Rev. 5 | CA-7; CA-2; CA-5 |
| NIS2 Art. 21(2) point (other articles named) | (f); Art. 20(1) (management bodies oversee implementation) applies as well |
| Environments (illustrative) | Organization-wide; managers drawn from the HR system's reporting lines. Technical compliance of in-scope resources with their configuration baseline is tested by the drift detection of CTL-CM-001 and counts as the check for that baseline. |

Why each Annex A item maps here:

- **A.5.4 Management responsibilities.** Managers requiring their people to follow the policies is shown by the same recorded checks, which each people manager makes for the personnel they lead. The other duties ISO 27002 gives management are tested where their evidence lives: security responsibilities stated in signed terms before access in CTL-PS-001 (and for security role holders in CTL-PM-003), awareness and training with the manager following up anyone overdue in CTL-AT-001, and reporting of security events, including suspected policy breaches, in CTL-IR-001 (A.6.8). A separate A.5.4 control would only repeat these tests.
- **A.5.36 Compliance with policies, rules and standards.** Compliance with policies, rules and standards: the recorded checks and the register of deviations and exceptions are the evidence.

**Rationale.** Split from CTL-CA-001 after Codex review on #225: first-line checks have different owners and evidence from an independent review, and their results feed that review. A.5.4 joins it because a manager's responsibility for policy compliance is shown by doing these checks for their own people. NIST's ISO 27001 crosswalk also lists PL-4 for management responsibilities; it is mapped on CTL-PM-002, where rules are issued and acknowledged, not here. In this app, the System's owner's answers to Self-Assessment Questions and the Control Owners' Organization Control Implementations are the recorded checks for Systems and Enterprise Controls; a "No" answer opens a Risk, whose Remediation Milestones are the CA-5 plan of action, and an exception is a Waived Control Assessment with its justification and an accepted Risk. Check-ups belong to an Internal Audit under CTL-CA-001. People managers' checks of their own personnel are kept outside the app.

## Proposed extensions of Document F controls

### CTL-SR-001

**Provider and supplier security assurance** (Document F; today maps A.5.19; A.5.20; A.5.21; A.5.22)

| Field | Value |
| --- | --- |
| Statement today | Every in-scope provider has a current assurance record (security report, certificate or attestation) mapped to the responsibilities it supports, reviewed at least every {provider_review_period}. |
| Proposed statement | Every in-scope provider has a current assurance record (security report, certificate or attestation) mapped to the responsibilities it supports, reviewed at least every {provider_review_period}; and every in-scope supplier has a current agreement whose security terms cover {supplier_agreement_terms}, checked when the agreement is signed or renewed, with any term missing from an existing agreement added within {agreement_gap_period} of being found missing, or by its next renewal if that is earlier. |
| Added parameters (illustrative) | supplier_agreement_terms = the information to be protected and its classification; the security requirements and controls the supplier must meet; notification of security incidents, with a time limit; the right to audit the supplier or to receive independent assurance; conditions for subcontracting, with the same security terms passed on to subcontractors; return or deletion of the organization's information at the end of the agreement; and confidentiality; agreement_gap_period = 12 months |
| Added Annex A | none: A.5.20 is already mapped, and the extension adds the test it lacked |
| NIST SP 800-53 Rev. 5 | adds SA-4 (security requirements in the agreement); SR-5 (contract terms against supply chain risk); SA-9 (a) and SR-3 are already mapped |
| NIS2 Art. 21(2) point (other articles named) | unchanged ((d)) |
| Environments (illustrative) | SaaS, Azure platform and AWS: the provider's customer agreement and its data processing agreement, with the terms read from the contract and the provider's security addendum; Azure workload: the same for each additional PaaS or marketplace service. On-premises and Legacy: vendor, support and managed-service contracts in the contract register. |

Why A.5.20 maps here:

- **A.5.20 Addressing information security within supplier agreements.** Document F already maps A.5.20 here, but its statement tests only the assurance record. The agreement is the other half of the same relationship: it belongs to the same supplier, has the same owner (procurement and vendor risk) and sits in the same contract register, so one sample of in-scope suppliers tests both the assurance record and the agreement. "In-scope supplier" is the population Document F calls "in-scope provider": the providers and suppliers recorded in the assurance register and the contract register, including cloud platforms and SaaS vendors. A.5.20's word is "supplier", Document F's is "provider", and both are meant for the same population.

**Rationale.** Without the clause, A.5.20 is mapped here but nothing tests it, and two other proposals pointed to a test that was not there. It is a clause of this control, not a new control, because the evidence is the same register and the same owner. The agreement terms follow what ISO/IEC 27002:2022 control 5.20 asks an agreement to cover, shortened to what a sample can check: the information to be protected and its classification, the security requirements and controls, incident notification with a time limit, the right to audit or to receive assurance, subcontracting, return and deletion at the end, and confidentiality. "Checked when the agreement is signed or renewed" is tested on a sample: each sampled agreement has a record, dated on or before its signature or renewal, that its security terms cover {supplier_agreement_terms}; an agreement that was signed before the control applied is tested for the same terms, and a missing term is fixed within {agreement_gap_period} or at the next renewal. A supplier with no agreement at all, or an expired one, fails. The boundaries to the controls around it:

- **CTL-SC-005** tests the transfer terms of the agreement linked from each transfer register entry ({transfer_terms}), per flow. This control tests that the supplier has an agreement with security terms at all. Where one agreement serves both, it is read once for each.
- **CTL-SR-003** tests the development-specific terms of an outsourced development contract (secure development, the right to audit the development process, code ownership, escrow). General supplier-agreement terms stay here.
- **CTL-SR-002** tests the customer side of cloud use: the acquisition review, the responsibility split, the data location and change-notification terms of the cloud agreement, and the exit. This control tests the same cloud agreement for the general terms every supplier agreement should have. The cloud agreement is one document, read once for each.
- **CTL-PS-002** tests non-disclosure agreements with individuals and with external parties. The confidentiality term here only confirms that the supplier's agreement has one; a person's own agreement is tested there.
- **CTL-PM-004** keeps the register of contractual requirements the organization has to meet. This control tests the terms the organization asks of its suppliers, not the obligations placed on the organization.

A DPA or other legal terms for personal data are not listed in {supplier_agreement_terms}: they come from the obligations in the CTL-PM-004 register and are tested there. NIST SA-9 (a) was already mapped, since it requires external providers to meet the organization's security requirements in the agreement; SA-4 and SR-5 are added because they ask for the same terms in the acquisition contract. NIS2 Art. 21(2)(d) names security in the relationships with direct suppliers and is unchanged.

## Out of scope

- Any change to the app, the database, the seed, `CONTEXT.md` or the design prototype. If the product owner accepts these proposals, adding them to `public/design/enterprise-library/enterprise-data.js` (so the crosswalk shows no uncovered items) is a separate issue.
- Per-environment cells (party, origin, Stage, tests) for the new controls. They follow once the control-level proposal is accepted.

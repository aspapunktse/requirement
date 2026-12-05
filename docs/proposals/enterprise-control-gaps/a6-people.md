# Enterprise Control proposals: A.6 People controls

Follow-up to #219. The Enterprise Control Library proposal (`/design/enterprise-library/proposal-a.html`, from [Document F, Hybrid Control Matrix](https://www.aspa.se/grc/f-hybrid-control-matrix.html)) leaves 62 ISO/IEC 27001:2022 Annex A items without an Enterprise Control. This document proposes how to cover the **7 uncovered A.6 items**: with a new Enterprise Control, or by extending one of Document F's 26. One Enterprise Control may absorb several Annex A items, and every mapping decision has a rationale.

This is a proposal for review by the product owner, not a change to the app, the database or the design prototype. Like Document F, every parameter, owner role, environment note and mapping marked "to verify" is illustrative. The conventions and the product-owner decisions that apply to all four themes are in [README.md](README.md).

## Summary

- 7 uncovered items in A.6.
- 5 new Enterprise Controls proposed here: CTL-PS-001, CTL-PS-002, CTL-PS-003, CTL-AT-001, CTL-AC-006.
- 1 Document F control extended here: CTL-IR-001.

## Mapping decisions

| Annex A item | Mapped to | Decision | Why |
| --- | --- | --- | --- |
| A.6.1 Screening | [CTL-PS-001](#ctl-ps-001) | New Enterprise Control | Screening before the start date and before any account is enabled, again at a set interval for sensitive roles and before a move into a role needing a higher level, tested against the dates in the HR or contractor record. |
| A.6.2 Terms and conditions of employment | [CTL-PS-001](#ctl-ps-001) | New Enterprise Control | Terms stating the person's and the organization's security responsibilities are signed at the same step and checked against the same HR or contractor record. |
| A.6.3 IS awareness, education and training | [CTL-AT-001](#ctl-at-001) | New Enterprise Control | Awareness for everyone, including the management body, and training for each role are shown by completion records on one learning platform, checked against the joining or role-change date and the refresher interval; the periodic content review keeps them in line with current policies and lessons from incidents. |
| A.6.4 Disciplinary process | [CTL-PS-003](#ctl-ps-003) | New Enterprise Control | Disciplinary process: tested by sampling confirmed policy violations by personnel (found through incidents under CTL-IR-001, compliance checks under CTL-CA-003 and nonconformities under CTL-CA-001) for a recorded decision. |
| A.6.6 Confidentiality or non-disclosure agreements | [CTL-PS-002](#ctl-ps-002) | New Enterprise Control | The agreement templates are tested for the required terms and their review, and each person and external party is tested for a signed agreement on a version in force, signed before access or re-signed after a review withdrew their version. |
| A.6.7 Remote working | [CTL-AC-006](#ctl-ac-006) | New Enterprise Control | Remote working: remote access is allowed only through approved paths from managed, compliant devices, tested from access logs; the remote working rules themselves are tested under CTL-PM-002 and followed under CTL-CA-003. |
| A.6.8 Information security event reporting | [CTL-IR-001](#ctl-ir-001) | Extend Document F control | Event reporting by personnel is the entry point of the incident process this control already tests (A.5.24 to A.5.26). Each report is recorded, acknowledged and assessed as part of that process, so one sample of the period's reports tests A.6.8 and leads into the incident sample. |

## Proposed new Enterprise Controls

### CTL-PS-001

**Personnel screening and terms of employment**

| Field | Value |
| --- | --- |
| Statement | Every employee and contractor is screened to the level {screening_level} required for their role and signs terms of employment or engagement that state their own and the organization's information security responsibilities and the acceptable use rules, both before their start date and before any account of theirs is enabled; people in roles marked sensitive are screened again at least every {rescreening_interval}; and anyone moving into a role that needs a higher screening level is screened to that level before the move. |
| Parameters (illustrative) | screening_level = set per role by its risk designation: identity, right to work and references for all roles; for roles marked sensitive (privileged access, security roles, finance), also criminal record and credit checks where the law allows; rescreening_interval = 5 years |
| Control behaviour | PREVENTIVE |
| Domain group | People |
| Owner role | Head of human resources |
| ISO 27001 Annex A | A.6.1; A.6.2 |
| NIST SP 800-53 Rev. 5 | PS-3; PS-2; PS-6; PS-7 |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | Organization-wide, evidenced by the HR or contractor record of each person (screening result and date, signed terms, start date and role changes; for contractors provided by a supplier, the supplier's screening confirmation is attached to that record), compared with the date each account was enabled in the identity provider. |

Why each Annex A item maps here:

- **A.6.1 Screening.** Screening before the start date and before any account is enabled, again at a set interval for sensitive roles and before a move into a role needing a higher level, tested against the dates in the HR or contractor record.
- **A.6.2 Terms and conditions of employment.** Terms stating the person's and the organization's security responsibilities are signed at the same step and checked against the same HR or contractor record.

**Rationale.** Both items have the same owner and the same evidence, the HR or contractor record of each person, and one sample test decides both. The sample takes current personnel as well as joiners in the period. For each person, screening and signed terms are dated before the start date and before the first account was enabled in the identity provider, and re-screening is within the interval for sensitive roles and dated before any move into a role needing a higher level. CTL-AC-004 tests leavers and movers only, not joiners, so the joiner gate is tested here. For contractors provided by a supplier, the supplier screens under the contract and its confirmation is attached to the contractor record. Where a check cannot be finished before the start date, the person starts only under an exception with restricted access, recorded and accepted under CTL-CA-003; otherwise it is a FAIL here. Later changes to the policies the terms point to are acknowledged under CTL-PM-002. The confidentiality terms they contain are also evidence for CTL-PS-002, which tests their content, review and re-signing. Physical entry is authorized and tested under CTL-PE-001. Confidentiality agreements (A.6.6) and the disciplinary process (A.6.4) were first grouped here too; after review they got their own controls (CTL-PS-002, CTL-PS-003), because both need tests after onboarding that this joiner gate cannot give.

### CTL-PS-002

**Confidentiality and non-disclosure agreements**

| Field | Value |
| --- | --- |
| Statement | The confidentiality and non-disclosure agreement templates for personnel and external parties set out {nda_required_terms} and are reviewed at least every {nda_review_period} and when the classification scheme under CTL-RA-001 changes or a law or regulation recorded under CTL-PM-004 that sets confidentiality requirements is adopted or changed, with each review recording which template versions stay in force; and every person and external party in {nda_scope} holds an agreement on a version in force, signed before they were granted access, or, where a review withdrew the version they signed, re-signed within {nda_resign_period} of that review. |
| Parameters (illustrative) | nda_required_terms = the information to be protected; permitted use; duration, including the obligations that continue after the agreement or employment ends; return or destruction of information at the end; ownership of information and intellectual property; notification of unauthorised disclosure; the right to audit compliance; the actions on breach; nda_review_period = 24 months; nda_scope = all employees and contractors, and every consultant, supplier and other external party with access to in-scope information above Public on the Sensitivity Level scale; an external party that is an organization signs for itself and binds the personnel it gives access; nda_resign_period = 90 days for personnel; the next contract renewal, and at most 12 months, for external parties |
| Control behaviour | PREVENTIVE |
| Domain group | People |
| Owner role | Head of legal and compliance |
| ISO 27001 Annex A | A.6.6 |
| NIST SP 800-53 Rev. 5 | PS-6; PS-6(3) |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | Organization-wide, evidenced by the HR system and the contract register. |

Why each Annex A item maps here:

- **A.6.6 Confidentiality or non-disclosure agreements.** The agreement templates are tested for the required terms and their review, and each person and external party is tested for a signed agreement on a version in force, signed before access or re-signed after a review withdrew their version.

**Rationale.** Codex review on #225 pointed out that a clause signed at onboarding does not test that agreements are reviewed when protection needs change, nor that external parties sign them. A separate control gives both their own test and owner (legal, who keeps the templates and the contract register). For employees and contractors, the confidentiality terms in the terms of employment or engagement signed under CTL-PS-001 count as the agreement when they set out {nda_required_terms} and are on a version in force. CTL-PS-001 tests that the terms are signed before the start date; this control tests their confidentiality content, their review and re-signing. For other external parties, the confidentiality terms of a contract in the contract register count the same way. A review can keep an older version in force after a minor edit, so re-signing is needed only when a version is withdrawn. The term on obligations after the end supports the leaver step of A.6.5, which stays mapped to Document F's CTL-AC-004.

### CTL-PS-003

**Disciplinary process**

| Field | Value |
| --- | --- |
| Statement | A formal, graduated disciplinary process for violations of the policies in the CTL-PM-002 policy framework is itself a policy in that framework and acts only on a confirmed violation, with a response that weighs the violation's nature, gravity and consequences, intent, whether it is repeated and whether the person was trained, within the legal and contractual requirements that apply; {sanction_notification_recipients} are told within {sanction_notification_period} when the process is started against a person; and every violation by an employee or contractor that is confirmed in an incident case under CTL-IR-001, a deviation under CTL-CA-003, a nonconformity under CTL-CA-001 or an HR case has a recorded disciplinary decision within {disciplinary_decision_sla} of being confirmed. |
| Parameters (illustrative) | sanction_notification_recipients = the CISO and the head of identity and access management; sanction_notification_period = 1 working day; disciplinary_decision_sla = 30 days |
| Control behaviour | CORRECTIVE |
| Domain group | People |
| Owner role | Head of human resources |
| ISO 27001 Annex A | A.6.4 |
| NIST SP 800-53 Rev. 5 | PS-8 |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | Organization-wide (HR case records, checked against the incident cases of CTL-IR-001, the deviations of CTL-CA-003 and the nonconformities of CTL-CA-001). |

Why each Annex A item maps here:

- **A.6.4 Disciplinary process.** Disciplinary process: tested by sampling confirmed policy violations by personnel (found through incidents under CTL-IR-001, compliance checks under CTL-CA-003 and nonconformities under CTL-CA-001) for a recorded decision.

**Rationale.** Mapping it to CTL-PS-001 only tested that the process is mentioned in signed terms, not that it exists and is applied (Codex review on #225). Sampling confirmed violations tests that it is applied, which is what an auditor asks for. Approval, publication, acknowledgement by each person and review of the disciplinary process are tested under CTL-PM-002; this control tests its content and that it is applied. A recorded decision may be no action, with the reason. For a contractor, the decision is the contractual remedy, such as removal from the engagement, agreed with their employer through the contract owner and recorded in the same HR case record. Notifying the recipients when a process starts (NIST PS-8(b)) lets access be suspended or reduced while the case runs; ISO 27002 notes that deliberate violations can need immediate action. Evidence for incidents that may lead to disciplinary action is preserved under CTL-IR-003.

### CTL-AT-001

**Security awareness and training**

| Field | Value |
| --- | --- |
| Statement | All personnel, including members of the management body, and relevant external parties (contractors, temporary staff) complete security awareness training within {onboarding_training_deadline} of joining, and the training for their role within {onboarding_training_deadline} of joining or taking up the role, and repeat both at least every {training_interval} (role training, for example: the management body on identifying cybersecurity risks and assessing risk-management practices, reception and facilities staff on visitors and physical information, administrators on their privileged duties, holders of security roles under CTL-PM-003 on those roles); the content is reviewed at least every {training_interval} against the current policies and the training actions raised under CTL-IR-003; and anyone who misses a deadline is followed up with the person and their manager when it passes, and no one is overdue by more than {max_overdue_period}. |
| Parameters (illustrative) | onboarding_training_deadline = 30 days; training_interval = 12 months; max_overdue_period = 30 days |
| Control behaviour | PREVENTIVE |
| Domain group | People |
| Owner role | Chief information security officer |
| ISO 27001 Annex A | A.6.3 |
| NIST SP 800-53 Rev. 5 | AT-2; AT-3; AT-4 |
| NIS2 Art. 21(2) point (other articles named) | (g); Art. 20(2) (management body training) applies as well |
| Environments (illustrative) | Organization-wide (learning platform). |

Why each Annex A item maps here:

- **A.6.3 IS awareness, education and training.** Awareness for everyone, including the management body, and training for each role are shown by completion records on one learning platform, checked against the joining or role-change date and the refresher interval; the periodic content review keeps them in line with current policies and lessons from incidents.

**Rationale.** A single-item control because no other uncovered item shares its evidence. It covers the training half of NIS2 Art. 21(2)(g); Document F maps (g) only to CTL-SI-001 (endpoint protection, to verify), which is cyber hygiene, not training. NIS2 Art. 20(2) requires training for the management body, and NIST AT-2 names senior executives among the users, so the statement names them. Developers' secure coding training is tested under CTL-SA-002 with A.8.28; their awareness training is tested here. Training actions from post-incident reviews are raised and tracked under CTL-IR-003 and taken into the content review here; policy changes are published and acknowledged under CTL-PM-002. The awareness content includes how to report security events (relied on by CTL-IR-001) and the clear desk rules for work away from the office (relied on by CTL-AC-007). Role training for administrators is due within the same deadline, not before privileged access is granted as NIST AT-3 puts it; a gate at access would need the access records of CTL-AC-004, so it is suggested to Document F's authors as a clause for CTL-AC-001 instead (product owner, 2026-12-05). Competence of role holders stays out (ISMS clause 7.2).

### CTL-AC-006

**Remote working and remote access**

| Field | Value |
| --- | --- |
| Statement | Interactive remote access to in-scope systems, as permitted by the remote working rules {remote_working_rules}, is allowed only through {remote_access_methods} and only from managed devices that meet {device_compliance_policy}; access by any other path or device is blocked. |
| Parameters (illustrative) | remote_working_rules = the topic-specific policy on remote working (who may work remotely and from where, screen privacy, home network, printing and paper) (lifecycle and acknowledgement tested under CTL-PM-002); remote_access_methods = Entra ID sign-in with Conditional Access for SaaS and Azure, the corporate VPN with device posture check for on-premises and the jump server of CTL-AC-001 for Legacy; no other inbound remote access path; device_compliance_policy = organization devices, including those issued to external parties, enrolled in Intune and compliant (encryption, supported OS version, EDR active); personal devices only when enrolled in Intune and compliant, never through the VPN or the jump server, and never with app protection alone; enforced by Conditional Access and the VPN posture check; exceptions: the break-glass accounts of CTL-CP-003, monitored as for CTL-AC-001 and CTL-IA-001, each use reviewed under CTL-CP-003 |
| Control behaviour | PREVENTIVE |
| Domain group | Identity and access |
| Owner role | Head of end-user computing (role to define) |
| ISO 27001 Annex A | A.6.7 |
| NIST SP 800-53 Rev. 5 | AC-17; AC-19; AC-20; PE-17 |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | SaaS and the Azure columns (Conditional Access requiring a compliant device), on-premises (VPN with device posture check), AWS (access through IAM Identity Center federated to Entra, so the same Conditional Access applies; people have no IAM users with long-term access keys), Legacy (COMPENSATING: VPN plus the jump server of CTL-AC-001). Evidence: Conditional Access and VPN configuration, and sign-in, VPN and jump server logs showing no successful interactive remote access from an unmanaged or non-compliant device other than the listed exceptions. |

Why each Annex A item maps here:

- **A.6.7 Remote working.** Remote working: remote access is allowed only through approved paths from managed, compliant devices, tested from access logs; the remote working rules themselves are tested under CTL-PM-002 and followed under CTL-CA-003.

**Rationale.** Remote working is mostly enforced through the conditions on remote access: the path and the device. CTL-SI-001 (endpoint protection) was considered, but it tests the agent, not access conditions. Security of assets off-premises (A.7.9) was first grouped here; after review it got its own control (CTL-PE-004), because it also covers paper, media and other equipment, not only managed devices. Personal devices are allowed only when enrolled in device management and compliant; app protection alone is not enough, because the device itself stays unmanaged (product owner, 2026-12-05). That enrolment is what lets CTL-PS-004 remove organizational information by selective wipe when someone leaves, and enrolled personal devices are recorded against the holder in the asset register (CTL-CM-002, CTL-PS-004). No route is offered for unmanaged devices: external parties who need remote access are issued an organization-managed device (product owner, 2026-12-05). This control tests that a non-compliant device or an unapproved path is refused. The fleet state is tested elsewhere: encryption and remote wipe of devices used off-premises under CTL-PE-004, and the endpoint agent under CTL-SI-001 (to which Document F maps A.8.1). The rest of the remote working rules are tested where they have evidence: approval and acknowledgement under CTL-PM-002, clear desk and clear screen at home under CTL-AC-007, and managers' checks that the rules are followed under CTL-CA-003. MFA on every sign-in is CTL-IA-001; encryption of the VPN tunnel and the security of the VPN service are CTL-SC-006, and TLS to SaaS and Azure endpoints is CTL-SC-001; removing remote access when someone leaves is CTL-AC-004.

## Proposed extensions of Document F controls

### CTL-IR-001

**Incident response handling** (Document F; today maps A.5.24; A.5.25; A.5.26)

| Field | Value |
| --- | --- |
| Statement today | Security incidents are classified, handled and closed under the approved incident process, and the process is exercised at least every {ir_exercise_interval}. |
| Proposed statement | {reporting_channel} is published to all personnel and relevant external parties for reporting observed or suspected security events, including suspected violations of information security policies and security weaknesses; every report is recorded, acknowledged to the reporter within {report_ack_sla} and assessed with a recorded decision whether it is a security incident; security incidents are classified, handled and closed under the approved incident process; and the process is exercised at least every {ir_exercise_interval}. |
| Added parameters (illustrative) | reporting_channel = the service desk security category, the phishing report button and the 24/7 security on-call number for urgent reports; report_ack_sla = 1 working day, and 1 hour for reports through the on-call number |
| Added Annex A | A.6.8 |
| NIST SP 800-53 Rev. 5 | adds IR-6 (a, reporting by personnel) |
| NIS2 Art. 21(2) point (other articles named) | unchanged ((b)) |

Why each Annex A item maps here:

- **A.6.8 Information security event reporting.** Event reporting by personnel is the entry point of the incident process this control already tests (A.5.24 to A.5.26). Each report is recorded, acknowledged and assessed as part of that process, so one sample of the period's reports tests A.6.8 and leads into the incident sample.

**Rationale.** A separate reporting control would test the first step of a process whose remaining steps are tested here, with the same owner and records. CTL-AU-002 (monitoring) was considered, but it handles machine-generated alerts, not reports from people. CTL-AT-001 was considered for the awareness part: it tests that people are trained, not that reports are received and assessed. What to report is part of the awareness content of CTL-AT-001. The duty to report, including how soon, belongs in the CTL-PM-002 policy framework and in the security responsibilities of the signed terms (CTL-PS-001). A report through the phishing report button may be recorded, acknowledged and assessed automatically by the email security tool; that record counts. Reporting significant incidents to the competent authority stays with CTL-IR-002 (Document F maps IR-6 there; its part (b) is that duty). The urgent path in {reporting_channel} lets a report reach incident handling well within that control's 24-hour early warning. A confidential channel for reporting policy violations was not added: it has its own owner and restricted records, and its reports must not land in the shared case tool.

## Out of scope

- Any change to the app, the database, the seed, `CONTEXT.md` or the design prototype. If the product owner accepts these proposals, adding them to `public/design/enterprise-library/enterprise-data.js` (so the crosswalk shows no uncovered items) is a separate issue.
- Per-environment cells (party, origin, Stage, tests) for the new controls. They follow once the control-level proposal is accepted.

# Review round on the A.6 Enterprise Controls (2026-12)

Date: 2026-12-05. Issue: #222 (6 controls for ISO 27001 Annex A, theme A.6: 5 new Enterprise Controls and the extension of Document F's CTL-IR-001). Method: each of the 6 controls got one reviewer sub-agent and one adversarial critic sub-agent. The critic tested the reviewer's findings and looked for new ones. A supervisor then settled conflicts and cross-control effects. The final text is in [a6-people.md](../a6-people.md); this file records what was found, what was changed and why.

## Supervisor decisions

1. **Default rule.** The critic's recommended final control (or extension) is the text applied, because it already weighs the reviewer. Where the critic disagreed with or changed a reviewer finding, the critic's position wins unless a decision below says otherwise.
2. **Scope of edits.** Only a6 and the #222 issue body changed. a5, a7, a8 and the README are not edited in this round (same rule as the A.5 round's decision 5); changes the critics suggest there are listed as follow-ups. The README needs no change: control names, counts, the mapping table and the open questions stay valid.
3. **Cross-control notes inside a6 are applied**: a CTL-PS-001 Rationale sentence that its confidentiality terms are also evidence for CTL-PS-002 (from the CTL-PS-002 critique), and the CTL-IR-001 Rationale note "What to report is part of the awareness content of CTL-AT-001." (from the CTL-AT-001 critique). The optional CTL-SA-002 and CTL-PE-004 notes are follow-ups (decision 2).
4. **A.5 round follow-ups for A.6 are settled here**: the CTL-PS-003 source wording is applied, narrowed to policy violations by personnel; the CTL-AC-006 enrolment note is applied; the lifecycle suffix is applied in the form "(lifecycle and acknowledgement tested under CTL-PM-002)", and the same form is the follow-up for CTL-PE-004; every A.6 control's NIST field lists the primary mapping first and matches its ID family (CTL-PS-001 PS-3, CTL-PS-002 PS-6, CTL-PS-003 PS-8, CTL-AT-001 AT-2, CTL-AC-006 AC-17; CTL-IR-001 keeps Document F's IR-4 first), so no ID changes.
5. **One supervisor wording change**: in CTL-AC-006 the critic's "as the remote working rules {remote_working_rules} set it out" becomes "as permitted by the remote working rules {remote_working_rules}", which reads more plainly and means the same.
6. **Policy choices left in, asked of the product owner** (listed below, not decided silently): the virtual desktop route in CTL-AC-006, role training timing for administrators in CTL-AT-001, a confidential reporting channel, and feedback on Document F's CTL-AC-004.
7. **Product-owner questions go to this file**, not into control text.
8. **Style.** Plain English, same table shape as before, valid UTF-8. The issue body shows no parameters, only statement, the summary line, Rationale and the mapping-table "Why".

## CTL-PS-001 Personnel screening and terms of employment

**Verdict.** The grouping of A.6.1 and A.6.2 holds, but ongoing screening was missing and the "before any access" gate relied on a joiner check that Document F's CTL-AC-004 does not have.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Ongoing screening (periodic, and on a move to a more sensitive role) is not tested. | Agree with change | Applied with change | Re-screening is in its own clauses so the opening time condition does not govern it (C1); the sample now takes current personnel as well as joiners. |
| R2 | major | "Before any access is granted" relies on a CTL-AC-004 joiner check that does not exist. | Agree with change | Applied with change | The gate is the date the account is enabled in the identity provider, not a provisioning date in the HR record (which Document F does not support); physical access left to CTL-PE-001, as it would add a second owner. The Document F feedback is open question 4. |
| R3 | minor | The organization's responsibilities are missing from the terms. | Agree | Applied |  |
| R4 | minor | NIST incomplete: add PS-2 and PS-6; PS-7 holds. | Agree | Applied |  |
| R5 | minor | How contractors screened by their supplier are evidenced is not said. | Agree with change | Applied with change | Evidence is the "HR or contractor record", as CTL-PS-004 names it, since supplier contractors often have no HR record. |
| R6 | nit | Legal limits on checks; where later policy changes are acknowledged. | Agree | Applied |  |
| C1 | major | The reviewer's re-screening clause was governed by "Before employment or engagement starts". | n/a (critic finding) | Applied | See R1. |
| C2 | minor | Checks that cannot finish before the start date have no stated route. | n/a (critic finding) | Applied | Rationale: start only under an exception recorded and accepted under CTL-CA-003. |
| C3 | minor | The "Why" lines named only the HR record. | n/a (critic finding) | Applied |  |
| C4 | nit | Issue body and a6 must carry the same new text. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Before employment or engagement starts, and so before any access is granted, every employee and contractor has been screened to the level {screening_level} required for their role and has signed terms of employment or engagement that state their information security responsibilities and the acceptable use rules."
- Statement, new: "Every employee and contractor is screened to the level {screening_level} required for their role and signs terms of employment or engagement that state their own and the organization's information security responsibilities and the acceptable use rules, both before their start date and before any account of theirs is enabled; people in roles marked sensitive are screened again at least every {rescreening_interval}; and anyone moving into a role that needs a higher screening level is screened to that level before the move."
- Parameters: "screening_level = identity, right to work and references for all; criminal record and credit check for roles marked sensitive" -> "screening_level = set per role by its risk designation: identity, right to work and references for all roles; for roles marked sensitive (privileged access, security roles, finance), also criminal record and credit checks where the law allows; rescreening_interval = 5 years"
- NIST: "PS-3; PS-7 (to verify)" -> "PS-3; PS-2; PS-6; PS-7"
- Environments: "Organization-wide, evidenced by the HR system and the joiner step that also triggers CTL-AC-004." -> "Organization-wide, evidenced by the HR or contractor record of each person (screening result and date, signed terms, start date and role changes; for contractors provided by a supplier, the supplier's screening confirmation is attached to that record), compared with the date each account was enabled in the identity provider."
- "Why" for A.6.1 (table row and bullet) changed: "Screening, completed before employment or engagement starts and tested against the start date in the HR record." -> "Screening before the start date and before any account is enabled, again at a set interval for sensitive roles and before a move into a role needing a higher level, tested against the dates in the HR or contractor record."
- "Why" for A.6.2 (table row and bullet) changed: "Terms and conditions are signed at the same step and checked against the same HR record." -> "Terms stating the person's and the organization's security responsibilities are signed at the same step and checked against the same HR or contractor record."
- Rationale rewritten (see a6-people.md).
- Note: the Rationale no longer claims a CTL-AC-004 "second check"; it says CTL-AC-004 tests leavers and movers only.
- Note: Rationale sentence added under decision 3: "The confidentiality terms they contain are also evidence for CTL-PS-002, which tests their content, review and re-signing." (The critique's "The confidentiality terms in these terms" was reworded to avoid repeating "terms".)

**Mapping verification.** Resolved. PS-3 (a and b) is primary and listed first; PS-2 and PS-6 added as secondary (PS-6 stays primary on CTL-PS-002); PS-7 holds ("to verify" removed). PL-4 stays on CTL-PM-002. NIS2 (i) holds. The reviewer's claim that Document F creates accounts from the HR record was overstated (Azure cell only, status PLANNED).

## CTL-PS-002 Confidentiality and non-disclosure agreements

**Verdict.** Sound shape and the split from CTL-PS-001 is right, but there was no rule for agreements signed under older terms, no required content, a scope outside the Sensitivity Level scale and a vague review trigger.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | No rule for agreements signed under an older version of the terms. | Agree with change | Applied with change | The reviewer's two clauses conflicted (C1); each review now records which versions stay in force, and re-signing is needed only when the version a person signed is withdrawn. |
| R2 | minor | The required content of an agreement is not stated. | Agree | Applied | New parameter nda_required_terms. |
| R3 | minor | "Confidential information" is not on the Sensitivity Level scale. | Agree with change | Applied with change | Scope in nda_scope ("above Public"); the CTL-PS-001 boundary moved to the Rationale (C3); organizations sign for their personnel (C4). |
| R4 | minor | "When protection needs change" is vague. | Agree with change | Applied with change | Trigger limited to the classification scheme and confidentiality laws or regulations recorded under CTL-PM-004, not every contract (C2). |
| R5 | minor | Overlap with CTL-PS-001 for employees is not explained. | Agree with change | Applied with change | Covers contractors' engagement terms too; other external parties through the contract register. |
| R6 | nit | The "Why" line repeats the item name. | Agree | Applied |  |
| C1 | major | The reviewer's statement fails everyone during the re-signing period. | n/a (critic finding) | Applied | See R1. |
| C2 | minor | The CTL-PM-004 trigger fires on every supplier contract. | n/a (critic finding) | Applied | See R4. |
| C3 | minor | The cross-control boundary sat in an illustrative parameter. | n/a (critic finding) | Applied |  |
| C4 | minor | Agreements with organizations are not explained. | n/a (critic finding) | Applied | Clause in nda_scope; no PS-7 mapping needed here. |
| C5 | nit | The reviewer cited NIST's crosswalk with the 2022 item number (the 2013 item is A.13.2.4). | n/a (critic finding) | Not applied (no change needed) | The control does not cite the crosswalk. |
| C6 | nit | CTL-SC-005 hands "whether a supplier agreement exists" to CTL-SR-001, which does not test it. | n/a (critic finding) | Follow-up | Outside a6 (decision 2). |

**Changes made**

- Statement, old: "The confidentiality requirements for personnel and external parties are documented and reviewed at least every {nda_review_period} and when protection needs change, and every person and external party with access to confidential information has a signed agreement that matches the current requirements before access is granted."
- Statement, new: "The confidentiality and non-disclosure agreement templates for personnel and external parties set out {nda_required_terms} and are reviewed at least every {nda_review_period} and when the classification scheme under CTL-RA-001 changes or a law or regulation recorded under CTL-PM-004 that sets confidentiality requirements is adopted or changed, with each review recording which template versions stay in force; and every person and external party in {nda_scope} holds an agreement on a version in force, signed before they were granted access, or, where a review withdrew the version they signed, re-signed within {nda_resign_period} of that review."
- Parameters: "nda_review_period = 24 months" -> "nda_required_terms = the information to be protected; permitted use; duration, including the obligations that continue after the agreement or employment ends; return or destruction of information at the end; ownership of information and intellectual property; notification of unauthorised disclosure; the right to audit compliance; the actions on breach; nda_review_period = 24 months; nda_scope = all employees and contractors, and every consultant, supplier and other external party with access to in-scope information above Public on the Sensitivity Level scale; an external party that is an organization signs for itself and binds the personnel it gives access; nda_resign_period = 90 days for personnel; the next contract renewal, and at most 12 months, for external parties"
- NIST: "PS-6" -> "PS-6; PS-6(3)"
- NIS2: "(i) (to verify)" -> "(i)"
- "Why" for A.6.6 (table row and bullet) changed: "Confidentiality or non-disclosure agreements: the periodic review of the requirements and a signed, current agreement per person or party are both tested." -> "The agreement templates are tested for the required terms and their review, and each person and external party is tested for a signed agreement on a version in force, signed before access or re-signed after a review withdrew their version."
- Rationale rewritten (see a6-people.md).
- Note: Parameters: added nda_required_terms, nda_scope and nda_resign_period.

**Mapping verification.** Resolved. PS-6 (a, b, c.1, c.2) is primary; PS-6(3) added for the obligations after the end, listed second. NIS2 (i) holds ("to verify" removed); (d) not added, as supply chain security is Document F's CTL-SR-001.

## CTL-PS-003 Disciplinary process

**Verdict.** The control and its sampling test are sound. The population, the required content and PS-8(b) were missing, and two parameters proposed by the reviewer would have set the scope of A.6.4, so they became fixed text.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | minor | Apply the A.5 follow-up and narrow the sources to violations by personnel. | Agree | Applied | Decision 4. |
| R2 | minor | The statement has no defined population. | Agree with change | Applied with change | Population written as fixed text, not a parameter (C1); "an HR case" added (C3); the contractor rule moved to the Rationale. |
| R3 | minor | "Approved and communicated" duplicates CTL-PM-002 with weaker evidence. | Agree | Applied |  |
| R4 | minor | What the process must contain is not stated. | Agree with change | Applied with change | Fixed text, not a parameter (C1); "the person's right to be heard" dropped as jurisdiction-specific and covered by "legal and contractual requirements". |
| R5 | minor | PS-8(b) (notification when a process starts) is mapped but not tested. | Agree with change | Applied with change | No CTL-AC-004 note; Rationale gives the reason as suspending access during the case. |
| R6 | nit | Say that "no action" is a valid recorded decision. | Agree with change | Applied with change | In the Rationale, not in the SLA parameter. |
| R7 | nit | Drop "(to verify)" on NIS2 (i). | Agree | Applied |  |
| C1 | minor | The reviewer's parameters set the scope of the Annex A item. | n/a (critic finding) | Applied | Same rule as the A.5 round (CTL-IR-003 C1). |
| C2 | minor | The policy set is named differently from CTL-CA-003. | n/a (critic finding) | Applied | Now "the policies in the CTL-PM-002 policy framework". |
| C3 | minor | Violations reported straight to HR fall outside the population; the SLA start point was in the parameter. | n/a (critic finding) | Applied | "Or an HR case"; "within {disciplinary_decision_sla} of being confirmed". |
| C4 | nit | The Environments note no longer describes the evidence. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "A formal disciplinary process for information security policy violations is approved and communicated to all personnel, and every confirmed violation has a recorded disciplinary decision within {disciplinary_decision_sla}."
- Statement, new: "A formal, graduated disciplinary process for violations of the policies in the CTL-PM-002 policy framework is itself a policy in that framework and acts only on a confirmed violation, with a response that weighs the violation's nature, gravity and consequences, intent, whether it is repeated and whether the person was trained, within the legal and contractual requirements that apply; {sanction_notification_recipients} are told within {sanction_notification_period} when the process is started against a person; and every violation by an employee or contractor that is confirmed in an incident case under CTL-IR-001, a deviation under CTL-CA-003, a nonconformity under CTL-CA-001 or an HR case has a recorded disciplinary decision within {disciplinary_decision_sla} of being confirmed."
- Parameters: "disciplinary_decision_sla = 30 days after the violation is confirmed" -> "sanction_notification_recipients = the CISO and the head of identity and access management; sanction_notification_period = 1 working day; disciplinary_decision_sla = 30 days"
- NIS2: "(i) (to verify)" -> "(i)"
- Environments: "Organization-wide (HR case records)." -> "Organization-wide (HR case records, checked against the incident cases of CTL-IR-001, the deviations of CTL-CA-003 and the nonconformities of CTL-CA-001)."
- "Why" for A.6.4 (table row and bullet) changed: "Disciplinary process: tested by sampling confirmed violations (from incidents under CTL-IR-001 and nonconformities under CTL-CA-001) for a recorded decision." -> "Disciplinary process: tested by sampling confirmed policy violations by personnel (found through incidents under CTL-IR-001, compliance checks under CTL-CA-003 and nonconformities under CTL-CA-001) for a recorded decision."
- Rationale rewritten (see a6-people.md).
- Note: the first two Rationale sentences are unchanged; the rest is new.

**Mapping verification.** Resolved. PS-8 holds: part (a) is the first clause, part (b) the notification clause; Rev. 5 PS-8 has no enhancements. NIS2 (i) holds ("to verify" removed). PL-4 and PS-6 stay on CTL-PM-002 and CTL-PS-002.

## CTL-AT-001 Security awareness and training

**Verdict.** Right ID, owner and NIS2 point, but role changes had no deadline, the PASS/FAIL clause could never pass, developer training was tested twice and the content was not kept current.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | No timing for people who change role. | Agree with change | Applied with change | "Within {onboarding_training_deadline} of joining or taking up the role", without repeating both parameters. |
| R2 | major | The PASS/FAIL clause cannot be met and makes the follow-up meaningless. | Agree with change | Applied with change | Follow-up "when it passes"; hard ceiling renamed max_overdue_period. |
| R3 | major | Developers' training is tested twice, under two owners (CTL-SA-002). | Agree | Applied |  |
| R4 | minor | Training content is not required to stay current. | Agree with change | Applied with change | Review against the current policies and the training actions raised under CTL-IR-003, not "after a significant change". |
| R5 | minor | AT-4 missing. | Agree | Applied |  |
| R6 | minor | Management body and NIS2 Art. 20(2) not named. | Agree with change | Applied with change | The management body also gets role content (C2). |
| R7 | minor | The Rationale says Document F does not map (g); CTL-SI-001 does. | Agree with change | Applied | Reviewer's text. |
| R8 | minor | The "Why" line repeats the item title. | Agree with change | Applied with change | Adds the management body and lessons from incidents. |
| R9 | nit | Event reporting content not linked to CTL-IR-001. | Agree with change | Applied with change | Widened to the clear desk rules CTL-AC-007 relies on. |
| C1 | minor | CTL-AC-007 already uses this control's records, with "each year" hard-coded. | n/a (critic finding) | Applied | Rationale sentence here; the CTL-AC-007 wording is a follow-up for #223. |
| C2 | minor | The management body gets no role content. | n/a (critic finding) | Applied |  |
| C3 | minor | Administrators' role training can lag privileged access; NIST AT-3 asks for it before access. | n/a (critic finding) | Applied | Stated in the Rationale; statement kept. Open question 2. |
| C4 | nit | The reviewer's statement added clauses that cannot be tested. | n/a (critic finding) | Applied | See R2 and R4. |

**Changes made**

- Statement, old: "All personnel and relevant external parties (contractors, temporary staff) complete security awareness training within {onboarding_training_deadline} of joining and at least every {training_interval}, with content for their role (for example reception and facilities staff on visitors and physical information, administrators and developers on their technical duties); every person overdue is a failure that is followed up with the person and their manager."
- Statement, new: "All personnel, including members of the management body, and relevant external parties (contractors, temporary staff) complete security awareness training within {onboarding_training_deadline} of joining, and the training for their role within {onboarding_training_deadline} of joining or taking up the role, and repeat both at least every {training_interval} (role training, for example: the management body on identifying cybersecurity risks and assessing risk-management practices, reception and facilities staff on visitors and physical information, administrators on their privileged duties, holders of security roles under CTL-PM-003 on those roles); the content is reviewed at least every {training_interval} against the current policies and the training actions raised under CTL-IR-003; and anyone who misses a deadline is followed up with the person and their manager when it passes, and no one is overdue by more than {max_overdue_period}."
- Parameters: "onboarding_training_deadline = 30 days; training_interval = 12 months" -> "onboarding_training_deadline = 30 days; training_interval = 12 months; max_overdue_period = 30 days"
- NIST: "AT-2; AT-3" -> "AT-2; AT-3; AT-4"
- NIS2: "(g)" -> "(g); Art. 20(2) (management body training) applies as well"
- "Why" for A.6.3 (table row and bullet) changed: "Awareness, education and training: measurable through completion records." -> "Awareness for everyone, including the management body, and training for each role are shown by completion records on one learning platform, checked against the joining or role-change date and the refresher interval; the periodic content review keeps them in line with current policies and lessons from incidents."
- Rationale rewritten (see a6-people.md).
- Note: Parameters: added max_overdue_period.
- Note: the a5 A.5.4 "Why" ("the manager following up anyone overdue in CTL-AT-001") still holds.

**Mapping verification.** Resolved. AT-2 primary (initial and periodic training, including senior executives; content updates; lessons from incidents); AT-3 holds with the timing limit stated in the Rationale; AT-4 added. NIS2 (g) holds; Art. 20(2) added as "applies as well", following the CTL-CA-003 pattern. The critic corrected the reviewer's paraphrase of Art. 20(2)'s second half (Member States encourage, not require, training for employees).

## CTL-AC-006 Remote working and remote access

**Verdict.** The right home for A.6.7, but the "follows the rules" clause had no evidence, NIS2 (j) was wrong, and personal devices, access paths, external parties and non-human identities were not settled.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | "Remote working follows the remote working rules" cannot be tested. | Agree with change | Applied with change | One gate sentence, the managed-device definition moved to the parameter, "interactive" added (C1); "as permitted by" wording (decision 5). |
| R2 | major | NIS2 (j) does not hold; (i) does. | Agree | Applied |  |
| R3 | minor | "Managed devices" does not say how personal devices qualify (A.5 enrolment follow-up). | Agree with change | Applied with change | Personal devices only through the apps under app protection, never the VPN or jump server; definition in device_compliance_policy. |
| R4 | minor | Approved remote access methods are not named. | Agree with change | Applied with change | "Jump server of CTL-AC-001" (Document F's term); virtual desktop route added (C2). |
| R5 | minor | Add AC-20 and PE-17. | Agree | Applied |  |
| R6 | minor | Add the lifecycle suffix (A.5 follow-up). | Agree with change | Applied with change | One form for both controls: "(lifecycle and acknowledgement tested under CTL-PM-002)"; "use of personal devices" moved out of the rules list. |
| R7 | minor | The "Why" line covers only the device. | Agree with change | Applied with change | Shorter; "access logs" also covers the jump server; adds CTL-CA-003. |
| R8 | nit | Emergency access accounts make "only" fail. | Agree with change | Applied with change | Exception points to the break-glass accounts of CTL-CP-003, not CTL-AC-001; no extra test added. |
| R9 | nit | Boundaries with other controls are not stated. | Agree | Applied | With the corrections in C3 and C4. |
| C1 | minor | "Remote access" also catches non-human identities. | n/a (critic finding) | Applied | "Interactive"; AWS note on IAM users with long-term keys. |
| C2 | minor | External parties without a managed device have no allowed route. | n/a (critic finding) | Applied | Virtual desktop route; open question 1. |
| C3 | minor | Wrong control for encryption in transit on the remote path. | n/a (critic finding) | Applied | VPN encryption is CTL-SC-006; TLS to SaaS and Azure is CTL-SC-001. |
| C4 | nit | CTL-SI-001 credited with testing the rules for user endpoint devices. | n/a (critic finding) | Applied |  |
| C5 | nit | Owner and evidence holders differ. | n/a (critic finding) | Not applied (no change needed) | One owner can pull the evidence; grouping rule holds. |

**Changes made**

- Statement, old: "Remote working follows the remote working rules {remote_working_rules}, and remote access to in-scope systems is allowed only from managed devices that meet the device compliance policy {device_compliance_policy}."
- Statement, new: "Interactive remote access to in-scope systems, as permitted by the remote working rules {remote_working_rules}, is allowed only through {remote_access_methods} and only from managed devices that meet {device_compliance_policy}; access by any other path or device is blocked."
- Parameters: "remote_working_rules = the topic-specific policy on remote working (location, screen privacy, home network, printing); device_compliance_policy = Intune compliance (encryption, OS version, EDR active), enforced by Conditional Access" -> "remote_working_rules = the topic-specific policy on remote working (who may work remotely and from where, screen privacy, home network, printing and paper) (lifecycle and acknowledgement tested under CTL-PM-002); remote_access_methods = Entra ID sign-in with Conditional Access for SaaS and Azure, the corporate VPN with device posture check for on-premises, the jump server of CTL-AC-001 for Legacy, and Azure Virtual Desktop for external parties without a managed device; no other inbound remote access path; device_compliance_policy = organization devices enrolled in Intune and compliant (encryption, supported OS version, EDR active); personal devices only through the Microsoft 365 apps under Intune app protection, never through the VPN or the jump server; a virtual desktop session host counts as the managed device when download, clipboard and printing to the end device are blocked; enforced by Conditional Access and the VPN posture check; exceptions: the break-glass accounts of CTL-CP-003, monitored as for CTL-AC-001 and CTL-IA-001, each use reviewed under CTL-CP-003"
- NIST: "AC-17; AC-19" -> "AC-17; AC-19; AC-20; PE-17"
- NIS2: "(j) (to verify)" -> "(i)"
- Environments: "SaaS and the Azure columns (Conditional Access device compliance), on-premises (VPN with device check), AWS (access through IAM Identity Center federated to Entra), Legacy (COMPENSATING: VPN plus jump host)." -> "SaaS and the Azure columns (Conditional Access requiring a compliant device or app protection), on-premises (VPN with device posture check), AWS (access through IAM Identity Center federated to Entra, so the same Conditional Access applies; people have no IAM users with long-term access keys), Legacy (COMPENSATING: VPN plus the jump server of CTL-AC-001). Evidence: Conditional Access, VPN and virtual desktop configuration, and sign-in, VPN and jump server logs showing no successful interactive remote access from an unmanaged or non-compliant device other than the listed exceptions."
- "Why" for A.6.7 (table row and bullet) changed: "Remote working: access is conditioned on a compliant device." -> "Remote working: remote access is allowed only through approved paths from managed, compliant devices, tested from access logs; the remote working rules themselves are tested under CTL-PM-002 and followed under CTL-CA-003."
- Rationale rewritten (see a6-people.md).
- Note: Parameters: added remote_access_methods; device_compliance_policy now defines managed devices, the virtual desktop route and the break-glass exception.
- Note: Rationale carries the enrolment note the A.5 round asked for (decision 4).

**Mapping verification.** Resolved. AC-17 primary, listed first; AC-19 holds for phones and tablets; AC-20 (with AC-20(1)) and PE-17 added. NIS2 (j) replaced by (i), as for Document F's other access controls.

## CTL-IR-001 Incident response handling (extension)

**Verdict.** Extending CTL-IR-001 is right. The proposed statement tested policy and training text owned elsewhere and missed a published channel and an assessment of every report; IR-7 did not hold.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | minor | The statement tests the duty to report through other controls' evidence, not the reporting mechanism. | Agree with change | Applied with change | "Is published" (not "available"); population worded as in CTL-AT-001. |
| R2 | minor | Suspected policy violations and security weaknesses are not named, though A.5.4 relies on them. | Agree with change | Applied with change | "Suspected violations of information security policies"; the confidential channel dropped (C1). |
| R3 | minor | No recorded assessment of each report. | Agree | Applied |  |
| R4 | minor | A one-working-day acknowledgement can eat into the NIS2 24-hour early warning. | Agree with change | Applied with change | Urgent on-call path in the parameters; no confidential channel. |
| R5 | minor | IR-7 does not hold; IR-6 holds for part (a). | Agree with change | Applied with change | Written "adds IR-6 (a, reporting by personnel)"; no claim that CTL-IR-002 maps IR-6 (b). |
| R6 | nit | The Rationale does not name all alternatives. | Agree with change | Applied with change | Corrected per C1 to C3. |
| C1 | minor | A confidential whistleblowing channel does not belong here, and CTL-CA-003 does not rely on it. | n/a (critic finding) | Applied | Rationale says why it was not added; open question 3. |
| C2 | minor | The Rationale misstated Document F's mapping for CTL-IR-002 (plain IR-6). | n/a (critic finding) | Applied |  |
| C3 | minor | Phishing-button reports are usually not in the ITSM case record. | n/a (critic finding) | Applied | "Why" says "as part of that process"; the email security tool record counts. |
| C4 | nit | The IR-6 (a) reporting time limit is not in the statement. | n/a (critic finding) | Applied | Rationale: the duty to report, "including how soon", is in the policy framework. |

**Changes made**

- Proposed statement, old: "All personnel are required by policy, and told in awareness training, to report observed or suspected security events through {reporting_channel}, reports are acknowledged within {report_ack_sla}, security incidents are classified, handled and closed under the approved incident process, and the process is exercised at least every {ir_exercise_interval}."
- Proposed statement, new: "{reporting_channel} is published to all personnel and relevant external parties for reporting observed or suspected security events, including suspected violations of information security policies and security weaknesses; every report is recorded, acknowledged to the reporter within {report_ack_sla} and assessed with a recorded decision whether it is a security incident; security incidents are classified, handled and closed under the approved incident process; and the process is exercised at least every {ir_exercise_interval}."
- Added parameters: "reporting_channel = the service desk security category and the phishing report button; report_ack_sla = 1 working day" -> "reporting_channel = the service desk security category, the phishing report button and the 24/7 security on-call number for urgent reports; report_ack_sla = 1 working day, and 1 hour for reports through the on-call number"
- NIST: "adds IR-6 (to verify: IR-6 also covers external reporting, which CTL-IR-002 holds); IR-7 (to verify)" -> "adds IR-6 (a, reporting by personnel)"
- "Why" for A.6.8 (table row and bullet) changed: "Event reporting by personnel is the entry point of the incident process this control already tests (A.5.24 to A.5.26). Reports and their acknowledgement live in the same case tool." -> "Event reporting by personnel is the entry point of the incident process this control already tests (A.5.24 to A.5.26). Each report is recorded, acknowledged and assessed as part of that process, so one sample of the period's reports tests A.6.8 and leads into the incident sample."
- Rationale rewritten (see a6-people.md).
- Note: Rationale note added under decision 3: "What to report is part of the awareness content of CTL-AT-001."
- Note: NIS2 unchanged ((b)).

**Mapping verification.** Resolved. IR-6 holds for part (a) ("to verify" removed); IR-7 dropped (a help desk can be an IR-7 resource, but the statement tests no advice or assistance). IR-4 stays first. NIS2 (b) holds; Art. 23 stays with CTL-IR-002.

## Follow-ups for other issues

For #221 (A.5 organizational), #223 (A.7 physical), #224 (A.8 technological) and Document F:

- CTL-PE-004 (#223): add "(lifecycle and acknowledgement tested under CTL-PM-002)" to offsite_asset_rules (decision 4). Optional Rationale note: "refusing remote access from non-compliant devices is CTL-AC-006".
- CTL-AC-007 (#223): change "confirm the rules each year in their awareness training" to "confirm the rules in their awareness training under CTL-AT-001", so the interval follows {training_interval}.
- CTL-SA-002 (#224): optional Rationale line: "General awareness training for developers is tested under CTL-AT-001."
- CTL-AC-007 (#223) and CTL-SC-007 (#224) cite NIS2 "(g) (to verify)"; both are cyber hygiene, and CTL-AT-001 is the only control that holds the training half of (g).
- CTL-SC-005 (#221): its Rationale hands "whether a supplier agreement exists" to CTL-SR-001, whose statement does not test it. Fix in a5 or feed back to Document F (README open question 3). The non-disclosure half now lands on CTL-PS-002.
- CTL-IR-003 (#221): optional wording: "Confirmed violations found in incidents are sampled under CTL-PS-003, and every one of them should carry the flag."
- CTL-PS-004 (#221): "BYOD rules under A.8.1 in CTL-SI-001" claims a test CTL-SI-001's statement does not have (same point as CTL-AC-006 C4).
- Document F / enterprise-data.js: CTL-IR-001's ITSM-based cells (TST-IR-002, TST-IR-005) need "sampled reports recorded, acknowledged and assessed within SLA" in their pass criteria, or an organization-wide cell if README open question 1 is accepted; the email security tool counts as evidence for phishing-button reports.
- Document F: CTL-AC-004 has no joiner test despite its name (open question 4). Agreed by the product owner on 2026-12-05.
- Document F: CTL-AC-001 could gate privileged roles on recorded role training (open question 2; agreed by the product owner on 2026-12-05).
- CTL-PE-004 (#223): offsite_asset_rules still lets personal devices reach organizational data through app protection alone; align with CTL-AC-006 (Intune enrolment required). Check the personal-device clause of CTL-AC-007 (#223) the same way. Applied in #223 under A.7 open question 4 (2026-12-05).
- Library-wide: cite NIST's ISO/IEC 27001 crosswalk with the 2013 predecessor item numbers, as CTL-PM-004 does.
- Library-wide: the "Why" lines use an item-name prefix unevenly (for example "Disciplinary process:" and "Remote working:" kept, A.6.3 and A.6.6 without one); align in one pass if wanted.

## Open questions for the product owner

Asked after the round; the product owner answered all four on 2026-12-05.

1. CTL-AC-006 allows external parties without a managed device in through Azure Virtual Desktop, with download, clipboard and printing to the end device blocked (critic C2). Current choice: the route is kept. Confirm, or require managed devices only (drop the route from remote_access_methods and device_compliance_policy; the statement stays the same). **Answer:** no unmanaged devices are allowed. Applied: the Azure Virtual Desktop route is dropped from remote_access_methods and device_compliance_policy, external parties who need remote access are issued an organization-managed device, and the Rationale says so. The statement is unchanged. Follow-up answer, after Codex review of #515: app protection alone on a personal device does not count as managed either. Applied: personal devices need Intune enrolment and compliance, and the Rationale says app protection alone is not enough.
2. CTL-AT-001 sets administrators' role training on the same joining or role-change deadline, not before privileged access is granted as NIST AT-3 puts it (critic C3). Current choice: deadline kept; a gate at access would need CTL-AC-004's access records, a second evidence source and owner. Confirm, or gate privileged access on role training. **Answer:** keep the deadline. The gate belongs on privileged access, so it is fed back to Document F's authors as a clause for CTL-AC-001 ("privileged roles are granted only after the role training is recorded"), under README open question 3. No change to CTL-AT-001.
3. No control tests a confidential or anonymous channel for reporting policy violations (ISO 27002 5.4 guidance; CTL-IR-001 critic C1). Current choice: not added to CTL-IR-001, as it has its own owner and restricted records. Add a control for it, or accept the gap? **Answer:** accept the gap. No change.
4. Document F's CTL-AC-004 ("Joiner, mover and leaver deprovisioning") tests no joiner step (CTL-PS-001 R2). Current choice: the joiner gate is tested in CTL-PS-001. Feed this back to Document F's authors under README open question 3? **Answer:** yes, feed it back to Document F's authors. Recorded under README open question 3. CTL-PS-001 keeps testing the joiner gate meanwhile.

## Later changes

The README open questions this round depended on (1, an organization-wide cell for CTL-IR-001's reporting; 3, feedback on Document F's CTL-AC-004 and CTL-AC-001 and the CTL-IR-001 extension) were decided by the product owner on 2026-12-05. See [README.md](../README.md#product-owner-decisions). The Document F items from this round are in [document-f-feedback.md](../document-f-feedback.md).

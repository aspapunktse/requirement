# Review round on the A.5 Enterprise Controls (2026-12)

Date: 2026-12-04. Issue: #221 (16 proposed Enterprise Controls for ISO 27001 Annex A, theme A.5). Method: each of the 16 controls got one reviewer sub-agent and one adversarial critic sub-agent. The critic tested the reviewer's findings and looked for new ones. A supervisor then settled conflicts and cross-control effects. The final text is in [a5-organizational.md](../a5-organizational.md); this file records what was found, what was changed and why.

## Supervisor decisions

1. **Default rule.** The critic's recommended final control is the starting text, because it already weighs the reviewer. Where the critic disagreed with a reviewer finding, the critic's position wins unless a decision below says otherwise.
2. **IDs stay.** No control is renamed (the CTL-SA-005 rename proposed for CTL-SR-002 was rejected). The README ID convention is clarified instead: the primary NIST mapping is the one listed first, and the ID family follows it. Each NIST field in a5 was reordered to match. Controls in A.6 to A.8 that break the rule are follow-ups.
3. **No Implementing Regulation (EU) 2024/2690 references** in NIS2 fields or rationales. No other control cites it, so adding it to some would be inconsistent. A library-wide pass is a follow-up option.
4. **One dlp_scope.** CTL-RA-001 and CTL-SC-005 use the same value on the app's Sensitivity Level scale: Sensitive and above. No equivalence with Document F's "confidential" is claimed.
5. **Scope of edits.** Only a5, the folder README (A.5.31 title, ID convention, role list in open question 5, review-history link) and the by-reference "Why" line for A.8.12 in a8 changed. The A.8.10 and A.8.26 lines already matched. A.6 and A.7 and other A.8 controls are untouched; suggested changes are listed as follow-ups.
6. **Cross-control rationale notes inside a5 are applied** (for example CTL-SR-002 and the CTL-SA-001 gate, CTL-PM-004 feeding CTL-SI-003, CTL-CA-003 dropping PM-2 and fixing its A.5.4 reasoning).
7. **Product-owner questions go to this file**, not into control text. Where a critic recommended dropping something pending confirmation, the recommendation was applied and the question is listed below.
8. **Style.** Plain English, one-sentence statements, same table shape as before.

## CTL-PM-002 Information security policy framework

**Verdict.** Sound control and the grouping holds, but it did not test acknowledgement, the handling rules A.5.10 asks for, or which procedures must exist.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Acknowledgement by personnel and interested parties is missing from the statement. | Agree with change | Applied with change | Deadline now also runs from the person starting (C1); one term, "significant change" (C4); external parties named in a parameter and acknowledge through agreement terms (C5). |
| R2 | major | A.5.10 handling procedures are not covered. | Agree with change | Applied with change | Worded as "acceptable use and handling rules for each level of {classification_scheme}" so the three tiers stay clean; Rationale says other controls test that the rules are followed. |
| R3 | minor | Which procedures must exist is not defined, so completeness cannot be tested. | Agree with change | Applied with change | The reviewer's open-ended parameter was replaced by a bounded {required_procedures} list kept in the register (C2). |
| R4 | minor | No approver for organization-wide procedures. | Agree | Applied |  |
| R5 | minor | NIST and NIS2 mappings incomplete: add SA-5 and NIS2 (i); drop "to verify". | Agree | Applied with change | "AC-1 to SR-1" written as "every family except PM" so PM-1 is not counted twice. |
| R6 | nit | "A reviewer" in the Rationale is inaccurate. | Agree | Applied |  |
| R7 | nit | Environments note at odds with Open question 1. | Agree | Applied |  |
| C1 | minor | The reviewer's deadline misses new joiners. | n/a (critic finding) | Applied | Deadline runs from the person starting, publication or a significant change. |
| C2 | minor | The reviewer's procedure scope is unbounded and per System. | n/a (critic finding) | Applied | See R3. |
| C3 | minor | Topic-specific policies named by other controls are not linked back. | n/a (critic finding) | Applied | Rationale now says this register tests their lifecycle and the other controls test that they are followed. |
| C4 | nit | Two terms for the same trigger ("material" and "significant" change). | n/a (critic finding) | Applied |  |
| C5 | nit | "Relevant interested parties" needs a parameter. | n/a (critic finding) | Applied | New parameter external_parties. |

**Changes made**

- Statement, old: "The information security policy, the topic-specific policies (including acceptable use) and the operating procedures for security-relevant activities, both for in-scope systems and organization-wide (for example screening, physical entry and evidence handling), are approved by {policy_approver}, published to the personnel they apply to, and reviewed at least every {policy_review_period} and after a significant change."
- Statement, new: "The information security policy, the topic-specific policies (including the acceptable use and handling rules for each level of {classification_scheme}) and the operating procedures for security-relevant activities, both for in-scope systems and organization-wide (for example screening, physical entry and evidence handling) and including every procedure on the {required_procedures} list, are approved by {policy_approver}, published to the personnel and {external_parties} they apply to, with each policy acknowledged by them within {acknowledgement_period} of the person starting, of publication or of a significant change, and reviewed at least every {policy_review_period} and after a significant change."
- Parameters: "policy_approver = top management for the policy, the CISO for topic-specific policies, the System owner for procedures; policy_review_period = 12 months" -> "policy_approver = top management for the information security policy; the CISO or the manager who owns the topic for topic-specific policies; the System owner for System procedures and the process owner for organization-wide procedures; policy_review_period = 12 months; acknowledgement_period = 30 days; classification_scheme = as in CTL-RA-001; required_procedures = the list of required procedures kept in the register, covering at least backup and restore, incident handling, evidence collection, media handling, log review, change deployment, and restart and recovery for Systems classified high availability; external_parties = contractors, consultants and suppliers with access to in-scope information, who acknowledge through agreement terms that reference the policies that apply to them"
- NIST: "PM-1; PL-4; the -1 policy and procedure control of each family (to verify)" -> "PM-1; PL-4; the -1 "Policy and Procedures" control of every family except PM (AC-1 to SR-1); SA-5"
- NIS2: "(a)" -> "(a); (i)"
- Environments: "Organization-wide: one record, no per-environment cells. Procedures are per System but held in the same register." -> "Organization-wide: one record, no per-environment cells. System procedures are entries in the same register, linked to their System; they do not get environment cells."
- "Why" for A.5.10 (table row and bullet) changed: "Acceptable use rules are a topic-specific policy with the same approve, publish and review lifecycle and the same evidence (document register, read receipts). Personnel acknowledging them is tested under CTL-PS-001 (terms of employment or engagement)." -> "Acceptable use rules and the handling rules for each classification level are topic-specific policies with the same approve, publish and review lifecycle and the same evidence (document register, read receipts). Personnel sign the acceptable use rules on joining under CTL-PS-001; that signature counts as their first acknowledgement of those rules, and acknowledgement of later versions and of the other policies is tested here."
- "Why" for A.5.37 (table row and bullet) changed: "Operating procedures are the lowest tier of the same document hierarchy. One register and one review cycle test all three; a separate control would duplicate the evidence." -> "Operating procedures are the lowest tier of the same document hierarchy. One register and one review cycle test all three; a separate control would duplicate the evidence. The required-procedure list makes a missing procedure a failure."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: added acknowledgement_period, classification_scheme, required_procedures, external_parties; policy_approver now names an approver per tier.
- Note: Why bullets for A.5.10 and A.5.37 and the matching table rows reworded; Rationale extended.
- Note: Environments: System procedures are entries in the same register, with no environment cells.

**Mapping verification.** Resolved. PM-1, PL-4 and the -1 controls hold ("to verify" removed); SA-5 and NIS2 (i) added. The critic corrected the reviewer's PL-4 citation (b and d, not b and c). The 2024/2690 note was not applied (decision 3).

## CTL-PM-003 Security roles and responsibilities

**Verdict.** Sound control, but it did not test approval, the security lead the primary NIST mapping (PM-2) is about, or evidence that holders accept the role.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | minor | The catalog's completeness is not tested. | Agree with change | Applied with change | "The risk owners" clashes with CONTEXT.md terms; now "the owner of every open Risk" (C3), folded into the existing "including" clause. |
| R2 | minor | No one approves the catalog. | Agree with change | Applied with change | Rationale explains why approval is in and competence is out. |
| R3 | minor | Leaver trigger cannot be tested; review triggers incomplete. | Agree | Applied | Review trigger aligned with CTL-PM-002: "significant change to the organization or a significant incident". |
| R4 | minor | NIS2 Art. 20 fits A.5.4, not A.5.2; the matching text is in Implementing Regulation 2024/2690. | Agree with change | Applied with change | Art. 20 removed from this control and noted in the Rationale as going with A.5.4. The 2024/2690 reference was not added (decision 3). |
| R5 | nit | Drop "to verify" on PM-29. | Agree with change | Applied | Reasoning corrected: PM-29 supports leadership roles for risk, not per-Risk owners. |
| R6 | nit | State the overlaps with CTL-CM-002 and CTL-PS-001. | Agree | Applied |  |
| R7 | nit | Competence is not mentioned. | Agree | Applied | Stated in the Rationale as out (ISMS clause 7.2, CTL-AT-001). |
| C1 | minor | The statement never requires the role PM-2 is about. | n/a (critic finding) | Applied | Added "a named information security lead who reports to {role_approver}". |
| C2 | minor | "Communicated" has no per-person evidence. | n/a (critic finding) | Applied | Now "has acknowledged them". |
| C3 | minor | "Risk owners" conflicts with domain terms. | n/a (critic finding) | Applied | See R1. |
| C4 | minor | The CTL-CA-003 review relies on PM-003 for a pre-access briefing it does not test. | n/a (critic finding) | Applied | Fixed in the CTL-CA-003 A.5.4 "why" text. |
| C5 | nit | The "why" text must change with the statement. | n/a (critic finding) | Applied | Table row, bullet and issue body changed together. |

**Changes made**

- Statement, old: "Every information security role in the role catalog, including the owner of every Enterprise Control and every in-scope System, has its responsibilities documented and is assigned to a named person to whom those responsibilities have been communicated, and the catalog is reviewed at least every {role_review_period} and when people leave."
- Statement, new: "The role catalog is approved by {role_approver} and every information security role in it, including a named information security lead who reports to {role_approver}, the roles the policy set requires, and the owner of every Enterprise Control, every in-scope System and every open Risk, has its responsibilities documented and is assigned to a named person who has acknowledged them; a role left vacant by a leaver or mover is reassigned within {role_reassignment_period}; and the catalog is reviewed at least every {role_review_period} and after a significant change to the organization or a significant incident."
- Parameters: "role_review_period = 12 months" -> "role_approver = top management; role_reassignment_period = 30 days; role_review_period = 12 months"
- NIST: "PM-2; PM-29 (to verify); PS-9" -> "PM-2; PS-9; PM-29"
- NIS2: "(a); Art. 20 (management accountability) applies as well" -> "(a)"
- "Why" for A.5.2 (table row and bullet) changed: "Defined and allocated roles are directly testable: every role and every control owner field has a named, current and informed holder." -> "Defined and allocated roles are directly testable: every role in the approved catalog, and every System, Control and Risk owner field, has a named, current holder who has acknowledged the role's responsibilities."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: added role_approver and role_reassignment_period.
- Note: Why bullet and table row reworded; Rationale extended.

**Mapping verification.** Resolved. PM-2, PS-9 and PM-29 hold; "to verify" removed. NIS2 (a) holds; Art. 20 belongs with A.5.4.

## CTL-AC-005 Role-based access and segregation of duties

**Verdict.** Three real gaps (detected conflicts never resolved, no approver or review for the role model and matrix, no exception path), fixed with one exception register.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Detected conflicts are never required to be resolved. | Agree with change | Applied with change | Compensating controls go in the same register as other exceptions (C1); the example moved into the parameter value. |
| R2 | major | The role model and the SoD matrix have no approver and no review cycle. | Agree with change | Applied with change | The matrix also needs an approver: the CISO with the business process owners. The reviewer's claim that the README requires every condition in the statement was dropped. |
| R3 | major | "Only through roles" has no exception path. | Agree with change | Applied with change | Exceptions go in a named {access_exception_register} with approver, reason and expiry (C1). |
| R4 | minor | Where the policy and physical halves of A.5.15 are tested is not said. | Agree | Applied | Rationale cites CTL-PM-002 and CTL-PE-001. |
| R5 | minor | Workflow segregation needs its own evidence named. | Agree with change | Applied with change | Shorter "why" line: workflow approval rules of the System's applications. |
| R6 | minor | The Legacy compensating mechanism can conflict with the detection period. | Agree | Applied | Environments note names the report frequency and the register. |
| R7 | nit | Name the role-based enhancement in the NIST mapping. | Agree | Applied | AC-3(7) added. AC-1 and AC-2 deliberately not added. |
| R8 | nit | Overlap with A.8.3 in Document F's CTL-SC-003 (no change proposed). | Agree, no change | Not applied | Document F items are not touched; candidate for README open question 3. |
| C1 | minor | The two "approved" escape hatches need one register with approver and expiry. | n/a (critic finding) | Applied | Parameter access_exception_register. |
| C2 | minor | The Environments note covers platform IAM only, not application roles. | n/a (critic finding) | Applied | Application-level roles are part of the role model in every column. |
| C3 | minor | Dev and ops segregation is also tested by CTL-CM-005 and CTL-SA-003. | n/a (critic finding) | Applied | Said in the Rationale. |
| C4 | nit | ISO 27002 5.15 names need-to-use and accepts rule-based membership. | n/a (critic finding) | Applied | "need-to-use" added; rule-based membership allowed in the Environments note. |
| C5 | nit | Statement is long; keep the PASS/FAIL list explicit. | n/a (critic finding) | Applied | Examples moved into parameters; semicolons between the three clauses. |

**Changes made**

- Statement, old: "Access to in-scope systems is granted only through roles in an approved role model based on least privilege and need-to-know, and the conflicting duties listed in {sod_matrix}, both role combinations in systems and steps of business workflows such as raising and approving a payment, are blocked by the system or workflow or detected within {sod_detection_period}."
- Statement, new: "Access to in-scope systems is granted only through roles in a role model whose permissions are approved by {role_model_approver} on least privilege, need-to-know and need-to-use, or through a direct grant recorded in {access_exception_register}; the role model and {sod_matrix} are reviewed at least every {role_model_review_period}; and the conflicting duties listed in {sod_matrix}, both role combinations in systems and steps of business workflows such as raising and approving a payment, are blocked by the system or workflow, or detected within {sod_detection_period} and then removed, or covered by a compensating control recorded in {access_exception_register}, within {sod_resolution_period}."
- Parameters: "sod_matrix = the approved segregation-of-duties matrix; sod_detection_period = 7 days" -> "role_model_approver = the System owner for the System's roles, the information owner for business data roles; role_model_review_period = 12 months; sod_matrix = the segregation-of-duties matrix, approved by the CISO with the business process owners; access_exception_register = the access exception register, where each entry (a direct grant, or a compensating control such as independent review of the conflicting activity) has a reason, is approved by the System owner, and expires after at most 12 months unless re-approved; sod_detection_period = 7 days; sod_resolution_period = 30 days"
- NIST: "AC-3; AC-5; AC-6" -> "AC-3 (incl. AC-3(7)); AC-5; AC-6"
- Environments: "All six columns. SaaS and the Azure columns via Entra roles and vendor RBAC; AWS via IAM Identity Center permission sets; on-premises via Active Directory groups; Legacy via native roles, often COMPENSATING (periodic conflict report)." -> "All six columns. SaaS and the Azure columns via Entra roles and vendor RBAC; AWS via IAM Identity Center permission sets; on-premises via Active Directory groups; Legacy via native roles, often COMPENSATING (a conflict report run at least every {sod_detection_period}, with direct grants in {access_exception_register}). In every column, application-level roles of the System's software are part of the role model, and role membership may be assigned by rule (dynamic groups, attribute tags) if the rule is part of the approved role model."
- "Why" for A.5.3 (table row and bullet) changed: "Segregation of duties is a property of the same role model: the conflict matrix is checked against the same role assignments, in the same identity systems, by the same team." -> "Segregation of duties is a property of the same role model: the conflict matrix is checked by the same team against the same role assignments in the same identity systems, and against the workflow approval rules of the System's applications."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: added role_model_approver, role_model_review_period, access_exception_register, sod_resolution_period; sod_matrix now has an approver.
- Note: Environments note, A.5.3 "why" (table row and bullet) and Rationale changed.

**Mapping verification.** Resolved. AC-3, AC-5, AC-6 and NIS2 (i) hold; AC-3(7) added. The AC-6 overlap with CTL-AC-001 is scope, not double mapping.

## CTL-SI-002 Threat intelligence

**Verdict.** Grouping A.5.6 with A.5.7 is right. The ID family, NIS2 mapping, recorded decisions, urgent tier and clock start needed work.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | ID family: PM-16 listed first would imply a PM ID. | Agree with change | Applied with change | NIST reordered to SI-5; PM-16; PM-15 and the ID stays (decision 2). The reviewer's argument about CTL-SI-001 proximity was dropped. |
| R2 | major | NIS2: (g) does not fit; Art. 29 should be named. | Agree with change | Applied with change | (a); (e); Art. 29 "supports" the A.5.6 half, in the same format as other controls. |
| R3 | minor | No recorded relevance decision. | Agree with change | Applied with change | Item defined in a {ti_item} parameter so indicator feeds are not triaged one by one. |
| R4 | minor | No urgent tier: a 1-week cycle lets an exploited vulnerability sit. | Agree with change | Applied with change | Criterion and SLA split into urgent_criteria and urgent_ti_sla. |
| R5 | minor | "Authorities" reads as a partial A.5.5 claim. | Agree | Applied | Now "CSIRTs"; boundary sentence in the Rationale. |
| R6 | minor | No communicate step and no security-testing input. | Agree with change | Applied with change | A briefing counts only for strategic items; "security test" added as an action. |
| R7 | nit | Environments note should name consumers of the output. | Agree | Applied | CTL-VR-002 and CTL-SC-007 named. |
| R8 | nit | A.5.6 "why" is too narrow. | Agree with change | Applied with change | Uses the term {interest_groups}, not "source register". |
| C1 | minor | The SLA clocks have no start point. | n/a (critic finding) | Applied | Clocks start at receipt; the weekly cycle became a triage SLA. |
| C2 | minor | {ti_sources} mixes groups with feeds; "approved sources" has no list. | n/a (critic finding) | Applied | Split into {interest_groups} and {ti_sources}. |
| C3 | minor | The revised statement no longer reads as one test. | n/a (critic finding) | Applied | Three clauses in a fixed order; definitions moved into parameters. |
| C4 | nit | Record why the urgent tier and item definition exist. | n/a (critic finding) | Applied | One sentence in the Rationale. |

**Changes made**

- Statement, old: "The organization maintains active contact with the special interest groups, forums and authorities listed in {ti_sources} (current membership or a named contact, confirmed at least every {contact_review_period}), threat intelligence from these and the other approved sources is assessed at least every {ti_review_interval}, and each relevant item is turned into a detection, vulnerability or risk action within {ti_action_sla}."
- Statement, new: "The organization keeps active contact with the special interest groups, forums and CSIRTs listed in {interest_groups} (current membership or a named contact) and keeps an approved list of threat intelligence sources {ti_sources}, both confirmed at least every {contact_review_period}; every {ti_item} from these sources is triaged with a recorded relevance decision within {ti_triage_sla} of receipt (within {urgent_ti_sla} for items that meet {urgent_criteria}); and each relevant item has a recorded detection, vulnerability, security test or risk action, or for strategic items a briefing to management and the affected risk owners, within {ti_action_sla} of receipt (within {urgent_ti_sla} for urgent items)."
- Parameters: "ti_sources = national CSIRT, sector ISAC, vendor advisories, commercial feed; contact_review_period = 12 months; ti_review_interval = 1 week; ti_action_sla = 10 working days" -> "interest_groups = national CSIRT, sector ISAC, a regional security forum; ti_sources = interest_groups, vendor security advisories, commercial threat feed; contact_review_period = 12 months; ti_item = an advisory, alert or threat report (indicator feeds count as triaged when they are ingested automatically into the detection or blocking tools under an approved ingestion rule); ti_triage_sla = 5 working days; urgent_criteria = an actively exploited vulnerability in technology the organization uses, or a threat targeting the organization or its sector; urgent_ti_sla = 1 working day; ti_action_sla = 10 working days"
- NIST: "PM-16; SI-5; PM-15" -> "SI-5; PM-16; PM-15"
- NIS2: "to verify ((e) and (g) are the nearest points)" -> "(a); (e); Art. 29 (voluntary cybersecurity information-sharing arrangements) supports the A.5.6 half"
- Environments: "Organization-wide process; the resulting actions land in the per-environment cells of CTL-AU-002 and CTL-VR-001." -> "Organization-wide process; the resulting actions land in the per-environment cells of CTL-AU-002, CTL-VR-001, CTL-VR-002 and CTL-SC-007."
- "Why" for A.5.6 (table row and bullet) changed: "Contact with special interest groups is valued mainly as a source of threat information and warnings; membership is evidenced in the source list and the test checks that each listed group is active." -> "Contact with special interest groups keeps a flow of security information and expertise, above all early warnings, advisories and threat information; memberships are recorded in {interest_groups} and the test checks that each listed group is active."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters rebuilt (nine values, all illustrative).
- Note: A.5.6 "why" changed in the table row and the bullet. Rationale extended.

**Mapping verification.** Resolved. SI-5, PM-16, PM-15, NIS2 (a), (e) hold; (g) does not; Art. 29 holds as a permissive article. RA-3(3) left out to keep three NIST entries.

## CTL-SA-001 Security requirements in projects and acquisitions

**Verdict.** No re-grouping needed. The population, the requirements baseline, approval, exceptions and the per-release clause were not testable as written.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The population is not testable and there are no parameters. | Agree with change | Applied with change | Every project is screened and the result (including "not in scope") is recorded; example criteria tidied and tied to CTL-RA-001 (C5). |
| R2 | minor | Security requirements are not required to be approved. | Agree with change | Applied with change | Approver is "the business or information owner", which also fits projects without a System. |
| R3 | minor | Risk is assessed only at project start. | Agree with change | Applied with change | "At each phase gate of the project method and when the project's scope changes", so non-gated methods are covered. |
| R4 | minor | The owner fits only part of the scope. | Agree with change | Applied with change | Owner is the head of the project management office, with enterprise architecture. The role is added to README open question 5. |
| R5 | minor | The per-release clause is too broad and names no evidence. | Agree | Applied | Limited to {security_relevant_change_criteria}, evidenced by the CTL-CM-003 change record. |
| R6 | minor | The acquisition gate duplicates CTL-SR-002 for cloud services. | Agree with change; critic rejects the main fix | Applied with change | CTL-SR-002's statement stays unchanged; both Rationales say that for a cloud acquisition the gate record and the review are one record. The reviewer's alternative was used. |
| R7 | minor | Rationale and Environments overclaim what onboarding evidences. | Agree | Applied | Made accurate by C1 (the System's applicable Controls are part of the baseline). |
| R8 | nit | Domain group. | Agree | Not applied | Left as Secure development; listed as an open question. |
| C1 | minor | Requirements have no baseline. | n/a (critic finding) | Applied | New parameter security_requirements_baseline. |
| C2 | minor | Exceptions are open-ended. | n/a (critic finding) | Applied | Time-limited, approved by {exception_approver}, 12 months at most. |
| C3 | minor | Two definitions of a security-relevant change (SA-001 and SA-002). | n/a (critic finding) | Applied with change | Defined once here; the CTL-SA-002 wording change is a follow-up for #224. |
| C4 | minor | The gate overlaps acceptance testing (A.8.29, CTL-VR-002, CTL-SR-003). | n/a (critic finding) | Applied | Rationale says the gate decides on that test evidence and does not claim A.8.29. |
| C5 | minor | The screening criteria example is garbled and ignores CTL-RA-001. | n/a (critic finding) | Applied | See R1. |
| C6 | nit | New owner role is not listed as a role to define. | n/a (critic finding) | Applied | README open question 5. |
| C7 | nit | Issue body and README must follow. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Every project with information security implications (a new or changed system, but also process, facility, supplier and organizational changes) records its security requirements and a risk assessment at start and passes a security gate before go-live or completion in which every requirement is met or has an approved exception; outside projects, every application acquisition records its security requirements and passes the same gate before use, and application changes delivered through the regular backlog or release record their security requirements as acceptance criteria, which are checked before release."
- Statement, new: "Every project is screened at start against {project_screening_criteria} and the result is recorded, and every project in scope (a new or changed system, but also process, facility, supplier and organizational changes) names who is responsible for security in the project, records at start a risk assessment and security requirements derived from {security_requirements_baseline} and approved by the business or information owner, reviews the risk assessment at each phase gate of the project method and when the project's scope changes, and passes a security gate before go-live or completion in which every requirement is met or has a time-limited exception approved by {exception_approver}; outside projects, every application acquisition records approved security requirements and passes the same gate before use, and application changes that meet {security_relevant_change_criteria} record their security requirements as acceptance criteria, which are checked before release and referenced in the change record of CTL-CM-003."
- Parameters: "none" -> "project_screening_criteria = the project start checklist: processes personal data or information at or above the classification level set under CTL-RA-001; changes a System in scope; gives a supplier access to information or systems; changes a facility that holds information or systems; changes a security role or responsibility. security_requirements_baseline = the System's applicable Controls in this app plus the application security requirements catalog (identity and access, data protection by classification, logging, input validation, legal and contractual requirements, and for transactional services authentication, integrity, non-repudiation and confidentiality of transactions). exception_approver = the business owner, and the CISO for residual risk above the risk appetite; exceptions expire after at most 12 months. security_relevant_change_criteria = changes to authentication, authorization, data flows, external interfaces, the classification of the data processed, or a new third-party component."
- Owner: "Head of enterprise architecture" -> "Head of the project management office, with the head of enterprise architecture for application security requirements"
- NIST: "SA-3; SA-4; RA-3 (to verify)" -> "SA-3; SA-4; RA-3"
- Environments: "Per System rather than per environment: the gate runs once per project. It matches what this app already does at System onboarding." -> "Per System and project rather than per environment: the gate runs once per project or application acquisition, and the acceptance criteria check runs once per security-relevant release."
- "Why" for A.5.8 (table row and bullet) changed: "Security in project management is evidenced by the gate records." -> "Security in project management is evidenced by the screening, risk assessment and gate records of every project."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: four new ones (project_screening_criteria, security_requirements_baseline, exception_approver, security_relevant_change_criteria); the field was "none".
- Note: Owner role: Head of enterprise architecture -> Head of the project management office, with the head of enterprise architecture for application security requirements.
- Note: Environments, A.5.8 "why" (table row and bullet) and Rationale changed. A.8.26 by-reference line is unchanged.

**Mapping verification.** Resolved. SA-3, SA-4, RA-3 and NIS2 (e) hold; "to verify" removed. The optional PL-2 and a secondary NIS2 (a) were not added.

## CTL-PS-004 Return of assets

**Verdict.** The control stays on its own. Personal devices, contractors, unrecoverable assets and the SLA start were gaps; the combined fix was too long and strained the grouping rule.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Information on personally owned devices is not covered. | Agree with change | Applied with change | Worded as removal by selective wipe; "transfer" dropped (no evidence). Rationale says it relies on device enrolment. |
| R2 | minor | HR-only trigger leaves out contractors and other parties. | Agree | Applied | Shortened to "HR and contractor end and mover events". |
| R3 | minor | No outcome for assets that are not returned and cannot be wiped. | Agree with change | Applied with change | "Recorded as lost and neutralised (wiped, revoked or rekeyed)"; keys and badges must sit in the same register (C2). |
| R4 | minor | SLA start point and reconciliation are undefined. | Agree with change | Applied with change | The parameter holds only the duration; reconciliation period added; manager confirmation kept as a field on the mover record. |
| R5 | nit | Boundary with CTL-CM-002 and CTL-AC-004 is not stated. | Agree with change | Applied with change | CTL-PE-004 and CTL-MP-001 added to the boundaries. |
| R6 | nit | Knowledge transfer is not mentioned. | Agree | Applied | One Rationale note; no asset-register evidence. |
| C1 | minor | The SLA lets assets stay with former personnel after they leave. | n/a (critic finding) | Applied | asset_return_sla = the last working day; 5 working days where returned by courier. |
| C2 | minor | The grouping rule depends on one register holding keys, badges and enrolled devices. | n/a (critic finding) | Applied | No split; the Environments note and Rationale make it a precondition. |
| C3 | minor | The reviewer's sentence (about 115 words) is too long to test cleanly. | n/a (critic finding) | Applied | Tighter wording; each asset type listed once. |
| C4 | nit | Behaviour label. | n/a (critic finding) | Not applied (no change needed) | CORRECTIVE kept, as for CTL-AC-004. |

**Changes made**

- Statement, old: "Assets issued to a person (devices, tokens, keys, paper files, specialist equipment) are recorded in the asset register against the holder, and when the person leaves or changes role the assets they no longer need are returned, or remotely wiped where they cannot be recovered, within {asset_return_sla}, reconciled against the asset register."
- Statement, new: "Assets issued to a person (devices, tokens, smartcards, keys, badges, paper files, specialist equipment) are recorded against the holder in the asset register, and within {asset_return_sla} of the end of their employment, contract or agreement, or of a role change for assets their line manager confirms the new role no longer needs, each asset is returned or, if not recovered, recorded as lost and neutralised (wiped, revoked or rekeyed), and organizational information on their personally owned devices is removed by selective wipe, as shown by reconciling HR and contractor end and mover events against the asset register every {asset_reconciliation_period}."
- Parameters: "asset_return_sla = 5 working days" -> "asset_return_sla = the last working day; 5 working days after it where the asset is returned by courier; asset_reconciliation_period = 1 month"
- NIST: "PS-4; PS-5" -> "PS-4; PS-5; PS-7"
- Environments: "Organization-wide, evidenced by the asset register and HR events; device wipe through the endpoint management of each environment." -> "Organization-wide, evidenced by the asset register, which also records keys, badges and enrolled personal devices against the holder, and by HR and contractor end and mover events; wipe, selective wipe and badge revocation records come from endpoint management and the physical access system of each site or environment."
- "Why" for A.5.11 (table row and bullet) changed: "Return of assets on leaving and on a role change, tested by reconciling the asset register against HR leaver and mover events." -> "Return of assets, and removal of organizational information from personal devices, when employment, contract or agreement ends and on a role change, tested by reconciling HR and contractor end and mover events against the asset register."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: asset_return_sla changed from "5 working days"; asset_reconciliation_period added.
- Note: Environments, "why" (table row and bullet) and Rationale changed.

**Mapping verification.** Resolved. PS-4, PS-5, PS-7 and NIS2 (i) hold; PS-7 added. MP-6 and AC-19 left to CTL-MP-001 and CTL-AC-006.

## CTL-RA-001 Information classification and labelling

**Verdict.** Sound control and the grouping holds. The classification criteria were the 2013 wording and the labelling clause named one electronic mechanism.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Classification criteria are the 2013 wording, not A.5.12:2022. | Agree with change | Applied with change | Now "assigned and confirmed by its information owner, based on ...", so the confirmation has a subject. |
| R2 | minor | A.5.13 asks for labelling procedures covering all formats; the statement names one electronic mechanism. | Agree with change | Applied with change | Statement tests that the procedure is applied; its approval stays with CTL-PM-002. Denominator is the non-exempt items. Physical items are tested by sample (Rationale). |
| R3 | minor | The tolerance has no population and the test unit is not stated. | Agree | Applied | Per repository over {label_sample_window}. |
| R4 | minor | The review trigger on change is hidden in a parameter. | Agree | Applied | "and when its content or use changes" is in the statement. |
| R5 | minor | "The four-level scheme" is undefined; dlp_scope claimed equivalence with Document F. | Agree with change | Applied with change | The app's Sensitivity Level scale is the example. The Document F equivalence was dropped (decision 4). |
| R6 | nit | The Legacy note contradicts the labelling clause. | Agree | Applied | Written as COMPENSATING. |
| R7 | nit | Optional NIS2 precision (Implementing Regulation 2024/2690). | Agree with change | Applied with change | "(i)" alone; "to verify" removed. 2024/2690 left out (decision 3). |
| C1 | minor | "Without a matching label" does not say whether under-labelling fails. | n/a (critic finding) | Applied | "Unlabelled or labelled below the level its content requires". |
| C2 | minor | "Information owner" is not tied to who classifies in the app. | n/a (critic finding) | Applied | A.5.12 "why" names the System's owner and the Information Types catalogue. |
| C3 | nit | The Information Types catalogue is left out of the mapping row. | n/a (critic finding) | Applied | Covered by the C2 wording. |

**Changes made**

- Statement, old: "Every in-scope system and information repository has a classification under the approved scheme {classification_scheme}, assigned against the scheme's criteria (legal requirements, value, sensitivity) and confirmed by the information owner at least every {classification_review_period}; information in it is labelled by {labelling_mechanism} with unlabelled content below {unlabelled_tolerance}; and any item found by content inspection to fall within {dlp_scope} without a matching label counts as a failure, not as part of the tolerance."
- Statement, new: "Every in-scope system and information repository has a classification under the approved scheme {classification_scheme}, assigned and confirmed by its information owner, based on the confidentiality, integrity and availability needs of the information and the requirements of relevant interested parties, legal and contractual ones included, at least every {classification_review_period} and when its content or use changes; information in each repository, electronic or physical, is labelled under the labelling procedure {labelling_procedure}, and fewer than {unlabelled_tolerance} of the non-exempt items created in it in the last {label_sample_window} are unlabelled; and any item found by content inspection to fall within {dlp_scope} that is unlabelled or labelled below the level its content requires counts as a failure, not as part of the tolerance."
- Parameters: "classification_scheme = the four-level scheme; classification_review_period = 12 months, and when the content or use changes; labelling_mechanism = sensitivity labels (default label applied automatically in Microsoft 365); unlabelled_tolerance = 5% of new documents, for information below the DLP scope only; dlp_scope = as in CTL-SC-005 (Confidential and above)" -> "classification_scheme = the Sensitivity Level scale (Public, Internal, Sensitive, Highly Sensitive, Critical Sensitivity) for confidentiality, with Impact Levels (Low to Critical) for integrity and availability, as declared on each System and on each Information Type; classification_review_period = 12 months; labelling_procedure = labels named after the five Sensitivity Levels: sensitivity labels with an automatic default label in Microsoft 365, classification tags on cloud resources enforced by policy, a printed or physical marking on paper documents and removable media; Public information exempt; unlabelled_tolerance = 5%, for information below the DLP scope only; label_sample_window = 90 days; dlp_scope = as in CTL-SC-005 (Sensitive and above on the Sensitivity Level scale)"
- NIST: "RA-2; MP-3; AC-16 (to verify)" -> "RA-2; MP-3; AC-16"
- NIS2: "(i) (to verify)" -> "(i)"
- Environments: "SaaS (sensitivity labels), Azure platform and workload and AWS (classification tags on resources, enforced by policy), on-premises (file server classification, often COMPENSATING), Legacy (classification recorded at System level only)." -> "SaaS (sensitivity labels), Azure platform and workload and AWS (classification tags on resources, enforced by policy), on-premises (file server classification, often COMPENSATING), Legacy (COMPENSATING: classification recorded at System level, and access restricted to the System's level, where content cannot carry labels)."
- "Why" for A.5.12 (table row and bullet) changed: "Classification is the first half of the statement; the System's confidentiality, integrity and availability classification in this app is part of the evidence." -> "Classification is the first half of the statement. In this app, the Information Types catalogue (each type with its Sensitivity Level) and each System's Sensitivity Level and Integrity and Availability Impact Levels, declared by the System's owner, are part of the evidence."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: classification_scheme now names the app's scale; added labelling_procedure, label_sample_window; dlp_scope = Sensitive and above on the Sensitivity Level scale, as in CTL-SC-005 (was "Confidential and above").
- Note: Environments (Legacy), A.5.12 "why" (table row and bullet) and Rationale changed.

**Mapping verification.** Resolved. RA-2, MP-3 (once physical information is in scope), AC-16 and NIS2 (i) hold; "to verify" removed.

## CTL-SC-005 Information transfer and data leakage prevention

**Verdict.** Grouping holds. "Every transfer ... uses an approved channel" could not be sampled, agreements and content inspection were missing, and the NIST order did not match the ID family.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The statement cannot be given a PASS or FAIL as written. | Agree | Applied with change | The reviewer's "every approved channel is listed in the rules" clause was circular (C1); replaced by rules that set channels per level, a review period and DLP on named channels. |
| R2 | major | Transfer agreements with external parties are not tested. | Agree with change | Applied with change | The register entry references the agreement and the test is that it covers {transfer_terms}. Whether an agreement or NDA exists at all stays with CTL-SR-001 and CTL-PS-002 (C2). |
| R3 | major | The ID family does not match the primary NIST mapping. | Agree with change (critic: minor) | Applied with change | NIST reordered to SC-7(10); AC-4; CA-3 and the ID stays (decision 2). Critic noted the premise was wrong: other controls had the same issue. |
| R4 | minor | DLP acts on labels only, which leaves a gap with CTL-RA-001. | Agree | Applied | DLP also uses content inspection. |
| R5 | minor | The DLP channel coverage is not stated. | Agree | Applied | New parameter dlp_channels; boundary with CTL-MP-001 stated. |
| R6 | minor | It is not defined when DLP must block and when an alert is enough. | Agree with change | Applied with change | Block and alert scopes split; the exception rule is in the statement, not in a parameter; "user justification" dropped. |
| R7 | minor | The overlap with egress and segmentation controls is not stated. | Agree with change | Applied with change | One short Rationale sentence naming CTL-SC-002 and server egress in CTL-SC-007. |
| R8 | minor | The NIS2 mapping is only partly right. | Agree | Applied | (i); (j). |
| R9 | minor | The physical media and verbal parts of A.5.14 have no stated home. | Agree with change | Applied with change | Transfer rules cover all three transfer types, with a review period in the statement (C1). Physical media enforcement stays with CTL-MP-001. |
| R10 | nit | The control behaviour could note the detective part. | Disagree | Not applied | Document F's "deny is PREVENTIVE, audit is DETECTIVE" is an implementation note, not a behaviour value. PREVENTIVE kept. |
| C1 | minor | The reviewer's transfer-rules clause is circular and the review cycle is hidden in a parameter. | n/a (critic finding) | Applied | New parameter transfer_rules_review_period. |
| C2 | minor | The agreement clause overlaps CTL-PS-002 and CTL-SR-001. | n/a (critic finding) | Applied | See R2. |
| C3 | minor | The A.8.12 "why" text is copied in a8-technological.md. | n/a (critic finding) | Applied | a8 line updated; the #224 issue body is a follow-up. |
| C4 | minor | DLP cannot test "outside an approved channel" directly. | n/a (critic finding) | Applied | "Sent to a destination or over a channel that the transfer rules do not allow for its level". |
| C5 | nit | Two roles in the owner field. | n/a (critic finding) | Applied | Owner stays one role; information owners' approval of register entries is in the Rationale. |

**Changes made**

- Statement, old: "Every transfer of in-scope information, between internal systems and units as well as to external parties, uses an approved channel under the transfer rules {transfer_rules}, and data leakage prevention policies block or alert on transfers of information labelled {dlp_scope} outside them, with alerts triaged within {dlp_triage_sla}."
- Statement, new: "The transfer rules {transfer_rules} set the approved channels and recipients for each classification level, for electronic, physical-media and verbal transfer, and are reviewed at least every {transfer_rules_review_period}; every recurring or bulk transfer of in-scope information to or from an external party is recorded in the transfer register with its approved channel and the agreement whose terms cover {transfer_terms}; data leakage prevention on {dlp_channels} blocks {dlp_block_scope} information, unless an approved exception applies, and alerts on other {dlp_scope} information, identified by label or by content inspection, when it is sent to a destination or over a channel that the transfer rules do not allow for its level; and every alert is triaged within {dlp_triage_sla}."
- Parameters: "transfer_rules = the topic-specific policy on information transfer, including transfer agreements with external parties; dlp_scope = Confidential and above; dlp_triage_sla = 1 working day" -> "transfer_rules = the topic-specific policy on information transfer; transfer_rules_review_period = 12 months, and when channels or the classification scheme change; transfer_terms = protection per classification level, permitted recipients and onward transfer, traceability, incident notification; dlp_channels = email, web upload, collaboration and external sharing, endpoint (removable media, print, personal cloud sync); dlp_block_scope = the highest level of the classification scheme; dlp_scope = Sensitive and above on the Sensitivity Level scale; dlp_triage_sla = 1 working day"
- NIST: "AC-4; CA-3; SC-7(10) (to verify)" -> "SC-7(10); AC-4; CA-3"
- NIS2: "(j) (to verify)" -> "(i); (j)"
- Environments: "SaaS (Microsoft Purview DLP), on-premises (mail and web gateway), Azure platform and AWS (egress control on storage and network), Azure workload (inherited), Legacy (COMPENSATING: egress filtering only)." -> "SaaS (Microsoft Purview DLP, including endpoint DLP), on-premises (mail and web gateway DLP), Azure platform and AWS (DLP on storage and data services), Azure workload (inherited), Legacy (COMPENSATING: no content inspection; server egress filtering in CTL-SC-007 and the transfer register)."
- "Why" for A.5.14 (table row and bullet) changed: "Rules and agreements for transfer define the allowed channels; Document F's CTL-SC-001 covers only encryption in transit, not which channels and recipients are allowed." -> "Rules and agreements for transfer define the allowed channels, recipients and external flows; the transfer rules and the transfer register with linked agreements are the evidence. Document F's CTL-SC-001 covers only encryption in transit. Physical media in transit is enforced through CTL-MP-001 (A.7.10)."
- "Why" for A.8.12 (table row and bullet) changed: "Data leakage prevention is the technical enforcement of the same rules, applied to the same labels. Listed by reference in the A.8 issue." -> "Data leakage prevention is the technical enforcement of the same rules, by label and by content inspection, on the channels that remain open. Blocking removable media is CTL-MP-001. Listed by reference in the A.8 issue."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: rebuilt; dlp_scope = Sensitive and above on the Sensitivity Level scale (was "Confidential and above"), identical to CTL-RA-001 (decision 4).
- Note: A.5.14 and A.8.12 "why" (table rows, bullets, a8-technological.md line) and Rationale changed.

**Mapping verification.** Resolved. AC-4, CA-3 and SC-7(10) hold; NIS2 (i) and (j) hold; "to verify" removed. MP-5 left to CTL-MP-001 and SC-8 to CTL-SC-001.

## CTL-SR-002 Cloud service security

**Verdict.** Sound control. The configuration clause duplicated CTL-CM-001, the agreement terms and review criteria were missing, and the ID family did not match the first NIST entry. The rename was rejected.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The ID family does not match the primary NIST mapping (proposes renaming to CTL-SA-005). | Disagree with the fix | Applied with change | No rename (decision 2). SR-5 is listed first, which fits the SR family and Document F's own CTL-SR-001. The README convention is clarified instead. |
| R2 | major | The configuration clause duplicates CTL-CM-001 and splits ownership. | Agree | Applied | The statement now says the customer-side configuration is in CTL-CM-001's scope; owner is one role. Rationale notes SaaS settings without an API stay NOT_OBSERVABLE. |
| R3 | minor | Agreement terms A.5.23 expects are missing, apart from data location. | Agree with change | Applied with change | Incident and change notification added (mapped to SR-8); parenthesis shortened. |
| R4 | minor | The "security review" has no criteria and overlaps CTL-SA-001. | Agree with change | Applied with change | New parameter cloud_selection_criteria. Rationale: for IaaS and PaaS this review is the only acquisition gate. |
| R5 | minor | NIST: add SA-9(5), drop CM-6. | Agree with change | Applied with change | SR-5 and SR-8 added as well (C1). |
| R6 | minor | NIS2: add point (e). | Agree | Applied |  |
| R7 | minor | Rationale overstates Control Offerings; name vendor details. | Agree with change | Applied with change | The reviewer's last sentence was circular; replaced with the provider's shared-responsibility matrix. |
| R8 | nit | Make provider-side deletion verifiable. | Agree | Applied | "Provider-confirmed deletion". |
| C1 | minor | SR-5 and SR-8 are tested but not mapped. | n/a (critic finding) | Applied | See R5. |
| C2 | minor | "For each applicable control" is ambiguous. | n/a (critic finding) | Applied | "For each applicable Enterprise Control". |
| C3 | minor | The ID question is a set-wide convention defect. | n/a (critic finding) | Applied | README wording clarified; other families are follow-ups. |
| C4 | nit | Environment note treats every cloud column alike. | n/a (critic finding) | Applied | Platform agreement held once at platform level. |
| C5 | nit | NIS2 Art. 21(3) is relevant. | n/a (critic finding) | Applied | Added to the NIS2 field. |
| C6 | nit | "Cloud service" versus the domain term System. | n/a (critic finding) | Not applied | "Cloud service" is the A.5.23 term; the Rationale uses System for the app. |

**Changes made**

- Statement, old: "Every in-scope cloud service is acquired only after a security review, has a recorded split of security responsibilities between provider and customer for each applicable control, confirmed data processing and storage locations in its agreement, is configured and continuously checked against the cloud security baseline by posture management, and has an exit plan that is reviewed at least every {exit_review_period}; when a service is exited, data export, revocation of access and provider-side deletion are completed and recorded."
- Statement, new: "Every in-scope cloud service is acquired only after a security review against {cloud_selection_criteria}, has an agreement that confirms its data processing and storage locations and obliges the provider to notify security incidents and changes that affect security (including new subprocessors or processing locations), has a recorded split of security responsibilities between provider and customer for each applicable Enterprise Control, has its customer-side configuration in the scope of the configuration baseline of CTL-CM-001, and has an exit plan that is reviewed at least every {exit_review_period}; when a service is exited, data export, revocation of access and provider-confirmed deletion are completed and recorded."
- Parameters: "exit_review_period = 24 months, and at contract renewal" -> "cloud_selection_criteria = the cloud criteria in the cloud services policy (single sign-on with the corporate identity provider, encryption at rest, security log export, a current assurance record under CTL-SR-001); exit_review_period = 24 months, and at contract renewal"
- Owner: "Head of procurement and vendor risk, with the head of platform engineering" -> "Head of procurement and vendor risk"
- NIST: "SA-9 (responsibility split); SA-4 (acquisition); CM-6 (to verify: baseline); no direct control for exit planning" -> "SR-5 (acquisition against cloud selection criteria and contract terms); SA-9 (responsibility split; SA-9(5) data location); SA-4 (security terms in the agreement); SR-8 (provider notification of incidents); no direct control for exit planning"
- NIS2: "(d)" -> "(d); (e); Art. 21(3)"
- Environments: "SaaS, Azure platform, Azure workload and AWS. n/a on-premises and Legacy." -> "SaaS: C (per service). Azure platform and AWS: C (the platform agreement, exit plan and responsibility split). Azure workload: inherited from Azure platform, plus its own review for each additional PaaS or marketplace service. n/a on-premises and Legacy."
- "Why" for A.5.23 (table row and bullet) changed: "A.5.23 covers acquiring, using, configuring, managing and exiting cloud services. Assurance of the provider itself is already CTL-SR-001; this control tests the customer side: acquisition review, responsibility split, data location, configuration posture and exit." -> "A.5.23 covers acquiring, using, configuring, managing and exiting cloud services. Assurance of the provider itself is already CTL-SR-001; this control tests the customer side: acquisition review against set criteria, agreement terms (data location, incident and change notification), responsibility split, configuration in CTL-CM-001's scope, and exit."
- Rationale rewritten (see a5-organizational.md).
- Note: Owner role: Head of procurement and vendor risk, with the head of platform engineering -> Head of procurement and vendor risk (one owner).
- Note: Parameters: added cloud_selection_criteria.
- Note: A.5.23 "why" (table row and bullet), Environments and Rationale changed. The note about the CTL-SA-001 gate is in the Rationale (decision 6).

**Mapping verification.** Resolved. SA-9, SA-4, SA-9(5), NIS2 (d) and (e) hold; CM-6 dropped; SR-5 and SR-8 added. "To verify" removed except that exit planning has no direct NIST control.

## CTL-IR-003 Post-incident review and evidence handling

**Verdict.** The two major points hold: the evidence clause had no testable population, and the Rationale's reason for not extending CTL-IR-001 was wrong for A.5.28. Several fixes went too far.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The evidence clause has no testable population. | Agree with change | Applied with change | A recorded flag is the population. Not a parameter (C1); flagged at triage or later (C3); no "integrity hashes" (C2). |
| R2 | major | The Rationale's "after closure" reason for not extending CTL-IR-001 is wrong for A.5.28. | Agree | Applied | New reason: A.5.28 shares the trigger but needs its own population and record. |
| R3 | minor | The evidence clause covers only part of A.5.28. | Agree | Applied | Merged into R1; tied to the evidence handling procedure; preservation end point added (C4). |
| R4 | minor | The lessons-learned clause does not say where the lessons go. | Agree with change | Applied with change | "Each review records whether the risk assessment, the incident procedures or awareness training must change", which a tester can see. |
| R5 | minor | {pir_deadline} has no start point. | Agree | Applied | "Of its closure". |
| R6 | minor | AU-9 is a weak mapping for chain of custody. | Agree with change | Applied with change | AU-9 replaced by AU-10(3), kept as "to verify" with a plain note that no Rev. 5 control covers evidence collection. |
| R7 | minor | NIS2 mapping can name the implementing act (CIR 2024/2690 Annex 3.5 and 3.6). | Disagree | Not applied | No other control cites the implementing regulation (decision 3). "(b)" kept. |
| R8 | nit | Use "security incident". | Agree | Applied |  |
| C1 | minor | A parameter must not set the scope of an Annex A item. | n/a (critic finding) | Applied | No evidence_trigger parameter; "legal or disciplinary action" is fixed text. |
| C2 | minor | "Integrity hashes" is tied to one technology. | n/a (critic finding) | Applied | "Integrity protected"; hashes appear as an example in the Rationale. |
| C3 | minor | The flag can come too late if set only at triage. | n/a (critic finding) | Applied | "At triage or later in handling". |
| C4 | minor | Preservation has no end point. | n/a (critic finding) | Applied | "Until the related matter is closed". |
| C5 | minor | Both Why lines for A.5.28 misdescribe the test. | n/a (critic finding) | Applied | New A.5.28 line: one sample of the period's incidents tests both items. |
| C6 | minor | "Any needed updates" cannot be tested. | n/a (critic finding) | Applied | See R4. |
| C7 | nit | The reviewer's claim about the ISO behaviour attribute is wrong (A.5.27 is preventive, A.5.28 corrective). | n/a (critic finding) | Not applied (no text change) | CORRECTIVE kept as the behaviour of the combined control. |
| C8 | nit | The relation to CTL-IR-002's final report is not stated. | n/a (critic finding) | Applied | One sentence in the Rationale. |

**Changes made**

- Statement, old: "Every incident of severity {pir_severity} or higher has a post-incident review within {pir_deadline}, incidents below that severity are reviewed together for trends and recurring causes at least every {incident_trend_review_interval}, the actions from both are tracked to closure, and evidence for incidents that may lead to legal or disciplinary action is collected and kept under a recorded chain of custody."
- Statement, new: "Every security incident of severity {pir_severity} or higher has a post-incident review within {pir_deadline} of its closure, the other security incidents are reviewed together for trends and recurring causes at least every {incident_trend_review_interval}, each review records whether the risk assessment, the incident procedures or awareness training must change and its actions are tracked to closure with an owner and a due date, and every security incident flagged, at triage or later in handling, as possibly leading to legal or disciplinary action has its evidence identified, collected and preserved under the evidence handling procedure, with its integrity protected and a recorded chain of custody until the related matter is closed."
- NIST: "IR-4 (lessons learned); IR-8; AU-9 (to verify: chain of custody has no direct control)" -> "IR-4 (c, lessons learned); IR-8; AU-10(3) (to verify: nearest control; no Rev. 5 control covers evidence collection directly)"
- "Why" for A.5.27 (table row and bullet) changed: "Learning from incidents: a review of each serious incident, a periodic trend review of the rest, and tracked actions from both." -> "A review of each serious incident and a periodic trend review of the rest. Each review records whether the risk assessment, procedures or training must change, and its actions are tracked to closure."
- "Why" for A.5.28 (table row and bullet) changed: "Collection of evidence happens in the same incidents and is checked in the same review (was custody recorded?). It has the same owner and the same case records." -> "Evidence for incidents flagged for possible legal or disciplinary action is identified, collected and preserved under a recorded chain of custody. The flag and the custody log sit in the same case record as the review, so one sample of the period's incidents tests both items, with the same owner."
- Rationale rewritten (see a5-organizational.md).
- Note: Both "why" lines (table rows and bullets) and the Rationale changed.
- Note: No new parameters.

**Mapping verification.** Partly resolved. IR-4 and IR-8 hold; NIS2 (b) holds. AU-9 dropped; AU-10(3) is the nearest control and stays "to verify" because no Rev. 5 control covers evidence collection directly.

## CTL-CP-003 Security during disruption

**Verdict.** Right direction, but compensating controls were missing and the baseline, break-glass deadline and exercise were vague. The reviewer's own fix contradicted itself on monitoring.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Compensating controls are missing. | Agree with change | Applied with change | Reworded "may become unavailable"; monitoring must be kept or covered by its named compensating measure, so the clause no longer contradicts the floor (C1). |
| R2 | minor | The parenthesis reads as the full baseline. | Agree | Applied | "The baseline includes at least ...". |
| R3 | minor | "Reviewed after use" has no deadline. | Agree | Applied | break_glass_review_sla = 2 working days. |
| R4 | minor | "The continuity tests" is undefined. | Agree with change | Applied with change | Exercise types named generically; control IDs moved from the statement to the Environments note (C3). |
| R5 | minor | The exercise half has no NIST mapping. | Agree | Applied | CP-4 added; CP-2 stays first. |
| R6 | nit | "Maintenance" is outside A.5.29. | Agree | Applied | "Failover and recovery". |
| R7 | nit | Overlap with CTL-AC-001 and CTL-AU-002 is evidence reuse (no change). | Agree with change | Applied with change | Rationale reworded: this control tests what the Document F break-glass exceptions assume; it does not take the accounts out of CTL-AC-001's scope. |
| C1 | major | The reviewer's revised statement contradicts itself on monitoring. | n/a (critic finding) | Applied | See R1. |
| C2 | minor | "Still authenticated" does not require break-glass access to survive the disruption. | n/a (critic finding) | Applied | Break-glass access must not depend on the identity or MFA services the disruption may take down. |
| C3 | minor | The exercise is not required to cover the baseline. | n/a (critic finding) | Applied | The exercise includes a break-glass sign-in whose events are confirmed in monitoring. |
| C4 | nit | The issue body's summary-table "why" line also needs the change. | n/a (critic finding) | Applied |  |
| C5 | nit | The interval hard-codes "high" instead of reusing CTL-CP-005's threshold. | n/a (critic finding) | Applied with change | Refers to {availability_class} and states its value (high) so the parameter has an illustrative value. |

**Changes made**

- Statement, old: "Every in-scope system has disruption procedures that keep a defined minimum security baseline in force in emergency and degraded operation (emergency and break-glass access still authenticated, logged and reviewed after use; security monitoring active during failover and maintenance), and the procedures are exercised with the continuity tests at least every {disruption_exercise_interval}."
- Statement, new: "Every in-scope system has disruption procedures that keep a defined minimum security baseline in force in emergency and degraded operation, with a named compensating measure for each baseline control that may become unavailable; the baseline includes at least emergency and break-glass access that does not depend on the identity or MFA services the disruption may take down and is authenticated, logged and reviewed within {break_glass_review_sla} of each use, and collection of and alerting on security events during failover and recovery, kept or covered by their named compensating measure; and the procedures are exercised at least every {disruption_exercise_interval} in a recovery test, a failover test or a tabletop exercise that includes a break-glass sign-in whose events are confirmed in security monitoring."
- Parameters: "disruption_exercise_interval = 12 months for availability class high, 24 months otherwise" -> "disruption_exercise_interval = 12 months for systems at or above {availability_class} (as in CTL-CP-005, where availability_class = high), 24 months otherwise; break_glass_review_sla = 2 working days"
- NIST: "CP-2; AC-2 (to verify: break-glass accounts); SI-4 (to verify)" -> "CP-2; CP-4; AC-2; SI-4"
- Environments: "All six. Break-glass accounts per platform (Entra, AWS root and break-glass roles, Active Directory), monitoring by CTL-AU-002." -> "All six. Break-glass accounts per platform (Entra, AWS root and break-glass roles, Active Directory), evidenced by the identity team; monitoring by CTL-AU-002, evidenced by security operations. The exercise can be held together with the restore test of CTL-CP-002 or the failover test of CTL-CP-005, so there is one evidence trail."
- "Why" for A.5.29 (table row and bullet) changed: "Keeping security at the agreed level during a disruption. CTL-CP-002 (A.5.30) tests restoring from backup, not operating securely while degraded." -> "Keeping security at the agreed level during a disruption, with compensating measures where a control cannot be kept. CTL-CP-002 (A.5.30) tests restoring from backup, not operating securely while degraded."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: added break_glass_review_sla; the interval now refers to {availability_class}.
- Note: Environments, "why" (table row and bullet) and Rationale changed.

**Mapping verification.** Resolved. CP-2, AC-2, SI-4 and NIS2 (c) hold; CP-4 added; "to verify" removed.

## CTL-PM-004 Legal, regulatory and contractual obligations

**Verdict.** Sound and needs only small changes. The item title was wrong, the update trigger had no external date, and cryptography rules, jurisdictions and responsibility were missing.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | minor | The Annex A item title is wrong (the 2022 title includes "contractual"). | Agree | Applied | Fixed in a5 (table and bullet), README and the issue body. |
| R2 | minor | The change trigger has no deadline, so it cannot be tested. | Agree with change | Applied with change | "Becoming known" cannot be audited; the deadline runs from adoption, change, signature or amendment ({obligations_update_period} = 30 days). |
| R3 | minor | Cryptography rules and jurisdictions are not explicit. | Agree with change | Applied with change | Shorter wording; the country list is the Systems' Data Location and the locations confirmed under CTL-SR-002 (Rationale). |
| R4 | minor | The NIST mapping "no direct control" is weaker than NIST's crosswalk. | Agree with change | Applied with change | PM-1 listed first so the PM ID follows (decision 2); the -1 controls marked partial; SC-13 kept "to verify". |
| R5 | minor | NIS2 is still "to verify" and no Art. 21(2) point fits. | Agree with change | Applied with change | Written in the proposal's own form: "no direct point (...)". |
| R6 | nit | The Rationale understates what the app holds. | Agree with change | Applied with change | Compliance Boundaries are written as "once built" because they are not built yet. |
| R7 | nit | Control behaviour: no change. | Agree | Not applied (no change needed) | DETECTIVE kept. |
| C1 | minor | No one is responsible for each obligation. | n/a (critic finding) | Applied | "... and who is responsible for it". |
| C2 | nit | The mapping-table "why" line says nothing testable. | n/a (critic finding) | Applied | Table row and bullet reworded identically. |
| C3 | nit | The statement is long; keep it one sentence. | n/a (critic finding) | Applied | One clause for what is recorded, one after the semicolon for updates and review. |
| C4 | nit | The reviewer's Effects section misses the issue body statement. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "The legal, statutory, regulatory and contractual information security requirements that apply to the organization and to its in-scope systems are recorded in the obligations register with the approach to meet each one, and the register is reviewed at least every {obligations_review_period} and when a law, regulation or contract changes."
- Statement, new: "The legal, statutory, regulatory and contractual information security requirements that apply to the organization and to its in-scope systems, in each country where it operates or its information is processed, including rules on the use, import and export of cryptography, are recorded in the obligations register with the approach to meet each one and who is responsible for it; the register is updated within {obligations_update_period} of a law or regulation that applies being adopted or changed, or a contract with security requirements being signed or amended, and reviewed at least every {obligations_review_period}."
- Parameters: "obligations_review_period = 12 months" -> "obligations_update_period = 30 days; obligations_review_period = 12 months"
- NIST: "no direct control for the obligations register" -> "PM-1 and the -1 policy and procedure control of each other family, partial (NIST's ISO/IEC 27001:2013 crosswalk maps the predecessor A.18.1.1 to all -1 controls); SC-13 for cryptography regulation (predecessor A.18.1.5) (to verify)"
- NIS2: "to verify" -> "no direct point (NIS2 and its national transposition, such as Cybersäkerhetslagen, are entries in the register)"
- "Why" for A.5.31 (table row and bullet) changed: "The obligations register is the control." -> "Identifying, recording and keeping current the requirements and the approach to meet each one is the register itself. Other controls (CTL-SI-003, CTL-SR-001, CTL-PT-001) take requirements from it but don't test it."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: added obligations_update_period.
- Note: A.5.31 title corrected in the mapping tables and the README. "Why" line and Rationale changed (the Rationale also says the register feeds the retention schedule tested under CTL-SI-003, decision 6).

**Mapping verification.** Partly resolved. PM-1 and the -1 controls hold as partial; SC-13 stays "to verify" (the legal reference sits in its discussion text). NIS2: no Art. 21(2) point fits.

## CTL-CM-006 Intellectual property rights

**Verdict.** Sound idea, but the own-IP half reached past A.5.32 into legal portfolio work and brought in a second owner. Scope narrowed to compliance, with one owner.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Two owners and two evidence sources, inconsistent with the CTL-PM-004 Rationale. | Agree with change | Applied with change | One owner: the head of IT operations. Critic: the broken convention is "same shape as Document F" (one owner), not the grouping rule, because A.5.32 is a single item. |
| R2 | minor | The own-IP half reaches past A.5.32 into IP portfolio management. | Agree | Applied | Registered IP (trademark and patent renewals) dropped. |
| R3 | minor | Confidential IP protection duplicates other proposed controls. | Agree, but the fix brings the duplication back | Applied with change | Access restriction and NDAs left to CTL-SA-003 and CTL-PS-002; "classified under CTL-RA-001" also dropped (C1). |
| R4 | minor | The reconciliation and the pipeline check have no pass criterion. | Agree | Applied | licence_shortfall_sla and a policy-based pipeline gate ({oss_licence_policy}). |
| R5 | minor | The NIST mapping leaves out CM-10(1). | Agree | Applied |  |
| R6 | minor | NIS2 "to verify" is unresolved. | Agree | Applied | No direct point; (i) for the licence inventory. |
| R7 | nit | "Proof of entitlement" is not stated. | Agree | Applied | Covers third-party content. |
| C1 | minor | "Classified under CTL-RA-001" re-tests CTL-RA-001. | n/a (critic finding) | Applied | Now "marked as IP-protected, with its owner, in the asset inventory of CTL-CM-002". |
| C2 | minor | The infringement clause is legal evidence, hard to test and outside A.5.32's purpose. | n/a (critic finding) | Applied | Clause dropped, stated in the Rationale. Listed as an open question for the product owner (decision 7). |
| C3 | minor | The mapping-table "why" line claims more than the statement tests. | n/a (critic finding) | Applied | Reworded in the table row and the bullet. |
| C4 | nit | "Released with a copyright notice and licence terms" is vague. | n/a (critic finding) | Applied | "Released only under licence terms approved by {ip_release_approver}". |
| C5 | nit | The Environments row does not cover the own-IP half. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Software, open-source components and third-party content used in in-scope systems are acquired from legitimate sources and used within their licence terms, with licence use reconciled with entitlements at least every {licence_reconciliation_period} and open-source licence obligations checked in the build pipeline; and the organization's own intellectual property is recorded and protected according to its type: confidential IP (source code, designs, trade secrets) by access restriction and confidentiality agreements; registered IP (trademarks, patents) by maintained registrations and renewals and usage rules; published, unregistered material (documentation, website content, open-source releases) by copyright notices, licence terms and attribution rules; and suspected infringement of any own IP is handled through a defined response."
- Statement, new: "Software, open-source components and third-party content used in in-scope systems are acquired from legitimate sources with proof of entitlement kept and are used within their licence terms: licence use is reconciled with entitlements at least every {licence_reconciliation_period} and every shortfall is closed, by buying licences or removing use, within {licence_shortfall_sla}; open-source licences are checked in the build pipeline against {oss_licence_policy}, and a disallowed licence blocks release; and the organization's own intellectual property held in or produced by in-scope systems (source code, designs, documentation and published material) is marked as IP-protected, with its owner, in the asset inventory of CTL-CM-002 and is released outside the organization only under licence terms approved by {ip_release_approver}."
- Parameters: "licence_reconciliation_period = 12 months" -> "licence_reconciliation_period = 12 months; licence_shortfall_sla = 30 days; oss_licence_policy = the approved open-source licence list (permissive licences allowed, strong copyleft only with legal approval); ip_release_approver = legal and compliance for open-source and public releases, the System owner for documentation shared with customers"
- Owner: "Head of legal and compliance, with the head of IT operations" -> "Head of IT operations"
- NIST: "CM-10; no direct control for protecting own intellectual property" -> "CM-10; CM-10(1); no direct control for protecting own intellectual property"
- NIS2: "to verify" -> "no direct point; (i) asset management, for the licence inventory"
- Environments: "SaaS (admin portal licence counts), on-premises and the endpoint fleet (software inventory of CTL-CM-002), Azure and AWS (marketplace and bring-your-own licences), build pipelines (open-source licence scan)." -> "SaaS (admin portal licence counts), on-premises and the endpoint fleet (software inventory of CTL-CM-002), Azure and AWS (marketplace and bring-your-own licences), build pipelines (open-source licence scan); own IP: IP-protected marking in the asset inventory of CTL-CM-002, and releases through the source platform and publishing channels."
- "Why" for A.5.32 (table row and bullet) changed: "Intellectual property rights, both directions: others' IP used within licence terms (measurable by reconciliation), and the organization's own IP protected." -> "Intellectual property rights, both directions: others' IP used within licence terms (measured by reconciliation and the pipeline licence check), and the organization's own IP identified in the asset inventory and released only under approved licence terms."
- Rationale rewritten (see a5-organizational.md).
- Note: Owner role: Head of legal and compliance, with the head of IT operations -> Head of IT operations.
- Note: Parameters: added licence_shortfall_sla, oss_licence_policy, ip_release_approver.
- Note: Dropped from the statement: protection of confidential and registered IP, and the response to suspected infringement.
- Note: "Why" (table row and bullet), Environments and Rationale changed.

**Mapping verification.** Resolved. CM-10 holds and CM-10(1) added; no NIST control covers protecting own IP; NIS2 has no point on IP, (i) applies to the licence inventory.

## CTL-SI-003 Records retention and information deletion

**Verdict.** Grouping holds. The legal hold exception covered only deletion requests, and the schedule, readability, backups and deletion evidence needed wording.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The legal hold exception covers only deletion requests, not deletion when the period ends. | Agree | Applied | The hold exception now covers both triggers. |
| R2 | minor | Deleting from backups within {deletion_sla} cannot be done with immutable backups and conflicts with CTL-CP-001. | Agree with change | Applied with change | "From backups when that backup's retention expires (and again after any restore)", so long-term archive backups are covered. |
| R3 | minor | A.5.33 also asks that records stay readable and are protected against unauthorized release. | Agree with change | Applied with change | Clause split so the classification limit applies to access and release only; the format, media and key detail moved to the Rationale. |
| R4 | minor | The schedule's coverage and basis are not tested. | Agree with change | Applied with change | Every category has a period, based on CTL-PM-004 requirements and on business needs. CTL-PM-004's Rationale now says it holds retention obligations. |
| R5 | minor | A.8.10's deletion method and evidence of deletion are missing. | Agree with change | Applied with change | "Evidence of each deletion is kept" (no "deletion run", which does not fit policy-driven deletion); accepted evidence types listed in the Parameters. |
| R6 | minor | NIST AU-11 is a duplicate and too narrow; SI-12(3) holds; SC-28 is missing. | Agree with change | Applied with change | AU-11 dropped; SC-28 not added because Document F's CTL-SC-001 already maps it (C1). |
| R7 | minor | The NIS2 point can be settled as (i); GDPR articles should be named. | Agree | Applied | The Implementing Regulation note was left out (decision 3). |
| R8 | nit | The "why" line, Environments row and Rationale leave small gaps. | Agree with change | Applied with change | Paper archives: on-premises column or the Organization cell. SI-003 is not added to README open question 1. |
| C1 | minor | The proposed SC-28 mapping duplicates Document F's CTL-SC-001. | n/a (critic finding) | Applied | NIST is "SI-12; SI-12(3)". |
| C2 | minor | The temporary-data clause conflicts with CTL-SA-004 on test data. | n/a (critic finding) | Applied | "Test data is CTL-SA-004" in the statement and the Rationale. |
| C3 | minor | The R3 wording is ambiguous. | n/a (critic finding) | Applied | See R3. |
| C4 | minor | "Every deletion run is recorded" does not fit policy-driven deletion. | n/a (critic finding) | Applied | See R5. |
| C5 | nit | The statement is near the limit of one testable sentence. | n/a (critic finding) | Applied | Non-PASS/FAIL detail moved to the Parameters and Rationale. |
| C6 | nit | The Rationale should name who sets legal holds. | n/a (critic finding) | Applied | Legal and compliance, in a hold register. |

**Changes made**

- Statement, old: "Records, whether held in in-scope systems or on paper and in physical archives, are kept for the period set in the retention schedule {retention_schedule} and protected during that period against loss, unauthorized change and deletion, and against access beyond what their classification allows; they are deleted or destroyed, including from backups, within {deletion_sla} after the period ends, or on a valid deletion request once no retention requirement or legal hold applies; and other in-scope information (exports, caches, uploads, temporary files) is deleted when no longer needed and at the latest after {temporary_data_max_age}."
- Statement, new: "Every category of records held in in-scope systems, on paper or in physical archives has a retention period in the approved retention schedule {retention_schedule}, based on the requirements recorded under CTL-PM-004 and on business needs; records are kept for that period, protected against loss, falsification and unauthorized deletion, with access and release limited to what their classification allows, and kept readable; when the period ends, or on a valid deletion request, they are deleted or destroyed by a method suited to their classification within {deletion_sla}, and from backups when that backup's retention expires (and again after any restore), unless a legal hold or another retention requirement applies, and evidence of each deletion is kept, including from service providers; and other in-scope information (exports, caches, uploads, temporary files; test data is CTL-SA-004) is deleted when no longer needed and at the latest after {temporary_data_max_age}."
- Parameters: "retention_schedule = the approved records retention schedule; deletion_sla = 30 days; temporary_data_max_age = 90 days" -> "retention_schedule = the approved records retention schedule, one entry per records category; deletion_sla = 30 days; temporary_data_max_age = 90 days. Accepted deletion evidence: deletion log, destruction certificate, provider confirmation, or the retention or lifecycle policy with its execution record"
- NIST: "SI-12 (to verify: SI-12(3)); AU-11" -> "SI-12; SI-12(3)"
- NIS2: "to verify" -> "(i) (asset management); GDPR Art. 5(1)(e) and Art. 17 for personal data"
- Environments: "SaaS (retention policies), Azure and AWS (lifecycle and immutability policies on storage), on-premises (backup and archive platform), Legacy (often COMPENSATING: manual deletion runs)." -> "SaaS (retention policies), Azure and AWS (lifecycle and immutability policies on storage), on-premises (backup and archive platform), Legacy (often COMPENSATING: manual deletion runs). Paper and physical archives: on-premises column, or the single Organization cell if README open question 1 is accepted."
- "Why" for A.5.33 (table row and bullet) changed: "Protection of records is the retention half: kept for the required time, integrity protected." -> "Protection of records is the retention half: every category scheduled, kept for the required time, protected against loss, falsification and unauthorized deletion, access or release, and kept readable."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: retention_schedule refined; accepted deletion evidence listed.
- Note: A.5.33 "why" (table row and bullet), Environments and Rationale changed. A.8.10 by-reference line is unchanged.

**Mapping verification.** Resolved. SI-12 and SI-12(3) hold; AU-11 dropped (CTL-AU-001 carries it); SC-28 left with CTL-SC-001; NIS2 (i) holds.

## CTL-CA-001 Independent review of information security

**Verdict.** Sound, with small wording changes. Coverage per interval, the change trigger, reporting to management and reviewer competence were missing; three of the reviewer's fixes overreached.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | minor | Coverage of "its controls" per interval is undefined. | Agree with change | Applied with change | Management system as a whole versus every control. The reviewer's 36-month cycle contradicts the app's "due for audit" rule (12 months, decided 2026-11-18); the value is now 12 months (C1). The extra high-risk rule was dropped. |
| R2 | minor | "Significant changes" has no trigger list. | Agree with change | Applied with change | Parameter significant_change_trigger, narrowed to what a tester can check (new law that changes security requirements; highest-severity incident; "core service" dropped). |
| R3 | minor | Results are not reported to management. | Agree | Applied | review_recipient = top management. |
| R4 | minor | Reviewer competence is missing. | Agree | Applied | "A competent party". |
| R5 | minor | The Rationale overclaims what an app Internal Audit evidences. | Agree with change | Applied with change | Says what the app can show and leaves the test to the statement (C2). The recipient-or-owner issue is a product owner question, not control text. |
| R6 | nit | CA-2(1) should be firm, not "to verify". | Agree | Applied | Optional CA-7(1) dropped; it is continuous monitoring (CTL-CA-003). |
| R7 | nit | The NIS2 cell could name related provisions. | Agree with change | Applied with change | Art. 20 in the same form as CTL-PM-003. Implementing Regulation 2024/2690 not added (decision 3). |
| R8 | nit | Issue body and document differ in one link. | Agree with change | Applied with change | "(#224)" added to the a5 text so both match. |
| C1 | minor | The coverage cycle must agree with the app's "due for audit" rule. | n/a (critic finding) | Applied | See R1. |
| C2 | minor | The reviewer's R5 Rationale sentence adds a test the statement does not carry, and narrows independence. | n/a (critic finding) | Applied | See R5. |
| C3 | nit | Scope words named once or twice. | n/a (critic finding) | Not applied (no change needed) | Checked only. |

**Changes made**

- Statement, old: "The information security management system and its controls are reviewed by a party independent of the area under review at least every {independent_review_interval} and after significant changes, and every nonconformity found is tracked to closure."
- Statement, new: "The information security management system and the implementation of its controls (people, processes and technologies) are reviewed by a competent party independent of the area under review, the management system as a whole at least every {independent_review_interval} and every control at least once every {control_coverage_cycle}, and also after each {significant_change_trigger}; the results are reported to {review_recipient}, and every nonconformity found is tracked to closure."
- Parameters: "independent_review_interval = 12 months" -> "independent_review_interval = 12 months; control_coverage_cycle = 12 months (the app's "due for audit" rule), or a longer risk-based cycle the organization sets; significant_change_trigger = a change of ISMS scope, a reorganization, merger or acquisition, an incident classified at the highest severity under CTL-IR-001, or a new law or regulation recorded under CTL-PM-004 that changes the security requirements; review_recipient = top management (the management body under NIS2 Art. 20)"
- NIST: "CA-2 (to verify: CA-2(1)); CA-5" -> "CA-2; CA-2(1); CA-5"
- NIS2: "(f)" -> "(f); Art. 20 (management accountability) applies as well"
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: added control_coverage_cycle, significant_change_trigger, review_recipient.
- Note: Rationale rewritten in its first sentences and (#224) added. The "why" line is unchanged.

**Mapping verification.** Resolved. CA-2, CA-2(1) and CA-5 hold; NIS2 (f) holds and Art. 20(1) supports the reporting clause.

## CTL-CA-003 Compliance with policies

**Verdict.** The two majors hold: nobody was named to do the checks that evidence A.5.4, and PM-2 was the wrong NIST mapping. The reviewer's statement had a logic slip and its in-app sentence broke the glossary.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The population of checkers is undefined, so A.5.4 is not testable. | Agree with change | Applied with change | "People manager" and the owner of every Enterprise Control and in-scope System; the population comes from the HR reporting lines (Environments). |
| R2 | major | NIST PM-2 is the wrong mapping; the crosswalk gives PL-4 and CA-2. | Agree with change | Applied with change | PM-2 dropped, CA-2 added, CA-7 stays first. PL-4 not added: this statement does not test it and CTL-PM-002 already maps it; noted in the Rationale. |
| R3 | minor | Corrective action stops at "closure"; cause, effectiveness and reporting are missing. | Agree with change | Applied with change | Cause and verified fix apply to deviations being fixed, not to accepted exceptions (C4); reporting recipients are a parameter. |
| R4 | minor | Exceptions have no approver and no expiry. | Agree | Applied | Accepted by the Risk owner; exception_max_duration = 12 months. |
| R5 | minor | The Parameters field holds an environment note, not a parameter. | Agree with change | Applied with change | Moved to Environments, covering all in-scope resources, not only cloud (C2). |
| R6 | minor | The A.5.4 reasoning does not say where the rest of A.5.4 is tested. | Agree with change | Applied with change | Cross-references corrected: signed terms before access in CTL-PS-001, CTL-PM-003 for role holders only, event reporting in CTL-IR-001; management resourcing left out. |
| R7 | minor | Deviations found here are not a source of disciplinary cases (CTL-PS-003). | Agree with change | Applied with change | Limited to confirmed policy violations by personnel. The CTL-PS-003 wording change is a follow-up for #222. |
| R8 | nit | NIS2 could name Art. 20 for A.5.4. | Agree | Applied | "(f); Art. 20(1) (management bodies oversee implementation) applies as well". |
| R9 | nit | No "in this app" sentence; "finding" clashes with the glossary. | Agree with change | Applied with change | The reviewer's sentence used avoided terms and pulled Check-ups back in; replaced (C3). "Finding" replaced by "deviation". |
| C1 | minor | "Policies, rules and standards" has no defined set. | n/a (critic finding) | Applied | The set is the CTL-PM-002 policy framework. |
| C2 | minor | The Environments note limits the CTL-CM-001 route to cloud. | n/a (critic finding) | Applied | See R5. |
| C3 | minor | The reviewer's "in this app" sentence breaks the glossary and the CA-001 split. | n/a (critic finding) | Applied | See R9. |
| C4 | minor | The reviewer's statement asks accepted exceptions to have a fix verified. | n/a (critic finding) | Applied | Fix branch and exception branch side by side. |
| C5 | nit | The A.5.4 row ends on a claim the new reasoning weakens. | n/a (critic finding) | Applied | Ends with "a separate A.5.4 control would only repeat these tests". |

**Changes made**

- Statement, old: "Managers and control owners check that the policies, rules and standards in their area are followed at least every {compliance_check_interval}, record the result, document each deviation as a finding with an owner and due date or as an approved exception with a risk acceptance, and track it to closure."
- Statement, new: "At least every {compliance_check_interval}, every people manager, for the personnel they lead, and the owner of every Enterprise Control and in-scope System, for that control or System, checks that the policies, rules and standards in the CTL-PM-002 policy framework that apply to them are followed and records the result; each deviation is either recorded with its cause, an owner and a due date and tracked until the fix is verified as effective, or accepted as an exception by its Risk owner with an expiry of at most {exception_max_duration}; and the results are reported to {compliance_report_recipients} at least every {compliance_check_interval}."
- Parameters: "compliance_check_interval = 6 months; automated policy-as-code checks count as continuous checks for cloud baselines" -> "compliance_check_interval = 6 months; exception_max_duration = 12 months; compliance_report_recipients = ISMS management review and the head of internal audit"
- NIST: "CA-7; CA-5; PM-2 (to verify)" -> "CA-7; CA-2; CA-5"
- NIS2: "(f)" -> "(f); Art. 20(1) (management bodies oversee implementation) applies as well"
- Environments: "Organization-wide; cloud baselines checked continuously through CTL-CM-001." -> "Organization-wide; managers drawn from the HR system's reporting lines. Technical compliance of in-scope resources with their configuration baseline is tested by the drift detection of CTL-CM-001 and counts as the check for that baseline."
- "Why" for A.5.4 (table row and bullet) changed: "Management responsibilities: managers requiring their people to follow the policies is evidenced by the same recorded checks, made by the same managers. A control of its own would have no other evidence." -> "Managers requiring their people to follow the policies is shown by the same recorded checks, which each people manager makes for the personnel they lead. The other duties ISO 27002 gives management are tested where their evidence lives: security responsibilities stated in signed terms before access in CTL-PS-001 (and for security role holders in CTL-PM-003), awareness and training with the manager following up anyone overdue in CTL-AT-001, and reporting of security events, including suspected policy breaches, in CTL-IR-001 (A.6.8). A separate A.5.4 control would only repeat these tests."
- "Why" for A.5.36 (table row and bullet) changed: "Compliance with policies, rules and standards: the recorded checks and the findings and exceptions register are the evidence." -> "Compliance with policies, rules and standards: the recorded checks and the register of deviations and exceptions are the evidence."
- Rationale rewritten (see a5-organizational.md).
- Note: Parameters: exception_max_duration, compliance_report_recipients added; the environment note moved out of the field.
- Note: "Why" for A.5.4 and A.5.36 (table rows and bullets), Environments and Rationale changed (decision 6).

**Mapping verification.** Resolved. CA-7, CA-2 and CA-5 hold; PM-2 dropped (it is A.5.2, on CTL-PM-003); PL-4 deliberately left on CTL-PM-002; NIS2 (f) holds and Art. 20(1) applies to A.5.4.

## Follow-ups for other issues

For #222 (A.6 people), #223 (A.7 physical) and #224 (A.8 technological):

- CTL-PS-003: change "(from incidents under CTL-IR-001 and nonconformities under CTL-CA-001)" to "(from incidents under CTL-IR-001, confirmed policy violations by personnel found under CTL-CA-003 and nonconformities under CTL-CA-001)", in the mapping row, the bullet and the #222 issue body.
- CTL-SA-002: cross-refer its threat-model trigger to the {security_relevant_change_criteria} of CTL-SA-001.
- CTL-SR-003: add "(those approved under CTL-SA-001)" where it names approved suppliers or developments.
- CTL-SC-007: add "(see CTL-SI-002)" where it refers to threat intelligence.
- The #224 issue body has the old A.8.12 "Why" line; replace it with the a5 text.
- Optional: add "(lifecycle tested under CTL-PM-002)" to the topic-specific-policy parameters of CTL-AC-006 and CTL-PE-004.
- CTL-AC-006: Rationale note on enrolment. CTL-CM-002: the inventory gains "IP-protected" and holder attributes and must include keys and badges.
- Controls that break the "primary NIST mapping first" rule in A.6 to A.8 (for example CTL-SR-003, CTL-SA-003, CTL-CM-005, CTL-PT-002, CTL-SC-006) need their NIST field reordered or their ID checked.
- Library-wide: decide whether to define "significant change" once (CTL-PM-002, CTL-PM-004 and CTL-CA-001 each use their own wording).
- Document F: CTL-SC-001 says "confidential"; align with the Sensitivity Level scale if the two are to be compared. A.8.3 under Document F's CTL-SC-003 is README question 3.

## Open questions for the product owner

Asked after the round; the product owner answered on 2026-12-04.

1. The app lets an Internal Auditor evaluate a Check-up they are the recipient or the Control Owner of (`evaluateCheckUp` checks the role only). Is that acceptable for CTL-CA-001's "independent of the area under review"? **Answer:** leave the app out of it for now. No change.
2. CTL-CM-006: infringement handling and registered-IP management were dropped from the control as out of reach of a test. **Answer:** confirmed.
3. CTL-SA-001: domain group Secure development, or Governance and assurance? **Answer:** Governance and assurance. Applied.
4. CTL-SA-001 needs an owner role that Document F lacks (head of the project management office). **Answer:** make the role an organization-defined value. Applied: the owner is now `{project_method_owner}`, with the head of the project management office as the illustrative value, and the role is no longer listed under the README's "Roles to define".
5. Cite Commission Implementing Regulation (EU) 2024/2690 across the whole library, or nowhere? **Answer:** don't cite it; NIS2 mappings stay at Art. 21(2) only. Recorded as a convention in the README.
6. Confirm the README convention that the primary NIST mapping is listed first and sets the ID family. **Answer:** yes, for now.

## Later changes

CTL-SI-003 took over paper disposal from CTL-MP-001 by product-owner decision on 2026-12-05 (A.7 open question 1). It now also tests how printed in-scope information is destroyed and the route it takes; its owner and its Annex A items are unchanged. See [2026-12-a7-review-round.md](2026-12-a7-review-round.md).

CTL-SA-001 has one owner, {project_method_owner}, by product-owner decision on 2026-12-05 (A.8 open question 6, one owner per control). The head of enterprise architecture is an evidence holder for the application security requirements. See [2026-12-a8-review-round.md](2026-12-a8-review-round.md).

The README open questions this round depended on (1, Organization cell for paper and physical archives in CTL-SI-003; 3, changes to Document F controls; 5, roles to define) were decided by the product owner on 2026-12-05. See [README.md](../README.md#product-owner-decisions). CTL-SI-003's Environments note and the head of information management mentions in a5 now follow those decisions; the Document F points from this round's follow-ups are in [document-f-feedback.md](../document-f-feedback.md).

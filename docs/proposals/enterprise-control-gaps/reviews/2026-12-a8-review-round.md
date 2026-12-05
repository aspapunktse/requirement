# Review round on the A.8 Enterprise Controls (2026-12)

Date: 2026-12-05. Issue: #224 (13 controls for ISO 27001 Annex A, theme A.8: 11 new Enterprise Controls and the extensions of Document F's CTL-AU-001 and CTL-CM-004). Method: each of the 13 controls got one reviewer sub-agent and one adversarial critic sub-agent. The critic tested the reviewer's findings and looked for new ones. A supervisor then settled conflicts and cross-control effects. The final text is in [a8-technological.md](../a8-technological.md); this file records what was found, what was changed and why.

## Supervisor decisions

1. **Default rule.** The critic's recommended final control (or extension) is the text applied, including its mapping-table "Why" cell, because it already weighs the reviewer. Where the critic disagreed with or changed a reviewer finding, the critic's position wins unless a decision below says otherwise.
2. **Scope of edits.** Only a8 and the #224 issue body changed. a5, a6, a7, `enterprise-data.js` and the README are not edited in this round (same rule as the A.5 to A.7 rounds); changes the critics suggest there are listed as follow-ups (for example the CTL-PE-003 boundary sentence, the "Availability Impact Level" wording in CTL-CP-003, and Document F cell pass criteria for CTL-AU-001 and CTL-CM-004). Each a8 control carries its own side of a boundary.
3. **NIST crosswalk.** A crosswalk sentence goes into a Rationale only where a critic confirmed it against the published text (SP 800-53 Rev. 4, Appendix H). That holds for CTL-SA-002 (A.14.2.1 and A.14.2.5), CTL-SA-003 (A.9.4.5), CTL-SA-004 (A.14.3.1 to SA-15(9), incorporated into SA-3(2)), CTL-CP-004 (A.12.1.3) and CTL-SC-006 (A.13.1.2). It is left out for CTL-SR-003 (its critic used A.14.2.7 as background only), CTL-CP-005 (its critic quoted it from memory), CTL-CA-002 (the Rev. 4 table gives AU-5*, which does not hold on the Rev. 5 text), and for CTL-CM-005, CTL-PT-002, CTL-SC-007 and the two extensions, whose critics did not cite one (A.8.23 and A.8.28 are new in 2022). The NIST mappings stand on the catalogue text. All five citations use one form, "NIST SP 800-53 Rev. 4, Appendix H, Table H-2 maps the ISO/IEC 27001:2013 predecessor ...", and sit at the end of the Rationale, not in the NIST field. That follows the CTL-SA-003 critic (C4); the CTL-SA-002, CTL-CP-004 and CTL-SC-006 critics had put the sentence in the NIST field and are overridden on placement only, so that the NIST field lists only mapped controls.
4. **Boundaries between A.8 controls are made consistent.** Where two critics gave different texts for the same boundary, the supervisor chose one and changed the other control to match:
   - **Secrets scanning**: see decision 10.
   - **Second-person review**: CTL-SA-002 tests that each released change was "reviewed by a person other than the author against {secure_coding_standard} (approval enforced on the source platform under CTL-SA-003)"; CTL-SA-003 tests the platform setting (branch protection and the bypass route). The CTL-SA-002 critic's wording (C4) is used. The CTL-SA-003 critic preferred the CTL-SA-002 reviewer's line; that preference is overridden. CTL-SR-003's supplier steps use the same words.
   - **Code built in the supplier's environment** (CTL-SA-002 and CTL-SR-003): CTL-SA-002 covers code developed in the organization's repositories and pipelines, by its own staff or by contractors. Code an outsourced developer builds in its own environment is evidenced through CTL-SR-003's supplier review and acceptance test. The CTL-SA-002 critic's sentence "for outsourced code this control tests the release records the supplier delivers under that contract" is replaced by this split, and the CTL-SA-002 statement opening says where the code is developed. This matches the CTL-SR-003 critic's Rationale.
   - **Exceptions, scope and SA-3(2)** (CTL-SA-004 and CTL-PT-002): one scope, CTL-PT-002's {masking_scope}; two registers ({test_data_exception_register}, at most 3 months, for one test; {masking_exception_register}, at most 12 months, for views, exports and other copies); the same approver wording in both; CTL-PT-002's statement carves out test data "recorded under CTL-SA-004"; SA-3(2) only on CTL-SA-004. The two critiques already agreed; no change was needed.
   - **DNS resolver and protective DNS** (CTL-SC-006 and CTL-SC-007): the resolver (DNSSEC validation, query logging) is tested under CTL-SC-006; blocking malicious domains or addresses, by protective DNS or the firewall, is tested as web filtering under CTL-SC-007. Both critics already agreed.
   - **Encryption in transit** (CTL-SC-006 and CTL-SC-001): TLS for application traffic stays with CTL-SC-001; CTL-SC-006 encrypts only the network services' own links (VPN tunnels and site-to-site links). {min_tls} is dropped.
   - **Capacity and redundancy** (CTL-CP-004 and CTL-CP-005): CTL-CP-004 covers capacity for normal operation; whether the remaining side carries the load after a failover is tested under CTL-CP-005. The CTL-CP-004 Rationale now says redundancy is scoped to "Systems at or above an Availability Impact Level threshold", not "the high-availability systems", to match the CTL-CP-005 parameter. The optional boundary sentences the two critics offered for CTL-SC-006 (SC-5(2) headroom under CTL-CP-004; a second network service or link under CTL-CP-005) were added.
   - **Copies made for an audit**: covered by CTL-CA-002, not as test data. The CTL-CA-002 critic (C4) put this in CTL-CA-002; the supervisor added the matching sentence to the CTL-SA-004 Rationale.
5. **Earlier rounds' follow-ups for A.8 are settled here.** CTL-SA-002's threat-model trigger uses CTL-SA-001's {security_relevant_change_criteria}, and its Rationale carries the CTL-AT-001 line. CTL-SR-003 has one owner and ties its population to CTL-SA-001: the A.5 follow-up "(those approved under CTL-SA-001)" is met through the Rationale's population sentence and "the security requirements approved for it under CTL-SA-001" in the statement, because the statement names no suppliers or developments to qualify (CTL-SR-003 critic, R6). CTL-SC-007 names "the threat intelligence sources of CTL-SI-002" and cites NIS2 (g) as cyber hygiene. The issue body's A.8.12 "Why" takes the current a5 text. Every NIST field lists the primary mapping first and matches the ID family, and no ID changes. The lifecycle suffix forms are "(lifecycle and acknowledgement tested under CTL-PM-002)" for policies ({secure_development_policy}, {web_filter_policy}) and "(lifecycle tested under CTL-PM-002)" for procedures and standards ({masking_standard}).
6. **One owner role per control.** CTL-SR-003 drops "with the head of software engineering"; software engineering is an evidence holder. CTL-SC-007 names the endpoint team as evidence holders, not a second owner. CTL-PT-002's owner, "Head of information management (role to define)", is not in Document F; it is kept as illustrative and asked (question 5).
7. **README open questions 1, 3, 4, 5 and 6 stay open.** Where a critic's text depends on them, the current approach is kept and the dependency noted (question 8).
8. **Product-owner questions go to this file**, in one numbered list with the choice currently applied, not into control text.
9. **Style.** Plain English, same table shape as before, valid UTF-8. The issue body shows no parameters, only the statement, the summary line, the Rationale and the mapping-table "Why"; the "Reviewed again" line goes before "Full detail".
10. **Secrets scanning.** The CTL-SA-002 critique (C1) wins: CTL-IA-002 already requires that credentials are never present in source code and tests it with repository and pipeline secret scanning. Secrets scanning is dropped from both CTL-SA-002 and CTL-SA-003, and both Rationales point to CTL-IA-002. "And blocked at release under CTL-SA-002" is removed from the CTL-SA-003 Rationale. The CTL-SA-003 critic, who wanted scanning kept in CTL-SA-002, is overridden on this point. For consistency the supervisor also took the secrets scan out of CTL-SR-003's supplier lifecycle steps and acceptance tests, and added a sentence that credentials in delivered code are tested under CTL-IA-002 once the code is in the organization's repositories.
11. **Supervisor wording changes** beyond the critics' texts: the CTL-SA-002 statement opening and Rationale sentence (decision 4); CTL-SR-003's contract terms say "the secure development policy of CTL-SA-002" (the CTL-SA-002 critic's nit) and list the same steps as CTL-SA-002 ("a threat model for security-relevant changes", "review of every change by a person other than the author", "static analysis and dependency scanning"); the CTL-CP-004 and CTL-SC-006 boundary sentences and the CTL-SA-004 audit-copy sentence (decision 4); one crosswalk form (decision 3).
12. **NIS2 lines of the extensions.** The CTL-CM-004 critic (C5) gave the issue body's extension line a NIS2 entry. CTL-AU-001's line gets one too, for symmetry: "NIS2: unchanged (A.8.17 adds no point)". The a8 NIS2 fields of both extensions keep "to verify" only where they quote Document F's own value; that is deliberate (both critics), not an open mapping of this round.

## CTL-SA-002 Secure development lifecycle

**Verdict.** The grouping of A.8.25, A.8.27 and A.8.28 holds, but the threat-model trigger was undefined, the principles and standard had no approval, secrets scanning was tested twice, nothing allowed an exception, and the NIST field missed SA-3 and SA-17.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The threat-model trigger ("significant changes") is undefined and duplicates CTL-SA-001. | Agree | Applied | Trigger is CTL-SA-001's {security_relevant_change_criteria} (decision 5). |
| R2 | major | Secrets scanning is tested here and in CTL-SA-003. | Agree with change | Applied with change | Dropped from both controls; credentials in code are CTL-IA-002 (C1, decision 10). |
| R3 | major | The lifecycle, principles and coding standard have no approval or review. | Agree | Applied | {secure_development_policy}, with the principles and the standard inside it, lifecycle and acknowledgement tested under CTL-PM-002. |
| R4 | minor | No exception path for blocking findings. | Agree with change | Applied with change | {release_exception_approver}; the exception is recorded under CTL-CM-003 and expires no later than CTL-VR-001's remediation_sla, not after 90 days (C2). |
| R5 | minor | No training deadline for new developers; "developers" is unclear for suppliers. | Agree with change | Applied with change | Everyone who authors or approves changes; the deadline counts from their first change, not from the access grant (C3). |
| R6 | minor | NIST misses SA-3 and SA-17, PL-8 is partial, enhancements are unnamed. | Agree | Applied | SA-15 first; PL-8 dropped; SA-11 enhancements and AT-3 named. Crosswalk confirmed by the critic (decision 3). |
| R7 | minor | The Rationale does not show the one test. | Agree with change | Applied with change | The sample per release is named. The outsourced-code sentence was changed by the supervisor (decision 4). |
| R8 | minor | Network configuration outside code is pulled in. | Agree | Applied | "network configuration held as code". |
| R9 | nit | The "Why" lines undersell the evidence. | Agree with change | Applied with change | "Everyone who writes or approves code" in the A.8.28 line, to match R5. |
| C1 | major | Secrets scanning duplicates CTL-IA-002, whatever happens to CTL-SA-003. | n/a (critic finding) | Applied | Decision 10. |
| C2 | minor | A 90-day release exception outlives CTL-VR-001's remediation SLA. | n/a (critic finding) | Applied |  |
| C3 | minor | A training deadline counted from the access grant needs CTL-SA-003's evidence. | n/a (critic finding) | Applied |  |
| C4 | minor | "Peer reviewed" is loose; the review and its enforcement need clear terms. | n/a (critic finding) | Applied | Wording also used for CTL-SA-003 and CTL-SR-003 (decision 4). |

**Changes made**

- Statement, old: "Every in-scope application and system component developed in-house or by an outsourced developer, including infrastructure as code, platform components, network configuration and firmware, follows the approved secure development lifecycle: its design is reviewed against {architecture_principles} (with a threat model for significant changes), every change is peer reviewed and checked against the secure coding standard by static analysis, dependency and secrets scanning in the pipeline, findings of severity {blocking_severity} block release, and developers complete secure coding training at least every {secure_coding_training_interval}."
- Statement, new: "Every in-scope application and system component, including infrastructure as code, platform components, network configuration held as code, and firmware, that is developed in the organization's repositories and pipelines, by its own staff or by an outsourced developer, follows the {secure_development_policy}: its design, when new and for every change that meets CTL-SA-001's {security_relevant_change_criteria}, is reviewed against {architecture_principles} and has a threat model; every change is reviewed by a person other than the author against {secure_coding_standard} (approval enforced on the source platform under CTL-SA-003) and checked by static analysis and dependency scanning in the pipeline; no release goes out with an open finding of severity {blocking_severity} unless a time-limited exception is approved by {release_exception_approver}; and every person who authors or approves changes in the organization's repositories completes secure coding training within {secure_coding_training_deadline} of their first change and at least every {secure_coding_training_interval}."
- Parameters: added secure_development_policy, secure_coding_standard, security_relevant_change_criteria (as in CTL-SA-001), release_exception_approver and secure_coding_training_deadline (30 days); architecture_principles is now part of the policy, with examples.
- NIST: "SA-8; SA-11; SA-15; PL-8 (to verify)" -> "SA-15; SA-3; SA-8; SA-17; SA-11; SA-11(1); SA-11(2); SA-11(4); AT-3".
- "Why" for A.8.27 and A.8.28 (table rows and bullets) rewritten to name the policy, the threat model, the second-person review and the training of everyone who writes or approves code.
- Rationale: names the one sample per release, the split with CTL-SR-003 by where the code is built, the CTL-SA-003, CTL-IA-002 and CTL-AT-001 boundaries, and the crosswalk.

**Mapping verification.** Resolved. SA-15 is primary and listed first; SA-3, SA-8, SA-17, SA-11 with (1), (2) and (4), and AT-3 hold on the Rev. 5 text. PL-8 is dropped (its crosswalk target is A.14.1.1, not an A.8.25 predecessor). The critic checked the Rev. 4 Tables H-1 and H-2; the crosswalk is cited in the Rationale. NIS2 (e) holds.

## CTL-SR-003 Outsourced development oversight

**Verdict.** A separate oversight control holds, but the contract terms were undefined, it had two owners, the NIST order did not match the SR ID, maintenance was out of scope, and "before deployment" contradicted acceptance testing in a test environment.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The contract's security terms are undefined. | Agree with change | Applied with change | {outsourced_dev_contract_terms}, following ISO 27002 8.30. The supplier lifecycle steps were aligned with CTL-SA-002 and the secrets scan removed by the supervisor (decisions 10 and 11). |
| R2 | major | NIST order does not match the SR ID. | Agree | Applied | SR-6 first. |
| R3 | major | Two owner roles. | Agree | Applied | Procurement owns; software engineering holds the acceptance evidence (decision 6, question 6). |
| R4 | minor | The supplier review has no content or follow-up. | Agree with change | Applied with change | Compliance with the terms, findings tracked to closure; the undefined "major delivery" trigger becomes "before the contract is renewed". |
| R5 | minor | Acceptance testing is undefined. | Agree with change | Applied with change | {acceptance_security_tests}, with organization-run scans (C3); the supplier's secrets scan report is not asked for (decision 10). |
| R6 | minor | The population is not anchored to CTL-SA-001. | Disagree with the fix | Applied with change | The problem is real, but a statement qualifier does not fit; the population is reconciled with CTL-SA-001's gate in the Rationale (decision 5). |
| R7 | minor | The Rationale's boundaries are missing. | Agree with change | Applied with change | Adds the A.5.20 / CTL-SR-001 boundary (C5). |
| C1 | major | "Before it is deployed" contradicts acceptance testing, which itself needs a deployment. | n/a (critic finding) | Applied | "before it goes into production use", checked against the CTL-CM-003 change record. |
| C2 | minor | Outsourced maintenance is out of scope. | n/a (critic finding) | Applied | "development or maintenance". |
| C3 | minor | Acceptance rests only on supplier reports. | n/a (critic finding) | Applied | The organization runs a dependency scan and a malicious code scan. |
| C4 | minor | The threat model is missing from the supplier's evidence. | n/a (critic finding) | Applied | In the contract terms' lifecycle steps. |
| C5 | nit | Boundary with A.5.20 under CTL-SR-001. | n/a (critic finding) | Applied | Rationale sentence. |

**Changes made**

- Statement, old: "Every outsourced development of in-scope software has a contract that sets its security requirements (including the secure development lifecycle of CTL-SA-002), the supplier's development activities are reviewed at least every {supplier_dev_review_period}, and delivered software passes acceptance testing, including security testing, before deployment."
- Statement, new: "Every outsourced development or maintenance of in-scope software has a contract, signed before work starts, that sets {outsourced_dev_contract_terms}; the supplier's compliance with those terms is reviewed at least every {supplier_dev_review_period}, with findings tracked to closure; and every delivery, before it goes into production use, passes acceptance testing against the security requirements approved for it under CTL-SA-001 and {acceptance_security_tests}, with no open finding at the blocking severity of CTL-SA-002."
- Parameters: added outsourced_dev_contract_terms and acceptance_security_tests; supplier_dev_review_period "12 months, and at each major delivery" -> "12 months, and before the contract is renewed".
- Owner: "Head of procurement and vendor risk, with the head of software engineering" -> "Head of procurement and vendor risk".
- NIST: "SA-4; SA-11 (to verify); SR-6 (to verify)" -> "SR-6 (supplier review); SA-4 (contract terms, including acceptance criteria, SA-4 i); SA-4(3) (the supplier demonstrates its development lifecycle); SA-11 (developer testing and its evidence, partial)".
- Rationale: adds the one test, the population reconciled with CTL-SA-001, the evidence holder, the split with CTL-SA-002, the CTL-IA-002 sentence and the boundaries with CTL-SR-001, CTL-SR-002, CTL-VR-002, CTL-SA-003, CTL-PS-002 and CTL-CM-006.

**Mapping verification.** Resolved. SR-6 is primary and listed first, so the SR ID holds, as for Document F's CTL-SR-001. SA-4 (including part i, acceptance criteria) and SA-4(3) hold; SA-11 holds in part. The Rev. 4 crosswalk for A.14.2.7 is not cited (decision 3). NIS2 (d) and (e) hold.

## CTL-SA-003 Source code and pipeline protection

**Verdict.** A separate access control on the source platform holds, but secrets scanning was tested in three places, second-person review was undefined and could be bypassed, non-human access was missing, and CM-5 was listed before the SA control.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Secret scanning is tested here, in CTL-SA-002 and in CTL-IA-002. | Agree with change | Applied with change | Dropped here and from CTL-SA-002; the critic wanted it kept in CTL-SA-002 and is overridden (decision 10). |
| R2 | major | Second-person review is undefined, can be bypassed and overlaps CTL-SA-002. | Agree with change | Applied with change | {protected_branches} and {protection_bypass_route}; the platform setting is tested here, the review content under CTL-SA-002. The CTL-SA-002 side uses the CTL-SA-002 critic's wording, not the reviewer's line this critic preferred (decision 4). |
| R3 | major | Non-human access (tokens, deploy keys, service connections, integrations) is not covered. | Agree | Applied |  |
| R4 | minor | "Need" has no basis; read and write are not separated. | Agree with change | Applied with change | Groups approved by the repository owner; {source_read_scope} uses the Sensitivity Level, not "information above Internal". |
| R5 | minor | No removal deadline; the review removes nothing. | Agree with change | Applied with change | {repo_access_removal_sla} aligned with CTL-AC-004's leaver_sla and CTL-AC-003's removal_sla. |
| R6 | major | A CM control is listed first under an SA ID. | Agree with change | Applied with change | SA-10 first; it holds on the Rev. 5 text for in-house developers. |
| R7 | minor | NIS2 (i) is missing. | Agree | Applied |  |
| R8 | minor | The source platform's audit log is not addressed. | Agree with change | Applied with change | Cross-reference only: CTL-AU-001's scope must include the source platform (follow-up). |
| R9 | nit | Environments cell. | Agree | Applied | Lightly trimmed. |
| R10 | nit | The "Why" line restates the title. | Agree | Applied |  |
| C1 | minor | The component list differs from CTL-SA-002's. | n/a (critic finding) | Applied | Same list, "network configuration held as code". |
| C2 | minor | Wrong enhancement: the right one is AC-6(7), not CM-5(5). | n/a (critic finding) | Applied |  |
| C3 | minor | A bypass route through an emergency change class that CTL-CM-003 does not have. | n/a (critic finding) | Applied | Bypass recorded on the source platform and reviewed afterwards; only production changes also go under CTL-CM-003 (question 7). |
| C4 | minor | The crosswalk is vaguely named and sits in the NIST field. | n/a (critic finding) | Applied | Moved to the Rationale with its table; the same placement is used across a8 (decision 3). |
| C5 | nit | The statement is at the length limit. | n/a (critic finding) | Not applied | No change needed. |

**Changes made**

- Statement, old: "Read and write access to source repositories, development tools, build pipelines and package, dependency and artifact libraries (internal registries) of every in-scope application and system component (including infrastructure as code, platform, network configuration and firmware) is limited to the people who need it and ends with their engagement, changes to protected branches require review by a second person, commits are scanned for secrets, and access is reviewed at least every {repo_access_review_period}."
- Statement, new: "Access to the source repositories, build pipelines, development tools and package, dependency and artifact libraries (internal registries) of every in-scope application and system component (including infrastructure as code, platform components, network configuration held as code, and firmware) is granted only through groups approved by each repository's owner, with write access limited to the people and pipeline identities that change that code and read access to {source_read_scope}; tokens, deploy keys, pipeline service connections and installed integrations have a recorded owner and are scoped to the repositories, pipelines and registries they serve; changes to {protected_branches} and to pipeline definitions take effect only after approval by a person other than the author, and the protection can be bypassed only through {protection_bypass_route}; and all of this access is reviewed at least every {repo_access_review_period}, with access no longer needed removed within {repo_access_removal_sla}."
- Parameters: added source_read_scope, protected_branches, protection_bypass_route and repo_access_removal_sla; repo_access_review_period stays 90 days.
- NIST: "CM-5; SA-10 (to verify)" -> "SA-10; CM-5 (incl. CM-5(4), CM-5(6)); AC-3; AC-6 (incl. AC-6(7))".
- NIS2: "(e)" -> "(e); (i)".
- Environments: cloud-hosted or self-hosted source platforms, the Azure platform column, SaaS tenant configuration kept as code, and a Legacy entry added.
- "Why" for A.8.4 (table row and bullet) rewritten to name the evidence.
- Rationale: rewritten for the second-person review split, CTL-IA-002 (decision 10, "and blocked at release under CTL-SA-002" removed), the CTL-AC-003 and CTL-AC-004 boundaries, CTL-AU-001 scope, the SA ID and the crosswalk.

**Mapping verification.** Resolved. SA-10 is primary and listed first, so the SA ID stays. CM-5 with (4) and (6), AC-3 and AC-6 with (7) hold; CM-5(5) does not apply. The critic confirmed the Rev. 4 Table H-2 entry for A.9.4.5; cited in the Rationale. NIS2 (e) and (i) hold.

## CTL-CM-005 Separation of environments

**Verdict.** The control holds, but the NIST order did not match the CM ID, testing before production and the emergency route were missing, and the network clause could not pass or fail.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | NIST order does not match the CM ID; SA-3(1) does not fit. | Agree with change | Applied with change | CM-4(1) first; SA-3(1) dropped because the statement does not test the protection of pre-production; asked (question 1). |
| R2 | major | Testing before production is missing. | Agree | Applied |  |
| R3 | minor | "No general or uncontrolled network path" cannot pass or fail. | Agree with change | Applied with change | Deny rule except the authenticated deployment channel; not tied to CTL-SC-002's rule base in the statement, to keep one evidence source. |
| R4 | minor | Developer access has no scope and no exception route. | Agree with change | Applied with change | {development_roles} from the CTL-AC-005 role model; standing write or administrative access only; time-bound access under CTL-AC-001. |
| R5 | minor | The Rationale's boundaries are missing. | Agree with change | Applied with change | Non-production in CTL-CM-001, CTL-VR-001 and CTL-AU-001 is stated as a dependency, not as Document F's reading. |
| R6 | nit | The "Why" line restates the item. | Agree with change | Applied with change | Names the evidence. |
| R7 | nit | Domain group. | Agree | Not applied | No change; README open question 4. |
| C1 | major | "Changes reach production only through the pipeline" contradicts emergency changes. | n/a (critic finding) | Applied | Emergency changes with time-bound access, recorded and approved under CTL-CM-003 (question 7). |
| C2 | minor | AC-5 would duplicate CTL-AC-005. | n/a (critic finding) | Applied | AC-5 stays with CTL-AC-005; Rationale sentence. |
| C3 | minor | Protecting non-production is an open dependency. | n/a (critic finding) | Applied | Rationale sentence; question 1. |

**Changes made**

- Statement, old: "Development, test and production environments of in-scope systems are separated into different subscriptions, accounts or networks with no general or uncontrolled network path from non-production into production (only a narrowly scoped, authenticated deployment channel for the pipeline), production credentials are not stored in non-production, changes reach production only through the pipeline's promotion step, and standing access to production for developers is not granted."
- Statement, new: "Development, test and production environments of in-scope systems are separated into different subscriptions, accounts or networks, with network traffic from non-production into production denied except the pipeline's authenticated deployment channel; production credentials are not stored in non-production; changes reach production only through the pipeline's promotion step after passing in a test environment, except emergency changes made with time-bound access and recorded and approved under CTL-CM-003; and people in {development_roles} have no standing write or administrative access to production (time-bound access is granted under CTL-AC-001)."
- Parameters: "none" -> development_roles = developers, testers and contractors on development teams, as roles in the CTL-AC-005 role model.
- NIST: "SA-3(1); CM-4(1) (to verify)" -> "CM-4(1); CM-5".
- "Why" for A.8.31 (table row and bullet) rewritten to name the evidence.
- Rationale: adds the boundaries with CTL-CM-003, CTL-SA-003, CTL-IA-002, CTL-SC-002, CTL-AC-001, CTL-AC-005, CTL-CM-001, CTL-VR-001, CTL-AU-001 and CTL-CM-004, and why SA-3(1) is not mapped.

**Mapping verification.** Resolved. CM-4(1) (changes tested in a separate environment) is primary and listed first, so the CM ID holds; CM-5 holds for access restrictions on production. SA-3(1) is not mapped (question 1). No crosswalk cited. NIS2 (e) holds.

## CTL-SA-004 Test information

**Verdict.** A separate test-data control holds, but the deletion clause targeted the wrong data, real data had no per-copy approval or record, "production-level access control" was partial, and the exception had no evidence source.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The deletion clause targets all test data, and the parameter name is wrong. | Agree with change | Applied with change | Real data deleted when the test ends; other production copies renewed by {test_copy_max_age}; synthetic data has no age limit. |
| R2 | major | No authorisation or record for each copy of real data. | Agree with change | Applied with change | One entry per copy in {test_data_exception_register} (C2). |
| R3 | major | "Production-level access control" covers only part of the protection. | Agree with change | Applied with change | "Protected at the level of the live data", with access, encryption and logging named. |
| R4 | minor | The DPIA applies only to personal data; "confidential" is not a Sensitivity Level. | Agree with change | Applied with change | Scope is CTL-PT-002's {masking_scope}; DPIA where GDPR Art. 35 requires one (question 2). |
| R5 | minor | No approver or maximum duration. | Agree with change | Applied with change | Same approver as CTL-PT-002; at most 3 months. |
| R6 | minor | "Project team" cannot be tested. | Agree with change | Applied with change | The people the exception names, or the people the System owner approves for that environment. |
| R7 | minor | Environments. | Agree | Applied | Column order starts with SaaS. |
| R8 | minor | SI-12 is too general. | Agree with change | Applied with change | SI-12(2) only; SI-12(3) does not hold (C1). |
| R9 | minor | The Rationale's boundaries and crosswalk. | Agree with change | Applied with change | "Incorporated into" SA-3(2); crosswalk confirmed against Rev. 4 Appendix H (decision 3). |
| R10 | nit | "Why" prefix. | Agree | Applied with change | Prefix kept; the line was rewritten for C3. |
| C1 | minor | SI-12(3) is misread and would duplicate CTL-SI-003. | n/a (critic finding) | Applied |  |
| C2 | major | The exception has no evidence source. | n/a (critic finding) | Applied | {test_data_exception_register}. |
| C3 | minor | The reviewer's "Why" ("deletion of all test data") contradicts the statement. | n/a (critic finding) | Applied |  |
| C4 | minor | The scope is defined twice (here and in CTL-PT-002). | n/a (critic finding) | Applied | One scope, CTL-PT-002's (decision 4). |
| C5 | nit | Grouping check. | n/a (critic finding) | Not applied | No change needed. |

**Changes made**

- Statement, old: "Test data for in-scope systems is synthetic or masked under CTL-PT-002, real personal or confidential data is used in testing only with an approved exception that includes a data protection impact assessment and production-level access control, access to test data is limited to the project team, and test data is deleted when no longer needed or at least every {test_data_refresh_period}."
- Statement, new: "Test data for in-scope systems is synthetic or masked under CTL-PT-002; data that CTL-PT-002 requires to be masked is used unmasked in testing only under a time-limited exception recorded in {test_data_exception_register} for that copy, and the copy is protected at the level of the live data (access limited to the people the exception names, encryption at rest and access logging as in production) and deleted when that test ends and at the latest when the exception expires; every other copy of production data in a test environment is accessible only to the people the System owner approves for that environment and is replaced with a new copy or deleted at least every {test_copy_max_age}."
- Parameters: test_data_refresh_period (6 months) -> test_copy_max_age (6 months); added test_data_exception_register.
- NIST: "SA-3(2); SI-12 (to verify)" -> "SA-3(2); SI-12(2)".
- NIS2: "(e) (to verify)" -> "(e)".
- Environments: SaaS full-copy sandboxes as C, Azure platform n/a, column order.
- "Why" for A.8.33 (table row and bullet) rewritten for selection, protection and deletion.
- Rationale: adds the crosswalk, the shared scope and exceptions with CTL-PT-002, the reasons for the age limits, the boundaries with CTL-CM-005, CTL-AC-003, CTL-SC-001 and CTL-SI-003, and the audit-copy sentence (decision 4).

**Mapping verification.** Resolved. SA-3(2) (use of live data: approve and document, protect at the live data's level) is primary and listed first, so the SA ID holds. SI-12(2) holds in part (personal data only). The critic confirmed the Rev. 4 Appendix H entry for A.14.3.1 (SA-15(9), incorporated into SA-3(2) in Rev. 5); cited in the Rationale. NIS2 (e) holds.

## CTL-PT-002 Data masking

**Verdict.** One masking standard for views, exports and copies holds, but its exception clashed with CTL-SA-004's, backups and replicas would fail, the role model and legal link were missing, and the owner fitted only the personal-data half.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Conflicts with CTL-SA-004's exception. | Agree with change | Applied with change | {masking_exception_register}; test data excepted under CTL-SA-004 (decision 4). |
| R2 | major | Backups and replicas would fail. | Agree with change | Applied with change | Backups, recovery replicas and restore tests excepted. |
| R3 | major | No fixed PASS/FAIL reference; no link to access control or legal obligations. | Agree with change | Applied with change | Real values only to roles in the CTL-AC-005 role model; the standard takes account of CTL-PM-004. |
| R4 | minor | Reversal of pseudonymisation is not addressed. | Agree with change | Applied with change | Mapping tables and token vaults kept apart; keys under CTL-SC-004. |
| R5 | minor | SA-3(2) belongs to CTL-SA-004; the first entry is not PT. | Agree | Applied | PT-2 (b) first. |
| R6 | minor | "Confidential" is not a Sensitivity Level. | Agree | Applied | {masking_scope}. |
| R7 | minor | NIS2 (i) is missing. | Agree with change | Applied with change | GDPR note in the a5 form. |
| R8 | minor | The DPO as owner fits only half the scope. | Agree | Applied | Head of information management (question 5). |
| R9 | nit | Environments. | Agree with change | Applied with change |  |
| C1 | major | Exports contradict the copies clause. | n/a (critic finding) | Applied | An export by an approved role counts as a view; sending it out is CTL-SC-005. |
| C2 | minor | Two approvers for the standard. | n/a (critic finding) | Applied | CISO approves after consulting the DPO. |
| C3 | minor | Exceptions cover copies only. | n/a (critic finding) | Applied | Views, exports and copies. |
| C4 | minor | Key protection overlaps CTL-SC-004. | n/a (critic finding) | Applied |  |
| C5 | nit | Statement length. | n/a (critic finding) | Not applied | No change needed. |
| C6 | nit | The issue body should follow the new text. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Personal and confidential data is masked, pseudonymised or tokenised under the masking standard {masking_standard} wherever a role or environment does not need the real values: in production views and exports, and in every copy made out of production."
- Statement, new: "Personal data and other information within {masking_scope} is masked under the masking standard {masking_standard}, which takes account of the obligations recorded under CTL-PM-004: production views and exports show real values only to roles approved to see them in the role model under CTL-AC-005; every copy placed outside production, such as in a development, test, analytics, training or support environment, holds masked values, except backups, recovery replicas and restore tests; the mapping tables and token vaults that can reverse pseudonymisation or tokenisation are kept apart from the masked data and open only to those roles; and any view, export or copy that departs from this is covered by an exception recorded in {masking_exception_register} or, for test data, recorded under CTL-SA-004."
- Parameters: added masking_scope and masking_exception_register; masking_standard now names its approver, its contents, the re-identification check and the keys, with "(lifecycle tested under CTL-PM-002)".
- Owner: "Data protection officer" -> "Head of information management (role to define)".
- NIST: "SA-3(2); SI-19 (to verify)" -> "PT-2 (b), partial; SI-19 (incl. SI-19(4)); AC-3".
- NIS2: "n/a (GDPR Art. 25 and Art. 32 pseudonymisation)" -> "(i) (access control policies); GDPR Art. 25(1) and Art. 32(1)(a) for personal data".
- Environments: rewritten per column for views, exports and copies.
- "Why" for A.8.11 (table row and bullet) rewritten to name the role model, legal obligations and reversal.
- Rationale: rewritten for the role model and obligations, exports, the CTL-SA-004 split, the backup exclusion, keys, the owner and the PT ID.

**Mapping verification.** Resolved. PT-2 (b) is listed first, partial, so the field matches the PT ID (Document F's CTL-PT-001 precedent); SI-19 with (4) is the closest NIST control; AC-3 holds for role-based access to real values. SA-3(2) moved to CTL-SA-004. No crosswalk cited. NIS2 (i) holds; GDPR named as other articles.

## CTL-CP-004 Capacity management

**Verdict.** The control holds, but nothing required adjustment before a shortfall, people and facility capacity were missing, "acted on" and "sustained" could not be tested, and bandwidth and cloud quotas were absent.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Forecasts are reviewed but nothing is adjusted before a shortfall. | Agree with change | Applied with change | An action with an owner and a due date before each projected shortfall, allowing for lead time. |
| R2 | major | People and facility capacity are missing. | Agree with change | Applied with change | Operations staff and on-premises rack space, power and cooling demand; general office space left out (question 3). |
| R3 | minor | "Acted on" and "sustained" cannot be tested. | Agree with change | Applied with change | Alerts resolved by adding capacity, reducing demand or an accepted exception (C2); thresholds no looser than {capacity_threshold} (C1). |
| R4 | minor | Bandwidth and cloud quotas are missing. | Agree | Applied |  |
| R5 | minor | NIST mappings are partial; AU-4 is missing. | Agree with change | Applied with change | All three marked partial with their reason; crosswalk confirmed (decision 3). |
| R6 | minor | "Why" line and Rationale. | Agree with change | Applied with change |  |
| R7 | nit | Behaviour. | Agree | Not applied | DETECTIVE kept. |
| C1 | minor | Per-system thresholds contradict one fixed threshold. | n/a (critic finding) | Applied | "No looser than". |
| C2 | minor | Who accepts an exception. | n/a (critic finding) | Applied | The system's owner. |
| C3 | minor | The forecast is of demand, not supply. | n/a (critic finding) | Applied | Facilities owns adding supply (CTL-PE-003 boundary). |
| C4 | nit | NIS2 (c) is short. | n/a (critic finding) | Applied | (c) kept, "to verify" removed. |

**Changes made**

- Statement, old: "Resource use of in-scope systems is monitored against thresholds set at {capacity_threshold}, alerts are acted on within {capacity_alert_sla}, and capacity forecasts are reviewed at least every {capacity_review_period}."
- Statement, new: "Every in-scope system's resource use (compute, memory, storage, network bandwidth, licences and cloud service quotas) is monitored against thresholds set per system by business criticality, no looser than {capacity_threshold}; each threshold alert is resolved within {capacity_alert_sla} by adding capacity, reducing demand or recording an exception accepted by the system's owner; and a capacity review at least every {capacity_review_period} forecasts demand over {capacity_forecast_horizon}, including the operations staff needed to run the systems and, at on-premises sites, the rack space, power and cooling the IT equipment will need, and records for every projected shortfall an action with an owner and a due date that, allowing for procurement lead time, falls before the shortfall."
- Parameters: capacity_threshold names bandwidth and quotas and when "sustained" applies; added capacity_forecast_horizon (12 months).
- NIST: "CP-2(2); SC-5(2) (to verify)" -> "CP-2(2); SC-5(2); AU-4, all partial: CP-2(2) for contingency operations, SC-5(2) for flooding, AU-4 for log storage".
- NIS2: "(c) (to verify)" -> "(c)".
- Environments: quotas, autoscaling limits and on-premises facility demand added.
- "Why" for A.8.6 (table row and bullet) rewritten.
- Rationale: adds the CTL-CP-005 boundary (decision 4), the CTL-PE-003, CTL-SI-003, CTL-SC-006, CTL-AU-001 and CTL-SR-001 boundaries, and the crosswalk.

**Mapping verification.** Resolved. CP-2(2) is listed first, so the CP ID holds; all three mappings are partial and say why. The critic confirmed the Rev. 4 Table H-2 entry for A.12.1.3; cited in the Rationale. NIS2 (c) holds.

## CTL-CP-005 Redundancy of information processing facilities

**Verdict.** The split from CTL-CP-003 holds, but the availability requirement had no yardstick, the failover test had no pass criterion, network redundancy and dependencies were missing, and the term "availability class" is not a domain term.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The availability requirement is not recorded. | Agree with change | Applied with change | No second requirement: the yardstick is the recovery time objective of the business services the System supports. |
| R2 | major | The failover test has no pass criterion. | Agree with change | Applied with change | Resumed within the RTO and carried normal load (C2); no retest SLA. |
| R3 | minor | Network redundancy and dependencies are missing. | Agree with change | Applied with change | Duplicated network devices and provider links; network engineering as evidence holder (C1). |
| R4 | minor | The CTL-PE-003 boundary is one-sided. | Agree with change | Applied with change | Rationale states both sides; the CTL-PE-003 wording is a follow-up. |
| R5 | minor | "Availability class" is not the domain term. | Agree | Applied | Availability Impact Level, minimum High. |
| R6 | minor | PREVENTIVE, not PROACTIVE. | Agree | Applied |  |
| R7 | minor | Loss of redundancy goes unnoticed. | Disagree | Not applied | It would add a second evidence source and lengthen a statement already at the limit. |
| R8 | nit | The "Why" line restates the title. | Agree with change | Applied with change |  |
| R9 | nit | Environments. | Agree with change | Applied with change | SaaS cell says what CTL-SR-001 actually tests. |
| C1 | minor | Network redundancy brings in a second owner. | n/a (critic finding) | Applied | Network engineering holds the evidence. |
| C2 | minor | The remaining side must carry the load. | n/a (critic finding) | Applied | Also the CTL-CP-004 boundary (decision 4). |
| C3 | minor | The issue body and CTL-CP-004 use the old wording. | n/a (critic finding) | Applied | Decision 4. |
| C4 | nit | The crosswalk was quoted from memory. | n/a (critic finding) | Applied | Not cited (decision 3). |

**Changes made**

- Statement, old: "Every in-scope system with availability class {availability_class} or higher runs with redundancy that meets its availability requirement (zone or region redundancy, clustering, health-checked load balancing), and its failover is tested at least every {failover_test_interval}."
- Statement, new: "Every in-scope system with an Availability Impact Level of {availability_class} or higher has a redundancy design that lists each single point of failure in its processing, storage and network connections, the services it depends on included, and for each either the redundancy that removes it (zone or region redundancy, a second site, clustering, health-checked load balancing, duplicated network devices and provider links) or an exception accepted by the System's owner; that redundancy is in place as designed; and failover is tested at least every {failover_test_interval}, and in the latest test the service resumed within the recovery time objective of the business services it supports and carried its normal load."
- Parameters: availability_class "high" -> High on the Availability Impact Level scale, set as the Control's minimum; failover_test_interval adds "in production or a production-equivalent environment".
- Behaviour: "PROACTIVE" -> "PREVENTIVE".
- NIST: "CP-7; SC-36 (to verify)" -> "CP-7; SC-36; SI-13(5); CP-8".
- Environments: rewritten per column with evidence holders.
- "Why" for A.8.14 (table row and bullet) rewritten.
- Rationale: adds systems below the threshold, CP-7 c, the CTL-CP-003, CTL-PE-003, CTL-SC-006 and CTL-CP-004 boundaries, and network engineering.

**Mapping verification.** Resolved. CP-7 is primary and listed first; SC-36, SI-13(5) (failover) and CP-8 (telecommunications services) hold. No crosswalk cited (decision 3). NIS2 (c) holds.

## CTL-SC-006 Network service security

**Verdict.** A new control holds, but its encryption clause duplicated CTL-SC-001, "monitored" had no test, a parameter re-tested CTL-SR-001 and CTL-SC-007, and the NIST field did not put an SC control first.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The encryption clause duplicates CTL-SC-001. | Agree with change | Applied with change | TLS clause and {min_tls} dropped; only VPN tunnels and site-to-site links (decision 4). |
| R2 | major | "Monitored" has no test; service levels are not monitored. | Agree with change | Applied with change | Service levels and operation monitored, reviewed every {network_service_review_period}; configuration drift is CTL-CM-001 (C3). |
| R3 | minor | The parameter re-tests CTL-SR-001 and CTL-SC-007. | Agree with change | Applied with change | Provider report and protective DNS dropped from the baseline. |
| R4 | major | The NIST field breaks primary-first. | Agree with change | Applied with change | SC-7(4) first, partial. |
| R5 | minor | SC-20 is wrong; CA-3 is missing. | Agree with change | Applied with change | SC-21 for validation; CA-3 added (C5); DNSSEC signing asked (question 4). |
| R6 | minor | NIS2 is unresolved. | Agree | Applied | (d); (e); (h). |
| R7 | minor | Environments. | Agree with change | Applied with change |  |
| R8 | minor | "Why" line and Rationale boundaries. | Agree with change | Applied with change |  |
| R9 | nit | DDoS is listed twice. | Agree | Applied | Doubled DNSSEC validation removed as well. |
| C1 | minor | "Firewall threat-intelligence mode" re-tests CTL-SC-007. | n/a (critic finding) | Applied |  |
| C2 | minor | The last clause cannot be tested. | n/a (critic finding) | Applied |  |
| C3 | minor | Monitoring overlaps CTL-CM-001. | n/a (critic finding) | Applied | Rationale sentence. |
| C4 | nit | The record for a provided service. | n/a (critic finding) | Applied | The agreement's service description can serve. |
| C5 | nit | CA-3's Rev. 5 descriptor. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Every network service used by in-scope systems, provided or in-house (connectivity, DNS, DDoS protection, VPN, firewall service, service-to-service connections), has documented security requirements and service levels, the security features required by {network_service_baseline} are enabled and monitored, and connections to and from these services are authenticated and protected with current, protocol-appropriate encryption: TLS {min_tls} or higher for APIs, databases, message queues and other TLS-capable services, and the equivalent for other protocols (for example IPsec or WireGuard for VPN, DNS over TLS or DNS over HTTPS for DNS queries, with DNSSEC validation for the integrity of DNS answers)."
- Statement, new: "Every network service used by in-scope systems, provided or in-house (internet and WAN connectivity, DNS, VPN and firewall services), has a record of its security requirements and service levels, has the security features required by {network_service_baseline} enabled, including authentication and encryption of VPN tunnels and site-to-site links, and has its service levels and the operation of those features monitored, with the results reviewed at least every {network_service_review_period}."
- Parameters: network_service_baseline rewritten (DDoS, VPN authentication and encryption, resolvers with DNSSEC validation and query logging, route filtering); min_tls dropped; added network_service_review_period (3 months).
- NIST: "SA-9; SC-5; SC-20 (to verify)" -> "SC-7(4) (...; partial ...); SC-5 (...); SC-21 (...); SA-9 (...); CA-3 (...)".
- NIS2: "to verify" -> "(d); (e); (h)".
- Environments: hub services named, workload endpoints, Legacy.
- "Why" for A.8.21 (table row and bullet) rewritten.
- Rationale: adds the provided-service record, CTL-SR-001, CTL-SR-002, CTL-CM-001, CTL-SC-001, CTL-AC-006, CTL-SC-007, CTL-CP-004 and CTL-CP-005 boundaries (decision 4), and the crosswalk.

**Mapping verification.** Resolved. SC-7(4) is primary and listed first (partial: its traffic-flow parts are CTL-SC-002); SC-5, SC-21, SA-9 and CA-3 hold. SC-20 is not mapped (question 4). The critic confirmed the Rev. 4 Table H-2 entry for A.13.1.2; cited in the Rationale. NIS2 (d), (e) and (h) hold.

## CTL-SC-007 Web filtering

**Verdict.** The control holds, but its rules were not stated or governed, two categories were missing, there was no exception process, the threat-intelligence clause was not measurable, and SI-3 did not fit.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The filtering rules are not stated or governed. | Agree with change | Applied with change | {web_filter_policy} in the acceptable use rules, with the policy suffix. |
| R2 | minor | Upload and illegal-content categories are missing. | Agree | Applied |  |
| R3 | minor | No exception process. | Agree | Applied | Reasoning corrected: SC-7(5) does not require documented exceptions. |
| R4 | minor | The threat-intelligence clause is not measurable and has no CTL-SI-002 link. | Agree with change | Applied with change | Feeds from CTL-SI-002's sources under its ingestion rule (decision 5). |
| R5 | minor | NIS2 form. | Agree | Applied | (g) as cyber hygiene. |
| R6 | minor | SI-3 is wrong; two mappings are missing. | Agree with change | Applied with change | SC-7(5) and SI-4(4); SC-7(8) partial. |
| R7 | minor | Environments. | Agree with change | Applied with change | "Endpoint fleet" kept as in a7 (C1). |
| R8 | nit | Server egress should apply the block list. | Agree | Applied |  |
| R9 | nit | The "Why" line. | Agree with change | Applied with change |  |
| R10 | nit | Rationale boundaries. | Agree with change | Applied with change |  |
| C1 | minor | The endpoint form in Environments and Legacy. | n/a (critic finding) | Applied |  |
| C2 | nit | The endpoint team as evidence holder. | n/a (critic finding) | Applied | Decision 6. |
| C3 | nit | The issue body should follow the new text. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Web access from managed devices to the categories and indicators listed in {web_filter_policy} is blocked on and off the corporate network, every in-scope server (production and non-production, including build agents) reaches the internet only through egress filtering, with production limited to allowlisted destinations and unexpected outbound connections alerted, and the block list is updated from threat intelligence within {web_filter_update_age}."
- Statement, new: "Web access from managed devices, on and off the corporate network, to the categories and indicators listed in {web_filter_policy} is blocked, with exceptions approved, recorded with a business reason and expiring within {web_filter_exception_max}; every in-scope server (production and non-production, including build agents) reaches the internet only through egress filtering that applies the block list, with production limited to destinations on an approved allowlist and unexpected outbound connections alerted; and the block list takes in the indicator feeds from the threat intelligence sources of CTL-SI-002, under its approved ingestion rule, at least every {web_filter_update_age}."
- Parameters: web_filter_policy rewritten as the rules in the acceptable use rules, with categories added; added web_filter_exception_max (90 days).
- NIST: "SC-7 (to verify: SC-7(8)); SI-3 (to verify)" -> "SC-7; SC-7(8) (partial: ...); SC-7(5) (production egress allowlist); SI-4(4)".
- NIS2: "(g) (to verify)" -> "(g) (basic cyber hygiene; the training half of (g) is CTL-AT-001)".
- Environments: endpoint fleet and servers per column.
- "Why" for A.8.23 (table row and bullet) rewritten.
- Rationale: adds the evidence holders and the CTL-SC-006, CTL-SC-002, CTL-AU-002, CTL-AT-001 and CTL-AC-006 boundaries.

**Mapping verification.** Resolved. SC-7 is primary and listed first; SC-7(8) holds in part, SC-7(5) for the production allowlist, SI-4(4) for unexpected outbound connections. SI-3 is dropped. No crosswalk (A.8.23 is new in 2022). NIS2 (g) holds.

## CTL-CA-002 Protection of systems during audit testing

**Verdict.** A separate control owned by internal audit holds, but "read-only where possible" could not be tested, copies of data were not covered, it kept its own log retention next to CTL-AU-001, and authenticated security tests would fail the read-only clause.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | "Read-only where possible" cannot be tested. | Agree with change | Applied with change | Read-only, or a recorded fallback: an administrator acts for the assessor, an isolated copy, or test accounts named in the plan (C1). |
| R2 | major | Copies of data are not covered. | Agree | Applied |  |
| R3 | minor | The population boundary. | Agree | Applied |  |
| R4 | minor | Plan content; assessor devices. | Agree with change | Applied with change | The plan sets the security requirements for the devices used. |
| R5 | minor | Log retention duplicates CTL-AU-001. | Agree | Applied | {audit_log_retention} dropped. |
| R6 | minor | The availability window has no value. | Agree | Applied | {availability_test_window}. |
| R7 | minor | Owner role and independence. | Agree with change | Applied with change | Owner kept; no independence sentence (optional CTL-CA-001 follow-up). |
| R8 | minor | NIST is incomplete; CA-2 is partial. | Agree with change | Applied with change | AC-2 partial, not AC-2(2) (C2). |
| R9 | nit | "System's owner". | Agree | Applied |  |
| R10 | nit | Cloud environments. | Agree | Applied |  |
| R11 | nit | Boundary with CTL-AC-001. | Agree | Applied |  |
| C1 | major | The R1 clause fails authenticated security tests. | n/a (critic finding) | Applied | Test accounts named in the plan, as CA-8 rules of engagement. |
| C2 | minor | AC-2(2) claims automation. | n/a (critic finding) | Applied |  |
| C3 | nit | The Rev. 4 crosswalk gives AU-5*, which does not hold. | n/a (critic finding) | Applied | Not cited (decision 3). |
| C4 | nit | Boundary with CTL-SA-004 for audit copies. | n/a (critic finding) | Applied | Both Rationales (decision 4). |

**Changes made**

- Statement, old: "Every audit test and other assurance activity on in-scope operational systems (including security tests, auditor queries and assessment tools) runs under a plan agreed with the system owner before it starts, uses dedicated, time-limited and read-only access where possible, schedules tests that can affect availability in an agreed window, is logged and its activity log kept after the audit for {audit_log_retention}, and has its access removed when it ends."
- Statement, new: "Every audit test and other assurance activity that accesses an in-scope operational system (internal and external audits, security tests under CTL-VR-002, auditor queries and assessment tools) runs under a plan agreed with the System's owner before it starts that sets its scope, tools and access and the security requirements for the devices used; uses dedicated, time-limited access that is read-only, or, where the plan records why read-only access is not enough, is run by an administrator of the System on the assessor's behalf, on an isolated copy, or, for a security test, with test accounts named in the plan; runs tests that can affect availability only in {availability_test_window}; is logged on the central log platform under CTL-AU-001; and when it ends has its access removed and its copies of data deleted, or kept as audit evidence with the same protection as the source."
- Parameters: audit_log_retention (12 months) dropped; added availability_test_window.
- NIST: "CA-2 (to verify); CA-8 (rules of engagement for penetration tests)" -> "CA-2 (partial: ...); CA-8 (...); AC-6 (...); AC-2 (partial: ...)".
- NIS2: "(f) (to verify)" -> "(f)".
- Environments: logs and the providers' testing rules added.
- "Why" for A.8.34 (table row and bullet) rewritten.
- Rationale: adds the population, evidence holders, question-only Internal Audits, test accounts, CTL-AC-001 and CTL-SA-004.

**Mapping verification.** Resolved. CA-2 is listed first (partial: external audits are outside its scope), so the CA ID holds; CA-8, AC-6 and AC-2 (partial) hold. No crosswalk cited (decision 3). NIS2 (f) holds.

## CTL-AU-001 Centralized security logging (extension)

**Verdict.** Extending CTL-AU-001 holds, but the statement could not be met for provider-managed clocks, drift had no PASS/FAIL, the "Why" argued from the NIST family, and the time source had no redundancy.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Provider-managed clocks cannot meet the statement. | Agree with change | Applied with change | Managed clocks are synchronised; for provider-managed clocks the source is recorded and late timestamps flagged, in every column (C3). |
| R2 | minor | Time representation. | Agree | Applied | UTC or a UTC offset (AU-8 b). |
| R3 | minor | Drift has no PASS/FAIL; the "Why" argues from the NIST family. | Agree with change | Applied with change | "Kept within {max_clock_drift} of it"; the "Why" uses the grouping rule. |
| R4 | minor | Population: network devices, physical systems, containers. | Disagree (except dropping "containers") | Applied with change | "Containers" dropped; no PE systems named, coverage sentence in the Rationale (C1). |
| R5 | minor | Time source redundancy. | Agree with change | Applied with change | Two independent authoritative upstream sources. |
| R6 | minor | NIST, SC-45(1). | Agree | Applied |  |
| R7 | minor | NIS2. | Agree with change | Applied with change | No point added; (b) likely, subject to README open question 3. |
| C1 | major | Naming physical systems strains the grouping rule. | n/a (critic finding) | Applied |  |
| C2 | minor | The agent's offset does not show the source. | n/a (critic finding) | Applied | Reference source and offset forwarded together. |
| C3 | minor | PaaS clocks are provider-managed. | n/a (critic finding) | Applied |  |
| C4 | minor | The Legacy cell test was misstated. | n/a (critic finding) | Applied | A recorded manual clock check. |
| C5 | nit | Granularity versus accuracy. | n/a (critic finding) | Applied |  |

**Changes made**

- Proposed statement, old: "The clock of every in-scope system (operating systems, containers, appliances and applications) is synchronised to {time_source} with drift monitored and kept within {max_clock_drift}, and security-relevant events are sent to the central log platform within {log_latency} with those timestamps, and retained for {log_retention} with integrity protection."
- Proposed statement, new: "The clock of every in-scope system the organization manages is synchronised to {time_source} and kept within {max_clock_drift} of it, and for services whose clock the provider manages the provider's time source is recorded and events timestamped later than their arrival on the platform are flagged; security-relevant events of every in-scope system are sent to the central log platform within {log_latency}, with timestamps in UTC or carrying their UTC offset, and retained for {log_retention} with integrity protection."
- Added parameters: time_source adds two independent authoritative upstream sources; max_clock_drift stays 1 second.
- NIST: "adds AU-8; SC-45 (to verify)" -> "adds AU-8; SC-45; SC-45(1)".
- NIS2: "unchanged (to verify)" -> "unchanged (Document F: to verify); A.8.17 adds no point, and (b) is the likely value, subject to README open question 3". The remaining "to verify" is Document F's own value (decision 12).
- Environments: new row per column.
- "Why" for A.8.17 (table row and bullet) rewritten on the grouping rule.
- Rationale: rewritten for reference source and offset, provider-managed clocks and coverage.

**Mapping verification.** Resolved. AU-8, SC-45 and SC-45(1) hold on the Rev. 5 text. No crosswalk cited. NIS2: no point added; Document F's base value is still open (question 8).

## CTL-CM-004 Approved software and images (extension)

**Verdict.** Extending CTL-CM-004 holds, but the utilities were not listed, "separate elevated credentials" conflicted with CTL-AC-001, logging had no place, and built-in tools stayed enabled.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The utilities are not listed. | Agree with change | Applied with change | {privileged_utilities} flagged in {approved_catalog}; only programs that run on a system. |
| R2 | major | "Separate elevated credentials" conflicts with CTL-AC-001. | Agree with change | Applied with change | Dropped; {privileged_utility_groups} are privileged roles under CTL-AC-001. |
| R3 | minor | Logging has no place. | Agree with change | Applied with change | Use recorded as a security-relevant event for CTL-AU-001; this control checks the event source on sampled systems (C1). |
| R4 | minor | The clause is hard to read; built-ins stay enabled. | Agree with change | Applied with change | "Installed or enabled only on the systems named for them" (C4). |
| R5 | minor | Base AC-6 instead of the enhancements. | Agree | Applied | AC-6(9) and AC-6(10). |
| R6 | minor | NIS2. | Agree with change | Applied with change | Adds (i); Document F's own value stays "to verify". |
| R7 | minor | The "Why" and Rationale overstate the shared mechanism. | Agree with change | Applied with change |  |
| R8 | minor | No environment note. | Agree with change | Applied with change | SaaS n/a for the utility clause (C3). |
| R9 | nit | Segregation of duties. | Agree | Applied | Rationale sentence on {sod_matrix}. |
| C1 | major | The logging test adds a second evidence source. | n/a (critic finding) | Applied |  |
| C2 | minor | "Elevated session" does not match CTL-AC-001's cells. | n/a (critic finding) | Applied |  |
| C3 | minor | SaaS admin tools would re-test CTL-AC-001. | n/a (critic finding) | Applied |  |
| C4 | minor | "Systems that need them" has no reference. | n/a (critic finding) | Applied |  |
| C5 | nit | The issue body's NIS2 line. | n/a (critic finding) | Applied | Decision 12. |

**Changes made**

- Proposed statement, old: "Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems, and utility programs that can override system or application controls are restricted: nonessential ones are not installed by default, and both those and the utilities built into the operating system can be run only by {privileged_utility_groups} with separate elevated credentials, with every use logged."
- Proposed statement, new: "Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems; utility programs that can override system or application controls, listed in {privileged_utilities}, are installed or enabled only on the systems named for them there, can be run only by members of {privileged_utility_groups}, and every use of them is recorded as a security-relevant event for CTL-AU-001."
- Added parameters: added privileged_utilities; privileged_utility_groups -> named administrator groups or roles per platform, each a privileged role under CTL-AC-001.
- NIST: "adds AC-6 (to verify: AC-6(10))" -> "adds AC-6(9); AC-6(10)".
- NIS2: "unchanged (to verify)" -> "adds (i) (access control policies, for who may run privileged utilities); Document F's own value stays "to verify"" (decision 12).
- Environments: new row per column.
- "Why" for A.8.18 (table row and bullet) rewritten.
- Rationale: adds CTL-CM-001, the CTL-AC-001 and CTL-AU-001 splits and the {sod_matrix} sentence.

**Mapping verification.** Resolved. AC-6(9) and AC-6(10) hold on the Rev. 5 text. No crosswalk cited. NIS2 (i) holds for the added clause; Document F's base value is still open (question 8).

## Follow-ups for other issues

For #221 (A.5 organizational), #222 (A.6 people), #223 (A.7 physical) and Document F:

- CTL-CP-003 (#221): name the threshold as in CTL-CP-005 ("Availability Impact Level of High or higher") instead of "availability class".
- CTL-PM-002 (#221): "Systems classified high availability" -> Systems at or above the availability threshold of CTL-CP-005. Optional: add the data masking standard to its required procedures.
- CTL-CA-001 (#221): optional independence sentence for assurance work that CTL-CA-002 now covers.
- CTL-AC-005 (#221): optional note that who may see real values is a permission tested through CTL-PT-002.
- CTL-SC-005 (#221): optional note on upload destinations blocked under CTL-SC-007.
- CTL-SA-001 (#221): still has the two-owner form; one owner with evidence holders, as CTL-SR-003 now has.
- Library-wide (#221): "System owner" -> "System's owner" in parameters (CTL-PM-002, CTL-AC-005, CTL-PM-005, and CTL-SA-002 and CTL-SA-004 here, kept as the critics wrote them).
- #222 (A.6): none needed; CTL-AC-006's split for VPN users and personal devices still holds.
- CTL-PE-003 (#223): change "redundant IT capacity" to the split CTL-CP-005 now states (utility supply to the site in CTL-PE-003, the system's own components in CTL-CP-005), with the matching boundary sentence. Optional: a sentence that CTL-CP-004 forecasts the IT equipment's future power and cooling demand.
- CTL-IA-002 (Document F): it covers workload credentials; say whether developer tokens in repositories are in scope, since CTL-SA-002 and CTL-SA-003 now rely on it for all credentials in code.
- CTL-AU-001 (Document F): cells TST-AU-002 to TST-AU-005 gain "every managed source reported synchronisation to a source in time_source and an offset within max_clock_drift in the last 24 hours"; TST-AU-001 gains "provider time source recorded; events timestamped later than their arrival flagged"; TST-AU-006 gains "a manual clock check against time_source is recorded for each legacy system in the period"; nist becomes "AU-2; AU-12; AU-11; AU-8; SC-45; SC-45(1) (to verify: AU-9)". Its scope should include the source platform (CTL-SA-003) and non-production environments (CTL-CM-005).
- CTL-CM-004 (Document F): cell pass criteria for the utility clause; base NIS2 value ((i) asset management or (e)); check the Azure platform cell's "adaptive controls".
- CTL-CM-003 (Document F): an emergency change class, which CTL-CM-005 and CTL-SA-003 rely on (question 7).
- CTL-CM-001 and CTL-VR-001 (Document F): count non-production environments as in scope (CTL-CM-005); consider CM-2(6) for development and test baselines.
- CTL-VR-002 (Document F): note that its tests also run under a CTL-CA-002 plan.

## Open questions for the product owner

Asked after the round; the product owner answered all eight on 2026-12-05.

1. **Protecting non-production environments** (CTL-CM-005 critic, C3). Current choice: left to CTL-CM-001, CTL-VR-001 and CTL-AU-001, which must count non-production as in scope, and to CTL-CM-004's catalog; SA-3(1) not mapped. Alternative: add a clause to CTL-CM-005 and map SA-3(1). **Answer:** keep the current choice. No change.
2. **Data protection impact assessment for real test data** (CTL-SA-004). Current choice: a DPIA only where GDPR Art. 35 requires one; every exception has a documented risk assessment. Alternative: a DPIA for every exception that holds personal data. **Answer:** keep the current choice. No change.
3. **General office space in capacity management** (CTL-CP-004). Current choice: left out; operations staff and on-premises rack space, power and cooling are in. Alternative: add office space, with facilities as evidence holder. **Answer:** keep the current choice. No change.
4. **DNSSEC signing of the organization's external zones** (CTL-SC-006, SC-20). Current choice: left out; only validation at the resolvers (SC-21). Alternative: add signing to {network_service_baseline} and map SC-20. **Answer:** keep the current choice. No change.
5. **Owner of CTL-PT-002.** Current choice: "Head of information management (role to define)", as for CTL-RA-001 and CTL-SI-003; the data protection officer advises. The role is not in Document F, and it depends on README open question 5. Confirm, or name another owner. **Answer:** confirmed. No change; the role stays under README open question 5.
6. **One owner for CTL-SR-003.** Current choice: head of procurement and vendor risk, with software engineering as evidence holder. This depends on A.7 open question 5 (one owner per control library-wide) and differs from CTL-SA-001's two-owner form. Confirm. **Answer:** confirmed, one owner per control library-wide (as for CTL-AC-007 in A.7). Applied to CTL-SA-001 too: its owner is now {project_method_owner} alone, with the head of enterprise architecture as evidence holder.
7. **Emergency changes** (CTL-CM-005, CTL-SA-003 critic C3). Current choice: CTL-CM-005 allows emergency changes "recorded and approved under CTL-CM-003", but Document F's CTL-CM-003 has no emergency class. This depends on README open question 3 (changes to Document F controls). Add the class to CTL-CM-003, or record emergency changes another way? **Answer:** feed the missing emergency class back to Document F's authors. Recorded under README open question 3; CTL-CM-005's text is unchanged.
8. **README open questions the A.8 controls depend on** (all stay open; current approach kept): **Answer:** they stay open. No change.
   - Question 3 (changing Document F controls): the CTL-AU-001 and CTL-CM-004 extensions, their Document F NIS2 base values ("to verify"), and the scope notes for CTL-AU-001 (source platform, non-production).
   - Question 4 (domain groups): "Secure development" for CTL-SA-002, CTL-SA-003, CTL-CM-005 and CTL-SA-004.
   - Question 5 (owner roles not in Document F): CTL-PT-002 (question 5 above).
   - Question 6 (party P in the cloud columns): the SaaS P cells of CTL-SA-002, CTL-CP-004, CTL-CP-005 and CTL-SC-006.
   - Question 1: no A.8 control was found to depend on it.

## Later changes

README open questions 1, 3, 4, 5 and 6, which decision 7 and answer 8 above left open, were decided by the product owner on 2026-12-05. See [README.md](../README.md#product-owner-decisions). The CTL-AU-001 and CTL-CM-004 extensions apply locally and are fed back to Document F's authors with the CTL-CM-003 emergency class and this round's other Document F follow-ups ([document-f-feedback.md](../document-f-feedback.md)); "Secure development" is accepted as a domain group; CTL-PT-002's owner keeps "(role to define)"; the SaaS P cells stand.

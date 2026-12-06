# Enterprise Control proposals: A.8 Technological controls

Follow-up to #219. The Enterprise Control Library proposal (`/design/enterprise-library/proposal-a.html`, from [Document F, Hybrid Control Matrix](https://www.aspa.se/grc/f-hybrid-control-matrix.html)) leaves 62 ISO/IEC 27001:2022 Annex A items without an Enterprise Control. This document proposes how to cover the **18 uncovered A.8 items**: with a new Enterprise Control, or by extending one of Document F's 26. One Enterprise Control may absorb several Annex A items, and every mapping decision has a rationale.

This is a proposal for review by the product owner, not a change to the app, the database or the design prototype. Like Document F, every parameter, owner role, environment note and mapping marked "to verify" is illustrative. The conventions and the product-owner decisions that apply to all four themes are in [README.md](README.md).

## Summary

- 18 uncovered items in A.8.
- 11 new Enterprise Controls proposed here: CTL-SA-002, CTL-SR-003, CTL-SA-003, CTL-CM-005, CTL-SA-004, CTL-PT-002, CTL-CP-004, CTL-CP-005, CTL-SC-006, CTL-SC-007, CTL-CA-002.
- 2 Document F controls extended here: CTL-AU-001, CTL-CM-004.
- 3 items absorbed by a control proposed in another theme: A.8.10, A.8.12, A.8.26.

## Mapping decisions

| Annex A item | Mapped to | Decision | Why |
| --- | --- | --- | --- |
| A.8.4 Access to source code | [CTL-SA-003](#ctl-sa-003) | New Enterprise Control | Read and write access to source code, development tools and software libraries is granted by need and changes to code are controlled; the source platform's permissions, branch protection and access review are the evidence. |
| A.8.6 Capacity management | [CTL-CP-004](#ctl-cp-004) | New Enterprise Control | Resource use is monitored against thresholds and adjusted, and future demand is forecast, including the staff and the on-premises rack space, power and cooling the systems will need, with an action due before each shortfall. |
| A.8.10 Information deletion | [CTL-SI-003](a5-organizational.md#ctl-si-003) (proposed in the A.5 document) | New, from another theme | Information deletion is the other end of the same schedule. A retention policy that is never enforced at the end is the most common audit finding, so testing both ends in one control is intended. |
| A.8.11 Data masking | [CTL-PT-002](#ctl-pt-002) | New Enterprise Control | Data masking in line with the access control role model and legal obligations, in production views and exports and in copies placed outside production, with the means to reverse it kept apart. |
| A.8.12 Data leakage prevention | [CTL-SC-005](a5-organizational.md#ctl-sc-005) (proposed in the A.5 document) | New, from another theme | Data leakage prevention is the technical enforcement of the same rules, by label and by content inspection, on the channels that remain open. Blocking removable media is CTL-MP-001. |
| A.8.14 Redundancy of information processing facilities | [CTL-CP-005](#ctl-cp-005) | New Enterprise Control | Redundancy for each System at or above the availability threshold, designed against the recovery time objective of the business services it supports; the redundancy design and the failover test result are the evidence. |
| A.8.17 Clock synchronisation | [CTL-AU-001](#ctl-au-001) | Extend Document F control | Clock synchronisation exists so that events from different systems can be correlated, which happens on the central log platform this control already tests. Each managed source's clock status is collected with its events and checked in the same test per environment by the same owner, and correct clocks are what make the existing {log_latency} measurement valid. |
| A.8.18 Use of privileged utility programs | [CTL-CM-004](#ctl-cm-004) | Extend Document F control | Utilities that can override controls are software this control already governs: they are flagged in the same approved catalog, restricted by the execution controls that enforce it (application allow-listing, sudo rules, platform role rules) and checked on the same sample of systems. |
| A.8.21 Security of network services | [CTL-SC-006](#ctl-sc-006) | New Enterprise Control | The security requirements and service levels of each network service, in-house or provided, are recorded, its required security features are enabled and it is monitored; the service record, its configuration and the monitoring reviews are the evidence. |
| A.8.23 Web filtering | [CTL-SC-007](#ctl-sc-007) | New Enterprise Control | Web filtering: access to external websites is managed by blocking malicious sites and sites the acceptable use rules do not allow, for users on and off the network and for servers, with the block list kept current from threat intelligence. |
| A.8.25 Secure development life cycle | [CTL-SA-002](#ctl-sa-002) | New Enterprise Control | The lifecycle itself. |
| A.8.26 Application security requirements | [CTL-SA-001](a5-organizational.md#ctl-sa-001) (proposed in the A.5 document) | New, from another theme | Application security requirements are the content of the same gate: they are identified when a system is developed or acquired. One gate, one record and one owner cover both, so they share a control. |
| A.8.27 Secure system architecture and engineering principles | [CTL-SA-002](#ctl-sa-002) | New Enterprise Control | Secure architecture and engineering principles, kept current in the secure development policy, are applied at the design review step of the same lifecycle, with a threat model for security-relevant changes. |
| A.8.28 Secure coding | [CTL-SA-002](#ctl-sa-002) | New Enterprise Control | Secure coding is the build step of the same lifecycle: second-person review and pipeline scans against the secure coding standard, and secure coding training for everyone who writes or approves code. |
| A.8.30 Outsourced development | [CTL-SR-003](#ctl-sr-003) | New Enterprise Control | Outsourced development: the organization directs (contract), monitors (supplier review) and accepts (acceptance test) the supplier's work. |
| A.8.31 Separation of development, test and production environments | [CTL-CM-005](#ctl-cm-005) | New Enterprise Control | Tested where the separation is built: the subscription, account and network structure, the pipeline's test and promotion stages, and the access assignments on production. |
| A.8.33 Test information | [CTL-SA-004](#ctl-sa-004) | New Enterprise Control | Test information: selection (synthetic or masked, real data only by exception), protection (approval and record for each copy of real data, protection at the level of the live data, limited access) and deletion (real data when the test ends, other production copies by age). |
| A.8.34 Protection of information systems during audit testing | [CTL-CA-002](#ctl-ca-002) | New Enterprise Control | Every audit test and other assurance activity that accesses an operational system, not only security tests, is planned with the System's owner, limited to read-only access or a recorded fallback, logged, and closed down when it ends. |

## Proposed new Enterprise Controls

### CTL-SA-002

**Secure development lifecycle**

| Field | Value |
| --- | --- |
| Statement | Every in-scope application and system component, including infrastructure as code, platform components, network configuration held as code, and firmware, that is developed in the organization's repositories and pipelines, by its own staff or by an outsourced developer, follows the {secure_development_policy}: its design, when new and for every change that meets CTL-SA-001's {security_relevant_change_criteria}, is reviewed against {architecture_principles} and has a threat model; every change is reviewed by a person other than the author against {secure_coding_standard} (approval enforced on the source platform under CTL-SA-003) and checked by static analysis and dependency scanning in the pipeline; no release goes out with an open finding of severity {blocking_severity} unless a time-limited exception is approved by {release_exception_approver}; and every person who authors or approves changes in the organization's repositories completes secure coding training within {secure_coding_training_deadline} of their first change and at least every {secure_coding_training_interval}. |
| Parameters (illustrative) | secure_development_policy = the topic-specific policy on secure development: the lifecycle phases and their security checkpoints, the approved tools and their configuration, the release criteria, the {architecture_principles} and the {secure_coding_standard} (lifecycle and acknowledgement tested under CTL-PM-002); architecture_principles = the approved secure architecture and engineering principles, part of {secure_development_policy} (for example defence in depth, least privilege, secure by default, fail secure, and no implicit trust between components); secure_coding_standard = the organization's secure coding standard, based on the OWASP Application Security Verification Standard and the rule set of the static analysis tool, part of {secure_development_policy}; security_relevant_change_criteria = as in CTL-SA-001; blocking_severity = critical and high; release_exception_approver = the System owner, with the CISO for critical findings; each exception is recorded in the change record of CTL-CM-003 and expires no later than CTL-VR-001's remediation_sla for the finding's severity; secure_coding_training_deadline = 30 days (as CTL-AT-001's onboarding_training_deadline); secure_coding_training_interval = 12 months |
| Control behaviour | PREVENTIVE |
| Domain group | Secure development |
| Owner role | Head of software engineering |
| ISO 27001 Annex A | A.8.25; A.8.27; A.8.28 |
| NIST SP 800-53 Rev. 5 | SA-15; SA-3; SA-8; SA-17; SA-11; SA-11(1); SA-11(2); SA-11(4); AT-3 |
| NIS2 Art. 21(2) point (other articles named) | (e) |
| Environments (illustrative) | Azure workload, AWS and on-premises where code is built; SaaS: P (vendor's lifecycle, via CTL-SR-001); Azure platform: infrastructure as code goes through the same pipeline; Legacy: often n/a (no active development) or COMPENSATING. |

Why each Annex A item maps here:

- **A.8.25 Secure development life cycle.** The lifecycle itself.
- **A.8.27 Secure system architecture and engineering principles.** Secure architecture and engineering principles, kept current in the secure development policy, are applied at the design review step of the same lifecycle, with a threat model for security-relevant changes.
- **A.8.28 Secure coding.** Secure coding is the build step of the same lifecycle: second-person review and pipeline scans against the secure coding standard, and secure coding training for everyone who writes or approves code.

**Rationale.** Three items are steps of one lifecycle with one owner, tested in one sample: for each sampled release, the design review and threat model where the change meets the criteria, the review, the scan results and any exception, and the training records of the people who authored or approved it. CTL-VR-002 (security testing) stays separate: it tests the running application periodically, while this control gates each release. Outsourced development (A.8.30) was first grouped here; after review it got its own control (CTL-SR-003), because overseeing a supplier needs contract and supplier-review evidence, not pipeline evidence. Contractors who work in the organization's repositories and pipelines are tested here directly; code an outsourced developer builds in its own environment is evidenced through the supplier review and acceptance testing of CTL-SR-003. Access to the repositories, and the branch protection that enforces second-person approval, are CTL-SA-003; this control tests that each released change had the review and what it checked. Credentials in source code are tested under CTL-IA-002 (pipeline and repository secret scanning), so not here. General awareness training for developers is tested under CTL-AT-001. NIST SP 800-53 Rev. 4, Appendix H, Table H-2 maps the ISO/IEC 27001:2013 predecessors A.14.2.1 to SA-3, SA-15 and SA-17 and A.14.2.5 to SA-8; A.8.28 has no predecessor.

### CTL-SR-003

**Outsourced development oversight**

| Field | Value |
| --- | --- |
| Statement | Every outsourced development or maintenance of in-scope software has a contract, signed before work starts, that sets {outsourced_dev_contract_terms}; the supplier's compliance with those terms is reviewed at least every {supplier_dev_review_period}, with findings tracked to closure; and every delivery, before it goes into production use, passes acceptance testing against the security requirements approved for it under CTL-SA-001 and {acceptance_security_tests}, with no open finding at the blocking severity of CTL-SA-002. |
| Parameters (illustrative) | outsourced_dev_contract_terms = the security requirements approved under CTL-SA-001; development under the secure development policy of CTL-SA-002, or under the supplier's own lifecycle with the same steps (design review with a threat model for security-relevant changes, review of every change by a person other than the author, static analysis and dependency scanning, and findings at the blocking severity of CTL-SA-002 fixed before delivery), with that evidence delivered with each delivery; security requirements for the supplier's development environment; the organization's right to audit the supplier's development process and controls; ownership of code and intellectual property, and licensing of third-party components; source code escrow where the code stays with the supplier and the System's Availability Impact Level is High or Critical; and the obligations from the CTL-PM-004 register that apply (for example a data processing agreement where the supplier handles personal data); supplier_dev_review_period = 12 months, and before the contract is renewed; acceptance_security_tests = a dependency scan and a malicious code scan of the delivered source or binaries, run by the organization, and the supplier's static analysis report for the same version |
| Control behaviour | DETECTIVE |
| Domain group | Supplier and provider assurance |
| Owner role | Head of procurement and vendor risk |
| ISO 27001 Annex A | A.8.30 |
| NIST SP 800-53 Rev. 5 | SR-6 (supplier review); SA-4 (contract terms, including acceptance criteria, SA-4 i); SA-4(3) (the supplier demonstrates its development lifecycle); SA-11 (developer testing and its evidence, partial) |
| NIS2 Art. 21(2) point (other articles named) | (d); (e) |
| Environments (illustrative) | Per supplier and System rather than per environment. |

Why each Annex A item maps here:

- **A.8.30 Outsourced development.** Outsourced development: the organization directs (contract), monitors (supplier review) and accepts (acceptance test) the supplier's work.

**Rationale.** Codex review on #225 pointed out that mapping A.8.30 to CTL-SA-002 tested the supplier's pipeline but not the organization's oversight of it. CTL-SR-001 was also considered, but it checks a provider's general assurance report, not a specific development engagement. One test covers the control. The population is the development and maintenance contracts in procurement's contract register, reconciled with the outsourced projects and acquisitions gated under CTL-SA-001, so that a development missing from either list is found. For a sample, check that each contract was signed before work started and holds the agreed terms, check the supplier reviews and their findings, and check that each sampled delivery's acceptance record predates its production change record under CTL-CM-003. Engagements shorter than the review period are overseen through the contract and the acceptance evidence. Software engineering runs the acceptance tests and holds their records as evidence holder. Contractors who work in the organization's own repositories and pipeline are covered by CTL-SA-002 directly; this control adds the contract and the supplier review. When the supplier builds in its own environment, its lifecycle evidence is checked in the supplier review and at acceptance. Credentials in delivered code are tested under CTL-IA-002 once the code is in the organization's repositories, as for CTL-SA-002. Buying a product or cloud service is not outsourced development: that is CTL-SA-001 and CTL-SR-002. General supplier-agreement terms stay with A.5.20 under CTL-SR-001, which tests that every in-scope supplier has an agreement with security terms; this control tests the development-specific terms. The acceptance test here is the gate for one delivery; A.8.29 stays with CTL-VR-002, and CTL-SA-001's gate decides on this evidence. Supplier access to source code is CTL-SA-003, non-disclosure is CTL-PS-002, and compliance with licences is CTL-CM-006. The ID keeps the SR family, as Document F's CTL-SR-001 does; SR-6 is listed first.

### CTL-SA-003

**Source code and pipeline protection**

| Field | Value |
| --- | --- |
| Statement | Access to the source repositories, build pipelines, development tools and package, dependency and artifact libraries (internal registries) of every in-scope application and system component (including infrastructure as code, platform components, network configuration held as code, and firmware) is granted only through groups approved by each repository's owner, with write access limited to the people and pipeline identities that change that code and read access to {source_read_scope}; tokens, deploy keys, pipeline service connections and installed integrations have a recorded owner and are scoped to the repositories, pipelines and registries they serve; changes to {protected_branches} and to pipeline definitions take effect only after approval by a person other than the author, and the protection can be bypassed only through {protection_bypass_route}; and all of this access is reviewed at least every {repo_access_review_period}, with access no longer needed removed within {repo_access_removal_sla}. |
| Parameters (illustrative) | source_read_scope = the owning team and teams the repository owner approves; organization-wide read only for repositories the owner marks as inner source and that belong to a System with a Sensitivity Level of Internal or lower; protected_branches = the default branch and release branches of every repository that builds or deploys to an in-scope environment; protection_bypass_route = a time-limited bypass recorded on the source platform with its reason and reviewed afterwards by a person other than the author within 2 working days (for a production change, also recorded under CTL-CM-003); administrators are not exempt; repo_access_review_period = 90 days; repo_access_removal_sla = 24 hours after a person's engagement ends (as CTL-AC-004's leaver_sla), 14 days after the review that finds access no longer needed (as CTL-AC-003's removal_sla) |
| Control behaviour | PREVENTIVE |
| Domain group | Secure development |
| Owner role | Head of platform engineering |
| ISO 27001 Annex A | A.8.4 |
| NIST SP 800-53 Rev. 5 | SA-10; CM-5 (incl. CM-5(4), CM-5(6)); AC-3; AC-6 (incl. AC-6(7)) |
| NIS2 Art. 21(2) point (other articles named) | (e); (i) |
| Environments (illustrative) | Source platform (GitHub or Azure DevOps, cloud-hosted or self-hosted), with results in the Azure platform, Azure workload and AWS columns for the code that builds there; on-premises source servers; SaaS: n/a for the vendor's own code (assured under CTL-SR-001), in scope for tenant configuration kept as code; Legacy: often n/a (no active development) or COMPENSATING (shared source server with restricted file permissions and a manual access review). |

Why each Annex A item maps here:

- **A.8.4 Access to source code.** Read and write access to source code, development tools and software libraries is granted by need and changes to code are controlled; the source platform's permissions, branch protection and access review are the evidence.

**Rationale.** Kept apart from CTL-SA-002 because it is an access control on a different system (the source platform) with a different test (permissions, branch protection settings and non-human access). The platform setting that enforces second-person approval is tested here; that each released change had the review against the secure coding standard is tested under CTL-SA-002. Credentials in source code are tested under CTL-IA-002 (pipeline and repository secret scanning), so not here; how those credentials are stored and rotated is also CTL-IA-002, while what tokens and integrations may reach is tested here. Kept apart from CTL-AC-003 because that review covers membership of the source platform as a System, not repository-level rights, tokens or branch protection; federated leavers are disabled under CTL-AC-004, and a move off the code is caught at this control's review. The source platform's audit log of access, permission changes and protection bypasses is collected under CTL-AU-001, whose scope must include the source platform. SA-10 is listed first (only approved changes to the master copies), so the SA ID stays. NIST SP 800-53 Rev. 4, Appendix H, Table H-2 maps the ISO/IEC 27001:2013 predecessor A.9.4.5 to AC-3, AC-6 and CM-5.

### CTL-CM-005

**Separation of environments**

| Field | Value |
| --- | --- |
| Statement | Development, test and production environments of in-scope systems are separated into different subscriptions, accounts or networks, with network traffic from non-production into production denied except the pipeline's authenticated deployment channel; production credentials are not stored in non-production; changes reach production only through the pipeline's promotion step after passing in a test environment, except emergency changes made with time-bound access and recorded and approved under CTL-CM-003; and people in {development_roles} have no standing write or administrative access to production (time-bound access is granted under CTL-AC-001). |
| Parameters (illustrative) | development_roles = developers, testers and contractors on development teams, as roles in the CTL-AC-005 role model |
| Control behaviour | PREVENTIVE |
| Domain group | Secure development |
| Owner role | Head of platform engineering |
| ISO 27001 Annex A | A.8.31 |
| NIST SP 800-53 Rev. 5 | CM-4(1); CM-5 |
| NIS2 Art. 21(2) point (other articles named) | (e) |
| Environments (illustrative) | Azure platform (subscription structure), Azure workload (inherited), AWS (separate accounts), on-premises (network zones), Legacy (often COMPENSATING: shared host with separate instances); SaaS: n/a or vendor sandbox tenant. |

Why each Annex A item maps here:

- **A.8.31 Separation of development, test and production environments.** Tested where the separation is built: the subscription, account and network structure, the pipeline's test and promotion stages, and the access assignments on production.

**Rationale.** Test data (A.8.33) was considered for this control, since it concerns non-production, but protecting test data is about the data, not the environment, and is CTL-SA-004. This control tests the boundaries between environments and the route into production. Approval of each production change, emergency changes included, is CTL-CM-003; second-person review of code is CTL-SA-003; where secrets are stored is CTL-IA-002; where environments are network zones, the deny rule and the deployment channel are rules in CTL-SC-002's rule base; time-bound access is CTL-AC-001. The development and production conflict can be listed in CTL-AC-005's conflict matrix, which references this test rather than repeating it, so AC-5 stays with CTL-AC-005. Protecting non-production environments (secure configuration, patching, logging) is left to CTL-CM-001, CTL-VR-001 and CTL-AU-001, which must count non-production as in scope, and keeping compilers and other development tools off production is left to CTL-CM-004's approved catalog. SA-3(1) (protecting pre-production environments) is not mapped, because this statement does not test that protection.

### CTL-SA-004

**Test information**

| Field | Value |
| --- | --- |
| Statement | Test data for in-scope systems is synthetic or masked under CTL-PT-002; data that CTL-PT-002 requires to be masked is used unmasked in testing only under a time-limited exception recorded in {test_data_exception_register} for that copy, and the copy is protected at the level of the live data (access limited to the people the exception names, encryption at rest and access logging as in production) and deleted when that test ends and at the latest when the exception expires; every other copy of production data in a test environment is accessible only to the people the System owner approves for that environment and is replaced with a new copy or deleted at least every {test_copy_max_age}. |
| Parameters (illustrative) | test_data_exception_register = the test data exception register, where each entry names the system, the test, the data and the copy, gives the reason synthetic or masked data will not do, includes a documented risk assessment (for personal data, a data protection impact assessment where GDPR Art. 35 requires one), names the people with access, is approved by the information owner after consulting the data protection officer where personal data is involved, and expires after at most 3 months; test_copy_max_age = 6 months |
| Control behaviour | PREVENTIVE |
| Domain group | Secure development |
| Owner role | Head of software engineering |
| ISO 27001 Annex A | A.8.33 |
| NIST SP 800-53 Rev. 5 | SA-3(2); SI-12(2) |
| NIS2 Art. 21(2) point (other articles named) | (e) |
| Environments (illustrative) | Azure workload, AWS and on-premises test environments; SaaS: C where the customer copies production into a vendor sandbox (full-copy sandboxes), otherwise n/a; Azure platform: n/a (the landing zone holds no application test data); Legacy: often COMPENSATING (approved exception). |

Why each Annex A item maps here:

- **A.8.33 Test information.** Test information: selection (synthetic or masked, real data only by exception), protection (approval and record for each copy of real data, protection at the level of the live data, limited access) and deletion (real data when the test ends, other production copies by age).

**Rationale.** Split from CTL-PT-002 after Codex review on #225. Its prefix follows the primary NIST mapping (SA-3(2), use of live data); NIST SP 800-53 Rev. 4, Appendix H, Table H-2 maps the ISO/IEC 27001:2013 predecessor A.14.3.1 (protection of test data) to SA-15(9), which Rev. 5 incorporated into SA-3(2). It is owned by engineering, who create and manage test environments, and depends on CTL-PT-002 for the masking standard and its scope; an exception recorded here is also an exception to CTL-PT-002's masking rule. Synthetic data has no age limit, because it holds no real information. Real data copied in under an exception is deleted when the test ends, and the exception runs for at most 3 months because it covers one test, not a standing need. Other copies of production data are renewed so they keep up with the masking standard. Separation of the environments is CTL-CM-005, the periodic review of who has access to test environments is CTL-AC-003, encryption at rest is CTL-SC-001, and deletion of other temporary data is CTL-SI-003. An isolated copy made for an audit is CTL-CA-002, not test data.

### CTL-PT-002

**Data masking**

| Field | Value |
| --- | --- |
| Statement | Personal data and other information within {masking_scope} is masked under the masking standard {masking_standard}, which takes account of the obligations recorded under CTL-PM-004: production views and exports show real values only to roles approved to see them in the role model under CTL-AC-005; every copy placed outside production, such as in a development, test, analytics, training or support environment, holds masked values, except backups, recovery replicas and restore tests; the mapping tables and token vaults that can reverse pseudonymisation or tokenisation are kept apart from the masked data and open only to those roles; and any view, export or copy that departs from this is covered by an exception recorded in {masking_exception_register} or, for test data, recorded under CTL-SA-004. |
| Parameters (illustrative) | masking_scope = personal data at any Sensitivity Level, and other information at Sensitive and above (CTL-RA-001); masking_standard = the data masking standard, approved by the CISO after consulting the data protection officer (lifecycle tested under CTL-PM-002): for each data category in scope, the fields to mask and the technique per field type (static or dynamic masking, pseudonymisation, tokenisation, hashing, anonymisation or removal); anonymised datasets are checked for re-identification risk before release; cryptographic keys used for masking are managed under CTL-SC-004; masking_exception_register = the masking exception register, where each entry names the view, export or copy and the fields, has a reason, is approved by the information owner after consulting the data protection officer where personal data is involved, and expires after at most 12 months unless re-approved |
| Control behaviour | PREVENTIVE |
| Domain group | Data protection and AI |
| Owner role | Head of information management (role to define) |
| ISO 27001 Annex A | A.8.11 |
| NIST SP 800-53 Rev. 5 | PT-2 (b), partial; SI-19 (incl. SI-19(4)); AC-3 |
| NIS2 Art. 21(2) point (other articles named) | (i) (access control policies); GDPR Art. 25(1) and Art. 32(1)(a) for personal data |
| Environments (illustrative) | SaaS: field-level masking or permissions and export rights in the vendor's admin settings, copies through the vendor's sandbox masking where offered; Azure platform, Azure workload, AWS and on-premises: dynamic masking in databases and reporting tools for production views, a masking step in the copy pipeline for copies placed outside production; Legacy: often COMPENSATING (views limited to roles allowed real values, synthetic data or an approved exception). |

Why each Annex A item maps here:

- **A.8.11 Data masking.** Data masking in line with the access control role model and legal obligations, in production views and exports and in copies placed outside production, with the means to reverse it kept apart.

**Rationale.** One masking standard serves production views, exports and copies. It follows what A.8.11 asks masking to follow: who may see real values is a permission in the role model (CTL-AC-005), and the standard takes account of the obligations register (CTL-PM-004) and the Sensitivity Level scale (CTL-RA-001). An export of real values by an approved role counts as a view; sending it outside the organization is governed by the transfer rules of CTL-SC-005. Test information (A.8.33) was first grouped here. Codex review on #225 pointed out that test data can be created or imported without ever being copied from production, and must also be access-controlled and deleted, so it is now CTL-SA-004. CTL-SA-004 uses this masking standard and its scope, and its recorded exceptions for real test data are exceptions here too. Backups, recovery replicas and restore tests are excluded because they must hold real values; they are tested under CTL-CP-001, CTL-CP-005 and CTL-CP-002, and their retention and deletion under CTL-SI-003. Keys used for masking are managed under CTL-SC-004. The owner is the head of information management (role to define), as for CTL-RA-001 and CTL-SI-003, rather than the data protection officer, who advises on the standard and on exceptions but does not decide how processing is protected (GDPR Art. 38(6)), and because the scope includes non-personal information. SI-19 (de-identification) is the closest NIST control. PT-2 (b) is listed first so the field matches the PT ID, which follows Document F's use of PT for personal data protection (CTL-PT-001). SA-3(2) went with test data to CTL-SA-004.

### CTL-CP-004

**Capacity management**

| Field | Value |
| --- | --- |
| Statement | Every in-scope system's resource use (compute, memory, storage, network bandwidth, licences and cloud service quotas) is monitored against thresholds set per system by business criticality, no looser than {capacity_threshold}; each threshold alert is resolved within {capacity_alert_sla} by adding capacity, reducing demand or recording an exception accepted by the system's owner; and a capacity review at least every {capacity_review_period} forecasts demand over {capacity_forecast_horizon}, including the operations staff needed to run the systems and, at on-premises sites, the rack space, power and cooling the IT equipment will need, and records for every projected shortfall an action with an owner and a due date that, allowing for procurement lead time, falls before the shortfall. |
| Parameters (illustrative) | capacity_threshold = 80% of provisioned capacity, sustained for 1 hour for compute, memory and network bandwidth, and at any time for storage, licences and cloud service quotas; capacity_alert_sla = 5 working days; capacity_review_period = 6 months; capacity_forecast_horizon = 12 months |
| Control behaviour | DETECTIVE |
| Domain group | Resilience |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.8.6 |
| NIST SP 800-53 Rev. 5 | CP-2(2); SC-5(2); AU-4, all partial: CP-2(2) for contingency operations, SC-5(2) for flooding, AU-4 for log storage |
| NIS2 Art. 21(2) point (other articles named) | (c) |
| Environments (illustrative) | Azure platform and workload (Azure Monitor; subscription and service quotas and autoscaling limits are monitored resources), AWS (CloudWatch and Service Quotas), on-premises (monitoring platform; rack space, power and cooling demand in the capacity review), Legacy (often manual); SaaS: P (vendor platform capacity, via CTL-SR-001), licence and tenant quota capacity C. |

Why each Annex A item maps here:

- **A.8.6 Capacity management.** Resource use is monitored against thresholds and adjusted, and future demand is forecast, including the staff and the on-premises rack space, power and cooling the systems will need, with an action due before each shortfall.

**Rationale.** Considered for CTL-CP-005 (redundancy), but capacity is a continuous monitoring control on every in-scope system, while redundancy is scoped to Systems at or above an Availability Impact Level threshold and tested by failover, including whether the remaining side carries the load. CTL-PE-003 tests that a site's power and cooling meet the current load; this control forecasts the IT equipment's future demand on them, and an action to add supply is owned by facilities. General office space is not covered here. Deleting obsolete data to reduce demand follows the schedules of CTL-SI-003. DDoS protection services are CTL-SC-006; the capacity headroom that SC-5(2) asks for is monitored here. The log platform's storage is one of the monitored resources (AU-4); its retention is CTL-AU-001. Platform capacity of a SaaS vendor is evidenced through CTL-SR-001. NIST SP 800-53 Rev. 4, Appendix H, Table H-2 maps the ISO/IEC 27001:2013 predecessor A.12.1.3 to AU-4, CP-2(2) and SC-5(2).

### CTL-CP-005

**Redundancy of information processing facilities**

| Field | Value |
| --- | --- |
| Statement | Every in-scope system with an Availability Impact Level of {availability_class} or higher has a redundancy design that lists each single point of failure in its processing, storage and network connections, the services it depends on included, and for each either the redundancy that removes it (zone or region redundancy, a second site, clustering, health-checked load balancing, duplicated network devices and provider links) or an exception accepted by the System's owner; that redundancy is in place as designed; and failover is tested at least every {failover_test_interval}, and in the latest test the service resumed within the recovery time objective of the business services it supports and carried its normal load. |
| Parameters (illustrative) | availability_class = High (Availability Impact Level, on the Low, Moderate, High, Critical scale; set as the Control's minimum Availability Impact Level); failover_test_interval = 12 months, in production or a production-equivalent environment |
| Control behaviour | PREVENTIVE |
| Domain group | Resilience |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.8.14 |
| NIST SP 800-53 Rev. 5 | CP-7; SC-36; SI-13(5); CP-8 |
| NIS2 Art. 21(2) point (other articles named) | (c) |
| Environments (illustrative) | Azure workload and AWS: zone or region redundancy, evidenced by the deployment template and the failover test; Azure platform: hub and connectivity redundancy (redundant gateways, two ExpressRoute or VPN links), evidenced by network engineering and inherited by workloads; on-premises: second site or cluster, duplicated network devices and provider links, network redundancy evidenced by network engineering; SaaS: P, the provider's redundancy evidenced by its assurance record under CTL-SR-001; Legacy: often COMPENSATING (a manual fallback procedure), recorded as an exception accepted by the System's owner. |

Why each Annex A item maps here:

- **A.8.14 Redundancy of information processing facilities.** Redundancy for each System at or above the availability threshold, designed against the recovery time objective of the business services it supports; the redundancy design and the failover test result are the evidence.

**Rationale.** Split from CTL-CP-003 after Codex review on #225. Redundancy is only required where the availability requirement asks for it, while security during disruption applies to every system, so they need different populations. Systems below the threshold meet their availability requirement through backup and restore (CTL-CP-001, CTL-CP-002), against the same recovery time objective. The secondary site, region or instances are part of the System, so every control that applies to the System applies to them (NIST CP-7 c); keeping security during failover is CTL-CP-003, whose exercise can be held together with this failover test. What CTL-PE-003 calls redundant IT capacity is tested here: redundancy of the system's own components, instances, sites and network links, a server's dual power supplies and a second network provider link included. A redundant utility supply to a site (second power feed, UPS, generator, diverse telecommunications routes into the building) is CTL-PE-003, tested when the site risk assessment records it as a measure. Where both apply, CTL-PE-003 tests that the second supply or route exists and works, and this control tests that the system's components are connected to both and keep running when one fails. Network engineering holds the evidence for network devices and provider links. The security and service levels of each network service are CTL-SC-006; this control tests that the redundancy exists and fails over. Capacity for the load in normal operation is CTL-CP-004; whether the remaining side carries the load after a failover is tested here.

### CTL-SC-006

**Network service security**

| Field | Value |
| --- | --- |
| Statement | Every network service used by in-scope systems, provided or in-house (internet and WAN connectivity, DNS, VPN and firewall services), has a record of its security requirements and service levels, has the security features required by {network_service_baseline} enabled, including authentication and encryption of VPN tunnels and site-to-site links, and has its service levels and the operation of those features monitored, with the results reviewed at least every {network_service_review_period}. |
| Parameters (illustrative) | network_service_baseline = DDoS protection on internet-facing endpoints; VPN tunnels and site-to-site links with certificate- or key-based authentication and IPsec (IKEv2) or WireGuard encryption; DNS resolution only through the organization's resolvers, with DNSSEC validation and query logging; route filtering on internet links; network_service_review_period = 3 months |
| Control behaviour | PREVENTIVE |
| Domain group | Protection |
| Owner role | Head of network engineering |
| ISO 27001 Annex A | A.8.21 |
| NIST SP 800-53 Rev. 5 | SC-7(4) (external telecommunications services; partial, the traffic-flow policy in (b) to (e) is CTL-SC-002); SC-5 (DDoS protection); SC-21 (DNSSEC validation at the resolvers); SA-9 (requirements on and monitoring of provided services); CA-3 (security requirements and service levels recorded for each exchange) |
| NIS2 Art. 21(2) point (other articles named) | (d); (e); (h) |
| Environments (illustrative) | Azure platform (hub network services: DDoS protection, Azure Firewall, DNS resolvers, VPN gateway), Azure workload (inherited from the hub, plus DDoS protection on the workload's own public endpoints), AWS (equivalent services per account or transit hub), on-premises (WAN and internet providers, on-premises VPN and DNS); SaaS: P, inherited via CTL-SR-001; Legacy: on-premises network services apply; COMPENSATING where a legacy network device cannot meet the baseline (isolated segment under CTL-SC-002). |

Why each Annex A item maps here:

- **A.8.21 Security of network services.** The security requirements and service levels of each network service, in-house or provided, are recorded, its required security features are enabled and it is monitored; the service record, its configuration and the monitoring reviews are the evidence.

**Rationale.** Considered for CTL-SC-002 (segmentation), which tests rules between zones, not the services themselves; and for CTL-SR-001, which tests provider assurance but not whether the required features are enabled. A new control was needed. For a provided service the record can be the agreement's service description; that the agreement exists and the provider's assurance record are tested under CTL-SR-001, and the agreement terms and responsibility split for cloud-provided network services under CTL-SR-002. Monitoring here covers service levels and operation (availability, DDoS events, tunnel and resolver health); drift in the configuration of these services is detected under CTL-CM-001. TLS for application traffic (APIs, databases, message queues, SaaS and Azure endpoints) is CTL-SC-001; this control encrypts only the network services' own links, such as VPN tunnels. Who may use the VPN and from which device is CTL-AC-006. Where protective DNS or the firewall blocks malicious domains or addresses, the blocking is tested as web filtering under CTL-SC-007; the resolver itself is tested here. Capacity and bandwidth headroom against flooding (SC-5(2)) is monitored under CTL-CP-004, and whether a second network service or link exists and fails over is CTL-CP-005. The rules on which networks and services may be used are policy content under CTL-PM-002, enforced by CTL-SC-002 and CTL-AC-006. NIST SP 800-53 Rev. 4, Appendix H, Table H-2 maps the ISO/IEC 27001:2013 predecessor A.13.1.2 to CA-3 and SA-9.

### CTL-SC-007

**Web filtering**

| Field | Value |
| --- | --- |
| Statement | Web access from managed devices, on and off the corporate network, to the categories and indicators listed in {web_filter_policy} is blocked, with exceptions approved, recorded with a business reason and expiring within {web_filter_exception_max}; every in-scope server (production and non-production, including build agents) reaches the internet only through egress filtering that applies the block list, with production limited to destinations on an approved allowlist and unexpected outbound connections alerted; and the block list takes in the indicator feeds from the threat intelligence sources of CTL-SI-002, under its approved ingestion rule, at least every {web_filter_update_age}. |
| Parameters (illustrative) | web_filter_policy = the web filtering rules in the acceptable use rules (lifecycle and acknowledgement tested under CTL-PM-002): malicious, phishing and command-and-control domains and addresses, newly registered and uncategorised domains, sites with illegal content, file-sharing and upload sites not approved under the transfer rules of CTL-SC-005, plus categories set by policy; web_filter_exception_max = 90 days; web_filter_update_age = 24 hours |
| Control behaviour | PREVENTIVE |
| Domain group | Protection |
| Owner role | Head of network engineering |
| ISO 27001 Annex A | A.8.23 |
| NIST SP 800-53 Rev. 5 | SC-7; SC-7(8) (partial: endpoint network protection may replace the proxy, and proxy authentication is not required); SC-7(5) (production egress allowlist); SI-4(4) |
| NIS2 Art. 21(2) point (other articles named) | (g) (basic cyber hygiene; the training half of (g) is CTL-AT-001) |
| Environments (illustrative) | Endpoint fleet (on-premises and Legacy columns as Document F places endpoints): endpoint network protection on and off the network, and the secure web gateway on the office network. Servers: Azure platform (hub egress firewall, inherited by Azure workload), AWS (egress firewall or proxy per VPC), on-premises and Legacy (perimeter egress firewall with allowlist; legacy endpoints that cannot run endpoint network protection: COMPENSATING, office network behind the gateway only). SaaS: n/a. |

Why each Annex A item maps here:

- **A.8.23 Web filtering.** Web filtering: access to external websites is managed by blocking malicious sites and sites the acceptable use rules do not allow, for users on and off the network and for servers, with the block list kept current from threat intelligence.

**Rationale.** Extending CTL-SI-001 (endpoint protection) was considered, since many endpoint agents now filter web traffic, but filtering for servers runs at the egress firewall, outside that control. A new control keeps the test independent of the product used. The endpoint network protection settings are held by the team that runs the endpoint agent under CTL-SI-001, as evidence holders, not as a second owner. Protective DNS is a network service under CTL-SC-006; where it is the blocking mechanism, the blocking is tested here. Rules for flows between internal zones are CTL-SC-002; alerts are triaged under CTL-AU-002; safe use of the web is part of the awareness training of CTL-AT-001. Personal devices are outside this control's population: CTL-AC-006 lets them reach organizational data only when enrolled in device management and compliant, and web filtering is applied to organization-issued devices. A virtual desktop session host counts as a managed device.

### CTL-CA-002

**Protection of systems during audit testing**

| Field | Value |
| --- | --- |
| Statement | Every audit test and other assurance activity that accesses an in-scope operational system (internal and external audits, security tests under CTL-VR-002, auditor queries and assessment tools) runs under a plan agreed with the System's owner before it starts that sets its scope, tools and access and the security requirements for the devices used; uses dedicated, time-limited access that is read-only, or, where the plan records why read-only access is not enough, is run by an administrator of the System on the assessor's behalf, on an isolated copy, or, for a security test, with test accounts named in the plan; runs tests that can affect availability only in {availability_test_window}; is logged on the central log platform under CTL-AU-001; and when it ends has its access removed and its copies of data deleted, or kept as audit evidence with the same protection as the source. |
| Parameters (illustrative) | availability_test_window = outside business hours, or a change window agreed with the System's owner |
| Control behaviour | PREVENTIVE |
| Domain group | Governance and assurance |
| Owner role | Head of internal audit |
| ISO 27001 Annex A | A.8.34 |
| NIST SP 800-53 Rev. 5 | CA-2 (partial: assessment plan approved before the assessment; external audits are outside CA-2's scope); CA-8 (rules of engagement agreed before penetration testing); AC-6 (least privilege for assessor access); AC-2 (partial: assessor accounts approved, time-limited and removed when no longer needed) |
| NIS2 Art. 21(2) point (other articles named) | (f) |
| Environments (illustrative) | Per System, whatever the environment; evidenced by test plans, access records and logs. In the cloud columns the plan also follows the provider's published testing rules; assurance on the provider's own systems is CTL-SR-001. |

Why each Annex A item maps here:

- **A.8.34 Protection of information systems during audit testing.** Every audit test and other assurance activity that accesses an operational system, not only security tests, is planned with the System's owner, limited to read-only access or a recorded fallback, logged, and closed down when it ends.

**Rationale.** First proposed as an extension of CTL-VR-002 (security testing). Codex review on #225 noted that its population is application security tests, so an auditor querying a production database was not covered. A separate control, owned by internal audit, covers all assurance work and still applies to the tests of CTL-VR-002. The population is the audit plan of CTL-CA-001, the test schedule of CTL-VR-002, and external audits and inspections recorded by internal audit; security operations, identity and access management and the System's owners hold part of the evidence. An Internal Audit whose Check-ups only ask for answers and evidence does not access the System and needs no plan under this control. Authenticated security tests need accounts that can do more than read; the plan names those test accounts and serves as the rules of engagement of NIST CA-8. Privileged access granted for an audit is also time-bound under CTL-AC-001; this control tests that it was planned, logged and removed at the end of the audit. An isolated copy made for an audit is covered here, not as test data under CTL-SA-004.

## Proposed extensions of Document F controls

### CTL-AU-001

**Centralized security logging** (Document F; today maps A.8.15)

| Field | Value |
| --- | --- |
| Statement today | Security-relevant events of every in-scope system are sent to the central log platform within {log_latency} and retained for {log_retention} with integrity protection. |
| Proposed statement | The clock of every in-scope system the organization manages is synchronised to {time_source} and kept within {max_clock_drift} of it, and for services whose clock the provider manages the provider's time source is recorded and events timestamped later than their arrival on the platform are flagged; security-relevant events of every in-scope system are sent to the central log platform within {log_latency}, with timestamps in UTC or carrying their UTC offset, and retained for {log_retention} with integrity protection. |
| Added parameters (illustrative) | time_source = the approved NTP hierarchy, fed by at least two independent authoritative upstream sources (national time service or GNSS), or the cloud provider's time service; max_clock_drift = 1 second |
| Added Annex A | A.8.17 |
| NIST SP 800-53 Rev. 5 | adds AU-8; SC-45; SC-45(1) |
| NIS2 Art. 21(2) point (other articles named) | unchanged (Document F: to verify); A.8.17 adds no point, and (b) is the likely value, fed back to Document F's authors (README decision 3) |
| Environments (illustrative) | On-premises: domain time hierarchy, with chrony or w32time status (reference source and offset) forwarded to the SIEM with the host's events. Azure and AWS: virtual machines use the provider's time service (Azure host time, Amazon Time Sync Service), evidenced by the agent's time-sync status; PaaS resources are provider-managed clocks, flagged like SaaS. SaaS: provider's time source recorded from its documentation or the assurance reviewed under CTL-SR-001; events timestamped later than their arrival flagged. Legacy: a recorded manual clock check against time_source for systems that cannot run NTP (Document F's Legacy cell is already compensating). |

Why each Annex A item maps here:

- **A.8.17 Clock synchronisation.** Clock synchronisation exists so that events from different systems can be correlated, which happens on the central log platform this control already tests. Each managed source's clock status is collected with its events and checked in the same test per environment by the same owner, and correct clocks are what make the existing {log_latency} measurement valid.

**Rationale.** CTL-CM-001 (configuration baseline) was considered, since the NTP setting can be part of the baseline. A setting does not show that the clock is right: the source can be unreachable or wrong. This control tests the reference source and the measured offset instead, on the platform where timestamps are used. For SaaS and provider-managed PaaS the organization cannot set the clock, so it records the provider's time source and flags events timestamped later than their arrival, as ISO 27002 8.17 suggests for cloud services. Network devices and physical entry and monitoring systems are covered where they are in-scope systems; this extension does not change which systems are in scope.

### CTL-CM-004

**Approved software and images** (Document F; today maps A.8.19)

| Field | Value |
| --- | --- |
| Statement today | Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems. |
| Proposed statement | Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems; utility programs that can override system or application controls, listed in {privileged_utilities}, are installed or enabled only on the systems named for them there, can be run only by members of {privileged_utility_groups}, and every use of them is recorded as a security-relevant event for CTL-AU-001. |
| Added parameters (illustrative) | privileged_utilities = the entries in {approved_catalog} flagged as privileged utilities, built-in tools included, each with the systems or images where it may be present and enabled (for example script hosts in full language mode, registry and disk editors, debuggers and memory tools, sudo and su, remote shells, container exec and debug, database consoles that bypass the application, cloud run-command and serial console features); privileged_utility_groups = named administrator groups or roles per platform, each one a privileged role under CTL-AC-001 |
| Added Annex A | A.8.18 |
| NIST SP 800-53 Rev. 5 | adds AC-6(9); AC-6(10) |
| NIS2 Art. 21(2) point (other articles named) | adds (i) (access control policies, for who may run privileged utilities); Document F's own value stays "to verify" |
| Environments (illustrative) | Azure platform and AWS: VM Run Command, SSM Run Command and serial console limited to the listed roles; allow-listing by group on VMs (WDAC or AppLocker; sudo rules through configuration management); activity log or CloudTrail recording on. Azure workload: minimal images without shells or debug tools; exec and debug limited by Kubernetes RBAC; API server audit policy on. On-premises: application allow-listing rules by group, sudo rules, process-creation and script-block auditing through EDR. Legacy: COMPENSATING, unneeded tools removed from the frozen configuration, use only through the jump server of CTL-AC-001 with session recording. SaaS: n/a for the utility clause (tenant admin tools are admin roles under CTL-AC-001). |

Why each Annex A item maps here:

- **A.8.18 Use of privileged utility programs.** Utilities that can override controls are software this control already governs: they are flagged in the same approved catalog, restricted by the execution controls that enforce it (application allow-listing, sudo rules, platform role rules) and checked on the same sample of systems.

**Rationale.** CTL-AC-001 (privileged access) was considered, since utilities run under privileged accounts, but it controls who is privileged, not which tools they can run. CTL-CM-001 (configuration baseline) was also considered, since disabling a tool is often a baseline setting, but the baseline tests settings, not who can run a program. The execution controls of this control are where the restriction is enforced. Who may hold the privileged roles, for how long and with what authentication is tested under CTL-AC-001; this control tests that no one else can run the utilities. On each sampled system this control checks that use of every listed utility is recorded (process-creation or script-block auditing, sudo logging, API server audit policy, cloud activity logging for run-command); CTL-AU-001 tests that those events reach the central log platform on time and are retained with integrity protection. Conflicts between a privileged utility role and business duties in the same System are listed in the {sod_matrix} of CTL-AC-005.

## Items absorbed by controls proposed in another theme

- **A.8.10 Information deletion** → CTL-SI-003 Records retention and information deletion (see [a5-organizational.md](a5-organizational.md#ctl-si-003)). Information deletion is the other end of the same schedule. A retention policy that is never enforced at the end is the most common audit finding, so testing both ends in one control is intended. Listed by reference in the A.8 issue.
- **A.8.12 Data leakage prevention** → CTL-SC-005 Information transfer and data leakage prevention (see [a5-organizational.md](a5-organizational.md#ctl-sc-005)). Data leakage prevention is the technical enforcement of the same rules, by label and by content inspection, on the channels that remain open. Blocking removable media is CTL-MP-001. Listed by reference in the A.8 issue.
- **A.8.26 Application security requirements** → CTL-SA-001 Security requirements in projects and acquisitions (see [a5-organizational.md](a5-organizational.md#ctl-sa-001)). Application security requirements are the content of the same gate: they are identified when a system is developed or acquired. One gate, one record and one owner cover both, so they share a control. Listed by reference in the A.8 issue.

## Out of scope

- Any change to the app, the database, the seed, `CONTEXT.md` or the design prototype. If the product owner accepts these proposals, adding them to `public/design/enterprise-library/enterprise-data.js` (so the crosswalk shows no uncovered items) is a separate issue.
- Per-environment cells (party, origin, Stage, tests) for the new controls. They follow once the control-level proposal is accepted.

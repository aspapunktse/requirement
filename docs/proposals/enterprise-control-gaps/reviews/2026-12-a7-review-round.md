# Review round on the A.7 Enterprise Controls (2026-12)

Date: 2026-12-05. Issue: #223 (10 new Enterprise Controls for ISO 27001 Annex A, theme A.7). Method: each of the 10 controls got one reviewer sub-agent and one adversarial critic sub-agent. The critic tested the reviewer's findings and looked for new ones. A supervisor then settled conflicts and cross-control effects. The final text is in [a7-physical.md](../a7-physical.md); this file records what was found, what was changed and why.

## Supervisor decisions

1. **Default rule.** The critic's recommended final control is the text applied, because it already weighs the reviewer. Where the critic disagreed with or changed a reviewer finding, the critic's position wins unless a decision below says otherwise.
2. **Scope of edits.** Only a7 and the #223 issue body changed. a5, a6, a8 and the README are not edited in this round (same rule as the A.5 and A.6 rounds); changes the critics suggest there are listed as follow-ups. The README needs no change: control names, counts, the mapping table and the open questions stay valid.
3. **NIS2 citation.** Several reviewers found independently that the "all-hazards approach" and "physical environment" wording is in the opening sentence (chapeau) of NIS2 Art. 21(2), not in Art. 21(1). The seven controls that cited Art. 21(1) (CTL-PE-001, CTL-PE-002, CTL-PE-003, CTL-PE-005, CTL-PE-006, CTL-PE-007, CTL-MA-001) now use one form: "no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment)". Where a critic kept a lettered point, the form is "(x) (...); the Art. 21(2) chapeau (...) applies as well": (i) for CTL-PE-001 and (e) for CTL-MA-001. The critics had four different phrasings ("no direct point" in CTL-PE-006 and CTL-PE-003, others in CTL-PE-002 and CTL-MA-001); the CTL-PE-005 and CTL-PE-007 form was taken for all, so those critics' wording was overridden on this point only.
4. **Boundaries between A.7 controls are made consistent.** Where two critics gave conflicting texts for the same boundary, the supervisor chose one and changed the other control to match:
   - **Removable media**: tested under CTL-MP-001 wherever they are, off-premises included. CTL-PE-004 drops removable media from its asset list and says so in its Rationale.
   - **Environmental sensors**: in CTL-PE-003, as protection measures from the site risk assessment. The CTL-PE-003 critic's sentence that CTL-PE-007 places sensors was changed to say CTL-PE-007 tests only where equipment is placed relative to the hazards (CTL-PE-007 critic C4).
   - **Racks, cabinets and patch panels**: CTL-PE-007 tests racks and cabinets that house network equipment; CTL-PE-005 tests patch panels, termination points and cable rooms. Both Rationales say so.
   - **Site inspection interval**: CTL-PE-001, CTL-PE-005 and CTL-PE-007 all use 12 months, each with its own extra trigger (building work, building work that touches cable routes, equipment moved or added).
   - **Outside view**: CTL-PE-007 drops "out of view from outside"; CTL-PE-001 keeps the check for any outside sign of what a secure area holds (CTL-PE-007 critic C2).
   - **Equipment permanently installed off-premises**: sited and protected under CTL-PE-007, its presence and custody reconciled under CTL-PE-004 (CTL-PE-004 R3). A supervisor sentence was added to the CTL-PE-007 Rationale to match CTL-PE-004.
   - **Supporting utility equipment** (UPS, generator, cooling, fire suppression): owned and tested by CTL-PE-003 and serviced by suppliers under facilities contracts; CTL-MA-001 covers IT equipment only. The CTL-PE-003 reviewer's wish to move it into CTL-MA-001 (R8) was rejected by both the CTL-PE-003 critic (C2) and the CTL-MA-001 critic.
   - **Review of entry records** (NIST PE-6 b, PE-8 b): the CTL-PE-001 reviewer and critic suggested CTL-PE-002 take it; the CTL-PE-002 critic kept it out, because A.7.4 does not require it. The CTL-PE-002 text wins; PE-8 stays a partial mapping on CTL-PE-001. Asked of the product owner (question 3).
   - **Portable device encryption**: the CTL-MP-001 Rationale now says "full encryption of issued portable devices is CTL-PE-004", to match the new CTL-PE-004 statement, instead of "full-disk encryption of devices used off-premises".
5. **A.5 and A.6 round follow-ups for A.7 are settled here.** The CTL-PE-004 lifecycle suffix, the CTL-AC-007 training wording ("in their awareness training under CTL-AT-001") and NIS2 (g) as cyber hygiene are applied. Every A.7 control's NIST field lists the primary mapping first and matches its ID family (PE-3, PE-6, PE-13, PE-3 (d), PE-18, PE-17, PE-4, MA-2, AC-11, MP-6), so no ID changes.
6. **Two lifecycle suffix forms.** Topic-specific policies (CTL-PE-004, CTL-AC-007, CTL-MP-001) use "(lifecycle and acknowledgement tested under CTL-PM-002)". The secure-area rules of CTL-PE-006 are an operating procedure, and CTL-PM-002 tests acknowledgement only for policies, so CTL-PE-006 uses "(lifecycle tested under CTL-PM-002)" and records the briefing on each access grant as the acknowledgement.
7. **One owner role per control.** CTL-PE-005 keeps one owner, with facilities as evidence holders (its critic). CTL-PE-007's co-owner "with the head of network engineering" is removed (its critic). CTL-AC-007 keeps "Head of facilities, with the head of end-user computing", because its critic kept it and the form has precedent; a library-wide pass is a follow-up.
8. **One supervisor wording change**: CTL-AC-007's clear_desk_check_interval "quarterly, sampled" becomes "3 months, sampled", to read after "at least every" and to match CTL-PE-006.
9. **README open questions 1 and 6 stay open.** Where a critic's text depends on them, the current approach is kept and the dependency noted. Controls that depend on question 6 (physical controls in the cloud columns as party P): CTL-PE-001, CTL-PE-002, CTL-PE-003, CTL-PE-005, CTL-PE-006, CTL-PE-007, CTL-MA-001, CTL-MP-001. CTL-PE-004 and CTL-AC-007 do not (their cloud cells are n/a). CTL-PE-001 and CTL-MP-001 also depend on question 1 (offices, archives and paper in a single Organization cell).
10. **Product-owner questions go to this file**, not into control text.
11. **Style.** Plain English, same table shape as before, valid UTF-8. The issue body shows no parameters, only statement, the summary line, Rationale and the mapping-table "Why".

## CTL-PE-001 Physical perimeter and entry control

**Verdict.** The grouping of A.7.1, A.7.2 and A.7.3 holds, but nothing tested that access was authorized, the perimeter was only "defined", visitors were not identified, and the NIS2 citation was wrong.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Authorization of badges and keys is not tested, and shared door codes are allowed. | Agree with change | Applied with change | Shared codes excluded in entry_mechanism; the approver is the zone owner named in the site zone plan. |
| R2 | minor | NIS2 cites Art. 21(1) and misses point (i) for physical access. | Agree with change | Applied with change | Wording set by decision 3. |
| R3 | minor | The perimeter is only "defined"; delivery areas and outside signs of secure areas are missing. | Agree with change | Applied with change | Tested as findings from the site inspection fixed in time (C2); delivery and loading areas are zones in the site zone plan. |
| R4 | minor | Visitors are escorted but not identified. | Agree | Applied |  |
| R5 | minor | The cloud cells overstate the provider's role and ignore README open question 6. | Agree with change | Applied with change | Dependency on questions 6 and 1 noted, following the archive precedent of question 1. |
| R6 | nit | PE-3 should be listed first, as the primary mapping. | Agree | Applied |  |
| C1 | minor | Scope should be sites the organization occupies, not the providers' data centres. | n/a (critic finding) | Applied |  |
| C2 | minor | Perimeter gaps need a fix-in-time test, not just a defined perimeter. | n/a (critic finding) | Applied | {perimeter_inspection_interval} and {perimeter_finding_sla}; an unfixable finding goes to CTL-CA-003 as an exception. |
| C3 | nit | PE-16 is not added; incoming goods belong to CTL-CM-002. | n/a (critic finding) | Applied | Rationale sentence only. |
| C4 | nit | Mechanical keys are covered by "badges and keys". | n/a (critic finding) | Not applied | No change needed. |

**Changes made**

- Statement, old: "Every site that houses in-scope systems or information has a defined security perimeter and secure areas, entry is restricted to authorized persons by {entry_mechanism}, visitors are escorted, entries of personnel and visitors are recorded and the records kept for {entry_log_retention}, and the access list for secure areas is reviewed at least every {physical_access_review_period}."
- Statement, new: "Every site the organization occupies that houses in-scope systems or information has a site zone plan that sets its perimeter and zones (offices, secure areas, delivery and loading areas); every unsecured opening in the perimeter or a zone boundary, and every outside sign of what a secure area holds, found at the site inspection at least every {perimeter_inspection_interval} is fixed within {perimeter_finding_sla}; entry to each zone is restricted to authorized persons by {entry_mechanism}; badges and keys are issued only on the recorded approval of the zone owner and recorded against the holder; visitors are identified on arrival and escorted beyond reception; entries of personnel and visitors are recorded and the records kept for {entry_log_retention}; and the access list of every zone is reviewed at least every {physical_access_review_period}, with access no longer needed removed."
- Parameters: added perimeter_inspection_interval (12 months, and after building work) and perimeter_finding_sla (30 days; same day for a secure area); entry_mechanism -> personal badges, no shared door codes; physical_access_review_period adds 12 months for other zones.
- NIST: "PE-2; PE-3; PE-8" -> "PE-3; PE-2; PE-8".
- NIS2: "no direct point (the Art. 21(1) all-hazards approach applies)" -> "(i) (access control policies, for physical access); the Art. 21(2) chapeau (...) applies as well".
- Environments: dependency on README open questions 6 and 1 added.
- "Why" for A.7.1, A.7.2 and A.7.3 (table rows and bullets) rewritten to name the site zone plan, the inspection, the approved and reviewed access lists and the outside-sign check.
- Rationale: rewritten to state the one test, the zone owner, the exception route and the boundaries with CTL-AC-005, CTL-PS-001, CTL-PS-004, CTL-CM-002, CTL-PE-004, CTL-AC-006, CTL-PE-002 and CTL-SR-001.

**Mapping verification.** Resolved. PE-3 is primary and listed first; PE-2 holds for authorization and review of access lists; PE-8 holds in part (entry records kept; their review, PE-8 b, is not tested, see question 3). NIS2 (i) added for physical access, with the Art. 21(2) chapeau. PE-16 not added.

## CTL-PE-002 Physical security monitoring

**Verdict.** The split from CTL-PE-001 holds, but there was no test of the alarms and cameras, the monitoring system itself was unprotected, and confirmed intrusions had no route to incident handling.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | No periodic test of alarms and camera coverage. | Agree with change | Applied with change | Coverage anchored to the entry points and secure areas defined under CTL-PE-001; the reviewer's "after every change" trigger dropped. |
| R2 | minor | Access to recordings and to the monitoring system, and retention of recordings, are not covered. | Agree with change | Applied with change | Access limited to {monitoring_access_roles}; retention left to CTL-SI-003's schedule (C1). |
| R3 | minor | Confirmed unauthorized entry is not routed to CTL-IR-001. | Agree | Applied |  |
| R4 | minor | NIS2 cites Art. 21(1). | Agree | Applied with change | Wording set by decision 3. |
| R5 | nit | "Sites" should read "Every site", as in CTL-PE-001. | Agree | Applied |  |
| R6 | nit | The "Why" line only repeats the item name. | Agree with change | Applied with change |  |
| C1 | minor | A retention parameter here would duplicate CTL-SI-003. | n/a (critic finding) | Applied | Rationale points to CTL-SI-003; the legal basis for cameras to CTL-PM-004. |
| C2 | minor | The mechanism must name what the coverage check tests (unoccupied areas, accessible windows). | n/a (critic finding) | Applied |  |
| C3 | nit | PE-6(1) (intrusion alarms) left out, as Document F lists no enhancements of this kind. | n/a (critic finding) | Not applied | No change needed. |
| C4 | nit | The reviewer counted eight controls citing Art. 21(1); seven is right. | n/a (critic finding) | Applied | Decision 3 lists seven. |

**Changes made**

- Statement, old: "Sites that house in-scope systems or information are monitored continuously for unauthorized entry by {monitoring_mechanism}, every outage or gap in monitoring coverage is recorded and fixed within {monitoring_gap_sla}, and alarms are responded to within {alarm_response_time}."
- Statement, new: "Every site that houses in-scope systems or information is monitored continuously for unauthorized entry by {monitoring_mechanism}; the alarms and cameras are tested, and their coverage of the entry points and secure areas defined under CTL-PE-001 and of unoccupied areas checked, at least every {monitoring_test_interval}; every outage or gap in monitoring coverage is recorded and fixed within {monitoring_gap_sla}; access to view recordings or to change or disable the monitoring system is limited to {monitoring_access_roles}; and alarms are responded to within {alarm_response_time}, with every confirmed unauthorized entry reported as a security incident under CTL-IR-001."
- Parameters: monitoring_mechanism names external doors, accessible windows, unoccupied areas and an alarm receiving centre; added monitoring_test_interval (6 months) and monitoring_access_roles.
- NIS2: -> "no lettered point (the Art. 21(2) chapeau: ...)".
- Environments: dependency on README open question 6 noted.
- "Why" for A.7.4: "Physical security monitoring." -> "Monitoring detects unauthorized entry that the entry controls of CTL-PE-001 miss; the alarm and camera tests, the outage log, the monitoring system's user list and the alarm response records are the evidence."
- Rationale: test described as detection and response; one sample test; retention under CTL-SI-003; legal basis under CTL-PM-004; PE-6 b out of scope.

**Mapping verification.** Resolved. PE-6 holds as the only mapping (a: monitoring, c: response via CTL-IR-001). PE-6 b (review of entry logs) is not tested here; see decision 4 and question 3. NIS2: chapeau only.

## CTL-PE-003 Environmental protection and supporting utilities

**Verdict.** The grouping of A.7.5 and A.7.11 holds, but the site risk assessment had no timing or review, "protected against each threat" had no evidence, utility failure alarms and capacity were missing, and PE-18 belonged to siting.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The site risk assessment has no review interval or change trigger. | Agree with change | Applied with change | Made before move-in as well (C1). |
| R2 | major | "Protected against each applicable threat" has no evidence; each threat needs a recorded measure. | Agree with change | Applied with change |  |
| R3 | major | Utility failure alarms and capacity for the load are not tested. | Agree with change | Applied with change | Capacity for power and cooling only; the alarm recipient is its own parameter, not CTL-PE-002's monitoring. |
| R4 | minor | NIS2 cites Art. 21(1). | Agree with change | Applied with change | Wording set by decision 3, not the critic's "no direct point" form. |
| R5 | minor | Humidity and telecommunications missing from the threat list. | Agree | Applied |  |
| R6 | minor | Emergency power-off and water shut-off are not covered. | Agree with change | Applied with change | Inspected on the 12-month round; emergency lighting added. |
| R7 | minor | NIST order and PE-18: PE-18 is siting (CTL-PE-007); PE-23 fits the site's hazards. | Agree with change | Applied with change | PE-13 first, PE-18 removed, PE-23 added. |
| R8 | minor | Utility equipment maintenance should move into CTL-MA-001. | Agree with change | Applied with change | Rationale states suppliers service utility equipment under facilities contracts; the move into CTL-MA-001 is rejected (C2, decision 4). |
| R9 | nit | Landlord- or colocation-run sites are not covered by README open question 6. | Agree | Not applied | Asked of the product owner (question 2). |
| C1 | minor | The assessment must be made before in-scope systems move in; link to CTL-SA-001 for projects. | n/a (critic finding) | Applied |  |
| C2 | minor | Utility equipment is not moved into CTL-MA-001: different owner and evidence. | n/a (critic finding) | Applied |  |
| C3 | nit | "One evidence source" should read "one evidence file per site". | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Sites and rooms that house in-scope systems, equipment or information, wherever they are (equipment rooms, wiring cupboards, offices, archives), have a site risk assessment of physical and environmental threats (at least fire, water, temperature and power failure, plus location-specific threats such as earthquake, storm or hazardous materials), are protected against each applicable threat, and their protection systems and supporting utilities are tested at least every {utility_test_interval}."
- Statement, new: "Sites and rooms that house in-scope systems, equipment or information, wherever they are (equipment rooms, wiring cupboards, offices, archives), have a site risk assessment of physical and environmental threats (at least fire, water, temperature and humidity, and failure of power, cooling and telecommunications, plus location-specific threats such as earthquake, storm or hazardous materials), made before in-scope systems or information are moved in and reviewed at least every {site_risk_review_period} and when the site or its use changes, that records a protection measure for each threat it rates applicable; every recorded measure is in place; and the protection systems and supporting utilities are tested at least every {utility_test_interval}, including the alarm that signals a failure or out-of-range condition to {environmental_alarm_recipient} and, for power and cooling, their capacity for the current load."
- Parameters: added site_risk_review_period (12 months) and environmental_alarm_recipient; utility_test_interval lists the 6-month load test and the 12-month round, including emergency lighting, emergency power-off and water shut-off.
- NIST: "PE-10; PE-11; PE-12; PE-13; PE-14; PE-15; PE-18" -> "PE-13; PE-14; PE-15; PE-11; PE-10; PE-12; PE-23".
- NIS2: -> "no lettered point (the Art. 21(2) chapeau: ...)".
- Environments: dependency on README open question 6 noted.
- "Why" for A.7.5 and A.7.11 (table rows and bullets) rewritten for the assessment made before use, the recorded measures, the failure alarms and the capacity check.
- Rationale: one evidence file per site; sensors (decision 4); supplier servicing; redundant supplies; link to CTL-SA-001; PE-23 and PE-18.

**Mapping verification.** Resolved. PE-13 is primary; PE-14, PE-15, PE-11, PE-10 and PE-12 hold for the threats and utilities named; PE-23 added for location-specific hazards; PE-18 moved to CTL-PE-007. NIS2: chapeau only.

## CTL-PE-006 Working in secure areas

**Verdict.** The split from CTL-PE-001 holds, but "briefed to everyone" had no evidence or timing, violations had no route, the rules were thin, and both NIST mappings were unverified.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The briefing has no evidence and no timing. | Agree with change | Applied with change | The briefing date is recorded on the access grant and is a gate before access. |
| R2 | major | Violations are only "recorded as a finding", with no follow-up. | Agree with change | Applied with change | Recorded as deviations under CTL-CA-003; no exception route for a person's violation (C2). |
| R3 | minor | The rules miss portable devices, need-to-know and checks on vacant areas. | Agree with change | Applied with change |  |
| R4 | minor | The rules need a lifecycle suffix. | Agree with change | Applied with change | "(lifecycle tested under CTL-PM-002)", as the rules are a procedure (decision 6). |
| R5 | minor | NIST PE-2 and PE-3 "(to verify)": PE-3 (d) fits; PE-2 does not. | Agree with change | Applied with change | PL-4 not added; it stays on CTL-PM-002. |
| R6 | minor | NIS2 cites Art. 21(1). | Agree with change | Applied with change | Wording set by decision 3, not the critic's "no direct point". |
| R7 | minor | Spot checks should run per secure area. | Agree | Applied |  |
| R8 | nit | "Quarterly" should read "3 months" after "at least every". | Agree | Applied |  |
| C1 | minor | Escorted visitors get no access grant and so no briefing; say who applies the rules for them. | n/a (critic finding) | Applied |  |
| C2 | minor | A person's violation must not be accepted as an exception. | n/a (critic finding) | Applied |  |
| C3 | nit | A violation that is also a security event goes to CTL-IR-001 as well. | n/a (critic finding) | Applied |  |
| C4 | nit | Environments should name the evidence. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "The rules for working in secure areas {secure_area_rules} are posted at each secure area and briefed to everyone authorized to enter, and compliance is spot-checked at least every {secure_area_check_interval}, with each violation recorded as a finding."
- Statement, new: "The rules for working in secure areas {secure_area_rules} are posted at each secure area defined under CTL-PE-001; each person is briefed on them before their secure-area access is granted under CTL-PE-001, with the briefing date recorded on the grant; compliance at each secure area is spot-checked at least every {secure_area_check_interval}; and each violation is recorded as a deviation under CTL-CA-003."
- Parameters: secure_area_rules becomes the secure-area working procedure with recording, portable-device, need-to-know, lone-working, supervision and vacant-area rules, plus the suffix; secure_area_check_interval "quarterly" -> "3 months".
- NIST: "PE-2 (to verify); PE-3 (to verify)" -> "PE-3 (d)".
- NIS2: -> "no lettered point (the Art. 21(2) chapeau: ...)".
- Environments: evidence named; dependency on README open question 6 noted.
- "Why" for A.7.6 rewritten for the posted and briefed rules, per-area spot checks and deviations.
- Rationale: procedure versus policy, visitors, CTL-AT-001, CTL-CA-003, CTL-PS-003, CTL-IR-001, why PE-2 was dropped.

**Mapping verification.** Resolved. PE-3 (d) ("security safeguards ... to control access to areas within the facility") is the closest NIST fit and listed alone; PE-2 dropped (access authorizations are CTL-PE-001's test); PL-4 stays on CTL-PM-002. NIS2: chapeau only.

## CTL-PE-007 Equipment siting and protection

**Verdict.** A control of its own is right, but printers sat in the locked-rack list, separation from other parties' equipment and output protection were missing, the sensor and cabinet clauses overlapped with CTL-PE-003 and CTL-PE-005, and the movable-equipment clause duplicated CTL-AC-007 and CTL-PE-004.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Movable and end-user equipment overlaps with CTL-AC-007 and CTL-PE-004; keep only rules tested here. | Agree with change | Applied with change | Replaced by {equipment_protection_rules} on the premises. |
| R2 | major | Separation from equipment the organization does not manage is missing. | Agree | Applied |  |
| R3 | minor | Output devices (screens, printers) need protection from viewing and taking output. | Agree | Applied |  |
| R4 | minor | Placement should refer to CTL-PE-003's site risk assessment, not "where hazards exist". | Agree with change | Applied with change | Sensors removed; they are CTL-PE-003's (decision 4). |
| R5 | minor | NIS2 cites Art. 21(1). | Agree with change | Applied with change | This form was adopted for all controls (decision 3). |
| R6 | minor | Deviations found at the inspection should be recorded. | Agree | Applied |  |
| R7 | nit | PE-5 "(to verify)" holds for output devices. | Agree | Applied |  |
| C1 | major | Printers in the locked-rack list would fail every office. | n/a (critic finding) | Applied | Printers moved to the output-device clause. |
| C2 | minor | "Out of view from outside" repeats CTL-PE-001's outside-sign check. | n/a (critic finding) | Applied | Decision 4. |
| C3 | minor | Cabinets overlap with CTL-PE-005. | n/a (critic finding) | Applied | Decision 4. |
| C4 | minor | The CTL-PE-003 Rationale must not say CTL-PE-007 places sensors. | n/a (critic finding) | Applied | CTL-PE-003 Rationale changed (decision 4). |
| C5 | nit | Use the same 12-month value across the three site inspections. | n/a (critic finding) | Applied | Decision 4. |

**Changes made**

- Statement, old: "Fixed in-scope equipment (servers, network and storage equipment, printers handling in-scope information), wherever it is located, is installed in a locked rack, cabinet or room, away from public areas and visitor routes and out of view from outside, with environmental sensors where hazards exist; movable and end-user equipment is protected according to its risk (cable locks or locked storage when unattended, screens out of public view); and siting is checked at the site inspection at least every {siting_inspection_interval}."
- Statement, new: "Fixed in-scope equipment (servers, network and storage equipment), wherever it is located, is installed in a locked rack, cabinet or room, separated from equipment the organization does not manage, away from public areas and visitor routes, and not placed where the site risk assessment under CTL-PE-003 identifies an unmitigated hazard; on the organization's premises, screens, printers and other output devices that handle in-scope information are positioned or secured so that unauthorized persons cannot view or take their output, and the equipment protection rules {equipment_protection_rules} are followed; and each site's siting is inspected at least every {siting_inspection_interval}, with each deviation recorded as a finding."
- Parameters: added equipment_protection_rules.
- Owner: "Head of facilities, with the head of network engineering" -> "Head of facilities" (decision 7).
- NIST: "PE-18; PE-5 (to verify)" -> "PE-18; PE-5".
- NIS2: -> "no lettered point (the Art. 21(2) chapeau: ...)".
- Environments: dependency on README open question 6 noted, with what leaves the cloud cells if they become n/a.
- "Why" for A.7.8 adds separation and output protection.
- Rationale: boundaries with CTL-PE-003, CTL-AC-007, CTL-PE-004, CTL-PE-005 and CTL-CM-002; supervisor sentence on equipment permanently installed off-premises (decision 4).

**Mapping verification.** Resolved. PE-18 is primary (location of system components, hazards and unauthorized access); PE-5 holds for output devices ("to verify" removed). PE-18 is no longer on CTL-PE-003. NIS2: chapeau only.

## CTL-PE-004 Assets off-premises

**Verdict.** A separate control for A.7.9 is right, but the device population was unclear, personal devices and permanently installed equipment were missing, lost assets had no route, and removable media overlapped with CTL-MP-001.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | "Managed devices used off-premises" cannot be tested; every issued portable device needs the controls. | Agree with change | Applied with change | Population taken from the asset register (C1). |
| R2 | major | Personal devices reaching organizational data are not covered. | Agree with change | Applied with change | App protection with selective wipe. |
| R3 | minor | Equipment permanently installed off-premises is missing. | Agree with change | Applied with change | Reconciled here, protected under CTL-PE-007 (decision 4). |
| R4 | minor | Lost or tampered assets have no route to incident handling. | Agree with change | Applied with change | Reported as a security event under CTL-IR-001. |
| R5 | minor | The off-site record should hold authorization and custodian. | Agree | Applied |  |
| R6 | minor | "Can be located" adds a privacy question and is not in A.7.9. | Agree with change | Applied with change | Removed from the statement; whether tracking is used is set in the policy. |
| R7 | minor | Lifecycle suffix (A.6 follow-up). | Agree | Applied |  |
| R8 | minor | NIST incomplete: PE-16, AC-19(5), MP-6(8) and others. | Agree with change | Applied with change | SC-28(1) added; AC-19(5) kept for phones and tablets, not laptops (C2). |
| R9 | nit | NIS2 (i) holds; drop "(to verify)". | Agree | Applied |  |
| R10 | nit | Environments should name the reports compared. | Agree with change | Applied with change |  |
| C1 | major | The device population must come from the asset register, not from Intune, or unenrolled devices pass. | n/a (critic finding) | Applied |  |
| C2 | minor | Add SC-28(1); AC-19(5) does not apply to laptops. | n/a (critic finding) | Applied |  |
| C3 | minor | The reviewer's statement was too long; trim. | n/a (critic finding) | Applied |  |
| C4 | nit | MP-5's reason should be "paper and other media carried off-site". | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Assets that hold or process in-scope information (devices, removable media, paper, specialist equipment) are taken off-premises only under the rules {offsite_asset_rules}, which set protection by asset type and by the risk of the location and journey; every managed device used off-premises has full-disk encryption and can be located, locked and wiped remotely, and the record of other assets taken off-site is reconciled at least every {offsite_reconciliation_period}."
- Statement, new: "Assets that hold or process in-scope information (devices, paper, specialist equipment) are taken off-premises only as permitted by {offsite_asset_rules}, which set protection by asset type and by the risk of the location and journey; every portable device the organization issues (laptop, tablet, mobile phone) is enrolled in device management, encrypted in full and can be locked and wiped remotely; personal devices reach organizational data only through apps under an app protection policy that can wipe that data selectively; and every other asset off-premises, taken off-site or permanently installed there, is recorded with its authorization and current custodian and reconciled at least every {offsite_reconciliation_period}, and any asset not accounted for or found tampered with is reported as a security event under CTL-IR-001."
- Removable media removed from the asset list (decision 4).
- Parameters: offsite_asset_rules adds whether location tracking is used and the suffix "(lifecycle and acknowledgement tested under CTL-PM-002)".
- NIST: "PE-17; AC-19; MP-5 (to verify)" -> "PE-17; PE-16; AC-19; AC-19(5); MP-5; MP-6(8); SC-28(1)".
- NIS2: "(i) (to verify)" -> "(i)".
- Environments: the asset register compared with the Intune compliance and app protection reports; organization-wide off-site record.
- "Why" for A.7.9 rewritten for issued and personal devices and permanently installed equipment.
- Rationale: boundaries with CTL-AC-006, CTL-PS-004, CTL-CM-002, CTL-MP-001, CTL-PE-007, CTL-SC-001 and CTL-SI-001.

**Mapping verification.** Resolved. PE-17 is primary (alternate work sites); PE-16 for assets leaving the facility; AC-19 and AC-19(5) for mobile devices (full-device encryption, phones and tablets); MP-5 for paper and other media carried off-site; MP-6(8) for remote wipe; SC-28(1) for encryption of the laptops. NIS2 (i) holds.

## CTL-PE-005 Cabling security

**Verdict.** Sound split and owner, but cabling was not labelled or documented, "disabled ports" was too broad, locked conduits are impractical, and the cabinet clause overlapped with CTL-PE-007.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | minor | Cabling is not labelled or documented, so the inspection has nothing to check against. | Agree | Applied |  |
| R2 | minor | "Separated or shielded where interference is a risk" needs a standard. | Agree with change | Applied with change | {cabling_standard} with EN 50174-2 as the example. |
| R3 | minor | Inspection should be against the documentation. | Agree | Applied |  |
| R4 | minor | "Unused network ports are disabled" is too broad; target spare jacks in public areas. | Agree with change | Applied with change | Spare jacks in public areas, visitor routes and meeting rooms give no access to in-scope networks. |
| R5 | minor | Power cabling is facilities' work; add a co-owner. | Disagree with the fix | Not applied | One owner kept; facilities record power routes in the same documentation as evidence holders (decision 7). |
| R6 | nit | NIS2 cites Art. 21(1). | Agree with change | Applied with change | This form was adopted for all controls (decision 3). |
| R7 | nit | PE-9 covers power cabling only; say so. | Agree | Applied |  |
| C1 | minor | "Enclosed and locked" conduits are impractical; shared areas should be defined. | n/a (critic finding) | Applied | "Always enclosed in areas shared with other tenants or open to the public". |
| C2 | minor | Power cabling must be recorded in the same documentation. | n/a (critic finding) | Applied |  |
| C3 | nit | The "Why" line still named disabled ports. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Power and telecommunications cabling that carries in-scope data or supplies in-scope systems runs in access-controlled areas or in enclosed and secured conduits or ducts (always enclosed and locked in shared or public areas), is separated or shielded where interference is a risk, patch panels and network cabinets are locked, unused network ports are disabled, and cabling is inspected for damage, tampering and unauthorized devices at least every {cabling_inspection_interval}."
- Statement, new: "Power and telecommunications cabling that carries in-scope data or supplies in-scope systems is labelled at both ends and recorded in the cabling documentation, runs in access-controlled areas or in enclosed and secured conduits or ducts (always enclosed in areas shared with other tenants or open to the public), and power and data cabling are separated or shielded as {cabling_standard} requires; patch panels, termination points and cable rooms are locked; spare network jacks in public areas, on visitor routes and in meeting rooms give no access to in-scope networks; and cabling is inspected against the documentation for damage, tampering and unauthorized devices at least every {cabling_inspection_interval}."
- "Network cabinets" removed; racks and cabinets are CTL-PE-007's (decision 4).
- Parameters: added cabling_standard; cabling_inspection_interval "after building work" -> "after building work that touches cable routes".
- NIST: "PE-4; PE-9" -> "PE-4; PE-9 (power cabling)".
- NIS2: -> "no lettered point (the Art. 21(2) chapeau: ...)".
- Environments: dependency on README open question 6 noted.
- "Why" for A.7.12: the prevention list names labelled and documented cabling, locked termination points and spare jacks.
- Rationale: owner and evidence holders; boundary with CTL-PE-007, CTL-PE-001 and CTL-PE-003; spare-jack options; CTL-SC-001.

**Mapping verification.** Resolved. PE-4 is primary (protection of transmission lines); PE-9 holds for power cabling only. NIS2: chapeau only.

## CTL-MA-001 Equipment maintenance

**Verdict.** The split and the MA prefix hold, but the schedule had no parameter, remote maintenance and the check for tampering were missing, the confidentiality alternative was too wide, MA-6 did not fit and NIS2 (e) was missed.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | Remote maintenance is not covered. | Agree with change | Applied with change | Vendor call-home channels included (C2). |
| R2 | minor | The schedule needs a parameter and a maintenance plan. | Agree with change | Applied with change |  |
| R3 | minor | "Authorized personnel" needs a list. | Agree | Applied |  |
| R4 | minor | The check before return should cover tampering and function. | Agree with change | Applied with change |  |
| R5 | minor | Faults should be recorded, not only jobs. | Agree with change | Applied with change |  |
| R6 | minor | NIS2 (e) (maintenance of network and information systems) applies. | Agree | Applied | Form set by decision 3. |
| R7 | minor | NIST: add MA-4; MA-6 does not fit. | Agree with change | Applied with change | MA-6 removed; reason in the Rationale. |
| R8 | nit | Sanitisation should point to CTL-MP-001's standard. | Agree with change | Applied with change |  |
| R9 | nit | The confidentiality agreement should point to CTL-PS-002. | Agree with change | Applied with change |  |
| C1 | minor | The Art. 21(1) citation is wrong in the other six controls too. | n/a (critic finding) | Applied | Decision 3. |
| C2 | minor | Vendor remote-support tunnels opened outbound are remote access. | n/a (critic finding) | Applied |  |
| C3 | minor | The confidentiality alternative applies only to equipment that comes back. | n/a (critic finding) | Applied |  |
| C4 | minor | End-user devices are in scope; one owner. | n/a (critic finding) | Applied |  |
| C5 | nit | The "Why" line should describe the sample. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Equipment of in-scope systems is maintained according to the supplier-recommended schedule by authorized personnel or suppliers, each maintenance job is approved beforehand and supervised when done by a supplier on site, affected security controls are checked to work afterwards, every job is recorded with who did what and when, and equipment sent off-site for repair is sanitised first or covered by a confidentiality agreement."
- Statement, new: "Equipment of in-scope systems is maintained to {maintenance_schedule} only by personnel and suppliers on the authorized maintenance list; each job, on site or remote, is approved beforehand, with a supplier supervised on site or given remote access only for that job; equipment is checked for tampering and correct function, with the affected security controls, before it returns to operation; every fault and job is recorded with who did what and when; and equipment leaving for repair is first sanitised to the {sanitisation_standard} of CTL-MP-001 or goes to a supplier under a confidentiality agreement of CTL-PS-002."
- Parameters: "none" -> maintenance_schedule; {sanitisation_standard} is defined by CTL-MP-001.
- NIST: "MA-2; MA-5; MA-6" -> "MA-2; MA-4; MA-5".
- NIS2: -> "(e) (maintenance of network and information systems); the Art. 21(2) chapeau (...) applies as well".
- Environments: end-user devices included; dependency on README open question 6 noted.
- "Why" for A.7.13 rewritten as a sample from the CTL-CM-002 inventory.
- Rationale: utility equipment stays with CTL-PE-003; remote maintenance; CTL-AC-006, CTL-AC-001, CTL-IA-001, CTL-PE-004, CTL-MP-001; why MA-6 is not mapped.

**Mapping verification.** Resolved. MA-2 is primary (controlled maintenance); MA-4 added for remote maintenance; MA-5 holds for maintenance personnel; MA-6 removed (timely maintenance is not tested). NIS2 (e) added, with the chapeau.

## CTL-AC-007 Clear desk and clear screen

**Verdict.** Right home and ID, but the clear desk rules were not stated, shared areas and personal devices were missing, and two mappings were unverified.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | major | The clear desk rules are not stated; add {clear_desk_rules} with the suffix. | Agree with change | Applied with change | "At Sensitivity Level Internal or above (CTL-RA-001)" and "screen locked when the device is left unattended" (C2). |
| R2 | minor | The check should cover shared areas and record violations. | Agree | Applied |  |
| R3 | minor | "Each year" should follow CTL-AT-001's interval (A.6 follow-up). | Agree | Applied |  |
| R4 | minor | The lock must hide content; personal devices are missing. | Agree with change | Applied with change | Personal devices named in the subject (C1). |
| R5 | minor | Add MP-2 and MP-4, from NIST's crosswalk; NIS2 (g) as cyber hygiene. | Agree | Applied | Crosswalk verified in NIST SP 800-53 Rev. 4 Appendix H, Table H-2. |
| R6 | nit | Cloud columns are n/a and do not depend on README open question 6. | Agree | Applied |  |
| C1 | minor | Personal devices appear in a parameter while the subject says "Managed devices". | n/a (critic finding) | Applied |  |
| C2 | nit | "Device locked" can be read as a physical lock. | n/a (critic finding) | Applied |  |
| C3 | nit | Say why PE-5 stays on CTL-PE-007. | n/a (critic finding) | Applied |  |

**Changes made**

- Statement, old: "Managed devices lock the screen after at most {screen_lock_timeout} of inactivity through the configuration baseline; the clear desk rules apply in offices, at home and at temporary work locations, office desks pass the clear desk check run at least every {clear_desk_check_interval}, and personnel working elsewhere confirm the rules each year in their awareness training."
- Statement, new: "Managed devices, through the configuration baseline, and the organization's apps on personal devices, through the app protection of CTL-AC-006, lock after at most {screen_lock_timeout} of inactivity, hiding the content until the user signs in again; the clear desk and clear screen rules {clear_desk_rules} apply in offices, at home and at temporary work locations; office desks and shared areas (printers, meeting rooms, whiteboards) are spot-checked against them at least every {clear_desk_check_interval}, with each violation recorded as a finding; and personnel working elsewhere confirm the rules in their awareness training under CTL-AT-001."
- Parameters: screen_lock_timeout adds the personal-device app PIN; added clear_desk_rules with the suffix; clear_desk_check_interval "quarterly, sampled" -> "3 months, sampled" (decision 8).
- NIST: "AC-11; AC-11(1) (to verify)" -> "AC-11; AC-11(1); MP-2; MP-4 (NIST's ISO/IEC 27001:2013 crosswalk maps the predecessor A.11.2.9 to AC-11, MP-2 and MP-4)".
- NIS2: "(g) (to verify)" -> "(g) (basic cyber hygiene; the training half of (g) is CTL-AT-001)".
- Environments: the desk check covers every office; n/a for the cloud columns.
- "Why" for A.7.7: unchanged.
- Rationale: policy under CTL-PM-002, home working under CTL-AT-001 and CTL-CA-003, output devices under CTL-PE-007, AC-12 out of scope.

**Mapping verification.** Resolved. AC-11 is primary (a: lock after inactivity, b: until the user signs in again); AC-11(1) holds (content hidden). MP-2 and MP-4 verified in NIST SP 800-53 Rev. 4 Appendix H, Tables H-1 and H-2, which map A.11.2.9 to AC-11, MP-2 and MP-4; the Rev. 5 mapping document could not be retrieved. NIS2 (g) holds for the hygiene half.

## CTL-MP-001 Storage media lifecycle and secure disposal

**Verdict.** The grouping of A.7.10 and A.7.14 holds, but "encrypted" and "recorded with an owner" were stated for every medium, devices containing media and paper were not covered, the transport rules duplicated CTL-SC-005, and the sanitisation standard was out of date.

| Id | Severity | Summary | Critic position | Outcome | Why not applied or changed |
| --- | --- | --- | --- | --- | --- |
| R1 | minor | Approved media should be a parameter. | Agree | Applied |  |
| R2 | minor | Recording every fixed drive individually is impractical. | Agree with change | Applied with change | Removable media individually against a "holder"; fixed drives through their device or array. |
| R3 | minor | Transport rules overlap with CTL-SC-005. | Agree with change | Applied with change | Channels set only in CTL-SC-005; the reviewer's CTL-PE-004 sentence dropped. |
| R4 | minor | Devices that contain media (printers, phones, appliances) are missing. | Agree | Applied |  |
| R5 | minor | The sanitisation record needs set fields. | Agree with change | Applied with change | {sanitisation_record}. |
| R6 | minor | Paper disposal is not covered. | Agree with change | Applied with change | Route and method for all printed in-scope information. |
| R7 | minor | NIST SP 800-88 Rev. 1 is superseded; methods by level. | Agree with change | Applied with change | Rev. 2 with IEEE 2883; no blanket "destroy for Highly Sensitive". |
| R8 | nit | NIS2 (i) holds; drop "(to verify)". | Agree | Applied |  |
| R9 | nit | Environments should name the evidence. | Agree with change | Applied with change |  |
| C1 | minor | Removable media boundary with CTL-PE-004. | n/a (critic finding) | Applied | Decision 4. |
| C2 | minor | The reviewer's statement was too long. | n/a (critic finding) | Applied |  |
| C3 | minor | MP-6(1) needs a hook in the statement (verified result). | n/a (critic finding) | Applied |  |
| C4 | nit | MP-6 should be listed first, as the ID's anchor. | n/a (critic finding) | Applied |  |
| C5 | nit | Who owns paper disposal. | n/a (critic finding) | Not applied | Asked of the product owner (question 1). |

**Changes made**

- Statement, old: "Every storage medium holding in-scope information, fixed (internal drives, storage arrays) or removable, is recorded with an owner, encrypted, stored according to its classification and transported only by the approved means {media_transport_rules}; removable storage media are blocked on managed devices except for approved media; and every storage medium and device holding in-scope information is sanitised to {sanitisation_standard} with a recorded certificate before disposal or re-use."
- Statement, new: "Every storage medium holding in-scope information is recorded in the asset inventory of CTL-CM-002 (removable media individually, against a holder; fixed drives through the device or array that holds them); removable storage media are blocked on managed devices except {approved_media}, and removable media holding in-scope information are encrypted; media are stored and removed from site under {media_handling_rules}, and every shipment of media between sites or to an external party uses a channel the transfer rules of CTL-SC-005 allow for its level and is logged from dispatch to receipt; every storage medium and every device that contains one (including printers, phones and network and storage appliances) is sanitised or destroyed to {sanitisation_standard} before disposal, re-use or return to a lessor or supplier, with the result verified and kept in a {sanitisation_record}; and printed in-scope information is disposed of only through locked confidential-waste containers or a shredder meeting the same standard."
- Parameters: media_transport_rules replaced by media_handling_rules (with the suffix); added approved_media and sanitisation_record; sanitisation_standard "NIST SP 800-88 Rev. 1 (clear, purge or destroy according to classification)" -> NIST SP 800-88 Rev. 2 with IEEE 2883, by re-use and level, and DIN 66399 for paper.
- NIST: "MP-2; MP-4; MP-5; MP-6; MP-7" -> "MP-6; MP-6(1); MP-7; MP-4; MP-5; MP-2".
- NIS2: "(i) (to verify)" -> "(i)".
- Environments: disposal and paper evidence; README open questions 1 and 6; cryptographic erase in the cloud under CTL-SC-004.
- "Why" for A.7.10 and A.7.14 (table rows and bullets) rewritten for the inventory, the holder, encryption, logged shipments and verified sanitisation records.
- Rationale: one sample decides both items; boundaries with CTL-SI-003, CTL-SC-001, CTL-PE-004 (supervisor wording, decision 4), CTL-SC-005, CTL-MA-001, CTL-PS-004 and CTL-CM-002.

**Mapping verification.** Resolved. MP-6 is primary and listed first; MP-6(1) for review, approval and verification of sanitisation; MP-7 for media use; MP-4 and MP-5 for storage and transport; MP-2 for access. NIS2 (i) holds.

## Follow-ups for other issues

For #221 (A.5 organizational), #222 (A.6 people), #224 (A.8 technological) and Document F:

- CTL-SI-003 (#221): after "Destroying paper records at the end of their period is tested here." add "The disposal route and destruction method for paper are CTL-MP-001." Recommended: name "video recordings and alarm logs from physical monitoring" as an example records category, as CTL-PE-002 relies on it. Superseded for the first part by open question 1: paper disposal moved to CTL-SI-003 (2026-12-05).
- CTL-SC-005 (#221): its transfer_rules should name the physical-media transport channels that CTL-MP-001 now points to.
- CTL-PS-004 (#221): "BYOD rules under A.8.1 in CTL-SI-001" could become "the remote wipe capability of issued devices and the selective wipe capability on personal devices is CTL-PE-004".
- CTL-AC-006 (#222): optional note: "encryption and remote wipe of issued portable devices are tested under CTL-PE-004".
- CTL-CA-003 (#221): optional note that the CTL-PE-006 spot checks count as compliance checks.
- CTL-CM-002 (Document F): record a location for fixed equipment, and removable media individually against a holder, alongside keys and badges (as the A.5 round already noted).
- CTL-SC-007 (#224): NIS2 (g) as cyber hygiene, not training, as applied to CTL-AC-007.
- Library-wide: one owner role per control, with other parties named as evidence holders (CTL-SA-001 in a5, CTL-AC-007 here, the a8 "procurement with software engineering" control). CTL-AC-007 done under open question 5 (2026-12-05); CTL-SA-001 and CTL-SR-003 done under A.8 open question 6 (2026-12-05).
- Library-wide: record the two lifecycle suffix forms (decision 6) in the README conventions.
- Library-wide: cite NIST's ISO/IEC 27001 crosswalk with the 2013 predecessor item numbers, as CTL-PM-004 and now CTL-AC-007 do.
- README open question 6: consider adding the case of on-premises sites run by a landlord or colocation provider (question 2 below). Applied under open question 2 (2026-12-05).

## Open questions for the product owner

Asked after the round; the product owner answered all six on 2026-12-05.

1. **Paper disposal in CTL-MP-001** (critic C5). CTL-SI-003 decides when records are destroyed; CTL-MP-001 now sets how paper is destroyed and the route it takes. Current choice: route and method in CTL-MP-001 under the head of IT operations, with facilities free to run the confidential-waste containers as evidence holders. Alternative: move paper disposal to CTL-SI-003. **Answer:** move paper disposal to CTL-SI-003. Applied: CTL-SI-003's statement now also tests how printed in-scope information is destroyed and the route it takes (locked confidential-waste containers or shredders, certificates of destruction), with {paper_destruction_standard} (DIN 66399 P-4 and P-5) as its parameter, MP-6 (paper) in its NIST field and facilities as evidence holder; its owner is unchanged. CTL-MP-001 loses the paper clause, the paper part of {sanitisation_standard}, the paper line in Environments and its README open question 1 dependency; both Rationales state the boundary. No Annex A item moved: A.7.10 stays whole on CTL-MP-001, because its disposal step concerns storage media, and A.5.33 was already on CTL-SI-003. The #221 issue body is updated for CTL-SI-003, and a5-review-round.md notes the change under "Later changes".
2. **Landlord- or colocation-run sites in CTL-PE-003** (reviewer R9). README open question 6 asks only about the cloud columns; an on-premises site run by a landlord or colocation provider has the same split. Current choice: text unchanged, the on-premises cells stay C/S. Widen question 6 to cover these sites? **Answer:** yes, widen it; the answer to question 6 stays open. Applied: README open question 6 (and the copy in the #221 and #223 issue bodies) now also covers on-premises sites run by a landlord or colocation provider. No control text changed.
3. **Review of physical access and visitor logs** (NIST PE-6 b and PE-8 b; CTL-PE-001 and CTL-PE-002 critiques). No A.7 control tests that entry records are reviewed. Current choice: left out, because A.7.4 does not require it; PE-8 is a partial mapping on CTL-PE-001. Add the review to CTL-PE-002, or accept the gap? **Answer:** add it to CTL-PE-002. Applied: CTL-PE-002's statement adds that the physical access logs and visitor records of the secure areas are reviewed at least every {entry_record_review_interval} (3 months) and after a security incident at the site, with each anomaly followed up; the owner stays the head of facilities. NIST: CTL-PE-002 "PE-6" -> "PE-6; PE-8 (b)" (PE-6 now holds in full, b included) and CTL-PE-001 "PE-8" -> "PE-8 (a)", so they do not overlap; IDs unchanged. The A.7.4 "Why" line and both Rationales state the boundary.
4. **CTL-AC-007's personal-device half** depends on the app-protection route in CTL-AC-006 (A.6 open question 1). Current choice: the route is named in the statement. If that route is dropped, the personal-device half of the statement and parameter goes too. **Answer:** following the A.6 decision (personal devices need Intune enrolment; app protection alone is not enough), keep the personal-device half for enrolled personal devices only. Applied: CTL-AC-007's statement names organization-issued devices and enrolled personal devices, the latter through the device compliance policy of CTL-AC-006; screen_lock_timeout drops the app PIN; Environments and Rationale say so. CTL-PE-004's statement now lets personal devices reach organizational data only when enrolled and compliant under CTL-AC-006, never through app protection alone; its Environments, A.7.9 "Why" line and Rationale match. This also settles the A.6 follow-up on CTL-PE-004 and CTL-AC-007.
5. **CTL-AC-007 owner.** Current choice: two-owner form "Head of facilities, with the head of end-user computing" kept, as its critic recommended. Confirm, or name one owner with end-user computing as evidence holder (library-wide follow-up)? **Answer:** one owner, the head of facilities. Applied: CTL-AC-007's owner is "Head of facilities"; the head of end-user computing is named as evidence holder for the screen lock in Environments and Rationale.
6. **README open questions 1 and 6 stay open.** Current choice: CTL-PE-001, CTL-PE-002, CTL-PE-003, CTL-PE-005, CTL-PE-006, CTL-PE-007, CTL-MA-001 and CTL-MP-001 keep party P in the cloud columns (question 6); CTL-PE-001 and CTL-MP-001 place offices, archives and paper in the on-premises column, or the single Organization cell if question 1 is accepted. **Answer:** both stay open; no change. (CTL-MP-001 no longer depends on question 1, since paper disposal moved to CTL-SI-003 under answer 1.)

## Later changes

README open questions 1 and 6, which decision 9 and answer 6 above left open, were decided by the product owner on 2026-12-05. See [README.md](../README.md#product-owner-decisions). In a7, offices and archives in CTL-PE-001 go to the single Organization cell, the cloud cells of the physical controls stay party P through CTL-SR-001, and the on-premises cells are S where a landlord or colocation provider runs the site. The head of end-user computing mentions in CTL-AC-007 carry "(role to define)" (README decision 5).

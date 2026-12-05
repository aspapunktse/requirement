# Enterprise Control proposals: A.7 Physical controls

Follow-up to #219. The Enterprise Control Library proposal (`/design/enterprise-library/proposal-a.html`, from [Document F, Hybrid Control Matrix](https://www.aspa.se/grc/f-hybrid-control-matrix.html)) leaves 62 ISO/IEC 27001:2022 Annex A items without an Enterprise Control. This document proposes how to cover the **14 uncovered A.7 items**: with a new Enterprise Control, or by extending one of Document F's 26. One Enterprise Control may absorb several Annex A items, and every mapping decision has a rationale.

This is a proposal for review by the product owner, not a change to the app, the database or the design prototype. Like Document F, every parameter, owner role, environment note and mapping marked "to verify" is illustrative. The conventions and the product-owner decisions that apply to all four themes are in [README.md](README.md).

## Summary

- 14 uncovered items in A.7.
- 10 new Enterprise Controls proposed here: CTL-PE-001, CTL-PE-002, CTL-PE-003, CTL-PE-006, CTL-PE-007, CTL-PE-004, CTL-PE-005, CTL-MA-001, CTL-AC-007, CTL-MP-001.
- 0 Document F controls extended here.

## Mapping decisions

| Annex A item | Mapped to | Decision | Why |
| --- | --- | --- | --- |
| A.7.1 Physical security perimeters | [CTL-PE-001](#ctl-pe-001) | New Enterprise Control | The perimeter set in the site zone plan, with gaps found at the site inspection fixed in time. |
| A.7.2 Physical entry controls | [CTL-PE-001](#ctl-pe-001) | New Enterprise Control | Entry controls at the perimeter and zone boundaries: the access system, the approved and reviewed access lists and the visitor log are the main evidence. |
| A.7.3 Securing offices, rooms and facilities | [CTL-PE-001](#ctl-pe-001) | New Enterprise Control | The same zoning applied inside the perimeter, with entry restricted per zone and no outside sign of what a secure area holds. |
| A.7.4 Physical security monitoring | [CTL-PE-002](#ctl-pe-002) | New Enterprise Control | Monitoring detects unauthorized entry that the entry controls of CTL-PE-001 miss; the alarm and camera tests, the outage log, the monitoring system's user list, the alarm response records and the reviews of the secure areas' entry records are the evidence. |
| A.7.5 Protecting against physical and environmental threats | [CTL-PE-003](#ctl-pe-003) | New Enterprise Control | Protection against physical and environmental threats: a site risk assessment made before use and kept current, with a recorded measure in place for each applicable threat. |
| A.7.6 Working in secure areas | [CTL-PE-006](#ctl-pe-006) | New Enterprise Control | Working in secure areas: the rules, posted at each secure area and briefed before access is granted, spot checks at each secure area, and violations tracked as deviations under CTL-CA-003. |
| A.7.7 Clear desk and clear screen | [CTL-AC-007](#ctl-ac-007) | New Enterprise Control | Clear desk and clear screen: the screen lock is technical and automatable; the clear desk part is a sampled check. |
| A.7.8 Equipment siting and protection | [CTL-PE-007](#ctl-pe-007) | New Enterprise Control | Equipment siting and protection: placement against environmental hazards and unauthorized access for all equipment, not only equipment rooms, separation from equipment the organization does not manage, and output kept out of view of unauthorized persons. |
| A.7.9 Security of assets off-premises | [CTL-PE-004](#ctl-pe-004) | New Enterprise Control | Security of assets off-premises: issued portable devices and enrolled personal devices are automatable (asset register against the Intune compliance report); the other assets, including equipment permanently installed off-premises, are tested by reconciling the off-site record. |
| A.7.10 Storage media | [CTL-MP-001](#ctl-mp-001) | New Enterprise Control | Storage media through their lifecycle: acquisition (approved media only), accountability (recorded in the inventory, removable media against a holder), use (removable media blocked otherwise and encrypted), storage and transport (handling rules and a logged shipment), and disposal are each in the statement. |
| A.7.11 Supporting utilities | [CTL-PE-003](#ctl-pe-003) | New Enterprise Control | Supporting utilities (power, cooling and ventilation, water, telecommunications) are tested in the same programme as the protection systems, with their failure alarms and, for power and cooling, their capacity for the load, and evidenced by the same test and service reports. |
| A.7.12 Cabling security | [CTL-PE-005](#ctl-pe-005) | New Enterprise Control | Cabling security: protection against interception, interference and damage. Prevention (labelled and documented cabling, enclosed routes, locked termination points, spare jacks with no network access) is in the statement, not only detection by inspection. |
| A.7.13 Equipment maintenance | [CTL-MA-001](#ctl-ma-001) | New Enterprise Control | Equipment maintenance: a sample of equipment from the CTL-CM-002 inventory, traced to its maintenance plan and records, tests the schedule, the authorized maintainer, per-job approval, on-site supervision or remote access limited to the job, the check before return to operation and the fault and job record together, so one test covers the item. |
| A.7.14 Secure disposal or re-use of equipment | [CTL-MP-001](#ctl-mp-001) | New Enterprise Control | Secure disposal or re-use is the end of the same lifecycle: every device that contains storage media is sanitised or destroyed and verified before disposal, re-use or return, and is evidenced by the same sanitisation records. |

## Proposed new Enterprise Controls

### CTL-PE-001

**Physical perimeter and entry control**

| Field | Value |
| --- | --- |
| Statement | Every site the organization occupies that houses in-scope systems or information has a site zone plan that sets its perimeter and zones (offices, secure areas, delivery and loading areas); every unsecured opening in the perimeter or a zone boundary, and every outside sign of what a secure area holds, found at the site inspection at least every {perimeter_inspection_interval} is fixed within {perimeter_finding_sla}; entry to each zone is restricted to authorized persons by {entry_mechanism}; badges and keys are issued only on the recorded approval of the zone owner and recorded against the holder; visitors are identified on arrival and escorted beyond reception; entries of personnel and visitors are recorded and the records kept for {entry_log_retention}; and the access list of every zone is reviewed at least every {physical_access_review_period}, with access no longer needed removed. |
| Parameters (illustrative) | perimeter_inspection_interval = 12 months, and after building work (the same walk-through as the CTL-PE-007 siting inspection); perimeter_finding_sla = 30 days, and an opening into a secure area is closed or guarded the same day; entry_mechanism = personal badge plus PIN for secure areas, personal badge for offices, no shared door codes; entry_log_retention = 12 months; physical_access_review_period = 90 days for secure areas, 12 months for other zones |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of facilities |
| ISO 27001 Annex A | A.7.1; A.7.2; A.7.3 |
| NIST SP 800-53 Rev. 5 | PE-3; PE-2; PE-8 (a) |
| NIS2 Art. 21(2) point (other articles named) | (i) (access control policies, for physical access); the Art. 21(2) chapeau (an all-hazards approach that protects network and information systems and their physical environment) applies as well |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. SaaS, Azure and AWS: P, inherited from the provider's data centres and evidenced through CTL-SR-001 (SOC 2 or ISO 27001 reports) (README decision 6). Offices and archives of the organization: the single Organization cell (README decision 1). |

Why each Annex A item maps here:

- **A.7.1 Physical security perimeters.** The perimeter set in the site zone plan, with gaps found at the site inspection fixed in time.
- **A.7.2 Physical entry controls.** Entry controls at the perimeter and zone boundaries: the access system, the approved and reviewed access lists and the visitor log are the main evidence.
- **A.7.3 Securing offices, rooms and facilities.** The same zoning applied inside the perimeter, with entry restricted per zone and no outside sign of what a secure area holds.

**Rationale.** Three items share the site zone plan, the physical access system and the facilities owner, and one test covers them: check that inspection findings were fixed in time, sample badges and keys for approval, check the access-list reviews, and sample the entry and visitor logs. The zone owner is named for each zone in the site zone plan. A finding that cannot be fixed in time is accepted as an exception under CTL-CA-003; otherwise it is a FAIL. This control tests the physical side of A.5.15 (see CTL-AC-005) and physical entry authorization (see CTL-PS-001). Badges and keys of leavers and movers are revoked or rekeyed under CTL-PS-004; this control tests that each was approved and that the access lists are reviewed. Delivery and loading areas are zones of their own in the site zone plan; registering incoming equipment is CTL-CM-002. Home working and other off-premises locations are CTL-PE-004 and CTL-AC-006. Working in secure areas (A.7.6) was first grouped here; Codex review on #225 pointed out that entry control does not test behaviour inside, so it is now CTL-PE-006. Monitoring for unauthorized entry is CTL-PE-002. This control tests that entry records are kept (PE-8 a); their review is tested under CTL-PE-002 (PE-6 b, PE-8 b). The providers' data centres in the cloud columns are not sites the organization occupies; they are party P, evidenced through CTL-SR-001 (README decision 6).

### CTL-PE-002

**Physical security monitoring**

| Field | Value |
| --- | --- |
| Statement | Every site that houses in-scope systems or information is monitored continuously for unauthorized entry by {monitoring_mechanism}; the alarms and cameras are tested, and their coverage of the entry points and secure areas defined under CTL-PE-001 and of unoccupied areas checked, at least every {monitoring_test_interval}; every outage or gap in monitoring coverage is recorded and fixed within {monitoring_gap_sla}; access to view recordings or to change or disable the monitoring system is limited to {monitoring_access_roles}; the physical access logs and visitor records of the secure areas, kept under CTL-PE-001, are reviewed at least every {entry_record_review_interval} and after a security incident at the site, with each anomaly followed up; and alarms are responded to within {alarm_response_time}, with every confirmed unauthorized entry reported as a security incident under CTL-IR-001. |
| Parameters (illustrative) | monitoring_mechanism = intrusion alarm on external doors, accessible windows and unoccupied areas, and CCTV at entry points and secure areas, monitored 24/7 by an alarm receiving centre; monitoring_test_interval = 6 months (alarm walk test and camera coverage check); monitoring_gap_sla = 24 hours; monitoring_access_roles = named facilities security staff and the alarm receiving centre, as user accounts on the alarm and video systems; entry_record_review_interval = 3 months (anomalies include entry at unusual hours, repeated refused badge attempts and visitors without a recorded escort); alarm_response_time = 15 minutes |
| Control behaviour | DETECTIVE |
| Domain group | Physical and media |
| Owner role | Head of facilities |
| ISO 27001 Annex A | A.7.4 |
| NIST SP 800-53 Rev. 5 | PE-6; PE-8 (b) |
| NIS2 Art. 21(2) point (other articles named) | no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment) |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6). |

Why each Annex A item maps here:

- **A.7.4 Physical security monitoring.** Monitoring detects unauthorized entry that the entry controls of CTL-PE-001 miss; the alarm and camera tests, the outage log, the monitoring system's user list, the alarm response records and the reviews of the secure areas' entry records are the evidence.

**Rationale.** Kept apart from CTL-PE-001 because its behaviour is DETECTIVE and its test is detection and response, not an access list. Document F separates preventive and detective controls the same way (CTL-AC-001 and CTL-AC-003). The alarm and camera tests, the outage log, the system's user list and the response records come from the same monitoring provider and owner, so one sample test covers them. The entry records come from the physical access system of CTL-PE-001, but reviewing them is a detective check by the same owner, sampled in the same test. Video recordings and alarm logs are a records category in CTL-SI-003's retention schedule, which sets their retention, release and deletion. The legal basis for camera surveillance at each site is recorded under CTL-PM-004. Reviewing the entry records (NIST PE-6 b, PE-8 b) was added here by the product owner on 2026-12-05; CTL-PE-001 tests that they are kept (PE-8 a).

### CTL-PE-003

**Environmental protection and supporting utilities**

| Field | Value |
| --- | --- |
| Statement | Sites and rooms that house in-scope systems, equipment or information, wherever they are (equipment rooms, wiring cupboards, offices, archives), have a site risk assessment of physical and environmental threats (at least fire, water, temperature and humidity, and failure of power, cooling and telecommunications, plus location-specific threats such as earthquake, storm or hazardous materials), made before in-scope systems or information are moved in and reviewed at least every {site_risk_review_period} and when the site or its use changes, that records a protection measure for each threat it rates applicable; every recorded measure is in place; and the protection systems and supporting utilities are tested at least every {utility_test_interval}, including the alarm that signals a failure or out-of-range condition to {environmental_alarm_recipient} and, for power and cooling, their capacity for the current load. |
| Parameters (illustrative) | site_risk_review_period = 12 months; utility_test_interval = 6 months for UPS and generator (load test); 12 months for fire detection and suppression, water leak detection, temperature and humidity alarms, cooling and ventilation, and emergency lighting; the emergency power-off switch and the water shut-off valves are inspected (accessible, guarded, labelled) on the 12-month round; environmental_alarm_recipient = the building management system, monitored 24/7 by the facilities on-call; fire alarms also to the alarm receiving centre |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of facilities |
| ISO 27001 Annex A | A.7.5; A.7.11 |
| NIST SP 800-53 Rev. 5 | PE-13; PE-14; PE-15; PE-11; PE-10; PE-12; PE-23 |
| NIS2 Art. 21(2) point (other articles named) | no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment) |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6). |

Why each Annex A item maps here:

- **A.7.5 Protecting against physical and environmental threats.** Protection against physical and environmental threats: a site risk assessment made before use and kept current, with a recorded measure in place for each applicable threat.
- **A.7.11 Supporting utilities.** Supporting utilities (power, cooling and ventilation, water, telecommunications) are tested in the same programme as the protection systems, with their failure alarms and, for power and cooling, their capacity for the load, and evidenced by the same test and service reports.

**Rationale.** Two items share one owner and one evidence file per site: the site risk assessment with its measures, and the protection and utility test and service reports. Equipment siting (A.7.8), cabling (A.7.12) and maintenance (A.7.13) were first grouped here as well; after review they got their own controls (CTL-PE-007, CTL-PE-005, CTL-MA-001), because their evidence is an inspection or a maintenance log, not a test report. The statement now covers equipment outside dedicated equipment rooms too (Codex review on #225). CTL-PE-007 tests where equipment is placed relative to these hazards; this control tests that the protection systems, environmental monitoring and sensors included, are in place where the site risk assessment requires them, work and raise their alarm. Utility and protection equipment is serviced by its suppliers under facilities contracts, and the service reports record the tests sampled here; maintenance of IT equipment is CTL-MA-001. Redundant IT capacity is CTL-CP-005; a redundant utility supply (second power feed, generator, diverse telecom routes) is tested here when the site risk assessment records it as the measure for a threat. For a new or changed site run as a project, this site risk assessment is the physical part of the risk assessment that CTL-SA-001 records at start. PE-23 covers the site's hazards; PE-18 is mapped on CTL-PE-007.

### CTL-PE-006

**Working in secure areas**

| Field | Value |
| --- | --- |
| Statement | The rules for working in secure areas {secure_area_rules} are posted at each secure area defined under CTL-PE-001; each person is briefed on them before their secure-area access is granted under CTL-PE-001, with the briefing date recorded on the grant; compliance at each secure area is spot-checked at least every {secure_area_check_interval}; and each violation is recorded as a deviation under CTL-CA-003. |
| Parameters (illustrative) | secure_area_rules = the secure-area working procedure: no photography, video or audio recording and no recording devices unless authorized; personal phones and other portable devices only where the area's entry sign permits them; the existence and activities of an area disclosed only on a need-to-know basis; lone working only where permitted; external parties supervised while they work; vacant secure areas locked and checked periodically (lifecycle tested under CTL-PM-002); secure_area_check_interval = 3 months |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of facilities |
| ISO 27001 Annex A | A.7.6 |
| NIST SP 800-53 Rev. 5 | PE-3 (d) |
| NIS2 Art. 21(2) point (other articles named) | no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment) |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Evidence: each secure-area access grant in the physical access system of CTL-PE-001 with its briefing date, the spot-check reports per secure area, and the deviations recorded under CTL-CA-003. Cloud columns: P, inherited via CTL-SR-001 (README decision 6). |

Why each Annex A item maps here:

- **A.7.6 Working in secure areas.** Working in secure areas: the rules, posted at each secure area and briefed before access is granted, spot checks at each secure area, and violations tracked as deviations under CTL-CA-003.

**Rationale.** Split from CTL-PE-001 after Codex review on #225: an authorized person breaking the rules inside a secure area passes every entry test, so the procedures need their own test. The rules are an operating procedure in the CTL-PM-002 register, which tests their approval, publication and review; CTL-PM-002 tests acknowledgement only for policies, so the briefing recorded on each access grant is the acknowledgement here, and it is a gate before entry. Escorted visitors receive no access grant and are not briefed; their escort applies the rules for them, and the spot check covers that supervision. CTL-PE-001 tests escorting visitors at entry; supervising external parties while they work is tested here. General role training for facilities staff is CTL-AT-001. Violations are tracked to closure under CTL-CA-003, and confirmed violations by personnel reach the disciplinary process of CTL-PS-003 through it. A violation is a deviation to fix, not an exception to accept; a permanent change to the rules goes through CTL-PM-002 instead. A violation that is also a security event is reported under CTL-IR-001 as well. PE-2 was dropped: it covers access authorizations, which is CTL-PE-001's test. No NIST control covers behaviour inside a secure area beyond PE-3 (d); PL-4 stays on CTL-PM-002.

### CTL-PE-007

**Equipment siting and protection**

| Field | Value |
| --- | --- |
| Statement | Fixed in-scope equipment (servers, network and storage equipment), wherever it is located, is installed in a locked rack, cabinet or room, separated from equipment the organization does not manage, away from public areas and visitor routes, and not placed where the site risk assessment under CTL-PE-003 identifies an unmitigated hazard; on the organization's premises, screens, printers and other output devices that handle in-scope information are positioned or secured so that unauthorized persons cannot view or take their output, and the equipment protection rules {equipment_protection_rules} are followed; and each site's siting is inspected at least every {siting_inspection_interval}, with each deviation recorded as a finding. |
| Parameters (illustrative) | equipment_protection_rules = cable or docking locks for laptops and monitors in open-plan and shared areas; no eating, drinking or smoking in equipment rooms and wiring cupboards; siting_inspection_interval = 12 months, and when equipment is moved or added |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of facilities |
| ISO 27001 Annex A | A.7.8 |
| NIST SP 800-53 Rev. 5 | PE-18; PE-5 |
| NIS2 Art. 21(2) point (other articles named) | no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment) |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6). The premises clause concerns the organization's own offices and sits in the single Organization cell (README decision 1), as offices do in CTL-PE-001. |

Why each Annex A item maps here:

- **A.7.8 Equipment siting and protection.** Equipment siting and protection: placement against environmental hazards and unauthorized access for all equipment, not only equipment rooms, separation from equipment the organization does not manage, and output kept out of view of unauthorized persons.

**Rationale.** Split from CTL-PE-003 after Codex review on #225 noted that equipment outside equipment rooms was not covered. Its evidence is the siting inspection, not the protection test reports, so it is a control of its own. It checks placement against the hazards that CTL-PE-003's site risk assessment identifies; whether protection systems and environmental monitoring work is tested under CTL-PE-003. Locking screens and locking away unattended devices is tested under CTL-AC-007, equipment taken off-premises under CTL-PE-004, and patch panels, termination points and cable rooms under CTL-PE-005. Equipment permanently installed off-premises is sited and protected under this control; its presence and custody are reconciled under CTL-PE-004. The inspection samples fixed equipment from the inventory under CTL-CM-002.

### CTL-PE-004

**Assets off-premises**

| Field | Value |
| --- | --- |
| Statement | Assets that hold or process in-scope information (devices, paper, specialist equipment) are taken off-premises only as permitted by {offsite_asset_rules}, which set protection by asset type and by the risk of the location and journey; every portable device the organization issues (laptop, tablet, mobile phone) is enrolled in device management, encrypted in full and can be locked and wiped remotely; personal devices reach organizational data only when enrolled in device management and compliant under CTL-AC-006, never through app protection alone, and that data can be wiped from them selectively; and every other asset off-premises, taken off-site or permanently installed there, is recorded with its authorization and current custodian and reconciled at least every {offsite_reconciliation_period}, and any asset not accounted for or found tampered with is reported as a security event under CTL-IR-001. |
| Parameters (illustrative) | offsite_asset_rules = the topic-specific policy on assets off-premises (authorization for non-standard assets, never left unattended in transit, locked storage, whether device location tracking is used) (lifecycle and acknowledgement tested under CTL-PM-002); offsite_reconciliation_period = 6 months |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.7.9 |
| NIST SP 800-53 Rev. 5 | PE-17; PE-16; AC-19; AC-19(5); MP-5; MP-6(8); SC-28(1) |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | Endpoint fleet (on-premises and Legacy columns as Document F places endpoints): issued devices in the asset register compared with the Intune compliance report, and enrolled personal devices in the asset register compared with the same report. Organization-wide: the off-site asset record. n/a for the SaaS, Azure and AWS columns. |

Why each Annex A item maps here:

- **A.7.9 Security of assets off-premises.** Security of assets off-premises: issued portable devices and enrolled personal devices are automatable (asset register against the Intune compliance report); the other assets, including equipment permanently installed off-premises, are tested by reconciling the off-site record.

**Rationale.** Codex review on #225 noted that mapping A.7.9 to the remote access control (CTL-AC-006) left paper, media and other equipment untested. A separate control covers all asset types and keeps the automatable device check. Refusing remote access from non-compliant devices is CTL-AC-006; returning issued assets when someone leaves or changes role is CTL-PS-004; the inventory is CTL-CM-002. Personal devices count only when enrolled and compliant; app protection alone is not enough (product owner, 2026-12-05, as in CTL-AC-006). Removable media off-premises are tested under CTL-MP-001. The physical protection of equipment permanently installed off-premises (locked enclosure, siting) is tested under CTL-PE-007; this control checks that it is still in place, in custody and not tampered with. Document F's CTL-SC-001 tests encryption at rest by classification, and CTL-SI-001 the endpoint agent; this control requires full encryption on every issued portable device whatever the data's classification, because the device can be lost.

### CTL-PE-005

**Cabling security**

| Field | Value |
| --- | --- |
| Statement | Power and telecommunications cabling that carries in-scope data or supplies in-scope systems is labelled at both ends and recorded in the cabling documentation, runs in access-controlled areas or in enclosed and secured conduits or ducts (always enclosed in areas shared with other tenants or open to the public), and power and data cabling are separated or shielded as {cabling_standard} requires; patch panels, termination points and cable rooms are locked; spare network jacks in public areas, on visitor routes and in meeting rooms give no access to in-scope networks; and cabling is inspected against the documentation for damage, tampering and unauthorized devices at least every {cabling_inspection_interval}. |
| Parameters (illustrative) | cabling_standard = the organization's cabling standard (separation between power and data cabling as in EN 50174-2; armoured conduit or fibre for routes outside access-controlled areas); cabling_inspection_interval = 12 months, and after building work that touches cable routes |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of network engineering |
| ISO 27001 Annex A | A.7.12 |
| NIST SP 800-53 Rev. 5 | PE-4; PE-9 (power cabling) |
| NIS2 Art. 21(2) point (other articles named) | no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment) |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6). |

Why each Annex A item maps here:

- **A.7.12 Cabling security.** Cabling security: protection against interception, interference and damage. Prevention (labelled and documented cabling, enclosed routes, locked termination points, spare jacks with no network access) is in the statement, not only detection by inspection.

**Rationale.** Split from CTL-PE-003 after Codex review on #225: the cabling test (protected and documented routes, locked termination points, inspection for tampering) has nothing in common with utility tests. Owned by network engineering, who run the data cabling and hold the cabling documentation and the inspection record; facilities, or their electrical contractor, record the power cabling routes in the same documentation and take part in the same inspection, as evidence holders, not as a second owner. Racks and cabinets that house network equipment are tested under CTL-PE-007, so a patch panel in a rack locked under that control passes on its evidence; entry to cable rooms that are secure areas is tested under CTL-PE-001, and their environmental protection under CTL-PE-003. A spare jack can be disconnected, disabled on the switch or placed behind port-based network access control; the inspection checks the result with a test device. Where cabling crosses areas the organization does not control, encryption in transit under CTL-SC-001 also protects the data in its scope against interception.

### CTL-MA-001

**Equipment maintenance**

| Field | Value |
| --- | --- |
| Statement | Equipment of in-scope systems is maintained to {maintenance_schedule} only by personnel and suppliers on the authorized maintenance list; each job, on site or remote, is approved beforehand, with a supplier supervised on site or given remote access only for that job; equipment is checked for tampering and correct function, with the affected security controls, before it returns to operation; every fault and job is recorded with who did what and when; and equipment leaving for repair is first sanitised to the {sanitisation_standard} of CTL-MP-001 or goes to a supplier under a confidentiality agreement of CTL-PS-002. |
| Parameters (illustrative) | maintenance_schedule = the supplier-recommended service intervals for each equipment type, recorded in the maintenance plan ({sanitisation_standard} is defined by CTL-MP-001) |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.7.13 |
| NIST SP 800-53 Rev. 5 | MA-2; MA-4; MA-5 |
| NIS2 Art. 21(2) point (other articles named) | (e) (maintenance of network and information systems); the Art. 21(2) chapeau (an all-hazards approach that protects network and information systems and their physical environment) applies as well |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. End-user devices included. Cloud columns: P, inherited via CTL-SR-001 (README decision 6). |

Why each Annex A item maps here:

- **A.7.13 Equipment maintenance.** Equipment maintenance: a sample of equipment from the CTL-CM-002 inventory, traced to its maintenance plan and records, tests the schedule, the authorized maintainer, per-job approval, on-site supervision or remote access limited to the job, the check before return to operation and the fault and job record together, so one test covers the item.

**Rationale.** Split from CTL-PE-003 after Codex review on #225. Maintenance applies to all equipment of in-scope systems, not only equipment rooms, and its prefix follows the NIST maintenance family (MA). Supporting utility equipment (UPS, generator, cooling, fire suppression) belongs to CTL-PE-003, which owns and tests it under A.7.11; this control covers the IT equipment of in-scope systems, end-user devices included, whose repairs are recorded in the same maintenance records under the head of IT operations. Remote maintenance is approved and recorded here; remote access for a job includes vendor remote-support channels that the equipment opens outbound, which stay disabled outside an approved job except for upload of diagnostics only. The permitted remote access paths are CTL-AC-006, and strong authentication and time-bound privileged access for maintainers are CTL-AC-001 and CTL-IA-001. Equipment off-site for repair is also an asset off-premises under CTL-PE-004; this control sets what must happen before it leaves. The confidentiality agreement alternative applies only to equipment that comes back; a replaced storage component that stays with the supplier is disposal under CTL-MP-001. MA-6 (timely maintenance) is not mapped: the control does not test support contracts or spare-parts lead times, and restoring service after failure is tested under CTL-CP-001 and CTL-CP-002.

### CTL-AC-007

**Clear desk and clear screen**

| Field | Value |
| --- | --- |
| Statement | Organization-issued devices, through the configuration baseline, and enrolled personal devices, through the device compliance policy of CTL-AC-006, lock after at most {screen_lock_timeout} of inactivity, hiding the content until the user signs in again; the clear desk and clear screen rules {clear_desk_rules} apply in offices, at home and at temporary work locations; office desks and shared areas (printers, meeting rooms, whiteboards) are spot-checked against them at least every {clear_desk_check_interval}, with each violation recorded as a finding; and personnel working elsewhere confirm the rules in their awareness training under CTL-AT-001. |
| Parameters (illustrative) | screen_lock_timeout = 10 minutes, on organization-issued devices and on personal devices enrolled in Intune alike; on personal devices the Intune compliance policy enforces it, and a device without it is non-compliant and refused access under CTL-AC-006; clear_desk_rules = the topic-specific policy on clear desk and clear screen (paper and removable media at Sensitivity Level Internal or above (CTL-RA-001) locked away when not in use and at the end of the day; screen locked when the device is left unattended; printouts collected at once, with pull printing where available; whiteboards and flip charts wiped; notifications hidden when presenting or sharing the screen; nothing left behind when leaving a shared desk, meeting room or temporary work location) (lifecycle and acknowledgement tested under CTL-PM-002); clear_desk_check_interval = 3 months, sampled |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of facilities |
| ISO 27001 Annex A | A.7.7 |
| NIST SP 800-53 Rev. 5 | AC-11; AC-11(1); MP-2; MP-4 (NIST's ISO/IEC 27001:2013 crosswalk maps the predecessor A.11.2.9 to AC-11, MP-2 and MP-4) |
| NIS2 Art. 21(2) point (other articles named) | (g) (basic cyber hygiene; the training half of (g) is CTL-AT-001) |
| Environments (illustrative) | Endpoint fleet (on-premises and Legacy columns as Document F places endpoints); the screen lock is enforced by Intune or Group Policy on organization-issued devices and by the Intune compliance policy on enrolled personal devices, and the desk check covers every office; n/a for the cloud columns. Evidence holder for the screen lock: the head of end-user computing (role to define), with the configuration baseline and Intune compliance reports. |

Why each Annex A item maps here:

- **A.7.7 Clear desk and clear screen.** Clear desk and clear screen: the screen lock is technical and automatable; the clear desk part is a sampled check.

**Rationale.** Mapping it into CTL-CM-001 (configuration baseline) was considered for the screen-lock half, but the clear desk half is not configuration and an Annex A item should map whole. Its prefix follows the primary NIST mapping (AC-11), as the convention requires, while its group is physical. The rules are a topic-specific policy, published and acknowledged under CTL-PM-002. Desks at home cannot be inspected, so personnel working there are trained on the rules under CTL-AT-001, and managers check that the rules are followed under CTL-CA-003. Siting of printers and other output devices is CTL-PE-007; collecting printouts is one of the clear desk rules tested here. Personal devices count only when enrolled in Intune and compliant; app protection alone is not enough (product owner, 2026-12-05, as in CTL-AC-006), so their screen lock is part of the compliance policy. The head of facilities is the only owner; the head of end-user computing (role to define) holds the screen-lock evidence as evidence holder, not as a second owner (product owner, 2026-12-05). Session time-outs inside applications (NIST AC-12) are not part of this item.

### CTL-MP-001

**Storage media lifecycle and secure disposal**

| Field | Value |
| --- | --- |
| Statement | Every storage medium holding in-scope information is recorded in the asset inventory of CTL-CM-002 (removable media individually, against a holder; fixed drives through the device or array that holds them); removable storage media are blocked on managed devices except {approved_media}, and removable media holding in-scope information are encrypted; media are stored and removed from site under {media_handling_rules}, and every shipment of media between sites or to an external party uses a channel the transfer rules of CTL-SC-005 allow for its level and is logged from dispatch to receipt; and every storage medium and every device that contains one (including printers, phones and network and storage appliances) is sanitised or destroyed to {sanitisation_standard} before disposal, re-use or return to a lessor or supplier, with the result verified and kept in a {sanitisation_record}. |
| Parameters (illustrative) | approved_media = organization-issued hardware-encrypted USB devices registered by device ID, with time-limited exceptions approved by the CISO; media_handling_rules = the topic-specific policy on storage media (lifecycle and acknowledgement tested under CTL-PM-002): locked storage by Sensitivity Level, within the manufacturer's environmental specifications, and removal from site authorized and recorded (the allowed transport channels, such as tracked courier or hand carry by authorized personnel in tamper-evident packaging, are set in CTL-SC-005's transfer rules); sanitisation_standard = NIST SP 800-88 Rev. 2, with media-specific techniques per IEEE 2883: clear before re-use inside the organization at the same or a higher Sensitivity Level; purge (cryptographic erase where IEEE 2883 allows it for the media type) before re-use at a lower level or before the medium leaves organizational control (disposal, lease return, warranty swap, resale); destroy where purge cannot be applied or verified, including damaged media; sanitisation_record = asset or serial number, media type, Sensitivity Level, method and tool, who approved it, who performed it and who verified it, date and outcome; a third party's certificate listing serial numbers counts as the record |
| Control behaviour | PREVENTIVE |
| Domain group | Physical and media |
| Owner role | Head of IT operations |
| ISO 27001 Annex A | A.7.10; A.7.14 |
| NIST SP 800-53 Rev. 5 | MP-6; MP-6(1); MP-7; MP-4; MP-5; MP-2 |
| NIS2 Art. 21(2) point (other articles named) | (i) |
| Environments (illustrative) | On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Endpoint fleet: removable media block and encryption by Intune or Group Policy. Disposal: sanitisation records from IT operations and certificates from the disposal vendor. Cloud columns: P, inherited via CTL-SR-001 (provider media destruction) (README decision 6). In the cloud, the customer-side measure is cryptographic erase by key deletion, whose key handling is CTL-SC-004. |

Why each Annex A item maps here:

- **A.7.10 Storage media.** Storage media through their lifecycle: acquisition (approved media only), accountability (recorded in the inventory, removable media against a holder), use (removable media blocked otherwise and encrypted), storage and transport (handling rules and a logged shipment), and disposal are each in the statement.
- **A.7.14 Secure disposal or re-use of equipment.** Secure disposal or re-use is the end of the same lifecycle: every device that contains storage media is sanitised or destroyed and verified before disposal, re-use or return, and is evidenced by the same sanitisation records.

**Rationale.** Both items follow one physical medium from use to destruction, and one sample of disposed, re-used and returned assets decides both. Information deletion (A.8.10) was kept out: it is about records in a system, not the device, and is CTL-SI-003. Paper disposal is CTL-SI-003's as well: it decides when records are destroyed and tests how all printed in-scope information is destroyed and the route it takes (product owner, 2026-12-05). This control destroys storage media and the devices that contain them, not paper; A.7.10 still maps here whole, because its disposal step concerns storage media. The approval in each sanitisation record is where a legal hold under CTL-SI-003 is checked. Sanitising the whole medium also removes licensed software. After Codex review on #225 the statement covers the full lifecycle, including recording and transport (NIST MP-5), not only blocking and disposal. Boundaries: encryption at rest of fixed drives and arrays is Document F's CTL-SC-001 (SC-28), and full encryption of issued portable devices is CTL-PE-004. Which channels and recipients are allowed for physical-media transfer is set and reviewed under CTL-SC-005; this control tests that each shipment followed them. Removable media are tested here wherever they are, off-premises included; CTL-PE-004 covers devices, paper and other equipment taken off-premises. Equipment sent off-site for repair is CTL-MA-001. Return of issued media by leavers and movers is CTL-PS-004; their sanitisation before re-use is tested here. The inventory is CTL-CM-002's.

## Out of scope

- Any change to the app, the database, the seed, `CONTEXT.md` or the design prototype. If the product owner accepts these proposals, adding them to `public/design/enterprise-library/enterprise-data.js` (so the crosswalk shows no uncovered items) is a separate issue.
- Per-environment cells (party, origin, Stage, tests) for the new controls. They follow once the control-level proposal is accepted.

# Crosswalk: Enterprise Controls to Cyber Essentials 3.3

Part of #525, issue #531. Method: [framework-mapping-guide.md](../framework-mapping-guide.md). This is a review document only. It changes no Control, proposal or import file; changes are proposed in section 6.

## 1. Header

- **Baseline commit:** `a25423c`. 68 Enterprise Controls: 26 from Document F and 42 new (README of this folder). The inventory used is `public/design/enterprise-library/enterprise-data.js` (statements, parameters, owners and Document F's per-environment tests and evidence) plus the A.5 to A.8 proposals for each new Control's test and rationale.
- **Framework, edition and level or profile:** Cyber Essentials, requirements for IT infrastructure, version 3.3. The document defines one set of requirements and no levels. Cyber Essentials Plus is the same set verified by a technical audit; the audit itself is not described in this source (section 5).
- **Official source:** NCSC, *Cyber Essentials: Requirements for IT Infrastructure v3.3*, April 2026, 26 pages, file `cyber-essentials-requirements-for-it-infrastructure-v3-3.pdf`, SHA-256 `e5a857de99cba9e1c0e3d2c9ac5d626edf7215e1c5b906fc18b4ef1a34684923`, downloaded from https://www.ncsc.gov.uk/files/cyber-essentials-requirements-for-it-infrastructure-v3-3.pdf. The PDF is not committed.
- **Page citations** ("p. N") are PDF page numbers. The printed page number is one lower (the cover is page 1 and carries no number). Sections are the source's own: A introduction, B definitions, C backup, D scope, E the five technical control themes, F further guidance.
- **Existing import file:** `prisma/seed-data/frameworks/cyber-essentials-3.3.json` (#212): 47 Requirements (`CE-SC-01` and so on) and 5 Supplementary Controls (`CE-SUP-01` to `CE-SUP-05`). `strictComplianceRequired` is true.
- **Licensing:** all material is UK Crown copyright (p. 1 and every page footer). Text below is paraphrased, with the section and page cited. Short identifiers and theme names are quoted.

### 1.1 Reconciliation of the Control inventory

A plain grep of the Markdown proposals finds 67 distinct `CTL-…` IDs. The 68th is `CTL-PM-001` (AI system inventory, a Document F Control with no Annex A mapping), which appears only in the data file. Document F supplies 26 Controls (the 26th is CTL-PM-001) and the proposals add 42, so 68 are reviewed here. Section 4 lists all 68.

### 1.2 How to read the verdicts

- **Full, Partial, Gap** follow the guide: Full only when one Control covers the whole Requirement within scope, parameters and thresholds included; several Partials never add up. Verdicts rate the baseline as it stands today (the "current" verdict). Section 6 says what each proposal changes and the expected verdict after it.
- A **scope rule** is a Requirement that sets the scope of the assessment rather than a safeguard (for example "cloud services cannot be excluded"). The Enterprise Controls are assessed per System and cannot hold a scheme boundary, so these are Gaps by nature. They are marked "Gap (scope rule)" and handled in CE-P13.
- A parameter looser than the source's threshold makes the mapping Partial and the proposal names the value needed.
- Document F's per-environment tests are cited where they decide the verdict, because a Control's statement can be Full while its own test (for example the legacy and on-premises cells) accepts a weaker implementation.

## 2. Source inventory and reconciliation against the import file

### 2.1 Inventory

The source does not number its requirements; the codes are the import's own. Each code maps to the source as follows (locators are repeated per row in section 3).

| Theme (import prefix) | Source location | Source statements | Import codes | Count |
| --- | --- | --- | --- | --- |
| Scope (CE-SC) | Section D, pp. 7 to 13 | scope boundary, agreement with the Certification Body, justification of partial scope, internet-facing criteria, end-user devices, cloud, BYOD, home and remote working, wireless, cloud responsibility (Table 1), third-party accounts, loaned devices (Table 2) and out-of-scope devices, software development | CE-SC-01 to CE-SC-14 | 14 |
| Firewalls (CE-FW) | Section E.1, pp. 14 to 15 | protect every device (p. 14), five bullets (p. 15), software firewall on untrusted networks (p. 15) | CE-FW-01 to CE-FW-07 | 7 |
| Secure Configuration (CE-CFG) | Section E.2, pp. 15 to 17 | six bullets (p. 16), device unlocking credential, brute-force protection, credential quality (p. 17) | CE-CFG-01 to CE-CFG-09 | 9 |
| Security Update Management (CE-SUM) | Section E.3, pp. 17 to 19 | four bullets (p. 18) | CE-SUM-01 to CE-SUM-04 | 4 |
| User Access Control (CE-UAC) | Section E.4, pp. 19 to 23 | introduction paragraph and six bullets (pp. 20 to 21), MFA password element (p. 22), four password-based measures (pp. 22 to 23) | CE-UAC-01 to CE-UAC-12 | 12 |
| Malware Protection (CE-MP) | Section E.5, pp. 24 to 25 | one requirement with two options | CE-MP-01 | 1 |
| **Total** | | | | **47** |

Not Requirements in the source and correctly absent from the import: section C backup (pp. 6 to 7, "not a technical requirement", highly recommended), asset management (p. 8, "isn't a specific Cyber Essentials control"), section F zero trust (pp. 25 to 26), the passwordless authentication description (p. 21), the four types of additional MFA factor and the SMS note (p. 22), and the advice to prefer the built-in software firewall (p. 15).

The count of 47 reconciles: every source statement above has exactly one import code, and no import code lacks a source statement.

### 2.2 Differences between the import file and the PDF

| # | Difference | Where in the source | Effect |
| --- | --- | --- | --- |
| D1 | Codes are the import's own; the source has no numbering. Four Requirements group several source statements: CE-SC-01 (boundary elements), CE-SC-12 (loaned devices plus Table 2), CE-MP-01 (two options) and CE-FW-01 (the "every device" sentence plus the cloud note). | pp. 7, 12 to 13, 14, 24 to 25 | No loss. CE-MP-01 is one Requirement with an either/or inside; the crosswalk keeps it one row. |
| D2 | The per-theme "Applies to" lists are not recorded. Firewalls apply to boundary firewalls, desktop computers, laptops, routers, servers and cloud services, so tablets and mobile phones are not listed (p. 14). Secure Configuration, Security Update Management (also firewalls and routers), User Access Control and Malware Protection list tablets and mobile phones (pp. 15, 17, 19, 24). Secure Configuration and User Access Control list no routers or firewalls. | pp. 14, 15, 17, 19, 24 | Narrows CE-FW-01, CE-FW-02 and CE-FW-05 to non-mobile devices; the import's text says "every device in scope". Record as a scope note on the Requirement. |
| D3 | Table 1 (who typically implements each theme for IaaS, PaaS and SaaS) is described in CE-SC-10 but its values are not kept. Source values: User Access Control is the organisation for all three; Firewalls, Security Update Management and Malware Protection are the provider for SaaS; Firewalls and Malware Protection are the provider "and sometimes also" the organisation for PaaS; every other cell is both. | p. 11 | The verdict of every theme Requirement on a SaaS System depends on it (section 3.2). Add the table to CE-SC-10's text. |
| D4 | The definition of a corporate VPN says the organisation "must administer the VPN so that you can apply the firewall controls". It is phrased as a requirement and has no import code. | p. 5 | Candidate for a new Requirement (open decision 2). Covered in substance by CE-SC-08 and the AC-006 VPN design. |
| D5 | Definitions that decide scope are not carried into the import: cloud service (new in 3.3: reached through an account, which may be an email address used for business, and storing or processing the organisation's data), sub-set (a part of the organisation segregated by a firewall or VLAN), devices (includes virtual and networking equipment), software (includes operating systems, extensions, interpreters, scripts, libraries, network software and firewall and router firmware), organisational data and services. | pp. 5 to 6 | The software definition widens CE-SUM-04 and CE-SUM-02 to firmware and libraries; the sub-set definition is what CE-SUM-02 and CE-SC-01 rely on. Add to the descriptions. |
| D6 | The applicant's duty and evidence: the applicant must make sure it meets all requirements and "might also be required to supply evidence" before the Certification Body awards certification. No import code. | p. 4 | Obligation O3 in section 5. |
| D7 | The sentence that MFA should always be used for administrative accounts and for accounts reachable from the internet is not imported, while four other "should" statements are (CE-UAC-09 to CE-UAC-12) and so is the device-unlock brute-force wording (CE-CFG-08, "should" when configurable). | pp. 21 to 22 | Inconsistent treatment of "should". CE-UAC-05 covers MFA "where available" and always for cloud services only. Open decision 3. |
| D8 | CE-CFG-09 adds a pointer to "CE-UAC-09 and CE-UAC-10" that the source does not contain (it says "the full password requirements ... described in User Access Controls"). The import marks it as a curatorial cross-reference. CE-CFG-08, CE-UAC-09 and CE-UAC-10 carry "Curatorial note" text explaining the "should". | p. 17 | Acceptable editorial text; keep it out of any quoted extract. |
| D9 | CE-SUP-05's description and question do not say that the anti-malware option applies only to devices running Windows or macOS, while allow listing applies to all devices. CE-MP-01's text does. | p. 25 | A Linux server or a mobile device cannot meet CE-SUP-05 with anti-malware alone. State it in CE-SUP-05. |
| D10 | The import sets `licensing` to `QUOTABLE` and its description says the material "is quoted". The PDF says only that all material is UK Crown copyright (p. 1) and grants no licence. | p. 1 | Unverified from the pinned source. Open decision 1. |
| D11 | Version label: the import says version 3.3 and April 2026. Both match the cover and the page headers. The "what's new" list (p. 4) is reflected in the import: cloud definition, FIDO2 as passwordless and MFA, cloud services cannot be excluded, Software Security Code of Practice, "untrusted connections" removed from the scope criteria, backup emphasised (not a requirement). | p. 4 | No difference. |
| D12 | Checked without difference: wording and thresholds of CE-FW-02 to CE-FW-07, CE-CFG-01 to CE-CFG-08, CE-SUM-01 to CE-SUM-04, CE-UAC-02 to CE-UAC-12 and CE-MP-01; Table 2 of CE-SC-12 matches the PDF cell by cell (employee, volunteer, trustee and research assistant in for organisation-owned and BYOD; student in for organisation-owned only; MSP administrator, contractor and customer in for organisation-owned only; third-party-owned devices not applicable or out). | pp. 12 to 20 | None. |

### 2.3 The five Supplementary Controls

The import's Supplementary Controls carry the thresholds and the either/or malware options, and map Full to the Requirements shown. They are independent of the Enterprise Control baseline. Against the baseline each is either replaced by an Enterprise Control once a proposal in section 6 is approved, or kept. The recommendation is to keep each until its proposal is approved and imported, then retire it and remap its Requirements (open decision 4).

| Supplementary Control | Threshold in the source | Requirements it maps Full to | Enterprise Control that replaces it | Verdict |
| --- | --- | --- | --- | --- |
| CE-SUP-01 critical and high fixes within 14 days | 14 days from release, vendor critical or high, CVSS v3 7 or above, or no severity stated, bundled updates by highest severity (p. 18 to 19) | CE-SUM-04 | CTL-VR-001 after CE-P1 | Keep until CE-P1 lands. CTL-VR-001 today allows 30 days for high and does not cover unrated fixes. |
| CE-SUP-02 device unlocking credentials | at least 6 characters; at most 10 guesses in 5 minutes or lock after at most 10 failures, or the vendor default (p. 17) | CE-CFG-08, CE-CFG-09 | CTL-AC-007 after CE-P6 | Keep. No Enterprise Control holds any unlock-credential parameter. |
| CE-SUP-03 password element of MFA | at least 8 characters, no maximum (p. 22) | CE-UAC-08 | CTL-IA-001 after CE-P5 | Keep. |
| CE-SUP-04 password-based authentication | brute-force protection by MFA, throttling or lockout; quality by MFA, 12 characters, or 8 with a deny list; no maximum (pp. 22 to 23) | CE-UAC-09, CE-UAC-10 | CTL-IA-001 after CE-P5 | Keep. |
| CE-SUP-05 malware protection | anti-malware configured as listed (Windows and macOS only) or allow listing restricted by code signing (pp. 24 to 25) | CE-MP-01 | CTL-SI-001, with CTL-CM-004 for the allow-listing option, after CE-P10 | Keep. The option split is easy to lose in a shared Control, so retire it last. |

`CE-CFG-07`, `CE-CFG-06` and the scope Requirements have no Supplementary Control and no Full mapping today.

## 3. Requirement to Control

Columns follow the guide's template. "Verdict" is the current one against the baseline; "Proposed change" names the proposal in section 6 and the verdict expected after it. Every row is Cyber Essentials 3.3 (single profile).

### 3.1 Requirement rows

| Requirement ID and source locator | Enterprise Control ID | Verdict | Rationale, scope and evidence | Proposed change or decision |
| --- | --- | --- | --- | --- |
| CE-SC-01 Define the scope boundary. Section D overview, p. 7 | None (CTL-CM-002 supports) | Gap (scope rule) | The source asks for a boundary naming the business unit that manages it, the network boundary and the physical location, either the whole infrastructure or a well-defined separately managed sub-set. CTL-CM-002 records in-scope systems and assets with an owner, which is the asset side of a boundary, but no Control states a boundary and a boundary belongs to the certification, not to one System. Evidence: a written scope statement. | CE-P13: Full by the proposed CE-SUP-06 |
| CE-SC-02 Agree the scope with the Certification Body. p. 7 | None | Gap (scope rule) | The agreement must exist before assessment begins. No Enterprise Control covers an agreement with a scheme body. Evidence: the Certification Body's recorded acceptance of the scope. | CE-P13 and obligation O1 |
| CE-SC-03 Justify a partial scope. p. 7 | None | Gap (scope rule) | The reason for excluding parts of the infrastructure is justified to the assessor. The source recommends the whole infrastructure but does not require it. Evidence: written justification. | CE-P13 and obligation O2 |
| CE-SC-04 Requirements apply to internet-facing devices and software. p. 7 | None | Gap (scope rule) | The source limits the requirements to devices and software that accept inbound connections from the internet, can open outbound connections to it, or control traffic between such devices and the internet. The Library applies its Controls to every in-scope System, which is wider, so no verdict changes; the criteria only need recording in the scope statement. | CE-P13 |
| CE-SC-05 End-user devices in scope. p. 8 | None (CTL-SI-001, CTL-CM-001 apply to endpoints) | Gap (scope rule) | A scope without end-user devices is not acceptable. The Library has no rule that excludes endpoints, so there is no conflict, but the rule is a constraint on the scope decision. | CE-P13 |
| CE-SC-06 Cloud services in scope. pp. 8 and 10; definition p. 5 | CTL-CM-002 | Partial | CTL-CM-002's SaaS cell requires every discovered SaaS application (Entra enterprise applications, procurement data, CASB) to have a system record and an owner, which finds the account-based services the CE definition covers, including accounts on a business email address. It does not say cloud services stay in scope. Evidence: system register against the CASB and Entra export. Uncovered: the rule that no cloud service holding organisational data is excluded. | CE-P13: Full by CE-SUP-06 |
| CE-SC-07 BYOD in scope. Section D (i), p. 9 | CTL-PE-004 (CTL-AC-006) | Partial | CTL-PE-004 lets personal devices reach organisational data only when enrolled in device management and compliant under CTL-AC-006, never through app protection alone. That keeps every BYOD device that touches organisational data under the Controls, which is stricter than the source (devices used only for voice, text or MFA apps are out of scope in the source). Uncovered: the device compliance policy checks encryption, supported OS and EDR only, not the Cyber Essentials settings (firewall, unlock credential, 14-day updates, malware protection), so a compliant device is not yet proven in scope and configured. Evidence: Intune compliance report. | CE-P12: Full by CTL-AC-006 |
| CE-SC-08 Home and remote working devices and routers. Section D (ii), p. 10 | CTL-AC-006 | Partial | Remote access runs only through Entra sign-in with Conditional Access, the corporate VPN with a posture check, or the jump server, from managed compliant devices. This matches the source's rule that a corporate VPN moves the internet boundary to the company firewall. Uncovered: a router the organisation supplies to a home worker is in scope in the source and nothing in the Library records or configures it; the software firewall on user devices (CE-FW-02) is not required. Evidence: Conditional Access and VPN configuration. | CE-P12 (and CE-P4 for the software firewall): Full by CTL-AC-006 |
| CE-SC-09 Wireless devices. Section D (iii), p. 10 | None | Gap (scope rule) | Wireless devices reachable from the internet are in scope; those only attackable within signal range, and ISP routers at home, are out. CTL-SC-006 (network services) does not address wireless. The rule only decides which devices the other Requirements apply to. | CE-P13 |
| CE-SC-10 Cloud services: the organisation stays responsible; provider commitments are contractual. Section D (iv), pp. 10 to 12, Table 1 p. 11 | CTL-SR-002 (CTL-SR-001, CTL-CM-001) | Partial | CTL-SR-002 requires a recorded split of security responsibilities between provider and customer per applicable Enterprise Control, an agreement with incident and change notification, and puts the customer-side configuration in the baseline of CTL-CM-001. CTL-SR-001 requires a current assurance record mapped to the responsibilities the provider supports. Uncovered: the source requires the provider's commitment to each control it implements on the organisation's behalf to be in the contract or in documents the contract references (security or privacy statements). An assurance report or certificate is not a contractual commitment. Scope: Table 1 decides which themes the provider typically implements (all of User Access Control stays with the organisation). Evidence: agreement and referenced documents. | CE-P11: Full by CTL-SR-002 |
| CE-SC-11 Accounts used by third parties and externally managed services. Section D (v), p. 12 | CTL-SR-001 | Partial | CTL-SR-001 gives each provider an assurance record reviewed every 12 months. Uncovered: accounts the organisation owns but a supplier, contractor or MSP uses must be in scope, and for externally managed services (such as remote administration) the organisation must be able to confirm and demonstrate that the technical controls are met. An annual report does not show that, and CTL-AC-002 and CTL-AC-003 do not name third-party accounts. | CE-P11: Full by CTL-SR-001 |
| CE-SC-12 Devices loaned to third parties; Table 2. Section D (vi), pp. 12 to 13 | CTL-AC-006 (CTL-PS-004 supports) | Partial | CTL-AC-006 requires organisation devices, including those issued to external parties, to be enrolled and compliant; CTL-PS-004 records issued devices against the holder. The Library is stricter than Table 2 for third-party and personal devices (never through the VPN or the jump server). Uncovered: the compliance policy lacks the Cyber Essentials settings, and the role-by-ownership scope decisions of Table 2 (for example students' own devices out, employees' own devices in) are not recorded anywhere. | CE-P12 (devices) and CE-P13 (Table 2 decisions): Full by CTL-AC-006 |
| CE-SC-13 Confirm correct configuration of out-of-scope devices. p. 13 | CTL-AC-006 | Partial | The source leaves the method to the organisation. CTL-AC-006 blocks access from any device that is not managed and compliant, which is a strong method. Uncovered: the compliance policy checks encryption, supported OS and EDR only, so "configured correctly" in Cyber Essentials terms (firewall, unlock credential, updates, malware protection) is not tested. | CE-P12: Full by CTL-AC-006 |
| CE-SC-14 Web applications: commercial in scope, bespoke out. Section D (vii), p. 13 | None | Gap (scope rule) | A scope rule only. The source recommends robust development and testing (the Software Security Code of Practice) but does not require it, so CTL-SA-002 and CTL-VR-002 exceed the source. | CE-P13 |
| CE-FW-01 Protect every in-scope device with a firewall. E.1, pp. 13 to 14 | CTL-SC-002 (CTL-SC-003, CTL-SC-006 support) | Partial | CTL-SC-002 permits traffic between zones only by rules in the approved rule base (firewall and VLAN evidence on-premises, security groups in the cloud), which is the boundary-firewall and data-flow-policy part. It does not require a firewall on every device (desktops, laptops, servers, routers) and does not test default-deny. CTL-SC-006 only records the security features of firewall services. Scope: the theme applies to non-mobile devices and to IaaS, PaaS and SaaS (Table 1: provider for SaaS). | CE-P4: Full by the proposed CTL-SC-008 |
| CE-FW-02 Software firewall where the organisation does not control the network. pp. 14 to 15 | None | Gap | No Control requires a host firewall. CTL-AC-006 protects remote access but its compliance policy has no firewall setting. Needed: a software firewall on every device used on a network the organisation does not control, public wifi included. | CE-P4: Full by CTL-SC-008 |
| CE-FW-03 Change default administrative passwords on firewalls. p. 15 | None | Gap | CTL-IA-002 covers workload secrets only. No Control requires a firewall's default administrative password to be replaced or remote administration disabled. Needed: strong unique password (see CE-UAC-09 and CE-UAC-10) or remote administration off. | CE-P4: Full by CTL-SC-008 |
| CE-FW-04 Administrative interface off the internet. p. 15 | CTL-SC-003 | Partial | CTL-SC-003 allows a management interface to be internet-reachable only if recorded in the approved exposure register, tested by an external scan (on-premises cell: only registered services). Uncovered: the source also requires a documented business need and protection by MFA or by an IP allow list limited to a small range of trusted addresses plus a properly managed password; the register's contents are not specified. | CE-P4: Full by CTL-SC-008, referencing the register of CTL-SC-003 |
| CE-FW-05 Block unauthenticated inbound connections by default. p. 15 | CTL-SC-002 | Partial | "Permitted only by rules recorded in the approved rule base" is default-deny between zones. It is not required on each firewall and each host, and the test (on-premises: configuration equals the approved rule base) does not check the default action. | CE-P4: Full by CTL-SC-008 |
| CE-FW-06 Approve and document inbound rules, with the business need. p. 15 | CTL-SC-002 (CTL-CM-003) | Partial | The rule base is "approved" and CTL-CM-003 requires production changes to be recorded and approved by risk class, but neither requires each inbound rule to carry its business need or to be approved by a named authorised person. Evidence: firewall export against the rule register. | CE-P4: Full by CTL-SC-008 |
| CE-FW-07 Remove or disable unnecessary rules. p. 15 | CTL-SC-002 | Partial | The on-premises test requires a signed rule review, but the review interval is not a parameter ("per the network security standard") and removal of rules no longer needed is not stated. The source sets no interval. | CE-P4: Full by CTL-SC-008 |
| CE-CFG-01 Remove and disable unnecessary user accounts. E.2, p. 16 | CTL-AC-002 | Partial | CTL-AC-002 disables accounts with no sign-in for 90 days within 7 days and removes them after 180, which catches unused administrative accounts. Uncovered: guest and other pre-enabled accounts that nobody uses are not named and a default account that is signed into stays; the source expects this regularly and proactively. | CE-P3: Full by CTL-CM-001 |
| CE-CFG-02 Change default or guessable account passwords. p. 16 | None | Gap | No Control requires vendor-default passwords to be changed or guessable ones to be refused. CTL-IA-002 rotates workload secrets every 90 days but does not address defaults. | CE-P3 (defaults) and CE-P5 (deny list): Full by CTL-CM-001 |
| CE-CFG-03 Remove or disable unnecessary software. p. 16 | CTL-CM-004 | Partial | CTL-CM-004 allows only approved catalog software and restricts privileged utilities to named systems and groups, which covers unapproved applications and a class of system utilities. An approved item is not necessarily necessary, and unnecessary network services are not covered. | CE-P3: Full by CTL-CM-001 |
| CE-CFG-04 Disable auto-run. p. 16 | None | Gap | No Control mentions auto-run or execution on download. | CE-P3: Full by CTL-CM-001 |
| CE-CFG-05 Authenticate users before access. p. 16 | CTL-IA-001 | Full | Every interactive user sign-in to an in-scope system requires at least two factors, so no user reaches organisational data or services unauthenticated. Conditions (per-environment cells checked: password-only internal server logon in the ONP cell and jump-server logon in the LEG cell still authenticate the user, which is all this Requirement asks): endpoint logon counts as sign-in to an in-scope system (CTL-SI-001 treats endpoints as in scope); anonymous sharing is limited by CTL-SC-003's SaaS cell. Evidence: Conditional Access and sign-in logs. | None |
| CE-CFG-06 Device locking controls for users who are physically present. p. 16 | CTL-AC-007 | Partial | Devices lock after at most 10 minutes of inactivity until the user signs in again, on organisation-issued devices through the baseline and on enrolled personal devices through the compliance policy. The Requirement points to the device unlocking section (credential, brute-force protection, quality), which CTL-AC-007 does not test. | CE-P6: Full by CTL-AC-007 |
| CE-CFG-07 Credential to unlock a device. E.2, p. 17 | CTL-AC-007 | Partial | Re-sign-in after inactivity implies a credential, but nothing tests that a device has one (a phone with no passcode passes the compliance policy as written: encryption, supported OS, EDR). Scope: devices that need a user's physical presence, laptops and mobile phones alike. | CE-P6: Full by CTL-AC-007 |
| CE-CFG-08 Protect the unlock method against brute force. p. 17 | None | Gap | No Control states throttling or lockout. Needed: at most 10 guesses in 5 minutes (wait grows with each failure) or lock after at most 10 failures; the vendor's default where neither can be configured. MFA is not an alternative here. | CE-P6: Full by CTL-AC-007 (replaces CE-SUP-02 in part) |
| CE-CFG-09 Quality of device unlocking credentials. p. 17 | None | Gap | No Control states a minimum length. Needed: at least 6 characters for a password or PIN used only to unlock; where the same credential also authenticates to a service, the full password rules of CE-UAC-09 and CE-UAC-10 apply. | CE-P6 and CE-P5: Full by CTL-AC-007 (replaces CE-SUP-02 in part) |
| CE-SUM-01 Licensed and supported software. E.3, p. 18; definition p. 5 | CTL-CM-006 | Partial | CTL-CM-006 covers "licensed": entitlement proof and a 12-month reconciliation. Nothing covers "supported": a vendor commitment to regular vulnerability fixes with a stated end date. The compliance policy's "supported OS version" (CTL-AC-006) covers operating systems on managed devices only. | CE-P2: Full by CTL-CM-004 |
| CE-SUM-02 Remove unsupported software, or take it out of scope behind a sub-set. p. 18 | CTL-CM-001 (CTL-SC-002) | Partial | The legacy cells accept unsupported software with compensating isolation and monitoring (CTL-CM-001, CTL-VR-001) behind a dedicated firewall with named flows (CTL-SC-002). The source allows only removal, or a sub-set (segregated by a firewall or VLAN, p. 6) that prevents all traffic to or from the internet. Named flows to the internet, update channels and jump-server paths are not "no traffic". Value needed: no inbound or outbound internet traffic at all, and removal at end of support. | CE-P2: Full by CTL-CM-004 |
| CE-SUM-03 Automatic updates enabled where possible. p. 18 | None | Gap | No Control requires automatic updates. CTL-VR-001's on-premises cell patches through configuration management, which does not say automatic. | CE-P3: Full by CTL-CM-001 |
| CE-SUM-04 Critical and high-risk updates within 14 days. pp. 18 to 19 | CTL-VR-001 | Partial | Parameter looser than the threshold: remediation_sla is 14 days for critical and 30 days for high, while the source allows 14 days for vendor-critical, vendor-high, CVSS v3 7 or above, and updates with no severity given. The statement covers scanned findings rated critical or high, not unrated vendor fixes, does not treat a bundled update by its worst issue, and does not state that the clock runs from release. Software in the source includes firmware, libraries and extensions. The legacy test accepts an open critical with an approved plan, which the source does not. Value needed: 14 days for critical, high and unrated, from release. | CE-P1: Full by CTL-VR-001 |
| CE-UAC-01 Be in control of user accounts and privileges, third-party accounts included. E.4, p. 20 | CTL-AC-003 (CTL-AC-005) | Partial | CTL-AC-003 has owners review rights every 180 days (90 for privileged) and removes unapproved rights within 14 days; CTL-AC-005 grants access through an approved role model. Uncovered: third-party accounts are not named, and nothing records how each account authenticates ("understand how user accounts authenticate and manage the authentication accordingly"). | CE-P9: Full by CTL-AC-003 |
| CE-UAC-02 Process to create and approve user accounts. p. 20 | CTL-AC-005 (CTL-AC-004) | Partial | CTL-AC-005 approves the role model's permissions and records direct grants, but no Control requires each new account to be requested and approved. CTL-AC-004 tests only leavers and movers; its missing joiner step is agreed feedback item 4 (document-f-feedback.md). Evidence needed: the access request and approval before the account is enabled. | CE-P8: Full by CTL-AC-004 |
| CE-UAC-03 Unique credentials before access. p. 20 | CTL-IA-001 | Partial | Sign-in is authenticated with two factors (see CE-CFG-05). Nothing tests that each person has their own credentials, that is, that no shared accounts are used for interactive sign-in. | CE-P5: Full by CTL-IA-001 |
| CE-UAC-04 Remove or disable accounts no longer required. p. 20 | CTL-AC-002 (CTL-AC-004) | Partial | CTL-AC-002 disables any account with no sign-in for 90 days within 7 days and removes it after 180, and its per-environment tests check that (Graph sign-in activity, AD last logon, ERP user table against HR). CTL-AC-004 disables leavers within 24 hours. The source gives leaving and a period of inactivity as examples of "no longer required", not as the whole of it. An account that is no longer required but recently used (ended contract, finished project, a role that moved away) is caught by neither Control, and no single Control covers the whole Requirement, so it is not Full. | CE-P8: Full by CTL-AC-004 |
| CE-UAC-05 MFA where available; always for cloud services. pp. 20 to 21 | CTL-IA-001 | Partial | The cloud branch is met: SaaS (SSO with local login disabled, or vendor MFA), Azure (Conditional Access MFA for all users), workloads and AWS (Identity Center MFA, no IAM console users) all test for MFA, and administrators use phishing-resistant methods. Two exceptions keep it from Full. (1) The ONP cell allows internal user logon to servers by password with compensating network controls, and its PASS test checks MFA only on remote access and administrator logon; the source requires MFA wherever it is available, and a server or operating system that offers MFA for logon is not excused by compensating controls. The LEG cell reaches the application only through the jump server, which is acceptable only if MFA is not available for that application. (2) The Azure cell lets monitored break-glass accounts be excluded from the MFA policy, while the source says always for cloud services. FIDO2 counts as MFA (p. 21). | CE-P5 (cell tests changed): Full by CTL-IA-001 |
| CE-UAC-06 Separate accounts for administrative activities only. p. 21 | CTL-AC-001 | Partial | CTL-AC-001 grants privileged access to authorised people, time-bound, with phishing-resistant authentication and review. It does not require a separate administrative account with no email or web browsing. Document F's SaaS and platform cells put eligible administrator roles through PIM on the person's ordinary account, which the source's wording does not accept without a separate account. | CE-P7: Full by CTL-AC-001 |
| CE-UAC-07 Remove or disable special access privileges when no longer required. p. 21 | CTL-AC-004 (CTL-AC-001, CTL-AC-003) | Partial | A mover's access is re-approved within 30 days (CTL-AC-004), privileged access is time-bound (CTL-AC-001) and unapproved rights are removed within 14 days of a review (CTL-AC-003). "Re-approved" is not "removed", the 30 days leaves privileges in place after a role change, and the review cadence is 90 or 180 days. | CE-P8: Full by CTL-AC-004 |
| CE-UAC-08 Password element of MFA at least 8 characters. p. 22 | CTL-IA-001 | Partial | CTL-IA-001 requires two factors but sets no password length. Value needed: at least 8 characters for the password element, no maximum length. | CE-P5: Full by CTL-IA-001 (replaces CE-SUP-03) |
| CE-UAC-09 Protect passwords against brute-force guessing. p. 22 | CTL-IA-001 | Partial | MFA is one of the three allowed protections, so a sign-in covered by CTL-IA-001 meets it. The tests do not hold for every sign-in: the on-premises cell accepts internal server logon by password with compensating network controls and the legacy cell accepts password login from the jump server, and CTL-IA-001 has no throttling or lockout parameter for those. Value needed: at most 10 guesses in 5 minutes with a growing wait, or lockout after at most 10 failures. | CE-P5: Full by CTL-IA-001 (replaces CE-SUP-04 in part) |
| CE-UAC-10 Quality of passwords. pp. 22 to 23 | CTL-IA-001 | Partial | As CE-UAC-09: MFA is an allowed measure but password-only sign-ins in the on-premises and legacy cells have no length or deny-list parameter. Value needed: at least 12 characters, or at least 8 with automatic blocking of common passwords, no maximum length. | CE-P5: Full by CTL-IA-001 (replaces CE-SUP-04 in part) |
| CE-UAC-11 Support users to choose unique passwords. p. 23 | CTL-AT-001 | Partial | Awareness training reaches all personnel within 30 days and yearly, but its content is not required to cover password choice (common passwords, three random words, no reuse). No Control requires a password manager or secure storage, or forbids forced password expiry and composition rules. CTL-IA-002's 90-day rotation applies to workload secrets only, so it does not conflict. | CE-P5: Full by CTL-IA-001 |
| CE-UAC-12 Change passwords promptly after known or suspected compromise. p. 23 | CTL-IR-001 | Partial | Reports of suspected compromise enter CTL-IR-001 (channel, acknowledgement within 1 working day, classification), but a credential reset after a compromise is not a step it tests. The source gives no period ("promptly"). | CE-P5: Full by CTL-IA-001 (proposed value 24 hours) |
| CE-MP-01 Malware protection mechanism active on every in-scope device. E.5, pp. 24 to 25 | CTL-SI-001 (CTL-CM-004, CTL-SC-007) | Partial | Option 1, anti-malware (Windows and macOS only): CTL-SI-001 requires the approved agent on every endpoint and server updated within 3 days, which may be looser than the vendor's own update instructions, and does not state the three configuration objectives (prevent malware running, prevent execution of malicious code, prevent connections to malicious websites; CTL-SC-007 blocks malicious domains on managed devices, on and off the network, and supports the third). Option 2, allow listing (all devices): CTL-CM-004 and the on-premises cell (no unapproved executable) cover approval before deployment and a current list, but not code signing or users being unable to install unsigned applications. Neither option is complete, so no Full. Note: sandboxing is not an option in this edition. | CE-P10: Full by CTL-SI-001 (replaces CE-SUP-05) |

### 3.2 Threshold check

| Threshold in the source | Source value and page | Enterprise Control parameter today | Result |
| --- | --- | --- | --- |
| Security update deadline | 14 days from release for critical or high (vendor rating or CVSS v3 7 or above) and for updates with no severity stated; a bundled update counts as critical if any issue is (pp. 18 to 19) | CTL-VR-001: 14 days critical, 30 days high; unrated not covered | Looser. Partial. Value needed: 14 days for all three, from release. |
| Unsupported software | removed, or in a sub-set with no traffic to or from the internet (p. 18) | legacy cells accept compensation by isolation and risk acceptance | Looser. Partial. Value needed: removal at end of support or no internet traffic in either direction. |
| Automatic updates | enabled where possible (p. 18) | none | Gap. |
| Password element of MFA | at least 8 characters, no maximum (p. 22) | none | Gap in the parameter; Partial. |
| Password alone | at least 12 characters, or 8 with a deny list, no maximum (p. 23) | none | Partial. |
| Brute-force protection | MFA, or at most 10 guesses in 5 minutes with a growing wait, or lockout after at most 10 failures (pp. 17, 22) | none | Partial. |
| MFA on cloud services | always (p. 20) | mfa_factors = 2 on every interactive sign-in | Met. Full. |
| Default passwords | changed, or remote administration of a firewall disabled (pp. 15, 16) | none | Gap. |
| Firewall rules | inbound rules approved and documented by an authorised person with the business need; unnecessary rules removed (p. 15) | approved rule base, signed review, no interval | Partial. |
| Administrative accounts | separate, administrative activity only, no email or browsing (p. 21) | none (time-bound, phishing-resistant, reviewed) | Partial. |
| Auto-run | disabled (p. 16) | none | Gap. |
| Malware protection | anti-malware configured as listed, or code-signed allow listing with approval and a current list (pp. 24 to 25) | agent updated within 3 days; approved catalog | Partial. Value needed: update age no longer than the vendor instructs, and the three configuration objectives or code signing. |
| Device unlock credential | at least 6 characters; at most 10 guesses in 5 minutes or lockout after at most 10 (p. 17) | screen_lock_timeout 10 minutes (the source sets no timeout) | Gap in the credential parameters. |
| Account inactivity | a defined period (p. 20) | 90 days, disable within 7 days | Met. |

### 3.3 Scope rules that change verdicts

- **Whole organisation or sub-set (p. 7).** The Enterprise Controls apply per System. A System is in Cyber Essentials scope when it is inside the boundary. Verdicts for CE-SUM-02 and the legacy cells assume the legacy System stays in scope. If the organisation instead puts it in a sub-set with no internet traffic, the Requirement is met by removal from scope, which the Library cannot show without a scope statement (CE-P13).
- **BYOD (p. 9).** In scope when it reaches organisational data or services. The Library admits personal devices only if enrolled and compliant, so every BYOD device is both in scope and managed. Verdicts for CE-SC-07, CE-SC-12 and CE-SC-13 depend on the compliance policy carrying the Cyber Essentials settings.
- **Home and remote workers (p. 10).** The organisation's own router is in scope; other routers are out, so the software firewall on the user device (CE-FW-02) carries the firewall requirement. A corporate VPN puts the boundary on the company firewall, which matches CTL-AC-006.
- **Cloud services and shared responsibility (pp. 10 to 12).** The organisation is always responsible. Table 1 sets who normally implements each theme; for a SaaS System the provider implements Firewalls, Security Update Management and Malware Protection, so CE-FW-01 to CE-FW-07, CE-SUM-01 to CE-SUM-04 and CE-MP-01 are evidenced through the provider's contractual commitment (CE-P11) and assurance record (CTL-SR-001), not by the customer's own tests. User Access Control stays with the organisation on every cloud type.
- **Third parties (pp. 12 to 13).** Accounts the organisation owns are in scope even when a supplier uses them; devices owned by an MSP administrator, contractor or customer are out of scope but the organisation must still confirm they are configured correctly.
- **Strict Framework.** The import sets `strictComplianceRequired`, so only Fulfilled counts: a Not Applicable answer (for example "no passwords are used") does not count as met, as the import's own question for CE-SUP-04 states.

## 4. Control to Requirement

All 68 Controls of the baseline, in inventory order. Verdicts are current; "After" notes refer to section 6. "No match" is explicit for every Control that has none.

| Enterprise Control ID | Matching Requirement IDs | No match or pending notes |
| --- | --- | --- |
| CTL-AC-001 Privileged access protection | CE-UAC-06 (Partial); CE-UAC-07 (Partial, supports CTL-AC-004) | Time-bound privileged access matches only part of the separate-account and privilege-removal Requirements. After CE-P7: CE-UAC-06 Full. |
| CTL-IA-001 Multi-factor authentication | CE-CFG-05 (Full); CE-UAC-03, CE-UAC-05, CE-UAC-08, CE-UAC-09, CE-UAC-10 (Partial) | After CE-P5: CE-UAC-03, -05, -08, -09, -10, -11, -12 Full. Also the supporting reference for CE-FW-04 and CE-FW-03 (MFA and password rules). |
| CTL-AC-002 Inactive account management | CE-UAC-04 (Partial); CE-CFG-01 (Partial) | Also supports CE-SC-11 (third-party accounts, once named in CE-P11). |
| CTL-AC-003 User access review | CE-UAC-01 (Partial); supports CE-UAC-07 | After CE-P9: CE-UAC-01 Full. |
| CTL-AC-004 Joiner, mover and leaver deprovisioning | CE-UAC-07 (Partial); supports CE-UAC-02 and CE-UAC-04 | Has no joiner step (agreed feedback item 4). After CE-P8: CE-UAC-02, CE-UAC-04 and CE-UAC-07 Full. |
| CTL-IA-002 Secrets management | No match | No match. It covers credentials of workloads, not user passwords or default passwords. No Cyber Essentials Requirement is about workload secrets. |
| CTL-CM-001 Secure configuration baseline | CE-SUM-02 (Partial) | After CE-P3: CE-CFG-01, -02, -03, -04 and CE-SUM-03 Full. Supports CE-SC-10 (customer-side cloud configuration). |
| CTL-CM-002 System and asset inventory | CE-SC-06 (Partial); supports CE-SC-01, CE-SC-05, CE-SC-07, CE-SC-08, CE-SC-12 | Inventory of systems and assets; no scope boundary statement. |
| CTL-CM-003 Change management | CE-FW-06 (Partial, with CTL-SC-002) | Change approval covers firewall rule changes; no business-need field. |
| CTL-CM-004 Approved software and images | CE-CFG-03 (Partial); CE-MP-01 (Partial, allow-listing option) | After CE-P2: CE-SUM-01 and CE-SUM-02 Full. After CE-P10: provides the allow-listing option of CE-MP-01. |
| CTL-VR-001 Vulnerability remediation | CE-SUM-04 (Partial) | After CE-P1: CE-SUM-04 Full. |
| CTL-VR-002 Security testing | No match | No match. Security testing is not a Cyber Essentials Requirement (CE-SC-14 only recommends development and testing). |
| CTL-AU-001 Centralized security logging | No match | No match. The source has no logging or time-synchronisation requirement. |
| CTL-AU-002 Security monitoring and alerting | No match | No match. The source has no monitoring requirement. |
| CTL-SI-001 Endpoint protection | CE-MP-01 (Partial); supports CE-SC-05 | After CE-P10: CE-MP-01 Full. |
| CTL-SC-001 Data encryption | No match | No match. The source has no encryption requirement. Device encryption in CTL-PE-004 and CTL-AC-006 exceeds it. |
| CTL-SC-002 Network segmentation | CE-FW-01, CE-FW-05, CE-FW-06, CE-FW-07 (Partial); supports CE-SUM-02 | After CE-P4 the firewall Requirements move to the proposed CTL-SC-008; CTL-SC-002 stays as supporting evidence. |
| CTL-SC-003 Public exposure restriction | CE-FW-04 (Partial); supports CE-FW-01 | The exposure register is what CE-P4 reuses for firewall administrative interfaces. |
| CTL-SC-004 Cryptographic key management | No match | No match. No key management requirement in the source. |
| CTL-CP-001 Backup | No match | No match. Backup is recommended, not required (section C, pp. 6 to 7). The Control exceeds the source. |
| CTL-CP-002 Recovery testing | No match | No match. As CTL-CP-001. |
| CTL-IR-001 Incident response handling | CE-UAC-12 (Partial) | After CE-P5: CE-UAC-12 moves to CTL-IA-001; CTL-IR-001 supports as the reporting route. |
| CTL-IR-002 Significant incident reporting | No match | No match. Cyber Essentials has no incident-reporting requirement. |
| CTL-SR-001 Provider and supplier security assurance | CE-SC-11 (Partial); supports CE-SC-10 | After CE-P11: CE-SC-11 Full. |
| CTL-PT-001 Personal data inventory | No match | No match. No personal data requirement. |
| CTL-PM-001 AI system inventory | No match | No match. AI systems are out of the source's scope. This is the Control with no Annex A mapping. |
| CTL-PM-002 Information security policy framework | No match | No match. The source has no policy requirement. |
| CTL-PM-003 Security roles and responsibilities | No match | No match. The source assigns responsibility to the applicant (p. 4) but sets no role requirement. |
| CTL-AC-005 Role-based access and segregation of duties | CE-UAC-02 (Partial); supports CE-UAC-01 | Role model approves permissions; no per-account approval. |
| CTL-SI-002 Threat intelligence | No match | No match. |
| CTL-SA-001 Security requirements in projects and acquisitions | No match | No match. |
| CTL-PS-004 Return of assets | Supports CE-SC-12 (no verdict of its own) | Records issued devices against the holder; the Requirement is about scope and configuration of loaned devices. |
| CTL-RA-001 Information classification and labelling | No match | No match. Classification is not a Cyber Essentials requirement. |
| CTL-SC-005 Information transfer and data leakage prevention | No match | No match. |
| CTL-SR-002 Cloud service security | CE-SC-10 (Partial) | After CE-P11: CE-SC-10 Full. |
| CTL-IR-003 Post-incident review and evidence handling | No match | No match. |
| CTL-CP-003 Security during disruption | No match | No match. |
| CTL-PM-004 Legal, regulatory and contractual obligations | No match | No match. |
| CTL-CM-006 Intellectual property rights | CE-SUM-01 (Partial, licensed part only) | After CE-P2 the licence part is cited from CTL-CM-004. |
| CTL-SI-003 Records retention and information deletion | No match | No match. |
| CTL-CA-001 Independent review of information security | No match | No match. Independent review is not required by the source; the Cyber Essentials Plus audit is a certification obligation (section 5). |
| CTL-CA-003 Compliance with policies | No match | No match. |
| CTL-PS-001 Personnel screening and terms of employment | No match | No match. |
| CTL-PS-002 Confidentiality and non-disclosure agreements | No match | No match. |
| CTL-PS-003 Disciplinary process | No match | No match. |
| CTL-AT-001 Security awareness and training | CE-UAC-11 (Partial) | After CE-P5 CE-UAC-11 moves to CTL-IA-001; CTL-AT-001 supplies the education part. |
| CTL-AC-006 Remote working and remote access | CE-SC-08, CE-SC-12, CE-SC-13 (Partial); supports CE-SC-07 | After CE-P12: CE-SC-07, -08, -12, -13 Full. |
| CTL-PE-001 Physical perimeter and entry control | No match | No match. Physical security is not in the source. |
| CTL-PE-002 Physical security monitoring | No match | No match. |
| CTL-PE-003 Environmental protection and supporting utilities | No match | No match. |
| CTL-PE-006 Working in secure areas | No match | No match. |
| CTL-PE-007 Equipment siting and protection | No match | No match. |
| CTL-PE-004 Assets off-premises | CE-SC-07 (Partial) | Personal devices only when enrolled and compliant; portable devices encrypted. |
| CTL-PE-005 Cabling security | No match | No match. |
| CTL-MA-001 Equipment maintenance | No match | No match. |
| CTL-AC-007 Clear desk and clear screen | CE-CFG-06, CE-CFG-07 (Partial) | After CE-P6: CE-CFG-06, -07, -08, -09 Full. |
| CTL-MP-001 Storage media lifecycle and secure disposal | No match | No match. Removable media is not in the source; the allow-listing or anti-malware option governs what runs. |
| CTL-SA-002 Secure development lifecycle | No match | No match. Exceeds CE-SC-14's recommendation. |
| CTL-SR-003 Outsourced development oversight | No match | No match. |
| CTL-SA-003 Source code and pipeline protection | No match | No match. |
| CTL-CM-005 Separation of environments | No match | No match. |
| CTL-SA-004 Test information | No match | No match. |
| CTL-PT-002 Data masking | No match | No match. |
| CTL-CP-004 Capacity management | No match | No match. |
| CTL-CP-005 Redundancy of information processing facilities | No match | No match. |
| CTL-SC-006 Network service security | Supports CE-FW-01 (no verdict of its own) | Covers the security features of firewall services as network services, not firewall rules or host firewalls. |
| CTL-SC-007 Web filtering | Supports CE-MP-01 (malicious websites objective) | Blocks malicious and phishing domains on managed devices on and off the network. |
| CTL-CA-002 Protection of systems during audit testing | No match | No match. |

Of the 68 Controls, 25 match at least one Requirement (as a verdict or as support) and 43 have no match: Cyber Essentials is a narrow technical scheme (five themes plus scope), so governance, people, physical, logging, encryption, recovery and development Controls exceed it. After the proposals in section 6, CTL-SC-008 (proposed) is the 69th Control if CE-P4 is taken as a new Control.

## 5. Obligations beyond technical coverage

The pinned source states the technical requirements and the scope rules. It describes certification only in one place (p. 4): the applicant is responsible for meeting every requirement, and "might also be required to supply evidence" before the Certification Body awards certification at the level applied for. It does not describe the self-assessment questionnaire, who signs it, the Cyber Essentials Plus audit or renewal. Those obligations are **pending**: they are verified only against the NCSC question set and the Cyber Essentials Plus test specification, which are not part of this source. Until then the rows below say what the source states and what is unverified. These obligations are not Enterprise Control coverage and no Enterprise Control should carry them (CE-P13 proposes Supplementary Controls).

| # | Obligation | Source | State | Evidence it needs |
| --- | --- | --- | --- | --- |
| O1 | The scope is agreed with the Certification Body before the assessment begins | p. 7 | Stated. No Control covers it. | The Certification Body's recorded acceptance of the scope statement, dated before the assessment. |
| O2 | A partial scope is justified to the assessor | p. 7 | Stated. No Control covers it. | A written justification per excluded part (for example a sub-set segregated by a firewall or VLAN with no internet traffic). |
| O3 | The applicant meets every requirement and supplies evidence on request | p. 4 | Stated. CE-SC and the technical rows give the evidence per Requirement. | An evidence pack per Requirement from section 3, kept current. |
| O4 | Externally managed services: the organisation can confirm and demonstrate that the technical controls are met | p. 12 | Stated. CTL-SR-001 gives part (CE-SC-11). | Provider assurance records and confirmation that the controls they operate meet the tests. |
| O5 | Cloud provider commitments are in the contract or documents it references | p. 12 | Stated. CTL-SR-002 gives part (CE-SC-10). | Agreement clauses or referenced security or privacy statements, per theme the provider implements (Table 1). |
| O6 | Self-assessment questionnaire completed, with answers for the agreed scope and approval by a board-level person | not in the source | Pending. Assumed from the scheme's published assessment process; not verifiable here. | The completed questionnaire and a dated approval record. Resolve by reading the current NCSC question set. |
| O7 | Cyber Essentials Plus: a technical audit of the same requirements by a Certification Body | not in the source | Pending. | The audit report and findings closed. Resolve with the Cyber Essentials Plus test specification. |
| O8 | Annual renewal and re-assessment when the scope or infrastructure changes | not in the source | Pending. | Certificate dates and the renewal assessment. Resolve with the scheme's certification rules. |
| O9 | Table 2 decisions: which third-party and personal devices are in scope by role | pp. 12 to 13 | Stated. No Control covers the decision (CTL-AC-006 and CTL-PE-004 cover the devices). | A recorded role-by-device-ownership decision list. |

The import sets `strictComplianceRequired`, so these obligations only count when Fulfilled. The Library currently has no way to carry O6 to O8 as evidence with a validity period; that is why CE-P13 proposes a dated certification Supplementary Control rather than an Enterprise Control.

## 6. Proposed changes

Proposal IDs (CE-P1 to CE-P13) are local to this file. Control IDs for new Controls are provisional; #525 assigns final IDs and merges duplicates with the other crosswalks. Where another crosswalk may propose the same change (for example CMMC Level 1 flaw correction or identification and authentication), the proposals here are self-contained: each stands if the other is not taken. "Full after" assumes the per-environment tests of the affected Document F Controls (enterprise-data.js) are changed to match the proposed statement; where a cell is weaker today (for example CE-P1 legacy cells that accept an approved plan, CE-P2 legacy cells that accept isolation with internet paths, CE-P3 legacy checklists that compensate, CE-P7 PIM-eligible roles on ordinary accounts, CE-P10 allow-listing without code signing) the proposal says so. Parameter values are illustrative, as in Document F, except where marked as the value the source requires. Extensions follow the README's rule: same owner, trigger and evidence, decided in the same test.

### CE-P1 Extend CTL-VR-001: the 14-day deadline

- **Gap and Requirements:** CE-SUM-04 (Partial). Looser parameter (30 days for high), unrated vendor fixes not covered, no bundled-update rule, clock start unstated.
- **Control and owner:** CTL-VR-001 Vulnerability remediation, Head of security operations.
- **Current:** "In-scope assets are scanned at least every {scan_interval} and vulnerabilities rated critical or high are remediated within {remediation_sla}." remediation_sla = 14 days (critical), 30 days (high).
- **Proposed statement:** "In-scope assets are scanned at least every {scan_interval}; every vendor fix for a vulnerability rated critical or high, and every vendor fix that states no severity, is installed (or the software removed) within {remediation_sla} of the fix's release, and a fix that bundles several issues is rated by the most severe of them."
- **Proposed parameters:** remediation_sla = 14 days for critical, high and unrated (the value Cyber Essentials requires, p. 18); high = vendor rating high or CVSS v3 base score 7.0 or above; software = operating systems, applications, extensions, interpreters, scripts, libraries, network software and firewall and router firmware (p. 6).
- **Test and evidence:** PASS when no in-scope software has a critical, high or unrated fix older than 14 days from its release date; evidence is the patch report with release and install dates and the score or rating used, as in the import's CE-SUP-01 examples. The legacy cell's "approved plan" does not make a cell PASS for this Framework.
- **Expected coverage:** CE-SUM-04 Full. CE-SUP-01 becomes redundant.
- **Effect on other mappings:** Annex A A.8.8 unchanged. NIST SI-2 (already mapped). Tightens the baseline for every Framework: the 30-day value for high no longer holds (open decision 5).
- **Rationale and alternative:** the deadline is the one hard number in the theme. Alternative: keep 30 days in CTL-VR-001 and keep CE-SUP-01 as the Cyber Essentials-only threshold.

### CE-P2 Extend CTL-CM-004: supported software and unsupported software

- **Gap and Requirements:** CE-SUM-01 (Partial, licensed only) and CE-SUM-02 (Partial, compensation by isolation accepted).
- **Control and owner:** CTL-CM-004 Approved software and images, Head of platform engineering.
- **Proposed addition to the statement:** "...; every entry in {approved_catalog} records the vendor's commitment to provide regular vulnerability fixes and the date it will stop (and its licence entitlement as kept under CTL-CM-006), software without such a commitment is not approved, and software that reaches its end-of-support date is removed from in-scope devices by that date or its device is moved to a segment with no traffic to or from the internet, verified under CTL-SC-002."
- **Proposed parameters:** unsupported_software_deadline = the vendor's end-of-support date; an isolated segment blocks all inbound and outbound internet traffic, update channels and remote support included.
- **Test and evidence:** PASS when the software inventory shows no item past its end-of-support date on a device with an internet path; evidence is the catalog with support dates, the software inventory and the segment's firewall export.
- **Expected coverage:** CE-SUM-01 and CE-SUM-02 Full.
- **Effect on other mappings:** A.8.19 and A.8.18 unchanged. NIST SA-22 and CM-8 (to verify). Document F's legacy cells must record whether the isolated segment has any internet path.
- **Rationale and alternative:** the catalog is already the register of what may run. Alternatives: a new Control for end-of-support management (the CMMC flaw-correction proposal may add one), or extend CTL-CM-006 with a support-date field.

### CE-P3 Extend CTL-CM-001: minimum content of the configuration baseline

- **Gap and Requirements:** CE-CFG-01 (Partial), CE-CFG-02 (Gap), CE-CFG-03 (Partial), CE-CFG-04 (Gap), CE-SUM-03 (Gap).
- **Control and owner:** CTL-CM-001 Secure configuration baseline, Head of platform engineering.
- **Proposed statement:** "In-scope resources conform to the approved configuration baseline {baseline_version}, which sets at least {baseline_minimum_settings}, and deviations are detected within {drift_detection_period}."
- **Proposed parameter:** baseline_minimum_settings = (a) no vendor-default or guessable password in use on any account, changed before the device or service is put into use; (b) guest accounts, default accounts and administrative accounts that will not be used are disabled or removed; (c) applications, system utilities and network services not needed for the device's role are removed or disabled; (d) any auto-run feature that executes files without user authorisation, including on download, is disabled; (e) automatic updates are enabled wherever the vendor offers them. drift_detection_period stays 24 hours.
- **Test and evidence:** PASS when the compliance scan shows every in-scope host and tenant with settings (a) to (e); evidence is the configuration-management compliance report, Group Policy results and the tenant baseline export. Guessable passwords are caught by the deny list of CE-P5.
- **Expected coverage:** the five Requirements Full.
- **Effect on other mappings:** A.8.9 unchanged. NIST CM-6 and CM-7 (to verify). No other Annex A item moves.
- **Rationale and alternative:** all five are baseline settings checked by the same drift test. Alternative: a separate hardening Control; rejected as it shares owner, trigger and evidence with CTL-CM-001.

### CE-P4 New Control CTL-SC-008 (provisional): firewall protection of devices

- **Gap and Requirements:** CE-FW-01 (Partial), CE-FW-02 (Gap), CE-FW-03 (Gap), CE-FW-04 (Partial), CE-FW-05 to CE-FW-07 (Partial).
- **Why a new Control:** CTL-SC-002 and CTL-SC-003 test zone rules and the exposure register. A host firewall on every device has different evidence (endpoint compliance, not the network rule base), so the extension rule does not hold and CE-FW-01 could never be Full by extension.
- **ID, name, behaviour, owner, group:** CTL-SC-008 Firewall protection of devices, PREVENTIVE, Head of network engineering, domain group Protection. Mappings: ISO A.8.20 (see open decision 6), NIST SC-7 and CM-7 (to verify), NIS2 to verify.
- **Statement:** "Every in-scope device is protected by a boundary firewall, a cloud data flow policy or a software firewall that blocks unauthenticated inbound connections by default, and a software firewall is enabled on every device used on a network the organization does not control; every inbound rule is recorded with its business need and approved by {rule_approver} before it takes effect, and the rule base is reviewed at least every {rule_review_period} and rules no longer needed are removed or disabled within {rule_removal_sla}; the administrative interface of every firewall is not reachable from the internet unless the exposure register of CTL-SC-003 records a business need for it and it is protected by multi-factor authentication or by an IP allow list of a small range of trusted addresses with passwords managed under CTL-IA-001; and the default administrative password of every firewall is changed to a strong unique one, or remote administration is disabled."
- **Parameters (illustrative):** rule_approver = the System owner for System rules and the head of network engineering for boundary rules; rule_review_period = 12 months; rule_removal_sla = 30 days (the source sets no interval, p. 15). Applies to desktops, laptops, servers, routers and cloud services; tablets and mobile phones are not listed for this theme (p. 14), so a System may record them as not applicable.
- **Test and evidence:** PASS when sampled firewalls and hosts show default-deny inbound, every inbound rule has a business need and approver, no rule is past its removal date, firewall administration is not internet-reachable outside the register, and no firewall uses a default password. Evidence: firewall and host-firewall exports, rule register, external scan, compliance report.
- **Expected coverage:** CE-FW-01 to CE-FW-07 Full. On a SaaS System the Requirement is evidenced by the provider commitment (CE-P11).
- **Effect on other mappings:** CTL-SC-002 and CTL-SC-003 unchanged. A.8.20 would have two Controls if mapped (README convention is one per item; open decision 6). The Controls total becomes 69.
- **Alternative:** extend CTL-SC-002 (boundary rules) and CTL-SC-003 (interface) and CTL-CM-001 (host firewall). Result: CE-FW-02 to CE-FW-07 Full, CE-FW-01 stays Partial.

### CE-P5 Extend CTL-IA-001: passwords and the password element of MFA

- **Gap and Requirements:** CE-UAC-03, CE-UAC-05, CE-UAC-08, CE-UAC-09, CE-UAC-10, CE-UAC-11 and CE-UAC-12 (Partial), CE-CFG-09 in part, CE-CFG-02 in part (deny list).
- **Control and owner:** CTL-IA-001 Multi-factor authentication, Head of identity and access management. Name would become "Multi-factor and password authentication".
- **Current:** two factors on every interactive sign-in, phishing-resistant for administrators. Document F's on-premises and legacy cells accept password-only internal or jump-server logon with compensating controls.
- **Proposed addition to the statement:** "...; every user signs in with credentials of their own; the password element of a multi-factor sign-in has at least {mfa_password_min_length} characters and a password accepted without a second factor has at least {password_only_min_length} characters, or at least {password_deny_min_length} characters with automatic blocking of common passwords, with no maximum length; password guessing is limited to at most {max_guesses} attempts in {guess_window}, with the wait growing after each failure, or by lockout after at most {lockout_threshold} failures; passwords do not expire on a schedule and no composition rules are enforced; users are given guidance on choosing unique passwords and a usable secure store; and a password is changed within {compromise_reset_sla} of a known or suspected compromise of it or of its account."
- **Parameters:** mfa_password_min_length = 8; password_only_min_length = 12; password_deny_min_length = 8; max_guesses = 10; guess_window = 5 minutes; lockout_threshold = 10 (these are the values the source requires, pp. 22 to 23); compromise_reset_sla = 24 hours (the source says "promptly" and sets no value).
- **Test and evidence:** PASS when the identity provider and directory policy exports show the length, deny-list and throttling or lockout settings for every password-accepting sign-in, no shared interactive accounts, no expiry policy, and each recorded compromise reset within the period. Evidence: policy export, sign-in logs, incident records from CTL-IR-001.
- **Cell tests changed (for CE-UAC-05):** the ONP cell test (TST-IA-005) checks MFA on internal user logon to every server and workstation whose operating system or application supports it, not only remote and administrator logon; where MFA is not available the cell records that fact and the password rules above apply. The LEG cell passes only for an application that cannot support MFA. The AZP cell test drops the break-glass exclusion: break-glass accounts are covered by a phishing-resistant method (FIDO2 key) instead of being excluded. The ONP and LEG password-only paths must meet the password rules of this proposal, which they do not today.
- **Expected coverage:** the seven Requirements Full; CE-CFG-09 Full together with CE-P6.
- **Effect on other mappings:** A.8.5 unchanged. A.5.17 (authentication information) is mapped only to CTL-IA-002, which covers workload secrets; user authentication information has no Control. Mapping A.5.17 to CTL-IA-001 as well breaks the one-Control-per-item convention (open decision 7). NIST IA-5 (to verify). CTL-AT-001 supplies the education and stays as a supporting Control.
- **Rationale and alternative:** same owner, trigger (sign-in) and evidence (identity provider policy). Alternative: a new Control for user authentication information, which also closes the A.5.17 gap; the CMMC identification and authentication proposal may overlap and #525 can merge them.

### CE-P6 Extend CTL-AC-007: unlocking a device

- **Gap and Requirements:** CE-CFG-06 and CE-CFG-07 (Partial), CE-CFG-08 and CE-CFG-09 (Gap).
- **Control and owner:** CTL-AC-007 Clear desk and clear screen, Head of facilities (see the owner note below).
- **Proposed addition to the statement:** "...; every device that a person unlocks in person requires a credential (biometric, password or PIN) to unlock; a password or PIN used only to unlock has at least {unlock_min_length} characters; the unlock method is protected against brute force by waiting times that grow with each failure and allow at most {unlock_max_guesses} guesses in {unlock_window}, or by locking the device after at most {unlock_lockout_threshold} failed attempts, or by the vendor's default where neither can be configured; and a credential that also authenticates to an organizational service meets the password rules of CTL-IA-001."
- **Parameters:** unlock_min_length = 6; unlock_max_guesses = 10; unlock_window = 5 minutes; unlock_lockout_threshold = 10 (the values the source requires, p. 17). screen_lock_timeout stays 10 minutes; the source sets none.
- **Test and evidence:** PASS when the baseline and Intune compliance policy require a passcode of the minimum length and the throttling or lockout setting on every laptop, tablet and phone in scope. Evidence: device compliance report, baseline export.
- **Expected coverage:** the four Requirements Full. CE-SUP-02 becomes redundant.
- **Effect on other mappings:** A.7.7 unchanged; supports A.8.1. NIST AC-11 and IA-5 (to verify). **Owner:** facilities do not run device configuration; the test is the same as the Control's existing "through the configuration baseline" clause. Alternative: put the settings in CTL-CM-001's baseline (CE-P3) and leave CTL-AC-007 untouched (open decision 8).

### CE-P7 Extend CTL-AC-001: dedicated administrative accounts

- **Gap and Requirements:** CE-UAC-06 (Partial).
- **Control and owner:** CTL-AC-001 Privileged access protection, Head of identity and access management.
- **Proposed addition to the statement:** "...; privileged roles are held only by dedicated administrative accounts that are used for administration only, have no mailbox and are not used for email, web browsing or other standard user activity, as {admin_account_rules} sets."
- **Proposed parameter:** admin_account_rules = a separate account per administrator with no mail licence, sign-in only from privileged workstations or the jump server, and web access blocked under CTL-SC-007.
- **Test and evidence:** PASS when every holder of a privileged role does so through an account with no mailbox, no mail or web sign-in from a standard workstation, and a separate identity from the person's ordinary account. Evidence: Graph role assignments and mailbox licences, sign-in logs, group membership.
- **Expected coverage:** CE-UAC-06 Full.
- **Effect on other mappings:** A.8.2 unchanged. Document F's Microsoft 365 and platform cells assign eligible PIM roles to ordinary accounts; they would need to move to dedicated cloud-only administrator accounts. This is another change to a Document F Control, beside agreed feedback item 5 (open decision 9).

### CE-P8 Extend CTL-AC-004: joiner step and removal of privileges at role change

- **Gap and Requirements:** CE-UAC-02, CE-UAC-04 and CE-UAC-07 (Partial).
- **Control and owner:** CTL-AC-004 Joiner, mover and leaver deprovisioning, Head of identity and access management. Builds on agreed feedback item 4 (no joiner step).
- **Proposed statement:** "A joiner's accounts are created only after an access request approved by {account_approver} and not before the start date; an account is disabled within {leaver_sla} of the HR termination date or of any other event that ends the need for it (contract end, project end), and by CTL-AC-002 after {inactivity_period} without sign-in; and on a role change the mover's special access privileges the new role does not need are removed on the date of the change and other access that is not re-approved is removed within {mover_sla}."
- **Parameters:** account_approver = the line manager for standard access and the System owner for privileged access (an authorised person); leaver_sla = 24 hours; mover_sla = 30 days (unchanged); special privileges removed on the role change date (the source says "when no longer required", p. 21).
- **Test and evidence:** PASS when each sampled new account has an approval dated before it was enabled, and each sampled mover holds no privilege the new role does not need. Evidence: ITSM request and approval, identity provider audit logs, HR feed.
- **Cell tests changed:** the CTL-AC-004 cells test leavers only today; each gets a joiner check (approval before enabling) and a mover check (no privilege the new role does not need), and the leaver check includes accounts ended by contract or project end.
- **Expected coverage:** CE-UAC-02, CE-UAC-04 and CE-UAC-07 Full.
- **Effect on other mappings:** A.5.16, A.5.18, A.6.5 unchanged. CTL-PS-001's joiner gate and CTL-AC-005 stay. The wording is a suggestion in document-f-feedback.md item 5 as well.

### CE-P9 Extend CTL-AC-003: third-party accounts and authentication method

- **Gap and Requirements:** CE-UAC-01 (Partial).
- **Control and owner:** CTL-AC-003 User access review, Head of identity and access management.
- **Proposed addition:** "...; the reviewed accounts include those that suppliers, contractors and managed service providers use to support in-scope systems, and the review records for each account how it authenticates (password, multi-factor or passwordless)."
- **Test and evidence:** PASS when the review record lists third-party accounts and each account's authentication method. Evidence: access review record, identity provider export. Parameters unchanged.
- **Expected coverage:** CE-UAC-01 Full.
- **Effect on other mappings:** A.5.18 unchanged.

### CE-P10 Extend CTL-SI-001 (and CTL-CM-004): malware protection as the source configures it

- **Gap and Requirements:** CE-MP-01 (Partial).
- **Controls and owner:** CTL-SI-001 Endpoint protection, Head of security operations, with the allow-listing wording added to CTL-CM-004.
- **Proposed statement (CTL-SI-001):** "Every in-scope Windows or macOS device runs the approved endpoint protection agent with signatures or detections updated within {agent_update_age}, configured to {agent_configuration}, or is restricted to approved, code-signed applications under CTL-CM-004; every other device, including Linux servers, mobile phones and tablets, is restricted to approved, code-signed applications under CTL-CM-004, whether or not an agent could run on it."
- **Proposed parameters:** agent_update_age = the shorter of the vendor's own update recommendation and 3 days (the source requires updates in line with the vendor, p. 24); agent_configuration = real-time protection on, malware prevented from running, malicious code prevented from executing and connections to malicious websites blocked, by the agent or by CTL-SC-007 on the device wherever it is.
- **CTL-CM-004 addition:** "...; where this is the device's malware protection, only applications with a valid signature run, approvals are given before deployment, the approved list is kept current and users cannot install unsigned applications or applications with an invalid signature."
- **Test and evidence:** the branch is chosen by operating system. PASS when each Windows or macOS device shows the active agent with the three settings or the allow-listing policy, and each device of any other operating system shows the allow-listing policy with code signing enforced; an agent alone on another platform is a FAIL. Evidence: EDR console, device policy export, software inventory by operating system. The source has no sandboxing option in this edition.
- **Cell tests changed:** the CTL-CM-004 ONP cell ("no unapproved executable") and AWS, AZP and LEG cells do not test code signing; each adds a signature check. The CTL-SI-001 ONP cell (healthy updated agent on every CMDB host) is split by operating system, and the LEG cell (allow-listing and isolation) must show signature enforcement; isolation alone does not pass.
- **Expected coverage:** CE-MP-01 Full once the cell tests above are changed. CE-SUP-05 becomes redundant only then; until the cells carry the signing and platform checks it stays.
- **Effect on other mappings:** A.8.7, A.8.1 (CTL-SI-001) and A.8.19, A.8.18 (CTL-CM-004) unchanged. The anti-malware option is only for Windows and macOS (p. 25), which the statement now follows.

### CE-P11 Extend CTL-SR-002 and CTL-SR-001: cloud commitments and externally managed services

- **Gap and Requirements:** CE-SC-10 and CE-SC-11 (Partial).
- **CTL-SR-002 addition:** "...for each responsibility the recorded split gives the provider, the agreement, or a document the agreement references (such as a security or privacy statement), commits the provider to implementing it, and the customer remains responsible for the rest, as the provider type determines."
- **CTL-SR-001 addition:** "...; for a provider that administers in-scope systems on the organization's behalf, or uses accounts the organization owns, the assurance record shows that the controls the provider operates meet the tests of the Enterprise Controls it supports, and those accounts are listed for CTL-AC-002 and CTL-AC-003."
- **Test and evidence:** PASS when every provider-implemented control in the split has a clause or referenced statement and every provider-used account is in the review lists. Evidence: agreement, referenced documents, assurance record, account list. Parameters unchanged.
- **Expected coverage:** CE-SC-10 Full (CTL-SR-002) and CE-SC-11 Full (CTL-SR-001). Both are paired with CE-P13 for the scope statement.
- **Effect on other mappings:** A.5.23 and A.5.19 to A.5.22 unchanged.

### CE-P12 Extend CTL-AC-006: compliance policy that proves the Cyber Essentials settings

- **Gap and Requirements:** CE-SC-07, CE-SC-08, CE-SC-12 and CE-SC-13 (Partial).
- **Control and owner:** CTL-AC-006 Remote working and remote access, Head of end-user computing (role to define).
- **Proposed statement addition:** "...; a router the organization supplies to a remote worker is an in-scope device under CTL-CM-001 and CTL-SC-008; and any device that reaches in-scope systems meets {device_compliance_policy}, whoever owns it."
- **Proposed parameter addition to device_compliance_policy:** host firewall enabled; unlock credential set per CTL-AC-007; no unsupported operating system and critical and high updates installed within the CTL-VR-001 period; malware protection active per CTL-SI-001.
- **Test and evidence:** PASS when the compliance report shows every managed device (organisation-owned, loaned to third parties, or enrolled personal) compliant with the extended policy and each supplied router recorded in the inventory. Evidence: Intune compliance report, Conditional Access, VPN posture check.
- **Expected coverage:** CE-SC-07, CE-SC-08, CE-SC-12 and CE-SC-13 Full. The role-by-ownership scope decisions of Table 2 stay in the scope statement (CE-P13).
- **Effect on other mappings:** A.6.7 unchanged. CTL-AC-007 and CTL-PE-004 refer to the same policy.

### CE-P13 New Cyber Essentials Supplementary Controls for scope and certification

- **Gap and Requirements:** CE-SC-01 to CE-SC-06, CE-SC-09 and CE-SC-14 (Gap or Partial scope rules), plus obligations O1 to O3, O6 to O9.
- **Why not an Enterprise Control:** scope and certification belong to one scheme and are not safeguards. The Control Library keeps Enterprise Controls scheme-neutral; a Supplementary Control with origin Framework Cyber Essentials is the model the glossary describes.
- **CE-SUP-06 Scope boundary defined and agreed (Per-System question):** "Is the scope of this Cyber Essentials assessment recorded with the business unit that manages it, the network boundary and the physical location; does it include end-user devices and every cloud service holding organisational data; are internet-facing criteria, wireless devices, devices of third parties (Table 2) and web applications decided as the source says; is a partial scope justified; and was the scope agreed with the Certification Body before assessment?"
- **CE-SUP-07 Certification obtained and kept (Organizational question):** "Is there a current Cyber Essentials certificate for the agreed scope, with the dated questionnaire approval, the Cyber Essentials Plus report where held, and renewal before expiry?" The content is pending until O6 to O8 are verified.
- **Evidence:** scope statement, the Certification Body's acceptance, the certificate.
- **Expected coverage:** CE-SC-01 to CE-SC-06, CE-SC-09 and CE-SC-14 Full by CE-SUP-06.
- **Effect on other mappings:** none on Annex A. The import file adds two Supplementary Controls and their mappings after review. D2 and D3 of section 2.2 are applied to the Requirement texts in the same change.

## 7. Counts

Cyber Essentials 3.3 has one profile, so there is one set of counts. They reconcile to the source inventory (section 2.1: 14 + 7 + 9 + 4 + 12 + 1 = 47 Requirement rows in section 3) and to the 68 Controls (section 4: 68 rows).

| Measure | Full | Partial-only | Unmapped (Gap) | Pending | Total |
| --- | --- | --- | --- | --- | --- |
| Current baseline, Enterprise Controls only | 1 | 32 | 14 | 0 | 47 |
| Of the Gaps: scope rules (CE-SC-01 to 05, 09, 14) | | | 7 | | 7 |
| Of the Gaps: safeguards with no Control (CE-FW-02, FW-03, CFG-02, CFG-04, CFG-08, CFG-09, SUM-03) | | | 7 | | 7 |
| Current baseline plus the five existing Supplementary Controls kept | 8 | 27 | 12 | 0 | 47 |
| After CE-P1 to CE-P12 (Enterprise Controls) | 39 | 1 (CE-SC-06) | 7 (scope rules) | 0 | 47 |
| After CE-P1 to CE-P13 | 47 | 0 | 0 | 0 | 47 |

- Full today: CE-CFG-05 only.
- Partial-only today (32): CE-SC-06, 07, 08, 10, 11, 12, 13; CE-FW-01, 04, 05, 06, 07; CE-CFG-01, 03, 06, 07; CE-SUM-01, 02, 04; CE-UAC-01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12; CE-MP-01.
- Unmapped: no Requirement has a Partial mapping and no Full mapping together with a Gap; a Gap here means no Control matches at all.
- Pending: none of the 47 verdicts is pending. The pending items are the certification obligations O6 to O8 in section 5, which are not Requirements of this source.
- "After" counts are expected coverage if every proposal is approved and its Controls pass their tests; they are not an assessment of any System. The expected total after CE-P1 to CE-P12 counts CE-SC-06 as Partial because only a scope statement, not a Control, can say that no cloud service is excluded.
- Controls: 68 reviewed, 25 matched at least once (as a verdict or as support), 43 with no match. CE-P4 would make 69 Controls; CE-P13 adds two Supplementary Controls to the Cyber Essentials Framework only.

## 8. Open product-owner decisions

1. **Licensing of the import.** The import sets `QUOTABLE` and quotes the source; the PDF grants no licence (all material is Crown copyright, p. 1). Options: (a) confirm a licence in writing or from the NCSC site and keep `QUOTABLE`; (b) switch the Framework to `PARAPHRASE_ONLY` and reword. **Recommendation:** (b) until a licence is confirmed, as the safer choice.
2. **The corporate VPN sentence (p. 5).** The definition says the VPN must be administered so the firewall controls can apply. Options: (a) a new Requirement CE-FW-08; (b) fold it into CE-SC-08; (c) leave it in the definitions. **Recommendation:** (b), as CTL-AC-006 and CE-P12 already cover it.
3. **Treatment of "should".** The import includes five "should" statements but not the "should always use MFA for administrative accounts and internet-accessible accounts" sentence (pp. 21 to 22). Options: (a) include it in CE-UAC-05; (b) drop the other "should" Requirements; (c) keep as is. **Recommendation:** (a). It changes no verdict beyond CE-UAC-05, which CE-P5 already brings to Full by tightening the ONP, LEG and AZP cell tests.
4. **Supplementary Controls after the proposals.** Options: (a) keep all five; (b) retire CE-SUP-01 to CE-SUP-04 when CE-P1, CE-P5 and CE-P6 are imported and keep CE-SUP-05; (c) retire all five. **Recommendation:** (c), with CE-SUP-05 last, so the thresholds live in one place and a Requirement has one Full Control.
5. **Tighten the shared patch parameter.** CE-P1 changes CTL-VR-001's value for high from 30 to 14 days for every Framework. Options: (a) tighten the shared Control; (b) keep 30 days and keep CE-SUP-01. **Recommendation:** (a), because the source calls any longer period a serious risk and a single stricter value is simpler to operate.
6. **Annex A mapping of the new firewall Control.** Options: (a) map CTL-SC-008 to A.8.20 beside CTL-SC-003, since Control Mappings are many-to-many; (b) leave it without an Annex A mapping like CTL-PM-001; (c) take the extension alternative in CE-P4 and add no Control. **Recommendation:** (a), and take the new Control: it is the only route that makes CE-FW-01 Full.
7. **A.5.17 authentication information.** It maps only to CTL-IA-002 (workload secrets). Options: (a) extend CTL-IA-001 (CE-P5) and map A.5.17 to it as well; (b) add a separate user authentication information Control; (c) leave as is. **Recommendation:** (a), unless the CMMC identification and authentication proposal is taken, in which case merge under #525.
8. **Owner of device unlocking.** CTL-AC-007 is owned by the head of facilities. Options: (a) extend CTL-AC-007 and keep the owner; (b) extend CTL-AC-007 and name end-user computing as test owner; (c) put the settings in CTL-CM-001's baseline. **Recommendation:** (a) for now with the owner question raised in the next review round; (c) would leave CE-CFG-06 Partial.
9. **Changes to Document F Controls.** CE-P1, CE-P3, CE-P5 and CE-P7 change Document F Controls (CTL-VR-001, CTL-CM-001, CTL-IA-001, CTL-AC-001), and CE-P7 changes how its Microsoft 365 and platform cells use PIM. Options: (a) local only; (b) local and added to document-f-feedback.md as suggestions. **Recommendation:** (b), marked as suggested, not agreed.
10. **Scope rules as Requirements.** Seven of the 47 Requirements are scope rules no Enterprise Control can meet. Options: (a) keep them mapped to the Supplementary Control CE-SUP-06; (b) move the scope rules into a Framework scope statement and keep only safeguards as Requirements. **Recommendation:** (a), because Requirements are the unit of the Statement of Applicability.
11. **Source for the certification obligations.** O6 to O8 cannot be verified from this document. Options: (a) authorise sourcing and pinning the NCSC question set and the Cyber Essentials Plus test specification; (b) leave CE-SUP-07 out. **Recommendation:** (a), before CE-SUP-07 is imported.
12. **Values the source does not give.** CE-P4 (rule_review_period 12 months, rule_removal_sla 30 days) and CE-P5 (compromise_reset_sla 24 hours) are illustrative because the source says only "when no longer needed" and "promptly". Options: (a) accept the illustrative values; (b) leave the parameters unset. **Recommendation:** (a), marked illustrative as in Document F.

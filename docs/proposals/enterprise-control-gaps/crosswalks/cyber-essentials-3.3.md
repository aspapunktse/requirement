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


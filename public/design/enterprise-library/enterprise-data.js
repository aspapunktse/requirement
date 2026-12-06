/* Enterprise Control Library: example data for the design proposal.
   Source: "F. Hybrid Control Matrix" (GERA-006, draft of 2026-10-08), https://www.aspa.se/grc/f-hybrid-control-matrix.html
   - Control-level fields: section 4.2 (catalog) and section 4.3 (framework mappings, including the "to verify" marks).
   - Matrix cells: section 5 (compact codes, kept verbatim in `overview`) and section 6 (per-environment records).
   - Environments: section 2.1. Stage scale: section 2.4.
   Every Stage, status, mechanism, owner role and identifier is ILLUSTRATIVE, as the document itself states (its section 7.1:
   "Illustrative - replace with the organisation's assessment"). Nothing here is the state of a real organization.
   Fields the document gives only as stated defaults (target_type, observability, operation_automation,
   response_automation, overlay) are NOT stored here; the page derives them from the document's rule in section 6 and
   labels them illustrative. Extracted from the published page.
   Each control has a `source`: "Document F" (the 26 above) or "Local proposal (#<issue>)" for controls from
   docs/proposals/enterprise-control-gaps (A.5 #221, A.6 #222, A.7 #223 and A.8 #224: A.5 to A.8 are all in, so every Annex A item is covered). Local proposals have no per-environment cells: `cells` and
   `overview` are empty and the page says so. `scope` marks organization-wide controls ("ORGANIZATION", one Organization cell)
   or those with an organization-wide part ("ORGANIZATION_AND_ENVIRONMENT"); absent means per environment.
   `extension` marks a Document F control extended locally (#222, #224, #538): { source, text, statementToday,
   addedParameters, annexA (the added items), nist (added), nis2 }. Its `statement`, `parameters`, `iso`, `nist` and
   `annexA` already include the extension; the page tags the extension's parts as local.
   `environmentsNote` is the proposal's own Environments text. `firstM` is null where the proposal gives none. */
window.ENTERPRISE = {
 "environments": [
  {
   "key": "SAAS",
   "short": "SaaS",
   "label": "SaaS",
   "covers": "Tenants of software-as-a-service products, with Microsoft 365 as the reference tenant and a generic business SaaS as the variant",
   "targetTypes": "SYSTEM, PROVIDER",
   "mechanisms": "Entra single sign-on, Conditional Access, vendor RBAC, vendor audit API, provider SOC 2 and ISO/IEC 27001 evidence"
  },
  {
   "key": "AZP",
   "short": "AzPlat",
   "label": "Azure platform landing zone",
   "covers": "Management groups, hub network, identity, central logging and policy: a shared implementation platform whose controls are COMMON and inherited by workloads (A §13, B §44)",
   "targetTypes": "CLOUD_LANDING_ZONE, SERVICE",
   "mechanisms": "Entra PIM, Azure Policy, Defender for Cloud, Log Analytics and Sentinel, Key Vault, Azure Backup"
  },
  {
   "key": "AZW",
   "short": "AzWkld",
   "label": "Azure workload (application) landing zone",
   "covers": "A workload subscription that inherits the platform and adds application-specific controls",
   "targetTypes": "SYSTEM, COMPONENT",
   "mechanisms": "Inherited policy, managed identities, IaC modules, pipeline gates"
  },
  {
   "key": "AWS",
   "short": "AWS",
   "label": "AWS",
   "covers": "The organization landing zone and workload accounts, in one column in this version (open decision F2)",
   "targetTypes": "CLOUD_LANDING_ZONE, SYSTEM",
   "mechanisms": "IAM Identity Center, service control policies, AWS Config, Security Hub, CloudTrail, KMS"
  },
  {
   "key": "ONP",
   "short": "OnPrem",
   "label": "On-premises",
   "covers": "Data-center and campus infrastructure under Active Directory",
   "targetTypes": "SYSTEM, COMPONENT",
   "mechanisms": "Active Directory tiering, Group Policy, EDR, enterprise scanner, SIEM forwarding, backup platform"
  },
  {
   "key": "LEG",
   "short": "Legacy",
   "label": "Legacy",
   "covers": "Systems that cannot meet the control as specified (unsupported platforms, no MFA, no API); the cell often holds a compensating implementation",
   "targetTypes": "SYSTEM",
   "mechanisms": "Jump server, network isolation, manual review, virtual patching"
  }
 ],
 "stages": [
  {
   "n": 0,
   "name": "Documented",
   "when": "The implementation exists only in documents or spreadsheets",
   "evidence": "Document reference"
  },
  {
   "n": 1,
   "name": "Structured",
   "when": "The implementation is a record in the control catalog with owner, parameter values and mappings",
   "evidence": "IMP-… record, TST-… defined"
  },
  {
   "n": 2,
   "name": "Connected",
   "when": "Evidence is collected from the source through a connector (assurance automation at least AAL1)",
   "evidence": "Evidence source, maximum_age met"
  },
  {
   "n": 3,
   "name": "Tested",
   "when": "The test is evaluated automatically (AAL2 or higher) and produces a test result",
   "evidence": "Test executions with UNKNOWN handled"
  },
  {
   "n": 4,
   "name": "Automated",
   "when": "The definition is enforced from Git by policy-as-code and pipeline validation",
   "evidence": "Policy and pipeline in Git"
  },
  {
   "n": 5,
   "name": "Continuous",
   "when": "Evaluation is continuous or event-driven (AAL3) with reconciliation",
   "evidence": "Event-driven executions"
  },
  {
   "n": 6,
   "name": "Preventive",
   "when": "Preventive enforcement and approved automated remediation operate",
   "evidence": "Guardrail tests, retest loop"
  }
 ],
 "controls": [
  {
   "id": "CTL-AC-001",
   "name": "Privileged access protection",
   "statement": "Privileged access is granted only to authorized individuals, is time-bound, requires phishing-resistant authentication, and is reviewed at least every {review_period}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of identity and access management",
   "firstM": "M2",
   "domainGroup": "Identity and access",
   "parameters": null,
   "iso": "A.8.2",
   "nist": "AC-6; AC-2 (to verify: AC-2(7))",
   "nis2": "(i); (j)",
   "annexA": [
    {
     "code": "A.8.2",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/H 2>3",
    "AZP": "C/S 3>5",
    "AZW": "C/H 2>4",
    "AWS": "C/S 1>3",
    "ONP": "C/S 1>3",
    "LEG": "C/S* 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-003",
      "party": "SHARED_DEPENDENT",
      "origin": "HYBRID",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "targetType": "SYSTEM; SYS-M365-001 (illustrative)",
     "observability": "OBSERVABLE (customer side); NOT_OBSERVABLE (Microsoft operator access)",
     "mechanism": "Microsoft 365: Entra directory roles through PIM (eligible, time-bound, activation needs approval and MFA); Conditional Access requires authentication_strength; Microsoft-side administrator access to the service is provider-controlled",
     "test": {
      "id": "TST-AC-002",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "standing assignment or weaker strength",
      "unknown": "Graph read fails or the role list is incomplete",
      "pass": "every admin role assignment has an approved owner, is time-bound and is covered by Conditional Access at the required strength"
     },
     "opAuto": "SEMI_AUTOMATED",
     "respAuto": "FINDING_AUTO_CREATED",
     "evidence": "Customer side: Microsoft Graph role schedules and Conditional Access policies (SRC-GRAPH-001). Provider side: Microsoft SOC 2 Type 2 report and ISO/IEC 27001 certificate from the Service Trust Portal, linked to the provider-side responsibility (evidence_confidence LOW alone)",
     "maxAge": "P1D (customer config); P365D (provider reports)",
     "stageNow": 2,
     "stageTarget": 3,
     "linkage": "inherited_from_implementation_id = IMP-AC-001 (platform part)",
     "notes": "The PROVIDER share is not tested by the customer. The Entra platform service is the COMMON part, tenant policy the SYSTEM_SPECIFIC part (0.3 section 5.10 worked row); the COMMON part inherits from IMP-AC-001.",
     "full": true
    },
    "AZP": {
     "env": "AZP",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-001",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "targetType": "SERVICE; SVC-ENTRA-001",
     "observability": "OBSERVABLE",
     "mechanism": "Microsoft Entra PIM for Azure RBAC at management-group and subscription scope; Conditional Access with phishing-resistant authentication strength; break-glass accounts excluded, monitored and alerting; access reviews every review_period",
     "test": {
      "id": "TST-AC-001",
      "method": "TEST",
      "aalNow": "AAL2",
      "aalDesigned": "AAL3",
      "fail": "any assignment fails a clause (EXE-2026-009812: 3 of 250 accounts FAIL)",
      "unknown": "Graph or Resource Graph read incomplete",
      "pass": "every privileged role assignment is eligible and time-bound, has an approved owner, is covered by Conditional Access at the required strength and was reviewed within review_period"
     },
     "opAuto": "SEMI_AUTOMATED",
     "respAuto": "TICKET_AUTO_CREATED",
     "evidence": "Microsoft Graph (SRC-GRAPH-001 via CONN-ENTRA-001) and Azure Resource Graph role assignments; access review records",
     "maxAge": "P1D",
     "stageNow": 3,
     "stageTarget": 5,
     "linkage": "none",
     "notes": "Canonical implementation IMP-AC-001, test TST-AC-001 v3.0. A cloud administrator without MFA is a finding (FND-2026-000789) with an action (ACT-2026-000001), not an exception.",
     "full": true
    },
    "AZW": {
     "env": "AZW",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-004",
      "party": "CUSTOMER",
      "origin": "HYBRID",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "targetType": "SYSTEM; SYS-APP-001 (illustrative)",
     "observability": "OBSERVABLE",
     "mechanism": "Inherits PIM and Conditional Access from the landing-zone identity platform; workload adds subscription-scoped custom roles, managed identities instead of keys and an Azure Policy deny on standing Owner assignments",
     "test": {
      "id": "TST-AC-003",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "standing human assignment or inheritance not valid",
      "unknown": "subscription not in inventory or policy state unavailable",
      "pass": "inheritance verified (correct tenant, subscription, policy assignment) and no standing Owner or Contributor assignment to a human identity"
     },
     "opAuto": "SEMI_AUTOMATED",
     "respAuto": "TICKET_AUTO_CREATED",
     "evidence": "Azure Resource Graph role assignments; Azure Policy compliance state; inheritance verification record (C §48)",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4,
     "linkage": "inherited_from_implementation_id = IMP-AC-001",
     "notes": "PARTIAL until the workload RBAC test runs for every in-scope subscription. Inheritance does not by itself make the workload compliant.",
     "full": true
    },
    "AWS": {
     "env": "AWS",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IN_PROGRESS"
     },
     "targetType": "CLOUD_LANDING_ZONE; SYS-AWSLZ-001 (illustrative)",
     "observability": "OBSERVABLE",
     "mechanism": "AWS IAM Identity Center federated to Entra with phishing-resistant sign-in; permission sets with time-bound elevated sessions and approval; service control policies deny root-user use and IAM-user creation; root accounts hold hardware MFA",
     "test": {
      "id": "TST-AC-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any clause not met",
      "unknown": "an organization account cannot be read",
      "pass": "no standing administrator permission set assignment, no IAM users, root MFA enabled, all elevated sessions time-bound"
     },
     "opAuto": "SEMI_AUTOMATED",
     "respAuto": "NONE",
     "evidence": "AWS Organizations, IAM Identity Center and IAM Access Analyzer via API; AWS Config rule results",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3,
     "linkage": "none",
     "notes": "Evidence collected by script; the automated test is the M3 deliverable for AWS.",
     "full": true
    },
    "ONP": {
     "env": "ONP",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "targetType": "SYSTEM; SYS-AD-001 (illustrative)",
     "observability": "OBSERVABLE",
     "mechanism": "Active Directory tiering (Tier 0, 1, 2) with privileged access workstations; privileged groups restricted to named accounts, smartcard or FIDO2 sign-in; LAPS for local administrators; membership compared with the approved list",
     "test": {
      "id": "TST-AC-005",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unapproved member or password-only privileged account",
      "unknown": "domain controller unreachable or collection partial",
      "pass": "membership of every privileged group equals the approved list and each member is smartcard or FIDO2 enforced"
     },
     "opAuto": "SEMI_AUTOMATED",
     "respAuto": "NONE",
     "evidence": "AD group membership and account attributes through an outbound-only collector (LDAP or PowerShell); approved list in the control repository",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3,
     "linkage": "none",
     "notes": "Daily comparison per A §16; the manual run today is AAL0.",
     "full": true
    },
    "LEG": {
     "env": "LEG",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "targetType": "SYSTEM; SYS-ERP-001 (illustrative)",
     "observability": "NOT_OBSERVABLE (native ERP authentication)",
     "mechanism": "Legacy ERP cannot enforce MFA natively: privileged access only through a hardened jump server with phishing-resistant MFA, network isolation to the jump server, session logging and a quarterly manual review of privileged accounts",
     "test": {
      "id": "TST-AC-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "direct privileged login or a missing log or review",
      "unknown": "logs not obtainable",
      "pass": "all privileged sessions originate from the jump server, session logs exist for 100% of sessions in the sample and the quarterly review is signed within review_period"
     },
     "opAuto": "MANUAL",
     "respAuto": "NONE",
     "evidence": "Jump-server session logs; firewall rules; signed review record; jump-server MFA configuration",
     "maxAge": "P90D",
     "stageNow": 1,
     "stageTarget": 2,
     "linkage": "compensates_for_implementation_id = IMP-AC-007 (proposed)",
     "notes": "Exception EXC-2026-000007 on IMP-AC-002 (expires 2027-06-30) with DEC-2026-000015 (RISK_ACCEPTED); result stays FAIL with overlay = EXCEPTION_ACTIVE. compensates_for_implementation_id names the deficient native implementation (proposed IMP-AC-007, see section 11.1, G7).",
     "full": true
    }
   },
   "canonical": {
    "Control objective": "CO-AC-001: Prevent misuse of administrative privilege.",
    "Statement": "Privileged access is granted only to authorized individuals, is time-bound, requires phishing-resistant authentication, and is reviewed at least every {review_period}.",
    "Parameters": "review_period = 90 days; authentication_strength = phishing-resistant",
    "control_behavior": "PREVENTIVE",
    "Requirements and mapping": "REQ-NIST171R3-03.01.06 (privileged accounts, NIST SP 800-171 Rev. 3); REQ-CMMC-AC.L2-3.1.5 (Rev. 2 numbering, as CMMC Level 2 uses Rev. 2); MAP-0001 maps the requirement to CTL-AC-001. ISO/IEC 27001:2022 A.8.2; NIST SP 800-53 Rev. 5 AC-6 (and AC-2, to verify AC-2(7)); NIS2 Art. 21(2) (i) and (j)",
    "Risk": "RS-042; observed RSK-2026-000042",
    "Owner role; first milestone": "Head of identity and access management; M2",
    "Canonical trace": "TST-AC-001 v3.0; EXE-2026-009812 (247 PASS, 3 FAIL of 250 accounts; aggregate FAIL); FND-2026-000789; ACT-2026-000001 (enforce MFA on the failing accounts within 7 days, then retest); EXC-2026-000007 on IMP-AC-002, expires 2027-06-30, with DEC-2026-000015 (RISK_ACCEPTED)"
   },
   "canonicalNote": "How the six cells relate. IMP-AC-001 (Microsoft Entra ID, SYSTEM_SPECIFIC, IMPLEMENTED) is placed in the Azure platform column; 0.3 does not say which environment it belongs to (section 11.1). IMP-AC-003 (SaaS, SHARED_DEPENDENT) is the Microsoft 365 tenant and inherits the Entra platform service from IMP-AC-001. IMP-AC-004 (Azure workload) inherits from IMP-AC-001. IMP-AC-005 (AWS) and IMP-AC-006 (on-premises) are independent. IMP-AC-002 (legacy ERP, approach = COMPENSATING, PARTIAL) is the exception: the primary implementation (native ERP authentication) cannot meet the statement, so a compensating implementation with its own evidence and test replaces it, and the exception belongs to this branch only. A cloud administrator without MFA is a finding with an action, not an exception.",
   "source": "Document F"
  },
  {
   "id": "CTL-IA-001",
   "name": "Multi-factor authentication",
   "statement": "Every interactive user sign-in to an in-scope system requires at least {mfa_factors} authentication factors, and administrator sign-in uses phishing-resistant methods.",
   "behavior": "PREVENTIVE",
   "owner": "Head of identity and access management",
   "firstM": "M3",
   "domainGroup": "Identity and access",
   "parameters": "mfa_factors = 2.",
   "iso": "A.8.5",
   "nist": "IA-2 (to verify: IA-2(1), IA-2(2))",
   "nis2": "(j)",
   "annexA": [
    {
     "code": "A.8.5",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 1>3",
    "AZP": "C/S 2>5",
    "AZW": "C/C 1>3",
    "AWS": "C/S 1>3",
    "ONP": "C/S 0>2",
    "LEG": "C/S* 0>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Business SaaS tenants federated to Entra single sign-on; local logins disabled; MFA enforced by Conditional Access; where SSO is unsupported, vendor-native MFA enforced",
     "notes": "SHARED_DEPENDENT: the customer part depends on the vendor offering SSO or MFA. Vendors without an API give UNKNOWN (NO_COLLECTOR) until manual evidence is accepted.",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-IA-001",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any user can sign in without a second factor",
      "unknown": "the SaaS API does not expose the setting",
      "pass": "SSO enforced and local password login disabled, or vendor MFA enforced for all users"
     },
     "evidence": "Entra sign-in logs and enterprise-application configuration; vendor admin API where available; provider SOC 2 report for vendor-side authentication",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Entra Conditional Access: MFA for all users, phishing-resistant strength for administrators; legacy authentication blocked; security defaults off, policies deployed from Git",
     "notes": "Test must check enforcement (M2 gate), not mere policy registration.",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-IA-002",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL3",
      "fail": "user or application excluded without approval",
      "unknown": "policy list incomplete",
      "pass": "a Conditional Access policy requires MFA for all users and no excluded user other than monitored break-glass accounts"
     },
     "evidence": "Microsoft Graph Conditional Access policies and sign-in logs (SRC-GRAPH-001)",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 5
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Workload applications use Entra authentication only (no local accounts); inherits the Conditional Access policies",
     "notes": "inherited_from_implementation_id = IMP-IA-002.",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-IA-003",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "local or key-based user login exists",
      "unknown": "application inventory incomplete",
      "pass": "every in-scope application registration uses Entra sign-in and is covered by the MFA policy"
     },
     "evidence": "Entra enterprise applications; Conditional Access policy targeting; application registration list",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "IAM Identity Center with Entra as identity provider and MFA enforced; no IAM users with console passwords",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IN_PROGRESS"
     },
     "test": {
      "id": "TST-IA-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "IAM console user without MFA",
      "unknown": "account not readable",
      "pass": "Identity Center MFA enforced and zero IAM users with console access"
     },
     "evidence": "IAM credential report; Identity Center configuration via API",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "AD sign-in with MFA for VPN, remote desktop and administrator logon (smartcard or an on-premises MFA agent); internal user logon to servers by password with compensating network controls",
     "notes": "Largely documented only today.",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IA-005",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "remote or administrator logon without MFA",
      "unknown": "configuration export older than maximum_age",
      "pass": "MFA enforced on remote access and administrator logon per configuration export"
     },
     "evidence": "VPN and RADIUS configuration exports; AD authentication policy silos; EDR logon telemetry",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 2
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Compensating: access through the jump server of CTL-AC-001; direct application login restricted to the jump-server address",
     "notes": "Shares its compensating mechanism with CTL-AC-001; one exception covers the legacy branch only if a Decision names this implementation as well.",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IA-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "other source address permitted",
      "unknown": "firewall export older than maximum_age",
      "pass": "firewall rules allow application login only from the jump server"
     },
     "evidence": "Firewall rule export; jump-server MFA configuration",
     "maxAge": "P90D",
     "stageNow": 0,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-AC-002",
   "name": "Inactive account management",
   "statement": "Accounts without a sign-in for {inactivity_period} are disabled within {disable_sla} and removed after {removal_period}.",
   "behavior": "DETECTIVE",
   "owner": "Head of identity and access management",
   "firstM": "M3",
   "domainGroup": "Identity and access",
   "parameters": "inactivity_period = 90 days; disable_sla = 7 days; removal_period = 180 days.",
   "iso": "A.5.18",
   "nist": "AC-2 (to verify: AC-2(3))",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.5.18",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 1>3",
    "AZP": "C/S 1>4",
    "AZW": "C/C 0>3",
    "AWS": "C/S 0>3",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Federated accounts follow Entra lifecycle; local SaaS accounts listed through the vendor admin API and compared with sign-in age",
     "notes": "SHARED_DEPENDENT: needs vendor support for last-sign-in data.",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-008",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-007",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "enabled inactive account",
      "unknown": "last-sign-in not exposed by the vendor",
      "pass": "no enabled account older than inactivity_period plus disable_sla"
     },
     "evidence": "Vendor user-list API; Entra sign-in activity; provider SOC 2 for vendor-side retention",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Entra: Graph sign-in activity, Lifecycle Workflows disable inactive users and guests; access packages expire",
     "notes": "M3 automation wave; first candidate for AUTO_REMEDIATION_WITH_APPROVAL in Year 2.",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-009",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-008",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any such account",
      "unknown": "sign-in activity unavailable (licence or retention gap)",
      "pass": "zero enabled users or guests with last sign-in older than the threshold"
     },
     "evidence": "Microsoft Graph signInActivity (SRC-GRAPH-001)",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits Entra lifecycle; workload-local identities (service principals, database users) listed and tested separately",
     "notes": "Service principals are the gap most often missed.",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-010",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-009",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "stale one found",
      "unknown": "database user list not collected",
      "pass": "no stale service principal credentials or local database users beyond the threshold"
     },
     "evidence": "Entra application credentials; database catalog views",
     "maxAge": "P7D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "IAM credential report and Identity Center last-activity data; Config rule for unused credentials",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-010",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unused credential active",
      "unknown": "credential report not generated",
      "pass": "no IAM user or key unused beyond the threshold"
     },
     "evidence": "IAM credential report; AWS Config rule results",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "AD: lastLogonTimestamp query; scheduled disable script; HR leaver feed",
     "notes": "lastLogonTimestamp replicates with delay; set maximum_age accordingly.",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-011",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "enabled stale account",
      "unknown": "a domain controller not queried",
      "pass": "no enabled AD account with last logon older than the threshold (replication latency allowed)"
     },
     "evidence": "AD attribute export through the on-premises collector",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Legacy ERP user table exported monthly and compared with HR and AD",
     "notes": "No exception needed: native capability exists, only the automation is missing.",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-013",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-012",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "orphan or stale active user",
      "unknown": "export not delivered",
      "pass": "no active ERP user absent from HR or inactive beyond the threshold"
     },
     "evidence": "ERP user table export; HR roster",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-AC-003",
   "name": "User access review",
   "statement": "Access rights to in-scope systems are reviewed by their owners at least every {access_review_period} and unapproved rights are removed within {removal_sla}.",
   "behavior": "DETECTIVE",
   "owner": "Head of identity and access management",
   "firstM": "M4",
   "domainGroup": "Identity and access",
   "parameters": "access_review_period = 180 days (90 days for privileged rights, see CTL-AC-001); removal_sla = 14 days.",
   "iso": "A.5.18",
   "nist": "AC-2",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.5.18",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 1>3",
    "AZP": "C/S 2>4",
    "AZW": "C/C 0>3",
    "AWS": "C/S 0>3",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Entra access reviews for SSO-assigned applications; vendor-native role export reviewed by the application owner",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-014",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-013",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "review overdue or denied right still present",
      "unknown": "role export unavailable",
      "pass": "review completed and signed within the period and all denied rights removed within removal_sla"
     },
     "evidence": "Access review results (Graph); vendor role export; signed review record",
     "maxAge": "P180D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Entra access reviews for groups, Azure RBAC and applications; results exported through Graph",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-015",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-AC-014",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "overdue instance or undecided right",
      "unknown": "review definitions incomplete",
      "pass": "every in-scope review instance completed within the period with applied decisions"
     },
     "evidence": "Microsoft Graph access review instances and decisions",
     "maxAge": "P7D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits Entra access reviews; application-owner reviews for application roles",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-016",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-015",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "no signed review",
      "unknown": "roles not exported",
      "pass": "owner review signed in the period"
     },
     "evidence": "Access review records; application role export",
     "maxAge": "P180D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Identity Center assignment export reviewed by account owners (Entra access reviews on the federated groups)",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-017",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-016",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "overdue",
      "unknown": "assignments not exported",
      "pass": "reviewed in the period, removals applied"
     },
     "evidence": "Identity Center assignments API; review record",
     "maxAge": "P180D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "AD group membership attestation by group owners through the ITSM tool",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-018",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-017",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missing attestation",
      "unknown": "group owner not defined",
      "pass": "attestation recorded for every in-scope group in the period"
     },
     "evidence": "ITSM attestation tickets; AD group export",
     "maxAge": "P180D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Quarterly manual ERP role review by the application owner",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-019",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-018",
      "method": "INTERVIEW",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "none",
      "unknown": "ERP role list unavailable",
      "pass": "signed review on file within period"
     },
     "evidence": "Signed review; ERP role export",
     "maxAge": "P180D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-AC-004",
   "name": "Joiner, mover and leaver deprovisioning",
   "statement": "Access of a leaver is disabled within {leaver_sla} of the HR termination date and access of a mover is re-approved within {mover_sla}.",
   "behavior": "CORRECTIVE",
   "owner": "Head of identity and access management",
   "firstM": "M4",
   "domainGroup": "Identity and access",
   "parameters": "leaver_sla = 24 hours; mover_sla = 30 days.",
   "iso": "A.5.16; A.5.18; A.6.5",
   "nist": "AC-2; PS-4 (to verify: PS-5)",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.5.16",
     "verify": false
    },
    {
     "code": "A.5.18",
     "verify": false
    },
    {
     "code": "A.6.5",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 1>3",
    "AZP": "C/S 1>4",
    "AZW": "C/C 0>3",
    "AWS": "C/S 0>3",
    "ONP": "C/S 0>3",
    "LEG": "C/S 0>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "SCIM provisioning from Entra where supported; vendor-native deactivation otherwise",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-020",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-019",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "leaver account enabled",
      "unknown": "HR or vendor user list unavailable",
      "pass": "every HR leaver has no enabled account in the SaaS within leaver_sla"
     },
     "evidence": "HR leaver feed; SCIM logs; vendor user list",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "HR-driven Entra Lifecycle Workflows for joiner, mover, leaver",
     "notes": "HR feed is a new system-of-record dependency.",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-021",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-020",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any later",
      "unknown": "HR feed stale",
      "pass": "all HR leavers disabled in Entra within leaver_sla"
     },
     "evidence": "HR system of record export; Graph audit logs",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits Entra lifecycle; workload-local accounts covered by CTL-AC-002",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-022",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-021",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "leaver holds role",
      "unknown": "role export missing",
      "pass": "no leaver holds a workload role"
     },
     "evidence": "Azure Resource Graph role assignments; HR feed",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Federation through Entra removes access with the identity; local IAM users prohibited",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-023",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AC-022",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "leaver present",
      "unknown": "assignments unavailable",
      "pass": "no leaver in Identity Center assignments"
     },
     "evidence": "Identity Center API; HR feed",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "HR-triggered ITSM task to disable AD account; manual completion",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-024",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-023",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "task late or AD account enabled",
      "unknown": "sample not obtainable",
      "pass": "ITSM task closed within leaver_sla for the sample"
     },
     "evidence": "ITSM tickets; AD export",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Manual ERP deactivation through the ITSM task",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AC-025",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AC-024",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "late",
      "unknown": "ERP audit trail unavailable",
      "pass": "ERP account disabled within leaver_sla in the sample"
     },
     "evidence": "ITSM tickets; ERP user table",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-IA-002",
   "name": "Secrets management",
   "statement": "Credentials, keys and tokens used by workloads are stored in an approved secret store, rotated at least every {rotation_period} and never present in source code.",
   "behavior": "PROACTIVE",
   "owner": "Head of platform engineering",
   "firstM": "M5",
   "domainGroup": "Identity and access",
   "parameters": "rotation_period = 90 days.",
   "iso": "A.5.17; A.8.24 (to verify)",
   "nist": "IA-5; SC-12 (to verify)",
   "nis2": "to verify",
   "annexA": [
    {
     "code": "A.5.17",
     "verify": false
    },
    {
     "code": "A.8.24",
     "verify": true
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>2",
    "AZP": "C/S 1>4",
    "AZW": "C/C 1>4",
    "AWS": "C/S 0>4",
    "ONP": "C/S 0>3",
    "LEG": "C/S* 0>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "API tokens and integration credentials of SaaS tenants held in the secret store; vendor token expiry enforced where offered",
     "notes": "NOT_OBSERVABLE for vendors without a token list.",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-007",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IA-007",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "unregistered or expired-not-rotated token",
      "unknown": "vendor does not list tokens",
      "pass": "all integration tokens registered, in the store and within rotation_period"
     },
     "evidence": "Token register; secret-store metadata; vendor token list where available",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 2
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure Key Vault with RBAC and purge protection; managed identities preferred; Azure Policy audits secret expiry",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-008",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IA-008",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "no expiry or overdue",
      "unknown": "vault not readable",
      "pass": "every secret has an expiry date and age within rotation_period"
     },
     "evidence": "Key Vault metadata via Azure Resource Graph and Policy state",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Workloads use landing-zone Key Vault pattern and managed identities; pipeline secret scanning (proactive)",
     "notes": "Proactive check lives in the pipeline (M5).",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-009",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IA-009",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "secret found",
      "unknown": "repository not scanned",
      "pass": "repository scan finds no secret and no workload credential outside the vault"
     },
     "evidence": "Pipeline scanner results; Key Vault metadata",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "AWS Secrets Manager with rotation; SCP and Config rule deny long-lived access keys",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-010",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IA-010",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "account unreadable",
      "pass": "no active access key older than rotation_period and secrets rotate automatically"
     },
     "evidence": "Secrets Manager metadata; IAM credential report",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Enterprise password vault for service accounts; group-managed service accounts in AD",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IA-011",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "password older than period",
      "unknown": "vault export unavailable",
      "pass": "service accounts in the vault with rotation in period"
     },
     "evidence": "Vault audit export; AD service-account list",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Hard-coded credentials in legacy jobs: rotate manually, restrict to the jump host, monitor use",
     "notes": "Compensating; needs an exception if rotation is impossible.",
     "state": "impl",
     "impl": {
      "id": "IMP-IA-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IA-012",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "unrotated or other source",
      "unknown": "use log missing",
      "pass": "credentials rotated per signed log and only used from the allowed host"
     },
     "evidence": "Rotation log; host logs",
     "maxAge": "P90D",
     "stageNow": 0,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-CM-001",
   "name": "Secure configuration baseline",
   "statement": "In-scope resources conform to the approved configuration baseline {baseline_version} and deviations are detected within {drift_detection_period}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of platform engineering",
   "firstM": "M3",
   "domainGroup": "Asset and configuration",
   "parameters": "baseline_version = current approved version; drift_detection_period = 24 hours.",
   "iso": "A.8.9",
   "nist": "CM-2; CM-6",
   "nis2": "(e) (to verify)",
   "annexA": [
    {
     "code": "A.8.9",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 1>3",
    "AZP": "C/S 2>5",
    "AZW": "C/C 2>4",
    "AWS": "C/S 1>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S* 0>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Tenant security baseline (Microsoft 365 secure score controls, vendor security settings) checked against the baseline",
     "notes": "Settings with no API are NOT_OBSERVABLE.",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-001",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "a setting differs",
      "unknown": "setting not exposed by API",
      "pass": "all baseline settings equal the approved values"
     },
     "evidence": "Graph security and tenant configuration APIs; vendor settings export",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure landing-zone policy initiative (audit and deny effects), Defender for Cloud benchmark; policy assigned at management-group scope from Git",
     "notes": "Classify each policy by effect: deny is PREVENTIVE, audit is DETECTIVE. Common control inherited by workloads.",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-CM-002",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL3",
      "fail": "any non-compliant resource (an EXCEPTION_ACTIVE overlay does not change the result)",
      "unknown": "policy state older than maximum_age",
      "pass": "policy compliance is 100% for in-scope resources"
     },
     "evidence": "Azure Policy compliance state; Defender for Cloud (CONN-AZPOLICY-001, illustrative)",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 5
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits landing-zone policy; workload IaC modules pre-validated in the pipeline (proactive)",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-CM-003",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "non-compliance",
      "unknown": "subscription outside policy scope or state missing",
      "pass": "inheritance valid and workload policy compliance 100%"
     },
     "evidence": "Azure Policy state; IaC scan results",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Control Tower guardrails, AWS Config conformance packs, Security Hub standards; baselines in Terraform",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "non-compliant rule",
      "unknown": "account not enrolled",
      "pass": "conformance packs compliant in all accounts"
     },
     "evidence": "AWS Config and Security Hub via API",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "CIS-style baselines applied with Group Policy and configuration management; compliance scan weekly",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-005",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "deviating host",
      "unknown": "host not scanned in maximum_age",
      "pass": "scan shows baseline compliance for every in-scope host"
     },
     "evidence": "Configuration-management compliance report; Group Policy results",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Hardening by documented checklist; unsupported OS or application settings compensated by isolation and monitoring",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "deviation without compensation",
      "unknown": "no checklist",
      "pass": "checklist signed for each host in the period"
     },
     "evidence": "Signed checklist; vulnerability scan config audit",
     "maxAge": "P90D",
     "stageNow": 0,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-CM-002",
   "name": "System and asset inventory",
   "statement": "Every in-scope system and asset is recorded in the system of record with an owner, and inventory sources reconcile within {reconciliation_tolerance}.",
   "behavior": "DETECTIVE",
   "owner": "Head of IT operations",
   "firstM": "M1",
   "domainGroup": "Asset and configuration",
   "parameters": "reconciliation_tolerance = 2% unmatched assets.",
   "iso": "A.5.9",
   "nist": "CM-8",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.5.9",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "C/S 1>3",
    "AZP": "C/S 2>4",
    "AZW": "C/C 2>4",
    "AWS": "C/S 1>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "SaaS tenants registered as systems; discovery from Entra enterprise applications, expense and procurement data and the CASB",
     "notes": "Shadow SaaS is the main coverage-denominator risk.",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-007",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-007",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unregistered or ownerless application",
      "unknown": "discovery source stale",
      "pass": "every discovered SaaS application has a system record and an owner"
     },
     "evidence": "Entra enterprise applications; CASB export; system register",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure Resource Graph reconciled with the CMDB; subscriptions required by policy to carry owner and system tags",
     "notes": "R2: reconciliation report supplies coverage denominators (gate input for M3 and M4).",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-008",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-CM-008",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "over tolerance or ownerless resource",
      "unknown": "Resource Graph or CMDB read incomplete",
      "pass": "every resource has an owner tag and a CMDB record, unmatched under tolerance"
     },
     "evidence": "Azure Resource Graph; CMDB export (SRC-CMDB-001, illustrative)",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Tag policy and subscription vending register each workload with a system record",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-009",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-CM-009",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "unmapped subscription",
      "unknown": "vending register stale",
      "pass": "every workload subscription maps to a SYS- record and owner"
     },
     "evidence": "Azure Resource Graph; subscription register",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "AWS Config aggregator and Organizations account list reconciled with the CMDB",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-010",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-010",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unmatched over tolerance",
      "unknown": "aggregator missing an account",
      "pass": "every account and resource type in scope has a CMDB record"
     },
     "evidence": "AWS Config aggregator; Organizations API",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "CMDB plus network discovery and EDR agent list reconciled",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-011",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "over tolerance",
      "unknown": "discovery scan older than maximum_age",
      "pass": "hosts seen by discovery or EDR exist in the CMDB within tolerance"
     },
     "evidence": "CMDB; EDR device list; network scan",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Legacy systems listed in the CMDB by manual review including undocumented interfaces",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-012",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "unlisted device seen",
      "unknown": "scan unavailable",
      "pass": "legacy register signed in the period and matches network scan"
     },
     "evidence": "Signed register; network scan",
     "maxAge": "P90D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-CM-003",
   "name": "Change management",
   "statement": "Every production change is recorded, approved according to its risk class and linked to the deployed artifact before deployment.",
   "behavior": "PROACTIVE",
   "owner": "Head of IT service management",
   "firstM": "M4",
   "domainGroup": "Asset and configuration",
   "parameters": "Risk classes and approvers set in the change policy.",
   "iso": "A.8.32",
   "nist": "CM-3",
   "nis2": "(e)",
   "annexA": [
    {
     "code": "A.8.32",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 1>4",
    "AZW": "C/S 1>4",
    "AWS": "C/S 0>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Tenant configuration changes follow ITSM change records; audit-log changes compared with change tickets",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-013",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CM-013",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "untracked change",
      "unknown": "audit log not obtainable",
      "pass": "every configuration change in the audit log sample has an approved ticket"
     },
     "evidence": "Unified audit log; ITSM change records",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Landing-zone changes only through Git pull request with required reviewers and pipeline; ITSM ticket reference mandatory",
     "notes": "E §41: no manual production changes.",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-014",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-014",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "portal or unapproved change",
      "unknown": "pipeline log missing",
      "pass": "every deployment links a merged pull request with required approvals and a ticket"
     },
     "evidence": "Git platform and pipeline logs; Azure Activity Log; ITSM",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Workload pipelines with environment approvals and policy gates",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-015",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-015",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "out-of-pipeline deployment",
      "unknown": "pipeline history incomplete",
      "pass": "all production deployments came from the approved pipeline with approval"
     },
     "evidence": "Pipeline run history; Activity Log",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Same pipeline pattern; CloudTrail detects out-of-pipeline changes",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-016",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CM-016",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "such a call",
      "unknown": "CloudTrail gap",
      "pass": "no write API call outside the deployment role"
     },
     "evidence": "CloudTrail; pipeline history",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "ITSM change advisory process; configuration-management tool as the deployment channel",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-017",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-017",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "untracked change",
      "unknown": "history unavailable",
      "pass": "sampled changes have approved tickets and match config-management history"
     },
     "evidence": "ITSM; configuration-management history",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Manual change requests approved by the application owner",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-018",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-018",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "missing approval",
      "unknown": "no change log",
      "pass": "sampled changes have approved tickets"
     },
     "evidence": "ITSM; ERP transport log",
     "maxAge": "P90D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-CM-004",
   "name": "Approved software and images",
   "statement": "Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems; utility programs that can override system or application controls, listed in {privileged_utilities}, are installed or enabled only on the systems named for them there, can be run only by members of {privileged_utility_groups}, and every use of them is recorded as a security-relevant event for CTL-AU-001.",
   "behavior": "PREVENTIVE",
   "owner": "Head of platform engineering",
   "firstM": "M5",
   "domainGroup": "Asset and configuration",
   "parameters": "approved_catalog = approved software and image register; privileged_utilities = the entries in {approved_catalog} flagged as privileged utilities, built-in tools included, each with the systems or images where it may be present and enabled (for example script hosts in full language mode, registry and disk editors, debuggers and memory tools, sudo and su, remote shells, container exec and debug, database consoles that bypass the application, cloud run-command and serial console features); privileged_utility_groups = named administrator groups or roles per platform, each one a privileged role under CTL-AC-001",
   "iso": "A.8.19; A.8.18",
   "nist": "CM-7; CM-11 (to verify); AC-6(9); AC-6(10)",
   "nis2": "to verify; (i) (access control policies, for who may run privileged utilities)",
   "annexA": [
    {
     "code": "A.8.19",
     "verify": false
    },
    {
     "code": "A.8.18",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 0>4",
    "AZW": "C/C 0>4",
    "AWS": "C/S 0>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S* 0>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "OAuth application consent restricted to admin-approved applications",
     "notes": "Applies to third-party apps connected to the tenant.",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-019",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CM-019",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unapproved consent",
      "unknown": "consent list unavailable",
      "pass": "user consent disabled and every consented application is in the catalog"
     },
     "evidence": "Graph consent grants",
     "maxAge": "P7D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure Policy allowed image and extension lists; Defender for Cloud adaptive controls",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-020",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CM-020",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unapproved image",
      "unknown": "image metadata missing",
      "pass": "all VMs from approved images"
     },
     "evidence": "Azure Policy state; Resource Graph",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits image policy; container registry allow-list in the pipeline (proactive)",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-021",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CM-021",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "other image",
      "unknown": "admission data missing",
      "pass": "only signed images from the approved registry deployed"
     },
     "evidence": "Registry and admission-controller logs",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Approved AMI list through Config rule and SCP",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-022",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CM-022",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "account unreadable",
      "pass": "all instances from approved AMIs"
     },
     "evidence": "AWS Config",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Application allow-listing on servers and endpoints; software deployment through one tool",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-023",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CM-023",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "found",
      "unknown": "inventory stale",
      "pass": "no unapproved executable in the sample"
     },
     "evidence": "Software inventory; EDR",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Frozen configuration; change only through change management; integrity monitoring",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CM-024",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CM-024",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "unapproved change",
      "unknown": "report missing",
      "pass": "file-integrity report shows no unapproved change"
     },
     "evidence": "Integrity monitoring report",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 2
    }
   },
   "extension": {
    "source": "Local extension (#224)",
    "text": "Utilities that can override controls are software this control already governs: they are flagged in the same approved catalog, restricted by the execution controls that enforce it (application allow-listing, sudo rules, platform role rules) and checked on the same sample of systems.",
    "statementToday": "Only software and machine images from the approved catalog {approved_catalog} run on in-scope systems.",
    "addedParameters": "privileged_utilities = the entries in {approved_catalog} flagged as privileged utilities, built-in tools included, each with the systems or images where it may be present and enabled (for example script hosts in full language mode, registry and disk editors, debuggers and memory tools, sudo and su, remote shells, container exec and debug, database consoles that bypass the application, cloud run-command and serial console features); privileged_utility_groups = named administrator groups or roles per platform, each one a privileged role under CTL-AC-001",
    "annexA": [
     "A.8.18"
    ],
    "nist": [
     "AC-6(9)",
     "AC-6(10)"
    ],
    "nis2": "adds (i) (access control policies, for who may run privileged utilities); Document F's own value stays \"to verify\""
   },
   "source": "Document F"
  },
  {
   "id": "CTL-VR-001",
   "name": "Vulnerability remediation",
   "statement": "In-scope assets are scanned at least every {scan_interval} and vulnerabilities rated critical or high are remediated within {remediation_sla}.",
   "behavior": "DETECTIVE",
   "owner": "Head of security operations",
   "firstM": "M3",
   "domainGroup": "Vulnerability and testing",
   "parameters": "scan_interval = 7 days; remediation_sla = 14 days (critical), 30 days (high); maximum age of vulnerability evidence: see D10.",
   "iso": "A.8.8",
   "nist": "RA-5; SI-2",
   "nis2": "(e)",
   "annexA": [
    {
     "code": "A.8.8",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "P/S 1>2",
    "AZP": "C/S 1>4",
    "AZW": "C/S 1>4",
    "AWS": "C/S 0>4",
    "ONP": "C/S 2>4",
    "LEG": "C/S* 1>3"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Vendor patches and operates the platform; customer tracks vendor security advisories and customer-managed integrations",
     "notes": "Provider-controlled: ingested provider evidence is LOW confidence alone. NOT_OBSERVABLE.",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-001",
      "party": "PROVIDER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-VR-001",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "such an advisory open",
      "unknown": "report expired",
      "pass": "current vendor assurance report on file and no open critical advisory affecting customer-managed components past SLA"
     },
     "evidence": "Provider SOC 2 Type 2 and penetration-test summary; advisory feed",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Defender for Cloud vulnerability assessment and agentless scanning; platform images rebuilt monthly",
     "notes": "Coverage denominator from CTL-CM-002.",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-VR-002",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any such",
      "unknown": "asset not scanned within scan_interval",
      "pass": "no critical or high finding older than remediation_sla"
     },
     "evidence": "Defender for Cloud assessments (CONN-DEFENDER-001, illustrative); scanner API",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Same scanning; container image scanning in the pipeline (proactive)",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-003",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-VR-003",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any breach",
      "unknown": "scan gap",
      "pass": "as above plus no critical image vulnerability deployed"
     },
     "evidence": "Defender for Cloud; pipeline scan results",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Amazon Inspector and Security Hub findings",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-VR-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "Inspector not enabled for an account",
      "pass": "no critical or high finding beyond SLA"
     },
     "evidence": "Inspector and Security Hub via API",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Enterprise vulnerability scanner with authenticated scans; patching through configuration management",
     "notes": "Scanner is the system of record for vulnerability data.",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-VR-005",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "breach",
      "unknown": "host not scanned in scan_interval",
      "pass": "as above"
     },
     "evidence": "Scanner export (SRC-VM-001, illustrative)",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Unpatchable systems: scanned where safe, isolated, virtual patching by IPS, risk accepted by owner",
     "notes": "Legacy coverage is reported from the organization's own data.",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-VR-006",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "open critical without plan",
      "unknown": "scan not possible and no plan",
      "pass": "compensating controls verified in the period and each open vulnerability has an approved plan"
     },
     "evidence": "Scanner export; IPS rules; exception register",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 3
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-VR-002",
   "name": "Security testing",
   "statement": "Each in-scope application and the external attack surface undergo a security test at least every {security_test_interval} and critical findings are tracked to closure.",
   "behavior": "DETECTIVE",
   "owner": "Head of security operations",
   "firstM": "M5",
   "domainGroup": "Vulnerability and testing",
   "parameters": "security_test_interval = 12 months.",
   "iso": "A.8.29",
   "nist": "CA-8; CA-2 (to verify)",
   "nis2": "(f)",
   "annexA": [
    {
     "code": "A.8.29",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>2",
    "AZP": "C/S 0>3",
    "AZW": "C/S 0>4",
    "AWS": "C/S 0>3",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Customer-run configuration review; vendor penetration-test summary requested",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-007",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-VR-007",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "critical open",
      "unknown": "summary missing",
      "pass": "vendor summary under 12 months and no open critical"
     },
     "evidence": "Vendor penetration-test summary; internal review",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 2
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Annual external test of landing-zone controls; continuous attack-surface scanning",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-008",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-VR-008",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "report missing",
      "pass": "report within interval and critical findings closed in SLA"
     },
     "evidence": "Test report; findings in ITSM",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Pipeline DAST and SAST plus annual penetration test per risk class",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-009",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-VR-009",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "critical open",
      "unknown": "scan gap",
      "pass": "scans pass thresholds and test report in interval"
     },
     "evidence": "Pipeline results; test report",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "As Azure workload",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-010",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-VR-010",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "critical open",
      "unknown": "report missing",
      "pass": "report in interval and critical closed in SLA"
     },
     "evidence": "Pipeline results; test report",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Annual internal penetration test and authenticated scanning",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-VR-011",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "missing",
      "pass": "report in interval and critical closed in SLA"
     },
     "evidence": "Test report",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Annual test with care for fragile systems; results drive compensating controls",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-VR-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-VR-012",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "critical open without plan",
      "unknown": "missing",
      "pass": "report in interval"
     },
     "evidence": "Test report",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-AU-001",
   "name": "Centralized security logging",
   "statement": "The clock of every in-scope system the organization manages is synchronised to {time_source} and kept within {max_clock_drift} of it, and for services whose clock the provider manages the provider's time source is recorded and events timestamped later than their arrival on the platform are flagged; security-relevant events of every in-scope system are sent to the central log platform within {log_latency}, with timestamps in UTC or carrying their UTC offset, and retained for {log_retention} with integrity protection.",
   "behavior": "DETECTIVE",
   "owner": "Head of security operations",
   "firstM": "M3",
   "domainGroup": "Logging and detection",
   "parameters": "log_latency = 15 minutes; log_retention = 12 months online; time_source = the approved NTP hierarchy, fed by at least two independent authoritative upstream sources (national time service or GNSS), or the cloud provider's time service; max_clock_drift = 1 second",
   "iso": "A.8.15; A.8.17",
   "nist": "AU-2; AU-12; AU-11 (to verify: AU-9); AU-8; SC-45; SC-45(1)",
   "nis2": "to verify",
   "annexA": [
    {
     "code": "A.8.15",
     "verify": false
    },
    {
     "code": "A.8.17",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 2>4",
    "AZP": "C/S 2>5",
    "AZW": "C/C 2>4",
    "AWS": "C/S 1>4",
    "ONP": "C/S 1>4",
    "LEG": "C/S* 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Microsoft 365 Unified Audit Log via API into the SIEM; vendor audit logs pulled where an API exists",
     "notes": "0.2 §32 SaaS path. Vendors without audit API: NOT_OBSERVABLE.",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-AU-001",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "no events or retention below log_retention",
      "unknown": "API connector failed",
      "pass": "audit events from each in-scope tenant arrived within log_latency in the last 24 hours and retention is configured"
     },
     "evidence": "Management Activity API; SIEM ingestion metrics (SRC-SIEM-001, illustrative)",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Policy-enforced diagnostic settings to central Log Analytics and Sentinel; deny effect on missing settings (PREVENTIVE) plus audit",
     "notes": "Common control inherited by workloads (B §22).",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-AU-002",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL3",
      "fail": "missing setting or silent source",
      "unknown": "workspace query fails",
      "pass": "every in-scope resource has diagnostic settings to the central workspace and events arrive within log_latency"
     },
     "evidence": "Azure Policy state; Log Analytics heartbeat queries",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 5
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits central logging; workload application logs added through the logging module",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-AU-003",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "silent workload",
      "unknown": "workspace query fails",
      "pass": "inheritance valid and application logs present"
     },
     "evidence": "Log Analytics queries; policy state",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Organization CloudTrail and Config aggregated to a log-archive account and forwarded to the SIEM",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AU-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "a trail or account missing",
      "unknown": "archive account unreadable",
      "pass": "organization trail enabled in all regions and delivery within log_latency"
     },
     "evidence": "CloudTrail status API; SIEM metrics",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Windows Event Forwarding and syslog to the SIEM",
     "notes": "0.2 §32 on-premises path.",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AU-005",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "silent host",
      "unknown": "inventory unavailable",
      "pass": "every inventoried host sent events in the last 24 hours"
     },
     "evidence": "SIEM source list reconciled with CMDB",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Partial application logging plus network monitoring plus manual review of ERP logs",
     "notes": "Compensating control with residual risk (0.2 §32).",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AU-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "gap in review",
      "unknown": "logs not supplied",
      "pass": "network monitor and application log reviews are signed for the period"
     },
     "evidence": "Network monitor events; signed log review",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "extension": {
    "source": "Local extension (#224)",
    "text": "Clock synchronisation exists so that events from different systems can be correlated, which happens on the central log platform this control already tests. Each managed source's clock status is collected with its events and checked in the same test per environment by the same owner, and correct clocks are what make the existing {log_latency} measurement valid.",
    "statementToday": "Security-relevant events of every in-scope system are sent to the central log platform within {log_latency} and retained for {log_retention} with integrity protection.",
    "addedParameters": "time_source = the approved NTP hierarchy, fed by at least two independent authoritative upstream sources (national time service or GNSS), or the cloud provider's time service; max_clock_drift = 1 second",
    "annexA": [
     "A.8.17"
    ],
    "nist": [
     "AU-8",
     "SC-45",
     "SC-45(1)"
    ],
    "nis2": "unchanged (Document F: to verify); A.8.17 adds no point, and (b) is the likely value, fed back to Document F's authors (README decision 3)"
   },
   "source": "Document F"
  },
  {
   "id": "CTL-AU-002",
   "name": "Security monitoring and alerting",
   "statement": "Security alerts on in-scope systems are triaged within {triage_sla} and detection coverage of the approved use cases is verified at least every {detection_test_interval}.",
   "behavior": "DETECTIVE",
   "owner": "Head of security operations",
   "firstM": "M4",
   "domainGroup": "Logging and detection",
   "parameters": "triage_sla = 4 hours (high severity); detection_test_interval = 90 days.",
   "iso": "A.8.16",
   "nist": "SI-4; IR-5 (to verify)",
   "nis2": "(b) (to verify)",
   "annexA": [
    {
     "code": "A.8.16",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 1>4",
    "AZW": "C/C 1>3",
    "AWS": "C/S 0>3",
    "ONP": "C/S 1>4",
    "LEG": "C/S* 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Alert rules on SaaS audit events in the SIEM; vendor-native alerts forwarded",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-007",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AU-007",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "no alert",
      "unknown": "connector down",
      "pass": "use-case alerts exist and a test event raised an alert in the period"
     },
     "evidence": "SIEM rule list; test-event record",
     "maxAge": "P90D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Microsoft Sentinel analytics rules and Defender XDR; MITRE ATT&CK coverage map",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-008",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AU-008",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "rule disabled or SLA missed",
      "unknown": "incident data missing",
      "pass": "rules enabled for the approved use cases and triage times within SLA"
     },
     "evidence": "Sentinel rule and incident APIs",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits Sentinel; workload-specific detections added through code",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-009",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AU-009",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "not covered",
      "unknown": "unknown rule state",
      "pass": "workload use cases covered"
     },
     "evidence": "Sentinel rules from Git",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "GuardDuty and Security Hub findings forwarded to the SIEM",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-010",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-AU-010",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "disabled",
      "unknown": "account unreadable",
      "pass": "GuardDuty enabled in all accounts and findings forwarded"
     },
     "evidence": "GuardDuty status; SIEM",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "SIEM correlation rules plus EDR alerts; 24x7 monitoring by the SOC",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AU-011",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "breach",
      "unknown": "ticket data missing",
      "pass": "triage times within SLA in the sample and rules tested in period"
     },
     "evidence": "SIEM and ITSM incident data",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Network detection sensors at the legacy segment boundary",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-AU-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-AU-012",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "sensor silent",
      "unknown": "no sensor data",
      "pass": "sensors active and alerts reviewed in the period"
     },
     "evidence": "Sensor health; review record",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-SI-001",
   "name": "Endpoint protection",
   "statement": "Every in-scope endpoint and server runs the approved endpoint protection agent with signatures or detections updated within {agent_update_age}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of security operations",
   "firstM": "M4",
   "domainGroup": "Protection",
   "parameters": "agent_update_age = 3 days.",
   "iso": "A.8.7; A.8.1",
   "nist": "SI-3; SI-4 (to verify)",
   "nis2": "(g) (to verify)",
   "annexA": [
    {
     "code": "A.8.7",
     "verify": false
    },
    {
     "code": "A.8.1",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "P/S 1>3",
    "AZP": "C/S 1>4",
    "AZW": "C/C 1>4",
    "AWS": "C/S 0>3",
    "ONP": "C/S 2>4",
    "LEG": "C/S* 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Not applicable to the vendor platform; managed devices that access the tenant must be compliant (device compliance in Conditional Access)",
     "notes": "Cell covers the customer access path; platform malware protection is provider-controlled (NOT_OBSERVABLE).",
     "state": "impl",
     "impl": {
      "id": "IMP-SI-001",
      "party": "PROVIDER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SI-001",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unmanaged device allowed",
      "unknown": "policy list incomplete",
      "pass": "Conditional Access requires a compliant device for administrator access"
     },
     "evidence": "Graph Conditional Access and device compliance; provider SOC 2 for the platform",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Defender for Servers and Defender for Endpoint on platform VMs; onboarding enforced by policy",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SI-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SI-002",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missing or stale agent",
      "unknown": "device list incomplete",
      "pass": "every VM has the agent healthy and updated within agent_update_age"
     },
     "evidence": "Defender for Endpoint device API; Azure Resource Graph",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits Defender plan; containers and PaaS protected by workload plans",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SI-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SI-003",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "not",
      "unknown": "list missing",
      "pass": "inheritance valid and agent healthy"
     },
     "evidence": "Defender APIs",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "EDR agent in instance baseline images; Systems Manager reports agent status",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SI-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-SI-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "SSM inventory incomplete",
      "pass": "every instance reports healthy agent"
     },
     "evidence": "EDR console API; Systems Manager inventory",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "EDR on servers and workstations; managed by the endpoint team",
     "notes": "Coverage metric depends on CTL-CM-002.",
     "state": "impl",
     "impl": {
      "id": "IMP-SI-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SI-005",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "gap",
      "unknown": "CMDB or EDR list stale",
      "pass": "100% of CMDB hosts have healthy updated agent"
     },
     "evidence": "EDR console API reconciled with CMDB",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Where agents cannot run: application allow-listing, network isolation, IPS",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SI-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SI-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "deviation",
      "unknown": "report missing",
      "pass": "allow-listing report clean and isolation verified in the period"
     },
     "evidence": "Allow-listing report; firewall export",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-SC-001",
   "name": "Data encryption",
   "statement": "Data classified {encryption_scope} is encrypted at rest with approved algorithms and in transit with TLS version {min_tls} or higher.",
   "behavior": "PREVENTIVE",
   "owner": "Head of platform engineering",
   "firstM": "M3",
   "domainGroup": "Protection",
   "parameters": "encryption_scope = confidential and above; min_tls = 1.2.",
   "iso": "A.8.24",
   "nist": "SC-28; SC-8",
   "nis2": "(h)",
   "annexA": [
    {
     "code": "A.8.24",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 1>3",
    "AZP": "C/S 2>5",
    "AZW": "C/C 2>4",
    "AWS": "C/S 1>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S* 0>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Provider encrypts data at rest and in transit; customer configures tenant options (customer-managed keys where offered, TLS policy for integrations)",
     "notes": "Provider share NOT_OBSERVABLE directly.",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-001",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "option disabled",
      "unknown": "option not exposed",
      "pass": "provider report states encryption and customer options are set to required values"
     },
     "evidence": "Provider SOC 2 and ISO/IEC 27001 certificate; tenant settings API; P365D (provider)",
     "maxAge": "P7D (settings)",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure Policy deny for unencrypted storage and TLS below minimum; platform key management in Key Vault",
     "notes": "E §59 first automated control.",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SC-002",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL3",
      "fail": "any resource not",
      "unknown": "resource type not evaluated",
      "pass": "all in-scope storage and databases encrypted and TLS >= min_tls"
     },
     "evidence": "Azure Policy state; Resource Graph",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 5
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits policies; workload chooses customer-managed keys where classification requires",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SC-003",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "classification missing",
      "pass": "as above plus customer-managed key where required"
     },
     "evidence": "Azure Policy; data-classification tags",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "SCP and Config rules enforce encryption of S3, EBS, RDS; KMS key policies",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "account unreadable",
      "pass": "no unencrypted in-scope resource"
     },
     "evidence": "AWS Config rules",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Disk encryption on servers and endpoints; TLS configuration scanning; database TDE",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-005",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "host not scanned",
      "pass": "scan shows encryption and TLS minimum for in-scope hosts"
     },
     "evidence": "Scanner TLS report; endpoint management",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Legacy cannot use TLS 1.2: terminate TLS at a proxy and isolate the segment",
     "notes": "Candidate for an exception if the proxy is not feasible.",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "direct plaintext path",
      "unknown": "proxy config unavailable",
      "pass": "proxy terminates TLS >= min_tls for all client paths"
     },
     "evidence": "Proxy configuration; network scan",
     "maxAge": "P90D",
     "stageNow": 0,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-SC-002",
   "name": "Network segmentation",
   "statement": "In-scope networks are segmented by zone and traffic between zones is permitted only by rules recorded in the approved rule base.",
   "behavior": "PREVENTIVE",
   "owner": "Head of network engineering",
   "firstM": "M4",
   "domainGroup": "Protection",
   "parameters": "Zone model and rule base per the network security standard.",
   "iso": "A.8.22",
   "nist": "SC-7",
   "nis2": "to verify",
   "annexA": [
    {
     "code": "A.8.22",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "P/S 1>2",
    "AZP": "C/S 1>5",
    "AZW": "C/C 1>4",
    "AWS": "C/S 0>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S* 1>3"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Vendor-controlled multi-tenant segregation; customer restricts access with IP allow-lists or Conditional Access named locations",
     "notes": "PROVIDER for isolation; NOT_OBSERVABLE.",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-007",
      "party": "PROVIDER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SC-007",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "report expired or no restriction",
      "unknown": "setting not exposed",
      "pass": "provider report on tenant segregation current and customer allow-list configured"
     },
     "evidence": "Provider SOC 2 and ISO certificate; tenant location policy",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Hub-and-spoke with Azure Firewall, NSG baselines and policy deny on any-any rules",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-008",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-008",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL3",
      "fail": "unapproved rule",
      "unknown": "effective rules not readable",
      "pass": "no NSG or firewall rule outside the approved rule base"
     },
     "evidence": "Azure Resource Graph; Firewall Manager; rule base in Git",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 5
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Spoke network inherits firewall path; workload NSGs from IaC",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-009",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-009",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "bypass",
      "unknown": "effective routes unreadable",
      "pass": "workload NSGs conform and traffic routes via hub"
     },
     "evidence": "Resource Graph; flow logs",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Transit gateway, security groups and SCPs; Config rule on open ingress",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-010",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-SC-010",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "account unreadable",
      "pass": "no unapproved ingress"
     },
     "evidence": "AWS Config; VPC flow logs",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Firewalls and VLANs per zone; rule-base review",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-011",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "drift or overdue review",
      "unknown": "export older than maximum_age",
      "pass": "firewall configuration equals approved rule base and review signed"
     },
     "evidence": "Firewall configuration export; rule-review record",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Legacy segment isolated behind a dedicated firewall; only named flows allowed",
     "notes": "Underpins the compensating controls of CTL-AC-001 and CTL-IA-001.",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-012",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "other flow",
      "unknown": "export missing",
      "pass": "firewall rules for the segment equal the approved flows"
     },
     "evidence": "Firewall export; flow records",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 3
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-SC-003",
   "name": "Public exposure restriction",
   "statement": "No in-scope storage, database or management interface is reachable from the internet unless it is recorded in the approved exposure register.",
   "behavior": "PREVENTIVE",
   "owner": "Head of platform engineering",
   "firstM": "M3",
   "domainGroup": "Protection",
   "parameters": "Exposure register in the control repository.",
   "iso": "A.8.20; A.8.3",
   "nist": "SC-7; CM-7 (to verify)",
   "nis2": "to verify",
   "annexA": [
    {
     "code": "A.8.20",
     "verify": false
    },
    {
     "code": "A.8.3",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 2>5",
    "AZW": "C/C 2>4",
    "AWS": "C/S 1>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>3"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Tenant sharing settings: anonymous links and external sharing restricted",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-013",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-SC-013",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "setting not exposed",
      "pass": "anonymous sharing disabled or limited to registered sites"
     },
     "evidence": "Tenant sharing configuration via API",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure Policy deny on public IPs for platform subnets and on public blob access; external attack-surface scan",
     "notes": "E §59 first automated control (public cloud storage, exposed services).",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-014",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SC-014",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL3",
      "fail": "any",
      "unknown": "scan failed",
      "pass": "no public endpoint outside the register"
     },
     "evidence": "Azure Policy; external scan; Resource Graph",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 5
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits deny policies; exposure exceptions registered per workload",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-015",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SC-015",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "unregistered endpoint",
      "unknown": "scan failed",
      "pass": "all public endpoints in register"
     },
     "evidence": "Policy; scan",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "S3 Block Public Access by SCP, Config rules, external scan",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-016",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-016",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any",
      "unknown": "account unreadable",
      "pass": "no public bucket or open security group outside the register"
     },
     "evidence": "AWS Config; external scan",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Perimeter firewall rule base; external scan of address ranges",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-017",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-017",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unregistered service",
      "unknown": "scan older than maximum_age",
      "pass": "external scan shows only registered services"
     },
     "evidence": "External scan; firewall export",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "No direct internet exposure; reachable through the jump server only",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-018",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-018",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "found",
      "unknown": "scan missing",
      "pass": "external scan finds no legacy address"
     },
     "evidence": "External scan",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 3
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-SC-004",
   "name": "Cryptographic key management",
   "statement": "Cryptographic keys for in-scope data are generated, stored and rotated in an approved key store according to {key_rotation_period}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of platform engineering",
   "firstM": "M5",
   "domainGroup": "Protection",
   "parameters": "key_rotation_period = 365 days.",
   "iso": "A.8.24",
   "nist": "SC-12",
   "nis2": "(h)",
   "annexA": [
    {
     "code": "A.8.24",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>2",
    "AZP": "C/S 1>4",
    "AZW": "C/C 0>4",
    "AWS": "C/S 0>4",
    "ONP": "C/S 1>3",
    "LEG": "C/S* 0>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Customer-managed key option used where offered; key lifecycle by vendor otherwise",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-019",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-SC-019",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "required option unused",
      "unknown": "vendor does not expose",
      "pass": "customer-managed key in use where classification requires and vendor key policy on file"
     },
     "evidence": "Tenant key settings; provider documentation",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 2
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Key Vault Premium or managed HSM, rotation policies, purge protection by policy",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-020",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-020",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "vault unreadable",
      "pass": "every key has rotation policy within key_rotation_period"
     },
     "evidence": "Key Vault key metadata",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Workload keys in the landing-zone vault pattern",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-021",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-SC-021",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "vault unreadable",
      "pass": "same as platform"
     },
     "evidence": "Key Vault metadata",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "AWS KMS with automatic rotation and key policy checks",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-022",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-SC-022",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "unreadable",
      "pass": "customer keys rotate within period"
     },
     "evidence": "KMS API; Config",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Internal CA and HSM; manual key ceremonies",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-023",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SC-023",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "overdue",
      "unknown": "log missing",
      "pass": "ceremony log and rotation record in period"
     },
     "evidence": "Ceremony log; CA database",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Legacy key files held offline with dual control",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SC-024",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-SC-024",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "otherwise",
      "unknown": "no log",
      "pass": "access log shows dual control and rotation record"
     },
     "evidence": "Access log",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-CP-001",
   "name": "Backup",
   "statement": "Backups of in-scope data complete successfully at least every {backup_interval}, are stored in an isolated location and are retained for {backup_retention}.",
   "behavior": "CORRECTIVE",
   "owner": "Head of IT operations",
   "firstM": "M3",
   "domainGroup": "Resilience",
   "parameters": "backup_interval = 24 hours; backup_retention = 35 days.",
   "iso": "A.8.13",
   "nist": "CP-9",
   "nis2": "(c)",
   "annexA": [
    {
     "code": "A.8.13",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 2>5",
    "AZW": "C/C 1>4",
    "AWS": "C/S 0>4",
    "ONP": "C/S 2>4",
    "LEG": "C/S 1>3"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Vendor resilience plus customer-side backup of tenant data (third-party or export) where the contract does not guarantee recovery",
     "notes": "The vendor is PROVIDER for platform availability only; data recovery by the customer is often assumed and not true.",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CP-001",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "failed job or no commitment",
      "unknown": "job status unavailable",
      "pass": "provider recovery commitment on file and customer backup job succeeded within backup_interval"
     },
     "evidence": "Backup tool API; provider SOC 2 availability criteria; P1D (job)",
     "maxAge": "P365D (provider)",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure Backup policies enforced by Azure Policy for platform VMs and databases; immutable vault",
     "notes": "E §59 first automated control.",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-CP-002",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL3",
      "fail": "failed or missing",
      "unknown": "vault not readable",
      "pass": "every in-scope resource has a successful backup within backup_interval in an immutable vault"
     },
     "evidence": "Azure Backup reports (Resource Graph, Recovery Services API)",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 5
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits backup policy; workload databases and storage tagged for backup tiers",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CP-003",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "untagged or failed",
      "unknown": "tag missing",
      "pass": "as platform"
     },
     "evidence": "Azure Backup reports",
     "maxAge": "P1D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "AWS Backup plans via organization policy; vault lock",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CP-004",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "unreadable",
      "pass": "every tagged resource backed up within interval"
     },
     "evidence": "AWS Backup API",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Enterprise backup platform with immutable copy",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-CP-005",
      "method": "TEST",
      "aalNow": "AAL1",
      "aalDesigned": "AAL2",
      "fail": "failed or missing job",
      "unknown": "backup catalog unavailable",
      "pass": "last job succeeded for every CMDB host in scope"
     },
     "evidence": "Backup platform API reconciled with CMDB",
     "maxAge": "P1D",
     "stageNow": 2,
     "stageTarget": 4
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Tape or snapshot backup with manual job check",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CP-006",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "failed job without rerun",
      "unknown": "log missing",
      "pass": "job log reviewed daily and signed weekly"
     },
     "evidence": "Job logs; signed review",
     "maxAge": "P7D",
     "stageNow": 1,
     "stageTarget": 3
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-CP-002",
   "name": "Recovery testing",
   "statement": "Restoration of in-scope systems from backup is tested at least every {restore_test_interval} and meets the recovery time objective.",
   "behavior": "DETECTIVE",
   "owner": "Head of IT operations",
   "firstM": "M8",
   "domainGroup": "Resilience",
   "parameters": "restore_test_interval = 12 months (critical systems); RTO per business service.",
   "iso": "A.5.30; A.8.13",
   "nist": "CP-4; CP-10",
   "nis2": "(c)",
   "annexA": [
    {
     "code": "A.5.30",
     "verify": false
    },
    {
     "code": "A.8.13",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>2",
    "AZP": "C/S 0>4",
    "AZW": "C/S 0>3",
    "AWS": "C/S 0>3",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Vendor DR evidence plus customer restore test of exported data",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-007",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CP-007",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "otherwise",
      "unknown": "no record",
      "pass": "restore test record in interval within RTO and vendor DR report current"
     },
     "evidence": "Test record; provider SOC 2 availability and DR statements",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 2
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Scripted restore test into an isolated subscription with checksum comparison",
     "notes": "M8 gate: restore and DR test with evidence-hash verification.",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-008",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CP-008",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "failed or over RTO",
      "unknown": "test not run in interval",
      "pass": "restore completed within RTO and hash matches"
     },
     "evidence": "Restore job logs; hash comparison",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Workload runbook restore test",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-009",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CP-009",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "none",
      "pass": "signed test report within RTO"
     },
     "evidence": "Test report",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Scripted restore test",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-010",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-CP-010",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "none",
      "pass": "restore within RTO with hash match"
     },
     "evidence": "Restore logs",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Annual DR exercise for critical systems",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CP-011",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missed RTO",
      "unknown": "none",
      "pass": "signed exercise report within RTO"
     },
     "evidence": "Exercise report",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Annual restore test onto spare hardware",
     "notes": "Hardware for restore may no longer exist; a finding in itself.",
     "state": "impl",
     "impl": {
      "id": "IMP-CP-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-CP-012",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "failed restore",
      "unknown": "none",
      "pass": "signed report"
     },
     "evidence": "Test report",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-IR-001",
   "name": "Incident response handling",
   "statement": "{reporting_channel} is published to all personnel and relevant external parties for reporting observed or suspected security events, including suspected violations of information security policies and security weaknesses; every report is recorded, acknowledged to the reporter within {report_ack_sla} and assessed with a recorded decision whether it is a security incident; security incidents are classified, handled and closed under the approved incident process; and the process is exercised at least every {ir_exercise_interval}.",
   "behavior": "CORRECTIVE",
   "owner": "Head of security operations",
   "firstM": "M4",
   "domainGroup": "Incident management",
   "parameters": "ir_exercise_interval = 12 months; reporting_channel = the service desk security category, the phishing report button and the 24/7 security on-call number for urgent reports; report_ack_sla = 1 working day, and 1 hour for reports through the on-call number",
   "iso": "A.5.24; A.5.25; A.5.26; A.6.8",
   "nist": "IR-4; IR-8; IR-6",
   "nis2": "(b)",
   "annexA": [
    {
     "code": "A.5.24",
     "verify": false
    },
    {
     "code": "A.5.25",
     "verify": false
    },
    {
     "code": "A.5.26",
     "verify": false
    },
    {
     "code": "A.6.8",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 1>4",
    "AZW": "C/C 1>3",
    "AWS": "C/S 0>3",
    "ONP": "C/S 1>4",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Customer incident playbooks for SaaS compromise; contractual vendor incident contacts",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IR-001",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "no playbook",
      "unknown": "not reviewed",
      "pass": "playbook exists, vendor contact tested in period"
     },
     "evidence": "Playbook in Git; contact test record",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Sentinel playbooks and ITSM incident records for cloud incidents",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-002",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "incident without record",
      "unknown": "ITSM data missing",
      "pass": "every sampled incident has classification, owner and closure"
     },
     "evidence": "ITSM incident records; Sentinel incidents",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits process; workload contacts and runbooks",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-003",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "none",
      "unknown": "not reviewed",
      "pass": "workload runbook current"
     },
     "evidence": "Runbook in Git",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "AWS incident runbooks and isolated forensic account",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IR-004",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "none",
      "pass": "runbook and exercise in period"
     },
     "evidence": "Runbook; exercise record",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "SOC process with ITSM",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-005",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "otherwise",
      "unknown": "data missing",
      "pass": "as platform"
     },
     "evidence": "ITSM",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Manual escalation to the application owner and SOC",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "otherwise",
      "unknown": "none",
      "pass": "contact list current and exercise in period"
     },
     "evidence": "Contact list; exercise record",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "extension": {
    "source": "Local extension (#222)",
    "text": "Event reporting by personnel is the entry point of the incident process this control already tests (A.5.24 to A.5.26). Each report is recorded, acknowledged and assessed as part of that process, so one sample of the period's reports tests A.6.8 and leads into the incident sample.",
    "statementToday": "Security incidents are classified, handled and closed under the approved incident process, and the process is exercised at least every {ir_exercise_interval}.",
    "addedParameters": "reporting_channel = the service desk security category, the phishing report button and the 24/7 security on-call number for urgent reports; report_ack_sla = 1 working day, and 1 hour for reports through the on-call number",
    "annexA": [
     "A.6.8"
    ],
    "nist": [
     "IR-6 (a, reporting by personnel)"
    ],
    "nis2": "unchanged ((b))"
   },
   "source": "Document F"
  },
  {
   "id": "CTL-IR-002",
   "name": "Significant incident reporting",
   "statement": "A significant incident is reported to the competent authority with an early warning within {early_warning_deadline} and an incident notification within {notification_deadline} of the moment the organization becomes aware of it, and a final report follows within one month of the notification.",
   "behavior": "DETECTIVE",
   "owner": "Head of security operations with legal",
   "firstM": "M1",
   "domainGroup": "Incident management",
   "parameters": "early_warning_deadline = 24 hours; notification_deadline = 72 hours; vendor_notice_period = per contract (24 hours proposed); final report one month after notification (legal basis and dates: see 0.4).",
   "iso": "A.5.24; A.5.5; A.5.26",
   "nist": "IR-6",
   "nis2": "Art. 23 (reporting obligations); (b) for handling",
   "annexA": [
    {
     "code": "A.5.24",
     "verify": false
    },
    {
     "code": "A.5.5",
     "verify": false
    },
    {
     "code": "A.5.26",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 1>4",
    "AZW": "C/C 1>3",
    "AWS": "C/S 0>3",
    "ONP": "C/S 1>4",
    "LEG": "C/S* 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Contractual duty on the vendor to notify the customer within {vendor_notice_period} so the customer can meet its own clock; incident intake in ITSM",
     "notes": "The customer clock starts at awareness; vendor delay does not stop it.",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-007",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IR-007",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "clause missing or notice later than clause",
      "unknown": "no vendor notice record",
      "pass": "contract clause present and vendor notices logged with timestamps"
     },
     "evidence": "Contract register; provider incident notices",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Interim manual reporting procedure (M1) with timestamps in ITSM; M3 to M4 adds detection timestamps from Sentinel to measure time-to-awareness",
     "notes": "Reporting is organization-wide; cells differ by how awareness is detected. Treat regulatory dates as external constraints, not gates (0.4).",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-008",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-008",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "any deadline missed",
      "unknown": "incident record lacks awareness timestamp",
      "pass": "for each significant incident in the period the early warning and notification timestamps are within the deadlines"
     },
     "evidence": "ITSM incident timestamps; Sentinel incident creation time; authority submission receipts",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Inherits the reporting process; workload owner supplies impact data",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-009",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-009",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "not reachable",
      "unknown": "no drill",
      "pass": "workload owner named and reachable within the early-warning window in a drill"
     },
     "evidence": "Drill record",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "Same process; GuardDuty and CloudTrail timestamps feed awareness time",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-010",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-IR-010",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missed deadline",
      "unknown": "no timestamp",
      "pass": "as platform"
     },
     "evidence": "ITSM; GuardDuty",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Same process; SIEM alert time as awareness time",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-011",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-011",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missed deadline",
      "unknown": "no timestamp",
      "pass": "as platform"
     },
     "evidence": "ITSM; SIEM",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Manual detection and escalation to the SOC; reporting through the same process",
     "notes": "Late awareness is the legacy risk.",
     "state": "impl",
     "impl": {
      "id": "IMP-IR-012",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "COMPENSATING",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-IR-012",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "otherwise",
      "unknown": "none",
      "pass": "escalation path exercised in period"
     },
     "evidence": "Exercise record",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-SR-001",
   "name": "Provider and supplier security assurance",
   "statement": "Every in-scope provider has a current assurance record (security report, certificate or attestation) mapped to the responsibilities it supports, reviewed at least every {provider_review_period}; and every in-scope supplier has a current agreement whose security terms cover {supplier_agreement_terms}, checked when the agreement is signed or renewed, with any term missing from an existing agreement added within {agreement_gap_period} of being found missing, or by its next renewal if that is earlier.",
   "behavior": "DETECTIVE",
   "owner": "Head of procurement and vendor risk",
   "firstM": "M4",
   "domainGroup": "Supplier and provider assurance",
   "parameters": "provider_review_period = 12 months; supplier_agreement_terms = the information to be protected and its classification; the security requirements and controls the supplier must meet; notification of security incidents, with a time limit; the right to audit the supplier or to receive independent assurance; conditions for subcontracting, with the same security terms passed on to subcontractors; return or deletion of the organization's information at the end of the agreement; and confidentiality; agreement_gap_period = 12 months",
   "iso": "A.5.19; A.5.20; A.5.21; A.5.22",
   "nist": "SR-2; SR-3; SA-9 (to verify); SA-4; SR-5",
   "nis2": "(d)",
   "annexA": [
    {
     "code": "A.5.19",
     "verify": false
    },
    {
     "code": "A.5.20",
     "verify": false
    },
    {
     "code": "A.5.21",
     "verify": false
    },
    {
     "code": "A.5.22",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "P/S 1>3",
    "AZP": "P/C 1>3",
    "AZW": "C/C 0>3",
    "AWS": "P/C 0>3",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Vendor assurance pack (SOC 2 Type 2, ISO/IEC 27001 certificate, penetration-test summary, data processing agreement) mapped to the vendor's PROVIDER and SHARED_* responsibilities",
     "notes": "Provider assurance is LOW confidence alone and needs a customer-side test (C §46). A certificate does not prove customer-side controls.",
     "state": "impl",
     "impl": {
      "id": "IMP-SR-001",
      "party": "PROVIDER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SR-001",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "expired or out-of-scope report",
      "unknown": "report not received",
      "pass": "report in date, scope covers the service, qualified opinions and carve-outs reviewed, complementary user entity controls assigned to customer implementations"
     },
     "evidence": "Provider SOC 2 report; ISO certificate; assurance register",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Microsoft Azure attestations (SOC 2, ISO/IEC 27001, CSP compliance offerings) from the Service Trust Portal for platform responsibilities; consumer tests for inherited controls",
     "notes": "CSP is a PROVIDER; the landing zone consumes the capability. For a financial entity, feeds the DORA register (see 0.4).",
     "state": "impl",
     "impl": {
      "id": "IMP-SR-002",
      "party": "PROVIDER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "IMPLEMENTED"
     },
     "test": {
      "id": "TST-SR-002",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "out of scope or expired",
      "unknown": "attestation missing",
      "pass": "attestation in date, region and service in scope, inheritance tested"
     },
     "evidence": "Microsoft attestations; consumer test results",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Workload-specific third parties (PaaS, marketplace, libraries) registered with assurance records",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SR-003",
      "party": "CUSTOMER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SR-003",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "gap",
      "unknown": "dependency list missing",
      "pass": "each workload dependency has a current record"
     },
     "evidence": "Dependency inventory; assurance register",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "AWS Artifact reports (SOC 2, ISO/IEC 27001 certificate, CSP attestation) and the AWS shared responsibility model mapped to responsibilities",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SR-004",
      "party": "PROVIDER",
      "origin": "COMMON",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SR-004",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "expired",
      "unknown": "not retrieved",
      "pass": "reports in date and regions in scope"
     },
     "evidence": "AWS Artifact downloads",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Hardware, software and managed-service suppliers recorded with contract and assurance record",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SR-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SR-005",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "gap",
      "unknown": "supplier list missing",
      "pass": "each critical supplier has a record in the period"
     },
     "evidence": "Contract register",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Legacy vendor or end-of-support supplier tracked; extended-support contract or acceptance recorded",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-SR-006",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-SR-006",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "unsupported without decision",
      "unknown": "status unknown",
      "pass": "support status and risk acceptance recorded"
     },
     "evidence": "Contract register; Decision record",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "extension": {
    "source": "Local extension (#538)",
    "text": "Document F already maps A.5.20 here, but its statement tests only the assurance record. The agreement is the other half of the same relationship: it belongs to the same supplier, has the same owner and sits in the same contract register, so one sample of in-scope suppliers tests both the assurance record and the agreement. \"In-scope supplier\" is the population Document F calls \"in-scope provider\".",
    "statementToday": "Every in-scope provider has a current assurance record (security report, certificate or attestation) mapped to the responsibilities it supports, reviewed at least every {provider_review_period}.",
    "addedParameters": "supplier_agreement_terms = the information to be protected and its classification; the security requirements and controls the supplier must meet; notification of security incidents, with a time limit; the right to audit the supplier or to receive independent assurance; conditions for subcontracting, with the same security terms passed on to subcontractors; return or deletion of the organization's information at the end of the agreement; and confidentiality; agreement_gap_period = 12 months",
    "annexA": [],
    "nist": [
     "SA-4 (security requirements in the agreement)",
     "SR-5 (contract terms against supply chain risk)"
    ],
    "nis2": "unchanged ((d))"
   },
   "source": "Document F"
  },
  {
   "id": "CTL-PT-001",
   "name": "Personal data inventory",
   "statement": "Every in-scope system that processes personal data is recorded with its purpose, categories, processor and storage location in the record of processing activities, reviewed at least every {ropa_review_period}.",
   "behavior": "DETECTIVE",
   "owner": "Data protection officer",
   "firstM": "M4",
   "domainGroup": "Data protection and AI",
   "parameters": "ropa_review_period = 12 months.",
   "iso": "A.5.34",
   "nist": "PT-3 (to verify: PM-5(1))",
   "nis2": "n/a (GDPR Art. 30)",
   "annexA": [
    {
     "code": "A.5.34",
     "verify": false
    }
   ],
   "overview": {
    "SAAS": "SD/S 1>3",
    "AZP": "C/S 1>4",
    "AZW": "C/S 0>3",
    "AWS": "--",
    "ONP": "C/S 1>3",
    "LEG": "C/S 1>2"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "SaaS applications recorded in the record of processing with processor agreement and transfer basis",
     "notes": "Processor role is PROVIDER; customer is the controller.",
     "state": "impl",
     "impl": {
      "id": "IMP-PT-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-PT-001",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missing",
      "unknown": "application unclassified",
      "pass": "every SaaS with personal data has an up-to-date record and agreement"
     },
     "evidence": "Record of processing; contract register",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Data-classification tags and Purview scanning for personal data stores",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-PT-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-PT-002",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unrecorded store",
      "unknown": "scan not run",
      "pass": "every store holding personal data is in the record"
     },
     "evidence": "Purview scan results; record of processing",
     "maxAge": "P30D",
     "stageNow": 1,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Workload privacy review in the delivery process; tags for data categories",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-PT-003",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-PT-003",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missing",
      "unknown": "not reviewed",
      "pass": "workload record complete"
     },
     "evidence": "Privacy review record",
     "maxAge": "P365D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "No implementation record yet; Macie-style discovery to be assessed",
     "notes": "Empty cell: work item. Work item for M4.",
     "state": "empty",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "File-share and database discovery tooling plus owner attestation",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-PT-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-PT-004",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "missing",
      "unknown": "none",
      "pass": "attestation in period"
     },
     "evidence": "Discovery report; attestation",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 3
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "Manual data mapping of legacy databases",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-PT-005",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PARTIAL"
     },
     "test": {
      "id": "TST-PT-005",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "missing",
      "unknown": "none",
      "pass": "data map signed in period"
     },
     "evidence": "Signed data map",
     "maxAge": "P365D",
     "stageNow": 1,
     "stageTarget": 2
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-PM-001",
   "name": "AI system inventory",
   "statement": "Every AI system in use or under development, including AI features embedded in SaaS, is recorded with its role (provider or deployer), purpose, model, data categories and risk class.",
   "behavior": "DETECTIVE",
   "owner": "Head of AI governance (role to define)",
   "firstM": "M4",
   "domainGroup": "Data protection and AI",
   "parameters": "Risk classes per the AI governance policy.",
   "iso": "none direct (A.5.9 covers assets generally)",
   "nist": "PM-5 (to verify)",
   "nis2": "n/a (AI Act obligations: see 0.4)",
   "annexA": [],
   "overview": {
    "SAAS": "SD/S 0>3",
    "AZP": "C/S 0>4",
    "AZW": "C/S 0>3",
    "AWS": "--",
    "ONP": "C/S 0>2",
    "LEG": "n/a"
   },
   "cells": {
    "SAAS": {
     "env": "SAAS",
     "mechanism": "Embedded AI features (for example assistants in office suites) identified from vendor release notes, admin settings and the CASB",
     "notes": "AI provider roles follow CSA AICM (Model Provider, Application Provider, Orchestrated Service Provider, AI Customer, CSP).",
     "state": "impl",
     "impl": {
      "id": "IMP-PM-001",
      "party": "SHARED_DEPENDENT",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-PM-001",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "enabled and unrecorded",
      "unknown": "admin setting not exposed",
      "pass": "every enabled AI feature is in the inventory with a risk class"
     },
     "evidence": "Tenant AI feature settings; CASB; inventory",
     "maxAge": "P30D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AZP": {
     "env": "AZP",
     "mechanism": "Azure AI services discovered through Resource Graph resource types; tagging policy",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-PM-002",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-PM-002",
      "method": "TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "unrecorded resource",
      "unknown": "resource type not covered",
      "pass": "every AI resource has an inventory record"
     },
     "evidence": "Azure Resource Graph; inventory",
     "maxAge": "P1D",
     "stageNow": 0,
     "stageTarget": 4
    },
    "AZW": {
     "env": "AZW",
     "mechanism": "Application teams register models and AI use in the delivery process",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-PM-003",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-PM-003",
      "method": "EXAMINE > TEST",
      "aalNow": "AAL0",
      "aalDesigned": "AAL2",
      "fail": "undeclared use found",
      "unknown": "not reviewed",
      "pass": "workload AI use declared and recorded"
     },
     "evidence": "Delivery checklist; inventory",
     "maxAge": "P90D",
     "stageNow": 0,
     "stageTarget": 3
    },
    "AWS": {
     "env": "AWS",
     "mechanism": "No implementation record yet; discovery of managed AI services to be defined",
     "notes": "Empty cell: work item. Work item for M4.",
     "state": "empty",
     "stageNow": 0,
     "stageTarget": 3
    },
    "ONP": {
     "env": "ONP",
     "mechanism": "Self-hosted models registered through the same process; GPU hosts in the CMDB",
     "notes": "",
     "state": "impl",
     "impl": {
      "id": "IMP-PM-004",
      "party": "CUSTOMER",
      "origin": "SYSTEM_SPECIFIC",
      "approach": "PRIMARY",
      "status": "PLANNED"
     },
     "test": {
      "id": "TST-PM-004",
      "method": "EXAMINE",
      "aalNow": "AAL0",
      "aalDesigned": "AAL1",
      "fail": "unrecorded",
      "unknown": "none",
      "pass": "each model host recorded"
     },
     "evidence": "CMDB; inventory",
     "maxAge": "P90D",
     "stageNow": 0,
     "stageTarget": 2
    },
    "LEG": {
     "env": "LEG",
     "mechanism": "N/A: No AI components expected; confirmed by inventory attestation and re-checked on every change",
     "notes": "implementation_status = NOT_APPLICABLE after an approved determination",
     "state": "na",
     "stageNow": null,
     "stageTarget": null
    }
   },
   "source": "Document F"
  },
  {
   "id": "CTL-PM-002",
   "name": "Information security policy framework",
   "statement": "The information security policy, the topic-specific policies (including the acceptable use and handling rules for each level of {classification_scheme}) and the operating procedures for security-relevant activities, both for in-scope systems and organization-wide (for example screening, physical entry and evidence handling) and including every procedure on the {required_procedures} list, are approved by {policy_approver}, published to the personnel and {external_parties} they apply to, with each policy acknowledged by them within {acknowledgement_period} of the person starting, of publication or of a significant change, and reviewed at least every {policy_review_period} and after a significant change.",
   "behavior": "PREVENTIVE",
   "owner": "Chief information security officer",
   "firstM": null,
   "domainGroup": "Governance and assurance",
   "parameters": "policy_approver = top management for the information security policy; the CISO or the manager who owns the topic for topic-specific policies; the System owner for System procedures and the process owner for organization-wide procedures; policy_review_period = 12 months; acknowledgement_period = 30 days; classification_scheme = as in CTL-RA-001; required_procedures = the list of required procedures kept in the register, covering at least backup and restore, incident handling, evidence collection, media handling, log review, change deployment, and restart and recovery for Systems classified high availability; external_parties = contractors, consultants and suppliers with access to in-scope information, who acknowledge through agreement terms that reference the policies that apply to them",
   "iso": "A.5.1; A.5.10; A.5.37",
   "nist": "PM-1; PL-4; the -1 \"Policy and Procedures\" control of every family except PM (AC-1 to SR-1); SA-5",
   "nis2": "(a); (i)",
   "annexA": [
    {
     "code": "A.5.1",
     "verify": false
    },
    {
     "code": "A.5.10",
     "verify": false
    },
    {
     "code": "A.5.37",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide: one record, no per-environment cells. System procedures are entries in the same register, linked to their System; they do not get environment cells.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PM-003",
   "name": "Security roles and responsibilities",
   "statement": "The role catalog is approved by {role_approver} and every information security role in it, including a named information security lead who reports to {role_approver}, the roles the policy set requires, and the owner of every Enterprise Control, every in-scope System and every open Risk, has its responsibilities documented and is assigned to a named person who has acknowledged them; a role left vacant by a leaver or mover is reassigned within {role_reassignment_period}; and the catalog is reviewed at least every {role_review_period} and after a significant change to the organization or a significant incident.",
   "behavior": "PREVENTIVE",
   "owner": "Chief information security officer",
   "firstM": null,
   "domainGroup": "Governance and assurance",
   "parameters": "role_approver = top management; role_reassignment_period = 30 days; role_review_period = 12 months",
   "iso": "A.5.2",
   "nist": "PM-2; PS-9; PM-29",
   "nis2": "(a)",
   "annexA": [
    {
     "code": "A.5.2",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-AC-005",
   "name": "Role-based access and segregation of duties",
   "statement": "Access to in-scope systems is granted only through roles in a role model whose permissions are approved by {role_model_approver} on least privilege, need-to-know and need-to-use, or through a direct grant recorded in {access_exception_register}; the role model and {sod_matrix} are reviewed at least every {role_model_review_period}; and the conflicting duties listed in {sod_matrix}, both role combinations in systems and steps of business workflows such as raising and approving a payment, are blocked by the system or workflow, or detected within {sod_detection_period} and then removed, or covered by a compensating control recorded in {access_exception_register}, within {sod_resolution_period}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of identity and access management",
   "firstM": null,
   "domainGroup": "Identity and access",
   "parameters": "role_model_approver = the System owner for the System's roles, the information owner for business data roles; role_model_review_period = 12 months; sod_matrix = the segregation-of-duties matrix, approved by the CISO with the business process owners; access_exception_register = the access exception register, where each entry (a direct grant, or a compensating control such as independent review of the conflicting activity) has a reason, is approved by the System owner, and expires after at most 12 months unless re-approved; sod_detection_period = 7 days; sod_resolution_period = 30 days",
   "iso": "A.5.3; A.5.15",
   "nist": "AC-3 (incl. AC-3(7)); AC-5; AC-6",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.5.3",
     "verify": false
    },
    {
     "code": "A.5.15",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "environmentsNote": "All six columns. SaaS and the Azure columns via Entra roles and vendor RBAC; AWS via IAM Identity Center permission sets; on-premises via Active Directory groups; Legacy via native roles, often COMPENSATING (a conflict report run at least every {sod_detection_period}, with direct grants in {access_exception_register}). In every column, application-level roles of the System's software are part of the role model, and role membership may be assigned by rule (dynamic groups, attribute tags) if the rule is part of the approved role model.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SI-002",
   "name": "Threat intelligence",
   "statement": "The organization keeps active contact with the special interest groups, forums and CSIRTs listed in {interest_groups} (current membership or a named contact) and keeps an approved list of threat intelligence sources {ti_sources}, both confirmed at least every {contact_review_period}; every {ti_item} from these sources is triaged with a recorded relevance decision within {ti_triage_sla} of receipt (within {urgent_ti_sla} for items that meet {urgent_criteria}); and each relevant item has a recorded detection, vulnerability, security test or risk action, or for strategic items a briefing to management and the affected risk owners, within {ti_action_sla} of receipt (within {urgent_ti_sla} for urgent items).",
   "behavior": "PROACTIVE",
   "owner": "Head of security operations",
   "firstM": null,
   "domainGroup": "Logging and detection",
   "parameters": "interest_groups = national CSIRT, sector ISAC, a regional security forum; ti_sources = interest_groups, vendor security advisories, commercial threat feed; contact_review_period = 12 months; ti_item = an advisory, alert or threat report (indicator feeds count as triaged when they are ingested automatically into the detection or blocking tools under an approved ingestion rule); ti_triage_sla = 5 working days; urgent_criteria = an actively exploited vulnerability in technology the organization uses, or a threat targeting the organization or its sector; urgent_ti_sla = 1 working day; ti_action_sla = 10 working days",
   "iso": "A.5.6; A.5.7",
   "nist": "SI-5; PM-16; PM-15",
   "nis2": "(a); (e); Art. 29 (voluntary cybersecurity information-sharing arrangements) supports the A.5.6 half",
   "annexA": [
    {
     "code": "A.5.6",
     "verify": false
    },
    {
     "code": "A.5.7",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide process; the resulting actions land in the per-environment cells of CTL-AU-002, CTL-VR-001, CTL-VR-002 and CTL-SC-007.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SA-001",
   "name": "Security requirements in projects and acquisitions",
   "statement": "Every project is screened at start against {project_screening_criteria} and the result is recorded, and every project in scope (a new or changed system, but also process, facility, supplier and organizational changes) names who is responsible for security in the project, records at start a risk assessment and security requirements derived from {security_requirements_baseline} and approved by the business or information owner, reviews the risk assessment at each phase gate of the project method and when the project's scope changes, and passes a security gate before go-live or completion in which every requirement is met or has a time-limited exception approved by {exception_approver}; outside projects, every application acquisition records approved security requirements and passes the same gate before use, and application changes that meet {security_relevant_change_criteria} record their security requirements as acceptance criteria, which are checked before release and referenced in the change record of CTL-CM-003.",
   "behavior": "PREVENTIVE",
   "owner": "{project_method_owner}",
   "firstM": null,
   "domainGroup": "Governance and assurance",
   "parameters": "project_screening_criteria = the project start checklist: processes personal data or information at or above the classification level set under CTL-RA-001; changes a System in scope; gives a supplier access to information or systems; changes a facility that holds information or systems; changes a security role or responsibility. security_requirements_baseline = the System's applicable Controls in this app plus the application security requirements catalog (identity and access, data protection by classification, logging, input validation, legal and contractual requirements, and for transactional services authentication, integrity, non-repudiation and confidentiality of transactions). exception_approver = the business owner, and the CISO for residual risk above the risk appetite; exceptions expire after at most 12 months. security_relevant_change_criteria = changes to authentication, authorization, data flows, external interfaces, the classification of the data processed, or a new third-party component. project_method_owner = organization-defined: the role that owns the project method (for example the head of the project management office).",
   "iso": "A.5.8; A.8.26",
   "nist": "SA-3; SA-4; RA-3",
   "nis2": "(e)",
   "annexA": [
    {
     "code": "A.5.8",
     "verify": false
    },
    {
     "code": "A.8.26",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "environmentsNote": "Per System and project rather than per environment: the gate runs once per project or application acquisition, and the acceptance criteria check runs once per security-relevant release.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PS-004",
   "name": "Return of assets",
   "statement": "Assets issued to a person (devices, tokens, smartcards, keys, badges, paper files, specialist equipment) are recorded against the holder in the asset register, and within {asset_return_sla} of the end of their employment, contract or agreement, or of a role change for assets their line manager confirms the new role no longer needs, each asset is returned or, if not recovered, recorded as lost and neutralised (wiped, revoked or rekeyed), and organizational information on their personally owned devices is removed by selective wipe, as shown by reconciling HR and contractor end and mover events against the asset register every {asset_reconciliation_period}.",
   "behavior": "CORRECTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Asset and configuration",
   "parameters": "asset_return_sla = the last working day; 5 working days after it where the asset is returned by courier; asset_reconciliation_period = 1 month",
   "iso": "A.5.11",
   "nist": "PS-4; PS-5; PS-7",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.5.11",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide, evidenced by the asset register, which also records keys, badges and enrolled personal devices against the holder, and by HR and contractor end and mover events; wipe, selective wipe and badge revocation records come from endpoint management and the physical access system of each site or environment.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-RA-001",
   "name": "Information classification and labelling",
   "statement": "Every in-scope system and information repository has a classification under the approved scheme {classification_scheme}, assigned and confirmed by its information owner, based on the confidentiality, integrity and availability needs of the information and the requirements of relevant interested parties, legal and contractual ones included, at least every {classification_review_period} and when its content or use changes; information in each repository, electronic or physical, is labelled under the labelling procedure {labelling_procedure}, and fewer than {unlabelled_tolerance} of the non-exempt items created in it in the last {label_sample_window} are unlabelled; and any item found by content inspection to fall within {dlp_scope} that is unlabelled or labelled below the level its content requires counts as a failure, not as part of the tolerance.",
   "behavior": "PREVENTIVE",
   "owner": "Head of information management (role to define)",
   "firstM": null,
   "domainGroup": "Asset and configuration",
   "parameters": "classification_scheme = the Sensitivity Level scale (Public, Internal, Sensitive, Highly Sensitive, Critical Sensitivity) for confidentiality, with Impact Levels (Low to Critical) for integrity and availability, as declared on each System and on each Information Type; classification_review_period = 12 months; labelling_procedure = labels named after the five Sensitivity Levels: sensitivity labels with an automatic default label in Microsoft 365, classification tags on cloud resources enforced by policy, a printed or physical marking on paper documents and removable media; Public information exempt; unlabelled_tolerance = 5%, for information below the DLP scope only; label_sample_window = 90 days; dlp_scope = as in CTL-SC-005 (Sensitive and above on the Sensitivity Level scale)",
   "iso": "A.5.12; A.5.13",
   "nist": "RA-2; MP-3; AC-16",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.5.12",
     "verify": false
    },
    {
     "code": "A.5.13",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "environmentsNote": "SaaS (sensitivity labels), Azure platform and workload and AWS (classification tags on resources, enforced by policy), on-premises (file server classification, often COMPENSATING), Legacy (COMPENSATING: classification recorded at System level, and access restricted to the System's level, where content cannot carry labels).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SC-005",
   "name": "Information transfer and data leakage prevention",
   "statement": "The transfer rules {transfer_rules} set the approved channels and recipients for each classification level, for electronic, physical-media and verbal transfer, and are reviewed at least every {transfer_rules_review_period}; every recurring or bulk transfer of in-scope information to or from an external party is recorded in the transfer register with its approved channel and the agreement whose terms cover {transfer_terms}; data leakage prevention on {dlp_channels} blocks {dlp_block_scope} information, unless an approved exception applies, and alerts on other {dlp_scope} information, identified by label or by content inspection, when it is sent to a destination or over a channel that the transfer rules do not allow for its level; and every alert is triaged within {dlp_triage_sla}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of security operations",
   "firstM": null,
   "domainGroup": "Protection",
   "parameters": "transfer_rules = the topic-specific policy on information transfer; transfer_rules_review_period = 12 months, and when channels or the classification scheme change; transfer_terms = protection per classification level, permitted recipients and onward transfer, traceability, incident notification; dlp_channels = email, web upload, collaboration and external sharing, endpoint (removable media, print, personal cloud sync); dlp_block_scope = the highest level of the classification scheme; dlp_scope = Sensitive and above on the Sensitivity Level scale; dlp_triage_sla = 1 working day",
   "iso": "A.5.14; A.8.12",
   "nist": "SC-7(10); AC-4; CA-3",
   "nis2": "(i); (j)",
   "annexA": [
    {
     "code": "A.5.14",
     "verify": false
    },
    {
     "code": "A.8.12",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "environmentsNote": "SaaS (Microsoft Purview DLP, including endpoint DLP), on-premises (mail and web gateway DLP), Azure platform and AWS (DLP on storage and data services), Azure workload (inherited), Legacy (COMPENSATING: no content inspection; server egress filtering in CTL-SC-007 and the transfer register).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SR-002",
   "name": "Cloud service security",
   "statement": "Every in-scope cloud service is acquired only after a security review against {cloud_selection_criteria}, has an agreement that confirms its data processing and storage locations and obliges the provider to notify security incidents and changes that affect security (including new subprocessors or processing locations), has a recorded split of security responsibilities between provider and customer for each applicable Enterprise Control, has its customer-side configuration in the scope of the configuration baseline of CTL-CM-001, and has an exit plan that is reviewed at least every {exit_review_period}; when a service is exited, data export, revocation of access and provider-confirmed deletion are completed and recorded.",
   "behavior": "PROACTIVE",
   "owner": "Head of procurement and vendor risk",
   "firstM": null,
   "domainGroup": "Supplier and provider assurance",
   "parameters": "cloud_selection_criteria = the cloud criteria in the cloud services policy (single sign-on with the corporate identity provider, encryption at rest, security log export, a current assurance record under CTL-SR-001); exit_review_period = 24 months, and at contract renewal",
   "iso": "A.5.23",
   "nist": "SR-5 (acquisition against cloud selection criteria and contract terms); SA-9 (responsibility split; SA-9(5) data location); SA-4 (security terms in the agreement); SR-8 (provider notification of incidents); no direct control for exit planning",
   "nis2": "(d); (e); Art. 21(3)",
   "annexA": [
    {
     "code": "A.5.23",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "environmentsNote": "SaaS: C (per service). Azure platform and AWS: C (the platform agreement, exit plan and responsibility split). Azure workload: inherited from Azure platform, plus its own review for each additional PaaS or marketplace service. n/a on-premises and Legacy.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-IR-003",
   "name": "Post-incident review and evidence handling",
   "statement": "Every security incident of severity {pir_severity} or higher has a post-incident review within {pir_deadline} of its closure, the other security incidents are reviewed together for trends and recurring causes at least every {incident_trend_review_interval}, each review records whether the risk assessment, the incident procedures or awareness training must change and its actions are tracked to closure with an owner and a due date, and every security incident flagged, at triage or later in handling, as possibly leading to legal or disciplinary action has its evidence identified, collected and preserved under the evidence handling procedure, with its integrity protected and a recorded chain of custody until the related matter is closed.",
   "behavior": "CORRECTIVE",
   "owner": "Head of security operations",
   "firstM": null,
   "domainGroup": "Incident management",
   "parameters": "pir_severity = high; pir_deadline = 10 working days; incident_trend_review_interval = quarterly",
   "iso": "A.5.27; A.5.28",
   "nist": "IR-4 (c, lessons learned); IR-8; AU-10(3) (to verify: nearest control; no Rev. 5 control covers evidence collection directly)",
   "nis2": "(b)",
   "annexA": [
    {
     "code": "A.5.27",
     "verify": false
    },
    {
     "code": "A.5.28",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide process. Evidence sources differ per environment (Sentinel, CloudTrail, EDR, on-premises SIEM), which Document F's logging controls already cover.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CP-003",
   "name": "Security during disruption",
   "statement": "Every in-scope system has disruption procedures that keep a defined minimum security baseline in force in emergency and degraded operation, with a named compensating measure for each baseline control that may become unavailable; the baseline includes at least emergency and break-glass access that does not depend on the identity or MFA services the disruption may take down and is authenticated, logged and reviewed within {break_glass_review_sla} of each use, and collection of and alerting on security events during failover and recovery, kept or covered by their named compensating measure; and the procedures are exercised at least every {disruption_exercise_interval} in a recovery test, a failover test or a tabletop exercise that includes a break-glass sign-in whose events are confirmed in security monitoring.",
   "behavior": "PROACTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Resilience",
   "parameters": "disruption_exercise_interval = 12 months for systems at or above {availability_class} (as in CTL-CP-005, where availability_class = high), 24 months otherwise; break_glass_review_sla = 2 working days",
   "iso": "A.5.29",
   "nist": "CP-2; CP-4; AC-2; SI-4",
   "nis2": "(c)",
   "annexA": [
    {
     "code": "A.5.29",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "environmentsNote": "All six. Break-glass accounts per platform (Entra, AWS root and break-glass roles, Active Directory), evidenced by the identity team; monitoring by CTL-AU-002, evidenced by security operations. The exercise can be held together with the restore test of CTL-CP-002 or the failover test of CTL-CP-005, so there is one evidence trail.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PM-004",
   "name": "Legal, regulatory and contractual obligations",
   "statement": "The legal, statutory, regulatory and contractual information security requirements that apply to the organization and to its in-scope systems, in each country where it operates or its information is processed, including rules on the use, import and export of cryptography, are recorded in the obligations register with the approach to meet each one and who is responsible for it; the register is updated within {obligations_update_period} of a law or regulation that applies being adopted or changed, or a contract with security requirements being signed or amended, and reviewed at least every {obligations_review_period}.",
   "behavior": "DETECTIVE",
   "owner": "Head of legal and compliance",
   "firstM": null,
   "domainGroup": "Governance and assurance",
   "parameters": "obligations_update_period = 30 days; obligations_review_period = 12 months",
   "iso": "A.5.31",
   "nist": "PM-1 and the -1 policy and procedure control of each other family, partial (NIST's ISO/IEC 27001:2013 crosswalk maps the predecessor A.18.1.1 to all -1 controls); SC-13 for cryptography regulation (predecessor A.18.1.5) (to verify)",
   "nis2": "no direct point (NIS2 and its national transposition, such as Cybersäkerhetslagen, are entries in the register)",
   "annexA": [
    {
     "code": "A.5.31",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CM-006",
   "name": "Intellectual property rights",
   "statement": "Software, open-source components and third-party content used in in-scope systems are acquired from legitimate sources with proof of entitlement kept and are used within their licence terms: licence use is reconciled with entitlements at least every {licence_reconciliation_period} and every shortfall is closed, by buying licences or removing use, within {licence_shortfall_sla}; open-source licences are checked in the build pipeline against {oss_licence_policy}, and a disallowed licence blocks release; and the organization's own intellectual property held in or produced by in-scope systems (source code, designs, documentation and published material) is marked as IP-protected, with its owner, in the asset inventory of CTL-CM-002 and is released outside the organization only under licence terms approved by {ip_release_approver}.",
   "behavior": "DETECTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Asset and configuration",
   "parameters": "licence_reconciliation_period = 12 months; licence_shortfall_sla = 30 days; oss_licence_policy = the approved open-source licence list (permissive licences allowed, strong copyleft only with legal approval); ip_release_approver = legal and compliance for open-source and public releases, the System owner for documentation shared with customers",
   "iso": "A.5.32",
   "nist": "CM-10; CM-10(1); no direct control for protecting own intellectual property",
   "nis2": "no direct point; (i) asset management, for the licence inventory",
   "annexA": [
    {
     "code": "A.5.32",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "environmentsNote": "SaaS (admin portal licence counts), on-premises and the endpoint fleet (software inventory of CTL-CM-002), Azure and AWS (marketplace and bring-your-own licences), build pipelines (open-source licence scan); own IP: IP-protected marking in the asset inventory of CTL-CM-002, and releases through the source platform and publishing channels.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SI-003",
   "name": "Records retention and information deletion",
   "statement": "Every category of records held in in-scope systems, on paper or in physical archives has a retention period in the approved retention schedule {retention_schedule}, based on the requirements recorded under CTL-PM-004 and on business needs; records are kept for that period, protected against loss, falsification and unauthorized deletion, with access and release limited to what their classification allows, and kept readable; when the period ends, or on a valid deletion request, they are deleted or destroyed by a method suited to their classification within {deletion_sla}, and from backups when that backup's retention expires (and again after any restore), unless a legal hold or another retention requirement applies, and evidence of each deletion is kept, including from service providers; other in-scope information (exports, caches, uploads, temporary files; test data is CTL-SA-004) is deleted when no longer needed and at the latest after {temporary_data_max_age}; and printed in-scope information, records and other printouts alike, is disposed of only through locked confidential-waste containers or shredders that meet {paper_destruction_standard}, with a certificate of destruction kept for each collection by a shredding service.",
   "behavior": "CORRECTIVE",
   "owner": "Head of information management (role to define)",
   "firstM": null,
   "domainGroup": "Data protection and AI",
   "parameters": "retention_schedule = the approved records retention schedule, one entry per records category; deletion_sla = 30 days; temporary_data_max_age = 90 days; paper_destruction_standard = cross-cut shredding to DIN 66399 P-4 for Sensitive and P-5 for Highly Sensitive and above, on site or by a certified shredding service that empties the containers and issues a certificate of destruction for each collection. Accepted deletion evidence: deletion log, destruction certificate, provider confirmation, or the retention or lifecycle policy with its execution record",
   "iso": "A.5.33; A.8.10",
   "nist": "SI-12; SI-12(3); MP-6 (paper)",
   "nis2": "(i) (asset management); GDPR Art. 5(1)(e) and Art. 17 for personal data",
   "annexA": [
    {
     "code": "A.5.33",
     "verify": false
    },
    {
     "code": "A.8.10",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION_AND_ENVIRONMENT",
   "environmentsNote": "SaaS (retention policies), Azure and AWS (lifecycle and immutability policies on storage), on-premises (backup and archive platform), Legacy (often COMPENSATING: manual deletion runs). Paper and physical archives: the single Organization cell (README decision 1). Paper disposal: the confidential-waste containers and the shredding service's certificates of destruction, held by facilities as evidence holder.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CA-001",
   "name": "Independent review of information security",
   "statement": "The information security management system and the implementation of its controls (people, processes and technologies) are reviewed by a competent party independent of the area under review, the management system as a whole at least every {independent_review_interval} and every control at least once every {control_coverage_cycle}, and also after each {significant_change_trigger}; the results are reported to {review_recipient}, and every nonconformity found is tracked to closure.",
   "behavior": "DETECTIVE",
   "owner": "Head of internal audit",
   "firstM": null,
   "domainGroup": "Governance and assurance",
   "parameters": "independent_review_interval = 12 months; control_coverage_cycle = 12 months (the app's \"due for audit\" rule), or a longer risk-based cycle the organization sets; significant_change_trigger = a change of ISMS scope, a reorganization, merger or acquisition, an incident classified at the highest severity under CTL-IR-001, or a new law or regulation recorded under CTL-PM-004 that changes the security requirements; review_recipient = top management (the management body under NIS2 Art. 20)",
   "iso": "A.5.35",
   "nist": "CA-2; CA-2(1); CA-5",
   "nis2": "(f); Art. 20 (management accountability) applies as well",
   "annexA": [
    {
     "code": "A.5.35",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CA-003",
   "name": "Compliance with policies",
   "statement": "At least every {compliance_check_interval}, every people manager, for the personnel they lead, and the owner of every Enterprise Control and in-scope System, for that control or System, checks that the policies, rules and standards in the CTL-PM-002 policy framework that apply to them are followed and records the result; each deviation is either recorded with its cause, an owner and a due date and tracked until the fix is verified as effective, or accepted as an exception by its Risk owner with an expiry of at most {exception_max_duration}; and the results are reported to {compliance_report_recipients} at least every {compliance_check_interval}.",
   "behavior": "DETECTIVE",
   "owner": "Chief information security officer",
   "firstM": null,
   "domainGroup": "Governance and assurance",
   "parameters": "compliance_check_interval = 6 months; exception_max_duration = 12 months; compliance_report_recipients = ISMS management review and the head of internal audit",
   "iso": "A.5.4; A.5.36",
   "nist": "CA-7; CA-2; CA-5",
   "nis2": "(f); Art. 20(1) (management bodies oversee implementation) applies as well",
   "annexA": [
    {
     "code": "A.5.4",
     "verify": false
    },
    {
     "code": "A.5.36",
     "verify": false
    }
   ],
   "source": "Local proposal (#221)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide; managers drawn from the HR system's reporting lines. Technical compliance of in-scope resources with their configuration baseline is tested by the drift detection of CTL-CM-001 and counts as the check for that baseline.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PS-001",
   "name": "Personnel screening and terms of employment",
   "statement": "Every employee and contractor is screened to the level {screening_level} required for their role and signs terms of employment or engagement that state their own and the organization's information security responsibilities and the acceptable use rules, both before their start date and before any account of theirs is enabled; people in roles marked sensitive are screened again at least every {rescreening_interval}; and anyone moving into a role that needs a higher screening level is screened to that level before the move.",
   "behavior": "PREVENTIVE",
   "owner": "Head of human resources",
   "firstM": null,
   "domainGroup": "People",
   "parameters": "screening_level = set per role by its risk designation: identity, right to work and references for all roles; for roles marked sensitive (privileged access, security roles, finance), also criminal record and credit checks where the law allows; rescreening_interval = 5 years",
   "iso": "A.6.1; A.6.2",
   "nist": "PS-3; PS-2; PS-6; PS-7",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.6.1",
     "verify": false
    },
    {
     "code": "A.6.2",
     "verify": false
    }
   ],
   "source": "Local proposal (#222)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide, evidenced by the HR or contractor record of each person (screening result and date, signed terms, start date and role changes; for contractors provided by a supplier, the supplier's screening confirmation is attached to that record), compared with the date each account was enabled in the identity provider.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PS-002",
   "name": "Confidentiality and non-disclosure agreements",
   "statement": "The confidentiality and non-disclosure agreement templates for personnel and external parties set out {nda_required_terms} and are reviewed at least every {nda_review_period} and when the classification scheme under CTL-RA-001 changes or a law or regulation recorded under CTL-PM-004 that sets confidentiality requirements is adopted or changed, with each review recording which template versions stay in force; and every person and external party in {nda_scope} holds an agreement on a version in force, signed before they were granted access, or, where a review withdrew the version they signed, re-signed within {nda_resign_period} of that review.",
   "behavior": "PREVENTIVE",
   "owner": "Head of legal and compliance",
   "firstM": null,
   "domainGroup": "People",
   "parameters": "nda_required_terms = the information to be protected; permitted use; duration, including the obligations that continue after the agreement or employment ends; return or destruction of information at the end; ownership of information and intellectual property; notification of unauthorised disclosure; the right to audit compliance; the actions on breach; nda_review_period = 24 months; nda_scope = all employees and contractors, and every consultant, supplier and other external party with access to in-scope information above Public on the Sensitivity Level scale; an external party that is an organization signs for itself and binds the personnel it gives access; nda_resign_period = 90 days for personnel; the next contract renewal, and at most 12 months, for external parties",
   "iso": "A.6.6",
   "nist": "PS-6; PS-6(3)",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.6.6",
     "verify": false
    }
   ],
   "source": "Local proposal (#222)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide, evidenced by the HR system and the contract register.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PS-003",
   "name": "Disciplinary process",
   "statement": "A formal, graduated disciplinary process for violations of the policies in the CTL-PM-002 policy framework is itself a policy in that framework and acts only on a confirmed violation, with a response that weighs the violation's nature, gravity and consequences, intent, whether it is repeated and whether the person was trained, within the legal and contractual requirements that apply; {sanction_notification_recipients} are told within {sanction_notification_period} when the process is started against a person; and every violation by an employee or contractor that is confirmed in an incident case under CTL-IR-001, a deviation under CTL-CA-003, a nonconformity under CTL-CA-001 or an HR case has a recorded disciplinary decision within {disciplinary_decision_sla} of being confirmed.",
   "behavior": "CORRECTIVE",
   "owner": "Head of human resources",
   "firstM": null,
   "domainGroup": "People",
   "parameters": "sanction_notification_recipients = the CISO and the head of identity and access management; sanction_notification_period = 1 working day; disciplinary_decision_sla = 30 days",
   "iso": "A.6.4",
   "nist": "PS-8",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.6.4",
     "verify": false
    }
   ],
   "source": "Local proposal (#222)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide (HR case records, checked against the incident cases of CTL-IR-001, the deviations of CTL-CA-003 and the nonconformities of CTL-CA-001).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-AT-001",
   "name": "Security awareness and training",
   "statement": "All personnel, including members of the management body, and relevant external parties (contractors, temporary staff) complete security awareness training within {onboarding_training_deadline} of joining, and the training for their role within {onboarding_training_deadline} of joining or taking up the role, and repeat both at least every {training_interval} (role training, for example: the management body on identifying cybersecurity risks and assessing risk-management practices, reception and facilities staff on visitors and physical information, administrators on their privileged duties, holders of security roles under CTL-PM-003 on those roles); the content is reviewed at least every {training_interval} against the current policies and the training actions raised under CTL-IR-003; and anyone who misses a deadline is followed up with the person and their manager when it passes, and no one is overdue by more than {max_overdue_period}.",
   "behavior": "PREVENTIVE",
   "owner": "Chief information security officer",
   "firstM": null,
   "domainGroup": "People",
   "parameters": "onboarding_training_deadline = 30 days; training_interval = 12 months; max_overdue_period = 30 days",
   "iso": "A.6.3",
   "nist": "AT-2; AT-3; AT-4",
   "nis2": "(g); Art. 20(2) (management body training) applies as well",
   "annexA": [
    {
     "code": "A.6.3",
     "verify": false
    }
   ],
   "source": "Local proposal (#222)",
   "scope": "ORGANIZATION",
   "environmentsNote": "Organization-wide (learning platform).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-AC-006",
   "name": "Remote working and remote access",
   "statement": "Interactive remote access to in-scope systems, as permitted by the remote working rules {remote_working_rules}, is allowed only through {remote_access_methods} and only from managed devices that meet {device_compliance_policy}; access by any other path or device is blocked.",
   "behavior": "PREVENTIVE",
   "owner": "Head of end-user computing (role to define)",
   "firstM": null,
   "domainGroup": "Identity and access",
   "parameters": "remote_working_rules = the topic-specific policy on remote working (who may work remotely and from where, screen privacy, home network, printing and paper) (lifecycle and acknowledgement tested under CTL-PM-002); remote_access_methods = Entra ID sign-in with Conditional Access for SaaS and Azure, the corporate VPN with device posture check for on-premises and the jump server of CTL-AC-001 for Legacy; no other inbound remote access path; device_compliance_policy = organization devices, including those issued to external parties, enrolled in Intune and compliant (encryption, supported OS version, EDR active); personal devices only when enrolled in Intune and compliant, never through the VPN or the jump server, and never with app protection alone; enforced by Conditional Access and the VPN posture check; exceptions: the break-glass accounts of CTL-CP-003, monitored as for CTL-AC-001 and CTL-IA-001, each use reviewed under CTL-CP-003",
   "iso": "A.6.7",
   "nist": "AC-17; AC-19; AC-20; PE-17",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.6.7",
     "verify": false
    }
   ],
   "source": "Local proposal (#222)",
   "environmentsNote": "SaaS and the Azure columns (Conditional Access requiring a compliant device), on-premises (VPN with device posture check), AWS (access through IAM Identity Center federated to Entra, so the same Conditional Access applies; people have no IAM users with long-term access keys), Legacy (COMPENSATING: VPN plus the jump server of CTL-AC-001). Evidence: Conditional Access and VPN configuration, and sign-in, VPN and jump server logs showing no successful interactive remote access from an unmanaged or non-compliant device other than the listed exceptions.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PE-001",
   "name": "Physical perimeter and entry control",
   "statement": "Every site the organization occupies that houses in-scope systems or information has a site zone plan that sets its perimeter and zones (offices, secure areas, delivery and loading areas); every unsecured opening in the perimeter or a zone boundary, and every outside sign of what a secure area holds, found at the site inspection at least every {perimeter_inspection_interval} is fixed within {perimeter_finding_sla}; entry to each zone is restricted to authorized persons by {entry_mechanism}; badges and keys are issued only on the recorded approval of the zone owner and recorded against the holder; visitors are identified on arrival and escorted beyond reception; entries of personnel and visitors are recorded and the records kept for {entry_log_retention}; and the access list of every zone is reviewed at least every {physical_access_review_period}, with access no longer needed removed.",
   "behavior": "PREVENTIVE",
   "owner": "Head of facilities",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "perimeter_inspection_interval = 12 months, and after building work (the same walk-through as the CTL-PE-007 siting inspection); perimeter_finding_sla = 30 days, and an opening into a secure area is closed or guarded the same day; entry_mechanism = personal badge plus PIN for secure areas, personal badge for offices, no shared door codes; entry_log_retention = 12 months; physical_access_review_period = 90 days for secure areas, 12 months for other zones",
   "iso": "A.7.1; A.7.2; A.7.3",
   "nist": "PE-3; PE-2; PE-8 (a)",
   "nis2": "(i) (access control policies, for physical access); the Art. 21(2) chapeau (an all-hazards approach that protects network and information systems and their physical environment) applies as well",
   "annexA": [
    {
     "code": "A.7.1",
     "verify": false
    },
    {
     "code": "A.7.2",
     "verify": false
    },
    {
     "code": "A.7.3",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "scope": "ORGANIZATION_AND_ENVIRONMENT",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. SaaS, Azure and AWS: P, inherited from the provider's data centres and evidenced through CTL-SR-001 (SOC 2 or ISO 27001 reports) (README decision 6). Offices and archives of the organization: the single Organization cell (README decision 1).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PE-002",
   "name": "Physical security monitoring",
   "statement": "Every site that houses in-scope systems or information is monitored continuously for unauthorized entry by {monitoring_mechanism}; the alarms and cameras are tested, and their coverage of the entry points and secure areas defined under CTL-PE-001 and of unoccupied areas checked, at least every {monitoring_test_interval}; every outage or gap in monitoring coverage is recorded and fixed within {monitoring_gap_sla}; access to view recordings or to change or disable the monitoring system is limited to {monitoring_access_roles}; the physical access logs and visitor records of the secure areas, kept under CTL-PE-001, are reviewed at least every {entry_record_review_interval} and after a security incident at the site, with each anomaly followed up; and alarms are responded to within {alarm_response_time}, with every confirmed unauthorized entry reported as a security incident under CTL-IR-001.",
   "behavior": "DETECTIVE",
   "owner": "Head of facilities",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "monitoring_mechanism = intrusion alarm on external doors, accessible windows and unoccupied areas, and CCTV at entry points and secure areas, monitored 24/7 by an alarm receiving centre; monitoring_test_interval = 6 months (alarm walk test and camera coverage check); monitoring_gap_sla = 24 hours; monitoring_access_roles = named facilities security staff and the alarm receiving centre, as user accounts on the alarm and video systems; entry_record_review_interval = 3 months (anomalies include entry at unusual hours, repeated refused badge attempts and visitors without a recorded escort); alarm_response_time = 15 minutes",
   "iso": "A.7.4",
   "nist": "PE-6; PE-8 (b)",
   "nis2": "no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment)",
   "annexA": [
    {
     "code": "A.7.4",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PE-003",
   "name": "Environmental protection and supporting utilities",
   "statement": "Sites and rooms that house in-scope systems, equipment or information, wherever they are (equipment rooms, wiring cupboards, offices, archives), have a site risk assessment of physical and environmental threats (at least fire, water, temperature and humidity, and failure of power, cooling and telecommunications, plus location-specific threats such as earthquake, storm or hazardous materials), made before in-scope systems or information are moved in and reviewed at least every {site_risk_review_period} and when the site or its use changes, that records a protection measure for each threat it rates applicable; every recorded measure is in place; and the protection systems and supporting utilities are tested at least every {utility_test_interval}, including the alarm that signals a failure or out-of-range condition to {environmental_alarm_recipient} and, for power and cooling, their capacity for the current load.",
   "behavior": "PREVENTIVE",
   "owner": "Head of facilities",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "site_risk_review_period = 12 months; utility_test_interval = 6 months for UPS and generator (load test); 12 months for fire detection and suppression, water leak detection, temperature and humidity alarms, cooling and ventilation, and emergency lighting; the emergency power-off switch and the water shut-off valves are inspected (accessible, guarded, labelled) on the 12-month round; environmental_alarm_recipient = the building management system, monitored 24/7 by the facilities on-call; fire alarms also to the alarm receiving centre",
   "iso": "A.7.5; A.7.11",
   "nist": "PE-13; PE-14; PE-15; PE-11; PE-10; PE-12; PE-23",
   "nis2": "no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment)",
   "annexA": [
    {
     "code": "A.7.5",
     "verify": false
    },
    {
     "code": "A.7.11",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PE-006",
   "name": "Working in secure areas",
   "statement": "The rules for working in secure areas {secure_area_rules} are posted at each secure area defined under CTL-PE-001; each person is briefed on them before their secure-area access is granted under CTL-PE-001, with the briefing date recorded on the grant; compliance at each secure area is spot-checked at least every {secure_area_check_interval}; and each violation is recorded as a deviation under CTL-CA-003.",
   "behavior": "PREVENTIVE",
   "owner": "Head of facilities",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "secure_area_rules = the secure-area working procedure: no photography, video or audio recording and no recording devices unless authorized; personal phones and other portable devices only where the area's entry sign permits them; the existence and activities of an area disclosed only on a need-to-know basis; lone working only where permitted; external parties supervised while they work; vacant secure areas locked and checked periodically (lifecycle tested under CTL-PM-002); secure_area_check_interval = 3 months",
   "iso": "A.7.6",
   "nist": "PE-3 (d)",
   "nis2": "no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment)",
   "annexA": [
    {
     "code": "A.7.6",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Evidence: each secure-area access grant in the physical access system of CTL-PE-001 with its briefing date, the spot-check reports per secure area, and the deviations recorded under CTL-CA-003. Cloud columns: P, inherited via CTL-SR-001 (README decision 6).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PE-007",
   "name": "Equipment siting and protection",
   "statement": "Fixed in-scope equipment (servers, network and storage equipment), wherever it is located, is installed in a locked rack, cabinet or room, separated from equipment the organization does not manage, away from public areas and visitor routes, and not placed where the site risk assessment under CTL-PE-003 identifies an unmitigated hazard; on the organization's premises, screens, printers and other output devices that handle in-scope information are positioned or secured so that unauthorized persons cannot view or take their output, and the equipment protection rules {equipment_protection_rules} are followed; and each site's siting is inspected at least every {siting_inspection_interval}, with each deviation recorded as a finding.",
   "behavior": "PREVENTIVE",
   "owner": "Head of facilities",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "equipment_protection_rules = cable or docking locks for laptops and monitors in open-plan and shared areas; no eating, drinking or smoking in equipment rooms and wiring cupboards; siting_inspection_interval = 12 months, and when equipment is moved or added",
   "iso": "A.7.8",
   "nist": "PE-18; PE-5",
   "nis2": "no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment)",
   "annexA": [
    {
     "code": "A.7.8",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "scope": "ORGANIZATION_AND_ENVIRONMENT",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6). The premises clause concerns the organization's own offices and sits in the single Organization cell (README decision 1), as offices do in CTL-PE-001.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PE-004",
   "name": "Assets off-premises",
   "statement": "Assets that hold or process in-scope information (devices, paper, specialist equipment) are taken off-premises only as permitted by {offsite_asset_rules}, which set protection by asset type and by the risk of the location and journey; every portable device the organization issues (laptop, tablet, mobile phone) is enrolled in device management, encrypted in full and can be locked and wiped remotely; personal devices reach organizational data only when enrolled in device management and compliant under CTL-AC-006, never through app protection alone, and that data can be wiped from them selectively; and every other asset off-premises, taken off-site or permanently installed there, is recorded with its authorization and current custodian and reconciled at least every {offsite_reconciliation_period}, and any asset not accounted for or found tampered with is reported as a security event under CTL-IR-001.",
   "behavior": "PREVENTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "offsite_asset_rules = the topic-specific policy on assets off-premises (authorization for non-standard assets, never left unattended in transit, locked storage, whether device location tracking is used) (lifecycle and acknowledgement tested under CTL-PM-002); offsite_reconciliation_period = 6 months",
   "iso": "A.7.9",
   "nist": "PE-17; PE-16; AC-19; AC-19(5); MP-5; MP-6(8); SC-28(1)",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.7.9",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "scope": "ORGANIZATION_AND_ENVIRONMENT",
   "environmentsNote": "Endpoint fleet (on-premises and Legacy columns as Document F places endpoints): issued devices in the asset register compared with the Intune compliance report, and enrolled personal devices in the asset register compared with the same report. Organization-wide: the off-site asset record. n/a for the SaaS, Azure and AWS columns.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PE-005",
   "name": "Cabling security",
   "statement": "Power and telecommunications cabling that carries in-scope data or supplies in-scope systems is labelled at both ends and recorded in the cabling documentation, runs in access-controlled areas or in enclosed and secured conduits or ducts (always enclosed in areas shared with other tenants or open to the public), and power and data cabling are separated or shielded as {cabling_standard} requires; patch panels, termination points and cable rooms are locked; spare network jacks in public areas, on visitor routes and in meeting rooms give no access to in-scope networks; and cabling is inspected against the documentation for damage, tampering and unauthorized devices at least every {cabling_inspection_interval}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of network engineering",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "cabling_standard = the organization's cabling standard (separation between power and data cabling as in EN 50174-2; armoured conduit or fibre for routes outside access-controlled areas); cabling_inspection_interval = 12 months, and after building work that touches cable routes",
   "iso": "A.7.12",
   "nist": "PE-4; PE-9 (power cabling)",
   "nis2": "no lettered point (the Art. 21(2) chapeau: an all-hazards approach that protects network and information systems and their physical environment)",
   "annexA": [
    {
     "code": "A.7.12",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Cloud columns: P, inherited via CTL-SR-001 (README decision 6).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-MA-001",
   "name": "Equipment maintenance",
   "statement": "Equipment of in-scope systems is maintained to {maintenance_schedule} only by personnel and suppliers on the authorized maintenance list; each job, on site or remote, is approved beforehand, with a supplier supervised on site or given remote access only for that job; equipment is checked for tampering and correct function, with the affected security controls, before it returns to operation; every fault and job is recorded with who did what and when; and equipment leaving for repair is first sanitised to the {sanitisation_standard} of CTL-MP-001 or goes to a supplier under a confidentiality agreement of CTL-PS-002.",
   "behavior": "PREVENTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "maintenance_schedule = the supplier-recommended service intervals for each equipment type, recorded in the maintenance plan ({sanitisation_standard} is defined by CTL-MP-001)",
   "iso": "A.7.13",
   "nist": "MA-2; MA-4; MA-5",
   "nis2": "(e) (maintenance of network and information systems); the Art. 21(2) chapeau (an all-hazards approach that protects network and information systems and their physical environment) applies as well",
   "annexA": [
    {
     "code": "A.7.13",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. End-user devices included. Cloud columns: P, inherited via CTL-SR-001 (README decision 6).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-AC-007",
   "name": "Clear desk and clear screen",
   "statement": "Organization-issued devices, through the configuration baseline, and enrolled personal devices, through the device compliance policy of CTL-AC-006, lock after at most {screen_lock_timeout} of inactivity, hiding the content until the user signs in again; the clear desk and clear screen rules {clear_desk_rules} apply in offices, at home and at temporary work locations; office desks and shared areas (printers, meeting rooms, whiteboards) are spot-checked against them at least every {clear_desk_check_interval}, with each violation recorded as a finding; and personnel working elsewhere confirm the rules in their awareness training under CTL-AT-001.",
   "behavior": "PREVENTIVE",
   "owner": "Head of facilities",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "screen_lock_timeout = 10 minutes, on organization-issued devices and on personal devices enrolled in Intune alike; on personal devices the Intune compliance policy enforces it, and a device without it is non-compliant and refused access under CTL-AC-006; clear_desk_rules = the topic-specific policy on clear desk and clear screen (paper and removable media at Sensitivity Level Internal or above (CTL-RA-001) locked away when not in use and at the end of the day; screen locked when the device is left unattended; printouts collected at once, with pull printing where available; whiteboards and flip charts wiped; notifications hidden when presenting or sharing the screen; nothing left behind when leaving a shared desk, meeting room or temporary work location) (lifecycle and acknowledgement tested under CTL-PM-002); clear_desk_check_interval = 3 months, sampled",
   "iso": "A.7.7",
   "nist": "AC-11; AC-11(1); MP-2; MP-4 (NIST's ISO/IEC 27001:2013 crosswalk maps the predecessor A.11.2.9 to AC-11, MP-2 and MP-4)",
   "nis2": "(g) (basic cyber hygiene; the training half of (g) is CTL-AT-001)",
   "annexA": [
    {
     "code": "A.7.7",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "environmentsNote": "Endpoint fleet (on-premises and Legacy columns as Document F places endpoints); the screen lock is enforced by Intune or Group Policy on organization-issued devices and by the Intune compliance policy on enrolled personal devices, and the desk check covers every office; n/a for the cloud columns. Evidence holder for the screen lock: the head of end-user computing (role to define), with the configuration baseline and Intune compliance reports.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-MP-001",
   "name": "Storage media lifecycle and secure disposal",
   "statement": "Every storage medium holding in-scope information is recorded in the asset inventory of CTL-CM-002 (removable media individually, against a holder; fixed drives through the device or array that holds them); removable storage media are blocked on managed devices except {approved_media}, and removable media holding in-scope information are encrypted; media are stored and removed from site under {media_handling_rules}, and every shipment of media between sites or to an external party uses a channel the transfer rules of CTL-SC-005 allow for its level and is logged from dispatch to receipt; and every storage medium and every device that contains one (including printers, phones and network and storage appliances) is sanitised or destroyed to {sanitisation_standard} before disposal, re-use or return to a lessor or supplier, with the result verified and kept in a {sanitisation_record}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Physical and media",
   "parameters": "approved_media = organization-issued hardware-encrypted USB devices registered by device ID, with time-limited exceptions approved by the CISO; media_handling_rules = the topic-specific policy on storage media (lifecycle and acknowledgement tested under CTL-PM-002): locked storage by Sensitivity Level, within the manufacturer's environmental specifications, and removal from site authorized and recorded (the allowed transport channels, such as tracked courier or hand carry by authorized personnel in tamper-evident packaging, are set in CTL-SC-005's transfer rules); sanitisation_standard = NIST SP 800-88 Rev. 2, with media-specific techniques per IEEE 2883: clear before re-use inside the organization at the same or a higher Sensitivity Level; purge (cryptographic erase where IEEE 2883 allows it for the media type) before re-use at a lower level or before the medium leaves organizational control (disposal, lease return, warranty swap, resale); destroy where purge cannot be applied or verified, including damaged media; sanitisation_record = asset or serial number, media type, Sensitivity Level, method and tool, who approved it, who performed it and who verified it, date and outcome; a third party's certificate listing serial numbers counts as the record",
   "iso": "A.7.10; A.7.14",
   "nist": "MP-6; MP-6(1); MP-7; MP-4; MP-5; MP-2",
   "nis2": "(i)",
   "annexA": [
    {
     "code": "A.7.10",
     "verify": false
    },
    {
     "code": "A.7.14",
     "verify": false
    }
   ],
   "source": "Local proposal (#223)",
   "environmentsNote": "On-premises and Legacy: C/S, with S where a landlord or colocation provider runs the site and its evidence comes through CTL-SR-001. Endpoint fleet: removable media block and encryption by Intune or Group Policy. Disposal: sanitisation records from IT operations and certificates from the disposal vendor. Cloud columns: P, inherited via CTL-SR-001 (provider media destruction) (README decision 6). In the cloud, the customer-side measure is cryptographic erase by key deletion, whose key handling is CTL-SC-004.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SA-002",
   "name": "Secure development lifecycle",
   "statement": "Every in-scope application and system component, including infrastructure as code, platform components, network configuration held as code, and firmware, that is developed in the organization's repositories and pipelines, by its own staff or by an outsourced developer, follows the {secure_development_policy}: its design, when new and for every change that meets CTL-SA-001's {security_relevant_change_criteria}, is reviewed against {architecture_principles} and has a threat model; every change is reviewed by a person other than the author against {secure_coding_standard} (approval enforced on the source platform under CTL-SA-003) and checked by static analysis and dependency scanning in the pipeline; no release goes out with an open finding of severity {blocking_severity} unless a time-limited exception is approved by {release_exception_approver}; and every person who authors or approves changes in the organization's repositories completes secure coding training within {secure_coding_training_deadline} of their first change and at least every {secure_coding_training_interval}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of software engineering",
   "firstM": null,
   "domainGroup": "Secure development",
   "parameters": "secure_development_policy = the topic-specific policy on secure development: the lifecycle phases and their security checkpoints, the approved tools and their configuration, the release criteria, the {architecture_principles} and the {secure_coding_standard} (lifecycle and acknowledgement tested under CTL-PM-002); architecture_principles = the approved secure architecture and engineering principles, part of {secure_development_policy} (for example defence in depth, least privilege, secure by default, fail secure, and no implicit trust between components); secure_coding_standard = the organization's secure coding standard, based on the OWASP Application Security Verification Standard and the rule set of the static analysis tool, part of {secure_development_policy}; security_relevant_change_criteria = as in CTL-SA-001; blocking_severity = critical and high; release_exception_approver = the System owner, with the CISO for critical findings; each exception is recorded in the change record of CTL-CM-003 and expires no later than CTL-VR-001's remediation_sla for the finding's severity; secure_coding_training_deadline = 30 days (as CTL-AT-001's onboarding_training_deadline); secure_coding_training_interval = 12 months",
   "iso": "A.8.25; A.8.27; A.8.28",
   "nist": "SA-15; SA-3; SA-8; SA-17; SA-11; SA-11(1); SA-11(2); SA-11(4); AT-3",
   "nis2": "(e)",
   "annexA": [
    {
     "code": "A.8.25",
     "verify": false
    },
    {
     "code": "A.8.27",
     "verify": false
    },
    {
     "code": "A.8.28",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Azure workload, AWS and on-premises where code is built; SaaS: P (vendor's lifecycle, via CTL-SR-001); Azure platform: infrastructure as code goes through the same pipeline; Legacy: often n/a (no active development) or COMPENSATING.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SR-003",
   "name": "Outsourced development oversight",
   "statement": "Every outsourced development or maintenance of in-scope software has a contract, signed before work starts, that sets {outsourced_dev_contract_terms}; the supplier's compliance with those terms is reviewed at least every {supplier_dev_review_period}, with findings tracked to closure; and every delivery, before it goes into production use, passes acceptance testing against the security requirements approved for it under CTL-SA-001 and {acceptance_security_tests}, with no open finding at the blocking severity of CTL-SA-002.",
   "behavior": "DETECTIVE",
   "owner": "Head of procurement and vendor risk",
   "firstM": null,
   "domainGroup": "Supplier and provider assurance",
   "parameters": "outsourced_dev_contract_terms = the security requirements approved under CTL-SA-001; development under the secure development policy of CTL-SA-002, or under the supplier's own lifecycle with the same steps (design review with a threat model for security-relevant changes, review of every change by a person other than the author, static analysis and dependency scanning, and findings at the blocking severity of CTL-SA-002 fixed before delivery), with that evidence delivered with each delivery; security requirements for the supplier's development environment; the organization's right to audit the supplier's development process and controls; ownership of code and intellectual property, and licensing of third-party components; source code escrow where the code stays with the supplier and the System's Availability Impact Level is High or Critical; and the obligations from the CTL-PM-004 register that apply (for example a data processing agreement where the supplier handles personal data); supplier_dev_review_period = 12 months, and before the contract is renewed; acceptance_security_tests = a dependency scan and a malicious code scan of the delivered source or binaries, run by the organization, and the supplier's static analysis report for the same version",
   "iso": "A.8.30",
   "nist": "SR-6 (supplier review); SA-4 (contract terms, including acceptance criteria, SA-4 i); SA-4(3) (the supplier demonstrates its development lifecycle); SA-11 (developer testing and its evidence, partial)",
   "nis2": "(d); (e)",
   "annexA": [
    {
     "code": "A.8.30",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Per supplier and System rather than per environment.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SA-003",
   "name": "Source code and pipeline protection",
   "statement": "Access to the source repositories, build pipelines, development tools and package, dependency and artifact libraries (internal registries) of every in-scope application and system component (including infrastructure as code, platform components, network configuration held as code, and firmware) is granted only through groups approved by each repository's owner, with write access limited to the people and pipeline identities that change that code and read access to {source_read_scope}; tokens, deploy keys, pipeline service connections and installed integrations have a recorded owner and are scoped to the repositories, pipelines and registries they serve; changes to {protected_branches} and to pipeline definitions take effect only after approval by a person other than the author, and the protection can be bypassed only through {protection_bypass_route}; and all of this access is reviewed at least every {repo_access_review_period}, with access no longer needed removed within {repo_access_removal_sla}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of platform engineering",
   "firstM": null,
   "domainGroup": "Secure development",
   "parameters": "source_read_scope = the owning team and teams the repository owner approves; organization-wide read only for repositories the owner marks as inner source and that belong to a System with a Sensitivity Level of Internal or lower; protected_branches = the default branch and release branches of every repository that builds or deploys to an in-scope environment; protection_bypass_route = a time-limited bypass recorded on the source platform with its reason and reviewed afterwards by a person other than the author within 2 working days (for a production change, also recorded under CTL-CM-003); administrators are not exempt; repo_access_review_period = 90 days; repo_access_removal_sla = 24 hours after a person's engagement ends (as CTL-AC-004's leaver_sla), 14 days after the review that finds access no longer needed (as CTL-AC-003's removal_sla)",
   "iso": "A.8.4",
   "nist": "SA-10; CM-5 (incl. CM-5(4), CM-5(6)); AC-3; AC-6 (incl. AC-6(7))",
   "nis2": "(e); (i)",
   "annexA": [
    {
     "code": "A.8.4",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Source platform (GitHub or Azure DevOps, cloud-hosted or self-hosted), with results in the Azure platform, Azure workload and AWS columns for the code that builds there; on-premises source servers; SaaS: n/a for the vendor's own code (assured under CTL-SR-001), in scope for tenant configuration kept as code; Legacy: often n/a (no active development) or COMPENSATING (shared source server with restricted file permissions and a manual access review).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CM-005",
   "name": "Separation of environments",
   "statement": "Development, test and production environments of in-scope systems are separated into different subscriptions, accounts or networks, with network traffic from non-production into production denied except the pipeline's authenticated deployment channel; production credentials are not stored in non-production; changes reach production only through the pipeline's promotion step after passing in a test environment, except emergency changes made with time-bound access and recorded and approved under CTL-CM-003; and people in {development_roles} have no standing write or administrative access to production (time-bound access is granted under CTL-AC-001).",
   "behavior": "PREVENTIVE",
   "owner": "Head of platform engineering",
   "firstM": null,
   "domainGroup": "Secure development",
   "parameters": "development_roles = developers, testers and contractors on development teams, as roles in the CTL-AC-005 role model",
   "iso": "A.8.31",
   "nist": "CM-4(1); CM-5",
   "nis2": "(e)",
   "annexA": [
    {
     "code": "A.8.31",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Azure platform (subscription structure), Azure workload (inherited), AWS (separate accounts), on-premises (network zones), Legacy (often COMPENSATING: shared host with separate instances); SaaS: n/a or vendor sandbox tenant.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SA-004",
   "name": "Test information",
   "statement": "Test data for in-scope systems is synthetic or masked under CTL-PT-002; data that CTL-PT-002 requires to be masked is used unmasked in testing only under a time-limited exception recorded in {test_data_exception_register} for that copy, and the copy is protected at the level of the live data (access limited to the people the exception names, encryption at rest and access logging as in production) and deleted when that test ends and at the latest when the exception expires; every other copy of production data in a test environment is accessible only to the people the System owner approves for that environment and is replaced with a new copy or deleted at least every {test_copy_max_age}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of software engineering",
   "firstM": null,
   "domainGroup": "Secure development",
   "parameters": "test_data_exception_register = the test data exception register, where each entry names the system, the test, the data and the copy, gives the reason synthetic or masked data will not do, includes a documented risk assessment (for personal data, a data protection impact assessment where GDPR Art. 35 requires one), names the people with access, is approved by the information owner after consulting the data protection officer where personal data is involved, and expires after at most 3 months; test_copy_max_age = 6 months",
   "iso": "A.8.33",
   "nist": "SA-3(2); SI-12(2)",
   "nis2": "(e)",
   "annexA": [
    {
     "code": "A.8.33",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Azure workload, AWS and on-premises test environments; SaaS: C where the customer copies production into a vendor sandbox (full-copy sandboxes), otherwise n/a; Azure platform: n/a (the landing zone holds no application test data); Legacy: often COMPENSATING (approved exception).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-PT-002",
   "name": "Data masking",
   "statement": "Personal data and other information within {masking_scope} is masked under the masking standard {masking_standard}, which takes account of the obligations recorded under CTL-PM-004: production views and exports show real values only to roles approved to see them in the role model under CTL-AC-005; every copy placed outside production, such as in a development, test, analytics, training or support environment, holds masked values, except backups, recovery replicas and restore tests; the mapping tables and token vaults that can reverse pseudonymisation or tokenisation are kept apart from the masked data and open only to those roles; and any view, export or copy that departs from this is covered by an exception recorded in {masking_exception_register} or, for test data, recorded under CTL-SA-004.",
   "behavior": "PREVENTIVE",
   "owner": "Head of information management (role to define)",
   "firstM": null,
   "domainGroup": "Data protection and AI",
   "parameters": "masking_scope = personal data at any Sensitivity Level, and other information at Sensitive and above (CTL-RA-001); masking_standard = the data masking standard, approved by the CISO after consulting the data protection officer (lifecycle tested under CTL-PM-002): for each data category in scope, the fields to mask and the technique per field type (static or dynamic masking, pseudonymisation, tokenisation, hashing, anonymisation or removal); anonymised datasets are checked for re-identification risk before release; cryptographic keys used for masking are managed under CTL-SC-004; masking_exception_register = the masking exception register, where each entry names the view, export or copy and the fields, has a reason, is approved by the information owner after consulting the data protection officer where personal data is involved, and expires after at most 12 months unless re-approved",
   "iso": "A.8.11",
   "nist": "PT-2 (b), partial; SI-19 (incl. SI-19(4)); AC-3",
   "nis2": "(i) (access control policies); GDPR Art. 25(1) and Art. 32(1)(a) for personal data",
   "annexA": [
    {
     "code": "A.8.11",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "SaaS: field-level masking or permissions and export rights in the vendor's admin settings, copies through the vendor's sandbox masking where offered; Azure platform, Azure workload, AWS and on-premises: dynamic masking in databases and reporting tools for production views, a masking step in the copy pipeline for copies placed outside production; Legacy: often COMPENSATING (views limited to roles allowed real values, synthetic data or an approved exception).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CP-004",
   "name": "Capacity management",
   "statement": "Every in-scope system's resource use (compute, memory, storage, network bandwidth, licences and cloud service quotas) is monitored against thresholds set per system by business criticality, no looser than {capacity_threshold}; each threshold alert is resolved within {capacity_alert_sla} by adding capacity, reducing demand or recording an exception accepted by the system's owner; and a capacity review at least every {capacity_review_period} forecasts demand over {capacity_forecast_horizon}, including the operations staff needed to run the systems and, at on-premises sites, the rack space, power and cooling the IT equipment will need, and records for every projected shortfall an action with an owner and a due date that, allowing for procurement lead time, falls before the shortfall.",
   "behavior": "DETECTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Resilience",
   "parameters": "capacity_threshold = 80% of provisioned capacity, sustained for 1 hour for compute, memory and network bandwidth, and at any time for storage, licences and cloud service quotas; capacity_alert_sla = 5 working days; capacity_review_period = 6 months; capacity_forecast_horizon = 12 months",
   "iso": "A.8.6",
   "nist": "CP-2(2); SC-5(2); AU-4, all partial: CP-2(2) for contingency operations, SC-5(2) for flooding, AU-4 for log storage",
   "nis2": "(c)",
   "annexA": [
    {
     "code": "A.8.6",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Azure platform and workload (Azure Monitor; subscription and service quotas and autoscaling limits are monitored resources), AWS (CloudWatch and Service Quotas), on-premises (monitoring platform; rack space, power and cooling demand in the capacity review), Legacy (often manual); SaaS: P (vendor platform capacity, via CTL-SR-001), licence and tenant quota capacity C.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CP-005",
   "name": "Redundancy of information processing facilities",
   "statement": "Every in-scope system with an Availability Impact Level of {availability_class} or higher has a redundancy design that lists each single point of failure in its processing, storage and network connections, the services it depends on included, and for each either the redundancy that removes it (zone or region redundancy, a second site, clustering, health-checked load balancing, duplicated network devices and provider links) or an exception accepted by the System's owner; that redundancy is in place as designed; and failover is tested at least every {failover_test_interval}, and in the latest test the service resumed within the recovery time objective of the business services it supports and carried its normal load.",
   "behavior": "PREVENTIVE",
   "owner": "Head of IT operations",
   "firstM": null,
   "domainGroup": "Resilience",
   "parameters": "availability_class = High (Availability Impact Level, on the Low, Moderate, High, Critical scale; set as the Control's minimum Availability Impact Level); failover_test_interval = 12 months, in production or a production-equivalent environment",
   "iso": "A.8.14",
   "nist": "CP-7; SC-36; SI-13(5); CP-8",
   "nis2": "(c)",
   "annexA": [
    {
     "code": "A.8.14",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Azure workload and AWS: zone or region redundancy, evidenced by the deployment template and the failover test; Azure platform: hub and connectivity redundancy (redundant gateways, two ExpressRoute or VPN links), evidenced by network engineering and inherited by workloads; on-premises: second site or cluster, duplicated network devices and provider links, network redundancy evidenced by network engineering; SaaS: P, the provider's redundancy evidenced by its assurance record under CTL-SR-001; Legacy: often COMPENSATING (a manual fallback procedure), recorded as an exception accepted by the System's owner.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SC-006",
   "name": "Network service security",
   "statement": "Every network service used by in-scope systems, provided or in-house (internet and WAN connectivity, DNS, VPN and firewall services), has a record of its security requirements and service levels, has the security features required by {network_service_baseline} enabled, including authentication and encryption of VPN tunnels and site-to-site links, and has its service levels and the operation of those features monitored, with the results reviewed at least every {network_service_review_period}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of network engineering",
   "firstM": null,
   "domainGroup": "Protection",
   "parameters": "network_service_baseline = DDoS protection on internet-facing endpoints; VPN tunnels and site-to-site links with certificate- or key-based authentication and IPsec (IKEv2) or WireGuard encryption; DNS resolution only through the organization's resolvers, with DNSSEC validation and query logging; route filtering on internet links; network_service_review_period = 3 months",
   "iso": "A.8.21",
   "nist": "SC-7(4) (external telecommunications services; partial, the traffic-flow policy in (b) to (e) is CTL-SC-002); SC-5 (DDoS protection); SC-21 (DNSSEC validation at the resolvers); SA-9 (requirements on and monitoring of provided services); CA-3 (security requirements and service levels recorded for each exchange)",
   "nis2": "(d); (e); (h)",
   "annexA": [
    {
     "code": "A.8.21",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Azure platform (hub network services: DDoS protection, Azure Firewall, DNS resolvers, VPN gateway), Azure workload (inherited from the hub, plus DDoS protection on the workload's own public endpoints), AWS (equivalent services per account or transit hub), on-premises (WAN and internet providers, on-premises VPN and DNS); SaaS: P, inherited via CTL-SR-001; Legacy: on-premises network services apply; COMPENSATING where a legacy network device cannot meet the baseline (isolated segment under CTL-SC-002).",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-SC-007",
   "name": "Web filtering",
   "statement": "Web access from managed devices, on and off the corporate network, to the categories and indicators listed in {web_filter_policy} is blocked, with exceptions approved, recorded with a business reason and expiring within {web_filter_exception_max}; every in-scope server (production and non-production, including build agents) reaches the internet only through egress filtering that applies the block list, with production limited to destinations on an approved allowlist and unexpected outbound connections alerted; and the block list takes in the indicator feeds from the threat intelligence sources of CTL-SI-002, under its approved ingestion rule, at least every {web_filter_update_age}.",
   "behavior": "PREVENTIVE",
   "owner": "Head of network engineering",
   "firstM": null,
   "domainGroup": "Protection",
   "parameters": "web_filter_policy = the web filtering rules in the acceptable use rules (lifecycle and acknowledgement tested under CTL-PM-002): malicious, phishing and command-and-control domains and addresses, newly registered and uncategorised domains, sites with illegal content, file-sharing and upload sites not approved under the transfer rules of CTL-SC-005, plus categories set by policy; web_filter_exception_max = 90 days; web_filter_update_age = 24 hours",
   "iso": "A.8.23",
   "nist": "SC-7; SC-7(8) (partial: endpoint network protection may replace the proxy, and proxy authentication is not required); SC-7(5) (production egress allowlist); SI-4(4)",
   "nis2": "(g) (basic cyber hygiene; the training half of (g) is CTL-AT-001)",
   "annexA": [
    {
     "code": "A.8.23",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Endpoint fleet (on-premises and Legacy columns as Document F places endpoints): endpoint network protection on and off the network, and the secure web gateway on the office network. Servers: Azure platform (hub egress firewall, inherited by Azure workload), AWS (egress firewall or proxy per VPC), on-premises and Legacy (perimeter egress firewall with allowlist; legacy endpoints that cannot run endpoint network protection: COMPENSATING, office network behind the gateway only). SaaS: n/a.",
   "overview": {},
   "cells": {}
  },
  {
   "id": "CTL-CA-002",
   "name": "Protection of systems during audit testing",
   "statement": "Every audit test and other assurance activity that accesses an in-scope operational system (internal and external audits, security tests under CTL-VR-002, auditor queries and assessment tools) runs under a plan agreed with the System's owner before it starts that sets its scope, tools and access and the security requirements for the devices used; uses dedicated, time-limited access that is read-only, or, where the plan records why read-only access is not enough, is run by an administrator of the System on the assessor's behalf, on an isolated copy, or, for a security test, with test accounts named in the plan; runs tests that can affect availability only in {availability_test_window}; is logged on the central log platform under CTL-AU-001; and when it ends has its access removed and its copies of data deleted, or kept as audit evidence with the same protection as the source.",
   "behavior": "PREVENTIVE",
   "owner": "Head of internal audit",
   "firstM": null,
   "domainGroup": "Governance and assurance",
   "parameters": "availability_test_window = outside business hours, or a change window agreed with the System's owner",
   "iso": "A.8.34",
   "nist": "CA-2 (partial: assessment plan approved before the assessment; external audits are outside CA-2's scope); CA-8 (rules of engagement agreed before penetration testing); AC-6 (least privilege for assessor access); AC-2 (partial: assessor accounts approved, time-limited and removed when no longer needed)",
   "nis2": "(f)",
   "annexA": [
    {
     "code": "A.8.34",
     "verify": false
    }
   ],
   "source": "Local proposal (#224)",
   "environmentsNote": "Per System, whatever the environment; evidenced by test plans, access records and logs. In the cloud columns the plan also follows the provider's published testing rules; assurance on the provider's own systems is CTL-SR-001.",
   "overview": {},
   "cells": {}
  }
 ]
};

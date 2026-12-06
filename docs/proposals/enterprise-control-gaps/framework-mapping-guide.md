# Mapping a Framework to Enterprise Controls

Use this guide to assess a new Framework or a new edition against the proposed Enterprise Control Library. Start with the [Enterprise Control baseline](README.md), which combines Document F with the A.5–A.8 proposals and their agreed extensions. The application's current Control Library and import format are documented separately. [ADR 0005](../../adr/0005-split-requirement-and-control.md) · [Framework import files](../../../prisma/seed-data/frameworks/README.md)

## Prepare the review

1. Record the repository commit used for the Enterprise Control baseline. Inventory its stable `CTL-…` IDs, including Document F Controls with no Annex A mapping.
2. Record the Framework name, publisher, edition, level or profile, and official sources. Include assessment objectives, scoping rules, inherited obligations and any applicable corrections. Build an inventory of Requirement IDs from those sources. Use the existing import file, when available, to reconcile IDs and spot differences in wording, scope or version.
3. Use your own phrasing for licensed material and cite the exact clause, objective or page. Record any source or scope question that prevents verification.

## Build the crosswalk

For each Requirement, compare what the source asks for with each candidate Enterprise Control's statement, test, evidence and applicability. Check who is responsible, where the Control applies, and whether its parameters meet the source's thresholds and time limits. Verify the source directly when an existing ISO, NIST or other mapping suggests a match.

- **Full** applies when one Control covers the whole Requirement within the stated scope, including the applicable assessment objectives. Name the evidence and any conditions the conclusion depends on.
- **Partial** applies when a Control covers a specific part. Name what it covers and what remains. Several Partial mappings do not produce Full coverage in the app.
- **Coverage Gap** applies when the Requirement has no Full mapping. Record unmapped Requirements explicitly. For an unresolved source or scope question, mark the verdict pending and state what would resolve it.

Read the crosswalk back by Enterprise Control ID. Record the matching Requirement IDs for each Control and explicitly record “No match” where a reviewed Framework has none. Keep level and profile identifiers on each row, including when a Requirement repeats. Technical coverage and obligations such as certification, attestation or contract-specific scope each need their own evidence.

## Propose changes

Keep the current assessment and proposed result visible in the review. Extend an existing Control when the added obligation has the same owner, trigger and evidence and can be verified in the same test. Otherwise consider a separate Control, including reuse of an existing Supplementary Control where it fits. A mapping or source correction can be proposed on its own. For each proposal, record:

- The gap or error and affected Framework Requirement IDs.
- The affected Enterprise Control IDs and proposed wording, parameters, scope, test or evidence changes.
- The expected coverage after the change and any effect on existing Annex A or other Framework mappings, ownership or assessment.
- The rationale, remaining gaps and any decision the product owner needs to make.

## Review template

- **Baseline commit**
- **Framework, edition and level/profile**
- **Official sources and locators**
- **Existing import file, if any**

| Requirement ID and source locator | Enterprise Control ID | Full, Partial, gap or pending | Rationale, scope and evidence | Proposed change or decision |
| --- | --- | --- | --- | --- |
| | | | | |

| Enterprise Control ID | Matching Requirement IDs | No match or pending notes |
| --- | --- | --- |
| | | |

Before handing off, reconcile the Requirement rows to the pinned source inventory and the Control rows to the baseline. List Full, Partial-only, unmapped and pending counts for each level or profile. Preserve stable IDs and recheck existing mappings for every proposed statement or scope change. If approved content is later prepared for import, follow the [Framework import file format and Draft review workflow](../../../prisma/seed-data/frameworks/README.md).

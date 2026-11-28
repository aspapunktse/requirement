# Do OSCAL packages load in compliance-trestle? (#477)

One-off check, 2026-11-28. Not a CI job: a Python job is only worth adding if a check finds a rejection the app causes.

**Setup.** compliance-trestle 5.2.1 (reports OSCAL 1.2.1), Python 3.12.16, in a venv outside the repo. The documents came from a stored OSCAL Release (`oscal-version` 1.2.3) of a fixture System with Controls, a closed Internal Audit with a Nonconformity, and an open Risk with a deadline and two milestones, so the Assessment Plan, Assessment Results and POA&M are not empty. Each document was loaded two ways: `trestle import` then `trestle validate` in a `trestle init` workspace, and a plain pydantic parse (`<Model>.oscal_read`).

| Document | `oscal-version` 1.2.3 (as exported) | Same, edited to 1.2.1 | Cause of any rejection |
| --- | --- | --- | --- |
| Catalog | accepted | accepted | none |
| Profile | accepted | accepted | none |
| SSP | accepted | accepted | none |
| Assessment Plan | accepted | accepted | none |
| Assessment Results | accepted | accepted | none |
| POA&M | accepted | accepted | none |

**Conclusion.** Trestle 5.2.1 accepts all six documents, as exported and with the version string set to 1.2.1. Its models are strict (unknown fields fail), so the 1.2.1 to 1.2.3 gap does not matter for what the app emits. No app-caused rejection, so no CI job and no issue.

**One behaviour to know.** The documents link each other by relative `href` (`profile.json`, `catalog.json`, `ssp.json`). `trestle import` and `trestle validate` of the SSP follow `import-profile` and `import-catalog` and resolve those against the **current directory**, not the document's own folder. They load only when the linked files sit in the directory trestle runs from. That is trestle's resolution rule, not an invalid document, and the unzipped Release already has the files side by side.

**Limits.** The fixture holds a handful of Controls, one audit and one Risk, so it does not exercise every optional field. Only trestle's own models and validators ran, not the NIST JSON Schema (the app's `validate.ts` does that) or FedRAMP constraints.

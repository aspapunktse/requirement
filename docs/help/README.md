# In-app Help structure

Open **Help** from the app menu or Ctrl+K. Choose one of the three entries to open the guide reader.

| Entry | Reader's question | What opens |
| --- | --- | --- |
| How it works | How do the parts of this app fit together? | [The life of a System](how-it-works/system-lifecycle.md), with links to related application concepts and tasks. |
| Task guides | How do I do the thing in front of me? | A workflow index with one guide per task or decision. |
| Role guides | What am I responsible for, and what comes next? | Pages for app roles and responsibilities assigned on individual records. |

The [article templates](article-templates.md) and [Compare Candidates](tasks/compare-candidates.md) show how to write a guide.

## How it works

**The life of a System** follows a fictional HR System from initial evaluation into ongoing operation.

1. **Classify the System.** Record what it does, how it is deployed and which Information Types it handles. Show how Information Types set the Sensitivity Level floor, and how Framework Scope can also come from a Compliance Boundary.
2. **Work out what applies.** A Framework owns Requirements. Control Mappings connect those Requirements to the Control Library. The System's Framework Scope and classification determine which Controls apply. Connect the Control Assessments to the Compliance Percentage and Statement of Applicability.
3. **Assess Controls and Risks.** Show how an Assessment, an Organization Control Implementation and a Provider's Control Offering contribute to the System's effective status. Follow a missing Control into a Risk Analysis and show where evidence and Document Requirements are recorded. Link to Compare Candidates as an optional step when choosing among Systems.
4. **Evaluate and decide.** Show how OG1 selects Self or Full, where Review Groups give Recommendations, and how the Business System Owner decides whether the System may operate. Explain that Onboarded follows authorization once the System has actually moved into operation. Link to the separate classic Review Round guide for Systems using that flow.
5. **Keep compliance current.** Show how changing the System's scope or classification changes its applicable Controls, when a Change Review starts, and how Check-ups give the Internal Auditor evidence and can produce a Risk.

Each step identifies who acts next and links to the associated task. Use fictional records throughout.

## Task guides

These workflows group the published task guides. Related steps can share a page when they have the same audience and outcome. Split handoffs between different people so each person can link directly to the action they own.

| Workflow | Examples |
| --- | --- |
| Start a System | Create and classify a System · [Compare Candidates](tasks/compare-candidates.md) |
| Assess and prepare | Assess Controls and add evidence · Provide required documents · Run a Risk Analysis |
| Review and decide | Identify your System's review flow · Submit staged evaluation work · Give a Track verdict or Recommendation · Decide at an Onboarding Gate · Submit or decide in classic review · Mark a System Onboarded · Review changes to an authorized System |
| Maintain compliance | Renew Control Evidence · Request and decide a Waiver Approval · Rate a Risk · Review and export a Boundary's Statement of Applicability · Prepare a Leadership Report |
| Audit and verify | Plan an audit and prepare Workpapers · Answer a Check-up · Evaluate a Check-up · Submit and verify a Corrective Action |
| Manage operational records | Review a Critical Vendor · Publish, acknowledge and review a policy · Record and screen a Processing Activity · Record and test recovery for a Business Service |
| Configure the app | Manage Users and roles · Set up Review Groups · Enable staged evaluation for new Systems |
| Maintain the requirement database | Author and publish a Framework · Maintain the Control Library · Mark first-round Controls |

The flow guide starts on the System page. Systems with the **Evaluation** tab follow the staged guide. The classic guide covers **Review Rounds** and **Review Steps**. Enabling staged evaluation affects newly created Systems.

## Role guides

The role index opens to all nine app roles. Each guide gives a starting point in the app, explains what to look for in **My tasks** where applicable, and links to the task instructions.

| App role | Where to start |
| --- | --- |
| System Owner | Create a System. For a System you own, classify it, assess Controls, supply documents and submit it. |
| Reviewer | Open assigned review work from **My tasks**. Use the guide for your System's flow. |
| Risk Owner | Open the Risk register and **My tasks**. Find Risk Analysis and Risk follow-up guidance. |
| Risk Facilitator | Find or take the lead on a Risk Analysis, record the meeting and assign individual Risk owners. |
| Business Risk Owner | Open **My Business Risks** and the System Portfolio for your assigned scope. |
| Compliance Manager | Open Frameworks or Controls to maintain the requirement database and its mappings. |
| Internal Auditor | Open **Internal Audits** to plan the work and pick up Check-ups awaiting evaluation. |
| Admin | Open the Admin menu to manage Users, roles, Review Groups, other catalogs and Settings. |
| Viewer | Start from Home or Systems to find records you can read. |

**Responsibilities you can be assigned** appears in the same index. These pages explain the scope of each assignment and point to the same task guides.

| Assignment | Where to start |
| --- | --- |
| System's owner | Open the System to maintain its information, complete assessment work and submit it. |
| Business System Owner | Open the System or its task to find the gate or Change Review decision awaiting you. |
| Review Group member | Pick up a Review Step, Track verdict or Recommendation for your group's remit. |
| Framework Owner | Open your Framework's coverage page to work on mappings and mark first-round Controls. See the guide for the base Framework's restrictions. |
| Control Owner | Open the Control to maintain its Organization Control Implementation or answer an assigned Check-up. |
| Boundary Owner | Open the Compliance Boundary to see its Frameworks, Systems and Statement of Applicability. |
| Owner of an individual Risk | Open the assigned Risk from **My tasks** and check which follow-up actions your role permits. |
| Privacy Review Group member | Open a pending screening or DPIA decision in Processing Activities. |
| Processing Activity owner | Maintain an activity and track its screening or DPIA decision. |
| Business Service owner | Maintain recovery targets, the plan and exercise records for your service. |
| Vendor relationship owner | Open the Vendor review task and submit answers and Evidence. |
| Policy owner | Maintain the policy draft, follow approvals and complete reviews. |
| Corrective Action assignee | Submit a description and evidence of the fix for verification. |

## Publishing and maintenance

- Keep one English Markdown source per article in this directory. Use the app's labels and the terms in [CONTEXT.md](../../CONTEXT.md). Check procedures and role rules against the shipped UI and its permission checks. The existing [Comparison behaviour notes](../how-it-works/comparison.md) are source material for the worked example.
- Article paths include `/help/how-it-works/system-lifecycle`, `/help/tasks/compare-candidates` and `/help/roles/compliance-manager`. Give each article a stable URL under its section and link to it wherever the task comes up.
- Make Help readable to everyone who can open the app. Write the actual role, assignment, access and Settings requirements in the guide. The app continues to enforce access to the records and actions it describes.
- Readers browse from the Help landing page, section indexes or the guide picker.
- Update affected guides in the same PR as a change to the workflow, labels or permissions. The project README links to the structure. Engineering setup and deployment remain in the README and developer docs.

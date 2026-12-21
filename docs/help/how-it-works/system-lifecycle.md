# The life of a System

When your organization considers a new HR System, it needs to know what information the System will handle, which safeguards apply, and who can authorize it to operate. The same System record carries that work through evaluation and into ongoing compliance.

## Classify the System

The System's owner starts by [creating and classifying a System](../tasks/create-system.md). This records what the System does, how it is deployed, and which **Information Types** it handles. If the HR System handles employee records, the Sensitivity Level must be at least as high as the level assigned to that Information Type. Its classification also records the impact of losing integrity or availability.

The System's **Framework Scope** starts with the base Framework. Other Frameworks can be selected for the System or brought into scope through a **Compliance Boundary**. A Boundary groups Systems under a shared compliance scope and has its own Statement of Applicability.

## Work out which Controls apply

A **Framework** contains **Requirements**. A **Control** is a safeguard that can fulfil one or more of those Requirements. **Control Mappings** connect the two. For example, a Control for reviewing who can access the HR System can support Requirements in more than one Framework.

The app uses the System's Framework Scope and classification to determine which Controls apply. The **Controls** tab shows that work. The **Requirements** tab shows how the applicable Controls contribute to Requirement status in each Framework. A Framework's **Compliance Percentage** is the share of its applicable Requirements that are Met. The **Statement of Applicability** lets you examine applicability and coverage across Systems in scope.

![Framework Scope and classification determine which System Controls apply. The System Assessment and any inherited implementation determine each Control’s effective status. Organizational Controls contribute their Organization status directly. Control Mappings connect these statuses to Requirements and the Compliance Percentage.](/help-diagrams/control-applicability.svg)

## Assess Controls, document evidence, and review Risks

On the **Controls** tab, the System's owner records an Assessment and adds evidence. The Organization or a **Provider System** can supply a Control the HR System inherits. The app considers that inheritance and the System's own Assessment when it determines the Control's effective status.

[Assess Controls](../tasks/assess-controls.md) and [provide required documents](../tasks/provide-documents.md) on the System page. A gap in a safeguard can raise a **Risk**. The **Risks** tab brings those Risks together for a **Risk Analysis**, where the facilitator [records the review](../tasks/run-risk-analysis.md) and assigns an owner to each Open or Accepted Risk.

If the organization is considering several HR Systems, it can [compare Candidates](../tasks/compare-candidates.md) using their first-round Controls. The selected System keeps the Assessments already recorded on it.

## Evaluate the System and decide whether it can operate

Open the **Evaluation** tab on a staged System to see its current stage, who acts next, and what the next action requires. The System's owner [submits the first round](../tasks/submit-staged-work.md) once the required Assessments, classification, Business System Owner, and Risk Analysis are in place.

At **OG1**, the base review and any Review Groups with first-round Controls in their remit choose **Self** or **Full**. A Full verdict from any group puts the System on the Full Track. Both paths require second-round work and a Risk Analysis. The Full Track also includes Qualification, additional documentation and reviews, and a decision at **OG2** about whether to proceed.

At **OG3**, the **Business System Owner** [decides](../tasks/decide-onboarding-gate.md) whether to authorize the System to operate, reject it, or send it back. On the Full Track, Review Groups give Recommendations before the business decision. Authorization gives the System **ATO**. After the System moves into operation, the System's owner or an Admin can [mark it Onboarded](../tasks/mark-onboarded.md).

![At OG1 the Self Track proceeds to the second round. The Full Track passes through Qualification, first documentation, the first advisory review, and OG2 before joining the second round. Both paths complete a Risk Analysis. The Full Track has a second advisory review before OG3. Authorization grants ATO, followed by Onboarded after cutover.](/help-diagrams/staged-evaluation.svg)

For a System using [classic review](../tasks/classic-review.md), submit it to start a **Review Round**. Its **Review Steps** appear in **Approval and activity**. Every step in the round must approve before the System receives ATO.

## Keep compliance current

If the HR System starts handling more sensitive information or enters another Framework's scope, the app recalculates which Controls apply. When a qualifying change brings new Controls into a review group's remit on a System with ATO or an Onboarded System, a [**Change Review**](../tasks/review-system-changes.md) asks the affected groups for Recommendations and the Business System Owner for a decision.

An **Internal Auditor** can verify an implementation through a **Check-up**. The recipient [answers questions and provides evidence](../tasks/answer-check-up.md). The Internal Auditor evaluates that response and records a finding. A **Nonconformity** opens a Risk and a [Corrective Action](../tasks/verify-corrective-action.md), and moves a Fulfilled implementation back to In Progress.

### Related tasks
- [Renew Control Evidence](../tasks/renew-evidence.md), [request a Waiver Approval](../tasks/request-waiver-approval.md) or [rate a Risk](../tasks/rate-risks.md) to record the work the System still needs.
- [Review the Boundary's Statement of Applicability](../tasks/export-boundary-statement.md) and [prepare a Leadership Report](../tasks/publish-leadership-report.md) for the scope you oversee.
- Use [Vendor reviews](../tasks/review-critical-vendor.md), [Processing Activities](../tasks/record-processing-activity.md) and [Business Services](../tasks/maintain-business-service.md) to maintain the records around your System.

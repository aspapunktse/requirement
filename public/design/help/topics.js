// Sample Help articles shared by the two design proposals.
window.HELP_TOPICS = {
  'system-lifecycle': {
    title: 'The life of a System',
    intro: 'Follow a payroll System from its first classification to authorization to operate and ongoing compliance.',
    sections: [
      ['Classify the System', 'The System’s owner records the Information Types it will handle, its Sensitivity and Impact Levels, and how it is deployed. Framework Scope and classification determine which Controls apply. A Compliance Boundary can bring an additional Framework into scope.'],
      ['Assess Controls and record Risks', 'Frameworks contain Requirements. Control Mappings show which Controls satisfy each Requirement. Payroll can implement a Control itself or inherit an implementation from the Organization or a Provider. The owner records answers and evidence, and a Risk Analysis records open Risks and their owners.'],
      ['Evaluate and authorize', 'The first staged gate chooses Self or Full evaluation. On the Full track, the Onboarding Advisory Group gives Recommendations and the Business System Owner decides at the gates. ATO authorizes the System to operate. The System’s owner marks it Onboarded after cutover. Systems using classic review follow parallel Review Steps.'],
      ['Keep compliance current', 'A scope change can add Controls after onboarding. The System’s Requirements show the effect of its mapped Controls. Internal Audits gather evidence through Check-ups, and a Nonconformity can open a Risk to follow up. The Statement of Applicability explains which Requirements apply across the relevant scope.'],
    ],
    related: ['create-system', 'staged-evaluation', 'classic-review', 'answer-check-up'],
  },
  'create-system': {
    title: 'Create and classify a System',
    intro: 'Record what the System does, what information it handles, and the Frameworks and Providers that apply.',
    who: 'System Owners, Risk Owners, and Admins can create a System.',
    steps: [
      'Open Systems and start the guided interview.',
      'Describe the System and choose its Deployment Facets and Information Types. Set the Sensitivity Level at or above the highest level required by those types.',
      'Review Framework Scope, add any Provider dependencies, and create the System. Open Profile to revisit its classification.',
    ],
    related: ['assess-controls', 'system-owner'],
  },
  'assess-controls': {
    title: 'Assess Controls and provide documents',
    intro: 'Record how a System fulfils Controls and provide the documentation its stage requires.',
    who: 'The System’s owner or an Admin.',
    steps: [
      'Open the System’s Controls tab and choose a Control. Check whether the status comes from the System, the Organization, or a Provider.',
      'Record the answer, evidence and notes. A No answer can open a linked Risk.',
      'On the Documentation tab, add the requested link or file and mark the Document Requirement as provided.',
    ],
    related: ['staged-evaluation', 'run-risk-analysis'],
  },
  'compare-candidates': {
    title: 'Compare Candidates',
    intro: 'Use a Comparison to review two to five staged Systems side by side for the same business need.',
    who: 'System Owners, Risk Owners, and Admins can create a Comparison. Its owner or an Admin records the outcome.',
    before: 'Staged evaluation for new Systems must be on to create a new Candidate. Applicable first-round Controls must be marked for the Comparison to show a score.',
    steps: [
      'Open Systems → Comparisons and choose New Comparison. Name the need the decision will address.',
      'Choose Add Candidate to pick an existing staged System or create one through the interview. A named participant can add Systems they own.',
      'On each Candidate’s System page, answer its first-round Controls. Review the Comparison’s Control table, answered counts, and scores as the assessments come in.',
      'Record one Candidate or none, with a comment. The Comparison closes and keeps the scores and counts from that decision.',
    ],
    sections: [
      ['Read the Comparison Score', 'Nine Fulfilled Controls out of 13 counting first-round Controls score 69%. Not Applicable Controls are excluded. Unanswered, Waived, and In Progress Controls still count in the denominator. A Candidate with unanswered Controls is marked incomplete.'],
    ],
    related: ['assess-controls', 'staged-evaluation', 'framework-owner'],
  },
  'run-risk-analysis': {
    title: 'Run a Risk Analysis',
    intro: 'Record a meeting that reviews a System’s Risks and assigns someone to each Risk.',
    who: 'A Risk Owner, Risk Facilitator, or Admin who is not the System’s owner.',
    steps: [
      'On the System’s Risks tab, open the Risk Analyses card. If the System is staged, check who is named to lead.',
      'Record the date, participants, and notes. Review existing Risks, log any new ones, and assign each a Risk owner.',
      'Complete the analysis after all Risks that need an owner have one. The completed record appears in the System’s activity.',
    ],
    related: ['risk-owner', 'risk-facilitator', 'staged-evaluation'],
  },
  'staged-evaluation': {
    title: 'Submit and decide on a staged System',
    intro: 'Use the Evaluation tab to see the current stage, the work still due, and who acts next.',
    who: 'The System’s owner or an Admin prepares the submission. Reviewers and Review Groups give verdicts or Recommendations. The Business System Owner, or an Admin who does not own the System, records the business decisions.',
    steps: [
      'Assign a Business System Owner and prepare the classification, first-round Assessments, and completed Risk Analysis. Submit from Evaluation.',
      'The base review and the Review Groups in scope determine Self or Full at OG1. Follow the next stage shown in Evaluation. Full includes qualification and Onboarding Advisory Group reviews.',
      'At OG3 the Business System Owner or an eligible Admin records the decision and a comment. After ATO, the System’s owner marks it Onboarded when cutover is complete.',
    ],
    related: ['run-risk-analysis', 'business-system-owner', 'classic-review'],
  },
  'classic-review': {
    title: 'Submit and review a System in classic review',
    intro: 'Use the classic Review Round for Systems that follow the Draft and In Review workflow.',
    who: 'The System’s owner or an Admin submits. A Reviewer or Admin decides the base Review Step. A Review Group member or Admin decides that group’s step.',
    steps: [
      'Complete the mandatory Control Assessments and submit the System for review.',
      'Reviewers open their assigned Review Step from My tasks and record a decision with a comment.',
      'All Review Steps must approve for the System to reach ATO. If a step rejects, revise the System in Draft and start another Review Round.',
    ],
    related: ['staged-evaluation', 'reviewer', 'review-group-member'],
  },
  'answer-check-up': {
    title: 'Answer a Check-up',
    intro: 'Send evidence about how a Control is implemented for an Internal Audit.',
    who: 'The Check-up recipient, typically the System’s owner or the relevant Control Owner.',
    steps: [
      'Open the Check-up from My tasks or Check-ups.',
      'Answer each question Yes, No, or N/A, and add a description and evidence links.',
      'Submit your response for the Internal Auditor to evaluate. Your answers leave the Control status as it was.',
    ],
    related: ['evaluate-check-up', 'control-owner'],
  },
  'evaluate-check-up': {
    title: 'Evaluate a Check-up',
    intro: 'Record the Internal Audit finding after reviewing the response and evidence.',
    who: 'Only an Internal Auditor can evaluate a Check-up.',
    steps: [
      'Open the Internal Audit and choose a Check-up awaiting evaluation.',
      'Review the response and evidence. Record Conforming, Observation, or Nonconformity with a comment.',
      'Save the evaluation. A Nonconformity opens a Risk and can move a Fulfilled Control back to In Progress.',
    ],
    related: ['answer-check-up', 'internal-auditor', 'risk-owner'],
  },
  'manage-users': {
    title: 'Manage Users and roles',
    intro: 'Create Users and keep their details and app roles current.',
    who: 'Admin.',
    steps: [
      'Open Admin → Users.',
      'Create a User or edit their name, email, or role. Before changing a role, review the warning about responsibilities the User still holds.',
      'Save the change. The app records it in activity and prevents demotion of the last Admin.',
    ],
    related: ['manage-review-groups', 'admin'],
  },
  'manage-review-groups': {
    title: 'Set up Review Groups',
    intro: 'Maintain the people who review Systems for a Framework.',
    who: 'Admins manage groups and their members. Admins and Compliance Managers can tie a group to a non-base Framework.',
    steps: [
      'Open Admin → Review Groups, create a named group, and add members.',
      'On the relevant Framework, choose the Review Group for that Framework.',
      'Check that the group has members. Its remit follows the relevant Controls on each System.',
    ],
    related: ['curate-frameworks', 'review-group-member', 'admin'],
  },
  'curate-frameworks': {
    title: 'Curate Frameworks and Controls',
    intro: 'Set up Requirements and map them to the shared Control Library.',
    who: 'Compliance Managers and Admins curate the library. Framework Owners can curate the non-base Frameworks they own.',
    steps: [
      'Open Frameworks and select a Framework. Use its coverage page to review Requirements and gaps.',
      'Map Requirements to Controls and choose Full or Partial Coverage. Create a Supplementary Control when needed.',
      'Review the mappings and publish the Framework when ready. Mark first-round Controls where the evaluation design calls for them.',
    ],
    related: ['manage-review-groups', 'compliance-manager', 'framework-owner'],
  },
};
window.HELP_ROLES = [
  ['system-owner', 'System Owner', 'Create Systems. For a System you own, prepare its classification, Assessments, and documentation. Look in My tasks for work due on your Systems.', ['create-system', 'assess-controls', 'staged-evaluation']],
  ['reviewer', 'Reviewer', 'Review the base Controls and ask Assessment Queries. Look in My tasks for a Review Step or evaluation decision that needs your attention.', ['staged-evaluation', 'classic-review']],
  ['risk-owner', 'Risk Owner', 'Manage Risks across Systems and at the Organization.', ['run-risk-analysis', 'risk-assignee'], [
    ['Where to start', 'Use My tasks to find Risk Analyses you can conduct and Open Risks assigned to you. Open Risks to review the wider register.'],
    ['Who acts next', 'After a Risk Analysis, the assigned Risk owner can find their Risk in My tasks. In staged evaluation, the Business System Owner uses the Risk summary when making the gate decision.'],
  ]],
  ['risk-facilitator', 'Risk Facilitator', 'Lead Risk Analysis meetings and assign a Risk owner. Look in My tasks for a Risk Analysis you can conduct.', ['run-risk-analysis', 'risk-owner']],
  ['business-risk-owner', 'Business Risk Owner', 'Use My Business Risks to read Risks and Compliance Percentages in your assigned Business Units and Frameworks. Open an in-scope System to see its detail.', ['system-lifecycle', 'risk-owner']],
  ['compliance-manager', 'Compliance Manager', 'Curate Frameworks, Controls, Control Mappings, and the catalogs that guide System owners.', ['curate-frameworks', 'manage-review-groups', 'framework-owner'], [
    ['Where to start', 'Open Frameworks, then the coverage page for the Framework you are curating. Review Requirements with no mappings or only partial coverage before publishing.'],
    ['Who acts next', 'Once the content is published and in scope, System owners assess the Controls that apply. Ask an Admin to add Review Group members if the Framework’s group is empty.'],
  ]],
  ['internal-auditor', 'Internal Auditor', 'Plan and launch Internal Audits, evaluate answered Check-ups, and close each audit after every Check-up has been evaluated or withdrawn.', ['evaluate-check-up', 'answer-check-up'], [
    ['Where to start', 'Open Internal Audits. Use Awaiting evaluation to find audits with responses ready, then choose a Check-up to evaluate.'],
    ['Who acts next', 'The System’s owner or Control Owner responds to the Check-up before you evaluate it. A Nonconformity opens a Risk for follow-up by a Risk Owner or Admin.'],
  ]],
  ['viewer', 'Viewer', 'Read the Systems and catalogs available to you. Start with the lifecycle overview to understand what each status and result means.', ['system-lifecycle']],
  ['admin', 'Admin', 'Set up Users, Review Groups, and app settings. Changes to the staged evaluation setting affect new Systems.', ['manage-users', 'manage-review-groups', 'staged-evaluation']],
];
window.HELP_ASSIGNMENTS = [
  ['systems-owner', 'System’s owner', 'Prepare the System, answer its Controls, provide documentation, and submit it for evaluation or classic review.', ['assess-controls', 'staged-evaluation', 'classic-review']],
  ['business-system-owner', 'Business System Owner', 'Look in My tasks for staged decisions on your System. Record whether to proceed, authorize, send back, or reject as the stage allows.', ['staged-evaluation']],
  ['framework-owner', 'Framework Owner', 'Mark the Framework’s first-round Controls. For a non-base Framework you own, curate its Requirements and mappings and publish when ready.', ['curate-frameworks', 'compare-candidates']],
  ['control-owner', 'Control Owner', 'Maintain a Control’s Organization implementation. Respond to any Organization Check-up assigned to you.', ['answer-check-up', 'system-lifecycle']],
  ['boundary-owner', 'Boundary Owner', 'Maintain your Compliance Boundary’s scope and membership, and review its Statement of Applicability.', ['system-lifecycle']],
  ['risk-assignee', 'Risk owner', 'Follow the Risk from My tasks to review its source and the mitigation recorded on it. The Risk Owner role or an Admin manages Risk status and mitigation.', ['run-risk-analysis', 'risk-owner']],
  ['review-group-member', 'Review Group member', 'Review the Controls in your group’s remit. Look in My tasks for the group’s Review Steps, verdicts, and Recommendations.', ['staged-evaluation', 'classic-review']],
];

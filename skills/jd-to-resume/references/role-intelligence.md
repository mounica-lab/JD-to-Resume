# Adaptive functional role intelligence

Titles are weak priors, never fixed profiles. Read each JD independently. Extract atomic hiring outcomes, supporting skills and preferences; combine paraphrases into one requirement and preserve source excerpts/locations in the private role record. Mark eligibility separately (e.g., work authorization, mandated certification, language). Do not use eligibility as a proxy for capability.

## Functional lenses (extensible by reviewed schema revision)
| ID | Lens | Typical evidence |
|---|---|---|
| product | Product Management | discovery, product strategy, prioritization, adoption |
| technical_product | Technical Product Management | platform/API decisions, engineering constraints, architecture tradeoffs |
| ai_evaluation | AI and Evaluation | eval design, model behavior, failure modes, human review |
| program | Program Management | cross-team dependencies, governance, program outcomes |
| project_delivery | Project Management and Delivery | scope, schedule, milestones, resources, delivery risk |
| growth_gtm | Growth, Marketing and GTM | acquisition, activation, experiments, launch channels |
| commercial | Business and Commercial Management | pricing, revenue, unit economics, business cases |
| operations | Operations Management | SOPs, capacity, quality of service, repeatability |
| customer_solutions | Customer Deployment and Solutions | discovery with customers, integration, deployment, adoption |
| quality_risk | Quality, Reliability and Risk | validation, testing, reliability, release gates, compliance |

## Weighting
Assign each distinct non-eligibility requirement 3 points (core outcome), 2 (required support), or 1 (preferred). Allocate its points across one or more lenses using nonnegative shares totaling 1. Record rationale and uncertainty. Sum points per lens; divide by total and normalize using largest-remainder rounding to integer percentages, tie-break by lens ID. If no functional requirements can be supported, return insufficient information, not a fictitious profile. Percentages are estimated hiring emphasis, not employer scores, working hours, or bullet allocations.

## Depth and ownership
Depth: D0 not required; D1 awareness/assisted execution; D2 independent practitioner; D3 handles complex tradeoffs and designs repeatable methods; D4 sets direction/standards across systems or organizations. Ownership: O1 contributor; O2 owns a defined workstream; O3 accountable for end-to-end outcome; O4 portfolio/organizational accountability. Calibrate using verbs, scope and decision rights, not senior titles or tenure. Assess required and demonstrated levels separately. Document leadership/influence, domain, scale/complexity and strategic judgment explicitly. Record confidence (high/medium/low) and assumptions. Identify intersections (e.g., AI evaluation × quality risk × delivery) as a hiring problem with joint evidence, not just co-occurring keywords.

Keep raw JD text and company-specific analysis in private workspace. Use the role schema and deterministic validator; model judgment determines assignments, not the arithmetic.

## Hiring-risk reduction
Infer three to five material hiring concerns from the actual JD, without treating guesses as employer scoring. In a private companion record, identify each concern, supporting JD requirements, proof needed (depth, decision rights, complexity, stakeholders, outcomes), priority, and known qualification gap. Use the concerns to select and sequence evidence and revisit them in final review. A real eligibility, domain, scale or capability gap must remain visible in the private assessment; a missing or weakly expressed supported story is a retrieval, curation or presentation failure instead. Do not optimize a profile for the candidate's preferred identity independently of the JD. Different roles require different concern sets.

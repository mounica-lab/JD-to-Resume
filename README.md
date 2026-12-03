# JD-to-Resume

Understand the role. Curate the evidence. Communicate the value.

An adaptive AI skill that transforms job descriptions into evidence-grounded, role-specific résumés using functional role intelligence, competency mapping, human-guided learning and regression-tested quality improvement.

## Start here
1. Give a repository-aware AI agent [the skill](skills/jd-to-resume/SKILL.md), a job description, and access to an explicitly authorized **private** career evidence workspace.
2. The agent analyzes the hiring problem, maps required depth and ownership, retrieves evidence, curates achievements, reviews claims and generates a standalone two-page LaTeX résumé.
3. Compile and verify the PDF locally when the required tools are available. Review remaining gaps and evidence questions before submitting.

This is a model-runner-neutral skill, not a hosted résumé app. A human or authorized AI runner must supply reasoning and private workspace access. GitHub does not perform that reasoning. No API credential is needed for the deterministic checks.

## Project layout
- `skills/jd-to-resume/`: executable agent instructions, methodology, writing and LaTeX template.
- `schemas/`: structured role, evidence, mapping, output and learning contracts.
- `evals/`: synthetic fixtures and behavior expectations; never real career records.
- `scripts/`: deterministic validation, test suite and document verification.
- `governance/`, `learning/`: review, privacy, scoped learning and improvement process.
- `AGENTS.md`, `CONTRIBUTING.md`: maintainer instructions.

## Run checks
Requires Node.js 20+ and, for optional PDF checks, Python 3, pdflatex, pdfinfo and pdftotext.
```sh
node scripts/test.mjs
node scripts/validate.mjs role evals/fixtures/role-consumer.json
python3 scripts/validate_document.py evals/fixtures/synthetic-resume.tex --expected-text "Synthetic Candidate" --expected-text "Synthetic Example Company"
```
Only compile trusted LaTeX in an isolated environment. The deterministic suite tests contract and validation behavior; it does not establish model reasoning quality, ATS compatibility, or employment outcomes. See [evaluation protocol](evals/README.md).

## Privacy and status
Public repository: only generic methods, synthetic examples and sanitized test cases. Do not store real evidence, job application history, recruiter feedback, generated résumés, credentials or personal preferences here (including branches, issues, PRs, logs and artifacts). Keep private data outside the checkout. No license selected yet; public visibility is not an open-source license. Phase 1–2 baseline and Phase 3 governance groundwork; autonomous event execution requires a separately authorized runner and approval configuration.

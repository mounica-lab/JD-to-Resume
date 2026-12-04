# Contributing

Use synthetic fixtures only. Before making changes, describe the issue, scope, acceptance criteria and expected risk. Read AGENTS.md and governance/privacy.md. Do not copy real résumé fragments, JDs with confidential context, personal identifiers, recruiter correspondence, private feedback or secrets into examples or reports.

Run `node scripts/test.mjs` and affected judgment-based evaluations when a model runner is available. For template changes, run the document checker on trusted synthetic input and inspect page count and extracted text. Report not-run checks explicitly. Add regression coverage before fixing a defect; preserve prior decisions.

Open a PR with the exact revision and evidence. Routine maintenance still uses a PR; material behavior, evaluation, privacy, security and autonomy changes require explicit owner approval. A public issue or random comment is not authorization. Do not merge or publish candidate output on someone else's behalf. License selection is reserved to the owner.

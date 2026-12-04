# Data contracts

Draft 2020-12 JSON schemas for private runner artifacts and synthetic fixtures. The dependency-free validator implements the exact subset used here (type, enum, required, properties, additionalProperties, items, minItems, minLength, pattern, minimum, maximum). It rejects unsupported keywords rather than pretending to be a full JSON Schema engine. Never store real records in this repository. Shape validation is separate from semantic review.

The execution-review schema supplements, rather than replaces, individual record schemas. The strict execution command requires a complete role/evidence/mapping/output/review bundle. Do not use the partial-bundle CLI as a final-delivery gate.

The metric-audit contract is required for new strict executions. It inventories discovered metrics, distinguishes raw and derived kinds, binds selected values to claim references, and preserves calculation inputs, intervals and reporting rationale. Old frozen bundles remain valid only under their pinned revision; a partial validation is not a final audit.

The existing metric-audit contract now includes required claim-level synthesis records. Earlier frozen bundles are evaluated under their pinned revisions; do not silently backfill them.

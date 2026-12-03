# Data contracts

Draft 2020-12 JSON schemas for private runner artifacts and synthetic fixtures. The dependency-free validator implements the exact subset used here (type, enum, required, properties, additionalProperties, items, minItems, minLength, pattern, minimum, maximum). It rejects unsupported keywords rather than pretending to be a full JSON Schema engine. Never store real records in this repository. Shape validation is separate from semantic review.

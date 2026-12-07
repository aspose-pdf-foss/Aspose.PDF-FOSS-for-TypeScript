# Live worksheet formulas

The approved API uses `AddXlsx(bytes, { interactiveForms: true })` for editable inputs and live results. A separate calculation switch would preserve cache-only interactive imports at the cost of a second mode. The shared switch matches the Java API. Static import remains the default.

Parse a bounded subset of Excel formulas, including arithmetic, comparisons, SUM, IF, rectangular ranges and local or cross-sheet A1 references. Generate calculation actions from the parsed operations and resolved field names. Keep the saved cache as the initial appearance. A supporting viewer recalculates in dependency order after an edit. Report unsupported and circular calculations by worksheet and address. Bind repeated imports to their own fields, including when a name collides with an existing form.

# Compile self-contained Markdown guide articles at build time

Each guide article lives in one Markdown file with YAML frontmatter, so adding or revising an article does not require editing a separate registry or encoding prose in a custom TypeScript structure. Vite discovers the files, validates their metadata and unique slugs, then compiles their bodies into sanitized trees. Rendering, search text and contents all derive from those trees; the browser receives generated data rather than a Markdown/YAML compiler.

This keeps metadata and prose together while retaining validation against actual staff permissions. A hand-maintained typed catalog would split each new article across files; MDX would add executable component authoring without a current need. Existing URLs, section-index fragments, article wording and permission filtering are preserved. The code-maintained content decision in [ADR 0006](0006-guide-content-maintained-with-application.md) remains unchanged.

# Ръководство

Decision: [staff-owned guide content](../adr/0005-staff-owned-guide-content.md).

## Version 1 — reading experience

- Entry on the backoffice home and shared module navigation, without selecting an event.
- Group task articles under existing operational modules, including Програма. Hide groups with no articles available to the caller.
- Match article audiences against effective operational permissions, including direct article URLs. Role names are not checked.
- Preserve automatic entry into a sole operational module; Ръководство does not count as an operational module.
- Provide Bulgarian task guides for participant replacement on the bus, with search, article section links and related articles. Write for experienced staff: focus on process rules, meaningful choices and consequences; omit explanations of basic controls. Do not impose a fixed article outline.
- Link the replacement dialog to the replacement guide. The separate boarding and payment articles were removed at the user’s request.
- Callers with backoffice access but no applicable articles see an explanatory empty state.

Version 1 content lives in `frontend/src/ui/pages/guide/articles.ts`. Its static instructions contain no participant information. Audience filtering controls discovery and reading inside the application; the static assets are not a confidentiality boundary.

## Version 2 — required staff editing

Staff editing is explicitly required by version 2 at the latest; version 1 is the reading experience for evaluating the module.

- Persist articles on the server and migrate the initial guides without overwriting subsequent staff edits.
- Add a dedicated guide editing permission, independent of operational permissions. Update Logto setup, principal scopes and role assignment documentation together.
- Let designated staff create and edit titles and article content, choose a module, and select operational audience permissions from a controlled list. Editors must be able to manage articles outside their own operational audience.
- Provide a visual editor with headings, bold, links, ordered steps and lists. Do not require Markdown or HTML; image uploads and attachments are deferred.
- Store drafts separately from published content. Saving a draft must leave the published version intact. Publish explicitly; the same editor can write and publish.
- Unpublish without deleting the retained content. Ordinary readers must never receive drafts or unpublished articles, including through direct URLs; enforce audience permissions on the server.
- Validate and sanitize rich content and links on the server. Record who edited and published. Prevent concurrent edits silently overwriting one another.
- Verify persistence across restarts, permission enforcement, draft isolation, publishing, unpublishing and conflict handling before release.

No guide content administration or publishing actions are exposed in version 1.

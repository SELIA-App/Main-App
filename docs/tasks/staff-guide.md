# Ръководство

Decision: [maintain guide articles with the application](../adr/0006-guide-content-maintained-with-application.md). This replaces the earlier requirement for staff editing.

## Reading experience — implemented

- Entry on the backoffice home and shared module navigation, without selecting an event.
- Group task articles under existing operational modules, including Програма. Hide groups with no articles available to the caller.
- Match article audiences against effective operational permissions, including direct article URLs. Role names are not checked.
- Preserve automatic entry into a sole operational module; Ръководство does not count as an operational module.
- Provide search and article section links. The bottom „Още по темата“ section was removed at the user's request.
- The guide index uses the available page width, with cards filling each row automatically at a minimum width of 18rem. Keep the same page width and column layout when there are fewer articles: empty column slots remain, and the existing cards do not stretch across them. Small screens fall back to one column; individual articles retain their narrower reading width.
- Keep the approved Bulgarian article about participant replacement on the bus and the link to it from the replacement dialog.
- Callers with backoffice access but no applicable articles see an explanatory empty state.
- The temporary example articles and separate boarding/payment articles have been removed at the user's request.
- A new set of temporary samples in `frontend/content/guides/preview/` is currently retained for reviewing the wider card layout; the two permanent articles remain unchanged.

Each article lives in one Markdown file under `frontend/content/guides/<module>/`, with YAML frontmatter for its title, summary, stable slug, module, audience and order. A Vite plugin validates and compiles the files into a generated catalog at build time. Content changes alongside the application. See [the authoring instructions](../../frontend/content/README.md). Instructions contain no participant information. Audience filtering controls discovery and reading inside the application; static assets are not a confidentiality boundary.

## Completed updates

- Ръководство has its own graphite-gray accent in both light and dark themes, replacing the teal shared with Система.
- „Промяна на лични данни“ is available under Събития with `events:admin`. It follows Участници → participant → Лични данни → Редактирай лични данни → Запази промените, covering Собствено име, Бащино име, Фамилия, Пол and Дата на раждане. It includes no explanation of internal data categories or storage.
- The article includes the requested note: „Имейлът и телефонът се променят от самия потребител през „Моят профил → Контакти → Промени“.“
- Mentions of SELIA were removed from the replacement article. Its other approved wording and formatting remain unchanged.
- The editorial rules below apply to current and future articles.

## Editorial rules for all guide articles

- Write for ordinary staff using the screens, with natural Bulgarian and complete references such as „качен в автобуса“.
- Explain the task, meaningful choices, consequences and any required follow-up. Do not teach basic interface concepts such as filters, or explain internal data categories that do not help staff complete the task.
- Use the labels people actually see on screen, including „Лични данни“ and „Провери за профил“.
- Keep implementation details out of the articles. Do not mention Logto, APIs, databases, code identifiers or SELIA. Describe the person's profile and the visible result, without explaining where the data is stored.
- Keep each article's structure appropriate to its process; there is no mandatory outline.
- Preserve approved articles when making small requested changes. Change only the requested passages.

## Out of scope

Staff editing is cancelled, rather than deferred to a later version. There is no version 2 editing project: no in-app editor, article database, editing permission, drafts, publishing, unpublishing, revision workflow or concurrent-edit handling. New articles and corrections are maintained with the application.

## Permanent content architecture — implemented

- One self-contained Markdown file per article; no hand-maintained catalog entries.
- YAML metadata is validated with the shared frontend staff permissions. Missing or malformed metadata, invalid modules/audiences, empty bodies and duplicate slugs fail the build.
- The build parses Markdown with remark, converts it to a sanitized syntax tree and generates readable search text and contents targets from that same tree. React renders the tree without injecting HTML strings or parsing Markdown in the browser.
- Existing article slugs, section-index fragments, module grouping and permission checks are preserved. The migration was checked against the prior content for identical visible prose, heading/list/paragraph order, emphasis and metadata.
- Vite discovers article file additions, edits and removals during development. No database, content API, separately maintained search text or manual contents list is introduced.
- The removed „Още по темата“ footer remains absent.

Planning record: [guide storage map](../wayfinder/guide-article-storage/map.md).

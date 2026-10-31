# Ръководство

Decision: [maintain guide articles with the application](../adr/0006-guide-content-maintained-with-application.md). This replaces the earlier requirement for staff editing.

## Reading experience — implemented

- Entry on the backoffice home and shared module navigation, without selecting an event.
- Group task articles under existing operational modules, including Програма. Hide groups with no articles available to the caller.
- Match article audiences against effective operational permissions, including direct article URLs. Role names are not checked.
- Preserve automatic entry into a sole operational module; Ръководство does not count as an operational module.
- Provide search, article section links and related articles.
- Keep the approved Bulgarian article about participant replacement on the bus and the link to it from the replacement dialog.
- Callers with backoffice access but no applicable articles see an explanatory empty state.
- The temporary example articles and separate boarding/payment articles have been removed at the user's request.

Content lives in `frontend/src/ui/pages/guide/articles.ts` and changes alongside the application. Instructions contain no participant information. Audience filtering controls discovery and reading inside the application; static assets are not a confidentiality boundary.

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

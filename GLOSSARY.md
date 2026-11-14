# SELIA registration service

Registration, scoring and on-site logistics for SELIA contests: participants
register for an event, staff run it from the backoffice.

## Access

**Permission**:
A single named right on the registration API resource in Logto, checked by the service on every request. Named `<module>:<function>`: `<module>:admin` is everything in the module, any other function is one job within it (e.g. `scoring:jury`).
_Avoid_: Scope (except when talking about the raw token claim), access, right

**Role**:
A named bundle of permissions assigned to a person in the Logto console. The service never checks roles, only the permissions they carry.
_Avoid_: Group, profile

**Field group**:
A named set of participant fields (e.g. Personal, Travel) that a permission unlocks in the participant list. Holding several permissions shows the union of their groups.
_Avoid_: Projection, view, column set

**Portal**:
The participants' app, on its own domain (`portal.…`): registering for an event, one's own registrations and profile.
_Avoid_: Site, frontend

**Backoffice**:
The staff app, on its own domain (`backoffice.…`): every module together. The same login works on both apps; what one sees in the backoffice depends on one's permissions.
_Avoid_: Admin, admin panel

**Module**:
A self-contained area of the backoffice with its own entry point and access governed by permissions (e.g. Events, System, Accommodation, Logistics, Scoring). Guide articles use the permissions of the tasks they explain.
_Avoid_: Section, app, tab

**Logto notification**:
One thing Logto sent out on someone's behalf: a code by email, a code by SMS, or a webhook about a user (e.g. registered, deleted). Read-only in the System module; the rest of what Logto does is not one.
_Avoid_: Audit log, history (that is the change history of this service), Logto log, event (that is a contest)

## Modules

**Guide (Ръководство)**:
The backoffice module containing detailed staff instructions for completing tasks, including when a task is needed, its usual steps and the differences between available options.
_Avoid_: Документация, Помощ (as the module name)

**Events**:
The module for creating and running every event: its configuration, categories, the participant list, statistics, the event's change history and the export.
_Avoid_: Admin (as a module name), backoffice (that is all modules together)

**System**:
The module for everything not tied to one event: schools, event types, the hotel catalog, empty accounts, Work declarations, the change history across all events and the Logto notifications.
_Avoid_: Settings, catalog (as a module name)

**Accommodation**:
The module for hotels, rooms, travel groups and their placement, plus the on-site desks that work the participant list.
_Avoid_: Accommodation and logistics (as one module)

**Logistics**:
The module for buses: which coaches run, who sits in which, and who has boarded.
_Avoid_: Transport (as a module name)

**Escort**:
A Team member who rides one coach of an event, marks who boarded it and records its passengers' transport payment. A coach may have several escorts.
_Avoid_: Driver, conductor, bus staff

**Travel group**:
Participants who travel and are housed together; the unit that placement puts into rooms.

**Own accommodation**:
A participant who arranges their own stay. They take no bed from us, even when their Travel group is placed in a hotel. In the UI: „Собствено“.
_Avoid_: No accommodation, „Без настаняване“

**Organised accommodation**:
A participant who takes a bed from us: their Travel group is placed in one of the event's hotels, then they get a room there. In the UI: „Организирано“.
_Avoid_: Hotel accommodation

**Awaiting placement**:
A participant with Organised accommodation whose Travel group is not yet placed in a hotel. Not having a room yet is a separate matter. In the UI: „Очаква разпределение“.
_Avoid_: Awaiting accommodation, „Очаква настаняване“, „Без настаняване“ (that is the board's column of groups not placed in a hotel)

## Event structure

**Selected event**:
The one event the backoffice is working on, chosen once and shared by every event-bound module until changed.
_Avoid_: Current event, running event (that is the one happening now)

**Event team**:
The people who work on one event, added by hand from any account. Being on it grants no permission by itself; the team list shows which of our roles each member holds and marks those with none. Jurors are not on it for being jurors. In the UI: „Екип“.
_Avoid_: Staff (that is everyone with a backoffice permission), crew, team (alone, in code and docs)

**Team member**:
One person on an Event team.
_Avoid_: Staff member (unless they also are Staff), volunteer

**Subcategory**:
A grade bracket within a category (e.g. „8–9 клас“), configured together with the category. A student does not pick it: it is derived automatically from their grade. In the UI and in protocols: „Възрастова група“.
_Avoid_: Age group (as a separate concept, in code and docs), „Подкатегория“ (on screen)

## On-site

**Registry**:
The on-site desk where arriving participants are recorded and handed their badge.
_Avoid_: Admission, arrivals desk, registrar

**Arrival**:
The fact that a participant has shown up at the event, recorded once at the Registry.
_Avoid_: Attended, check-in (as a separate fact)

**Call status**:
Whether staff have reached a participant by phone before the event: not called, must be called again, or called. Accommodation and Logistics each keep their own; a call by one says nothing to the other. In the UI: „Обаждане“, with the module named wherever both are shown.
_Avoid_: Phone contact, „Телефонна връзка“, „Прозвъняване“

**Not coming**:
Staff knowing that a participant will not attend the event. One fact for every module: marked on the coach, at the desks or at the Registry, it shows everywhere. It is not a cancellation: the participant keeps their place in the travel group, room and coach until that is settled. On the coach only a Substitution can be recorded for them until the mark is undone. In Scoring their work can be neither turned in nor scored until then; what was already recorded stays. Recording their Arrival undoes the mark. In the UI: „Няма да дойде“.
_Avoid_: Cancelled, absent, no-show

**Substitution**:
One participant coming and attending in place of another already-registered participant, recorded on the coach or at the Registry. On the coach it is recorded quickly and the newcomer counts as boarded; the rest of their data follows as an Incomplete registration. At the Registry everything is taken at once and the newcomer counts as arrived. Someone who has turned in their work cannot be substituted until the turn-in is removed.
_Avoid_: Replacement, swap

**Incomplete registration**:
The registration of someone who came by Substitution on the coach, while it still lacks data the Registry would have asked for at once. Completed later in one form, from the coach, or at the Registry before Arrival. In the UI: „Недовършена регистрация“.
_Avoid_: Draft, pending registration, stage 2

## Scoring

**Juror**:
A person who scores participants, only in the categories they are assigned to.
_Avoid_: Judge (in UI copy), evaluator

**Jury assignment**:
One category a Juror may score in an event, optionally narrowed to one subcategory and/or one Phase. Narrowed to a Phase, the juror scores that phase's criteria and the criteria of no phase, and only while that phase is current. A juror may hold several; giving the same one twice changes nothing. In the UI: „Разпределение“.
_Avoid_: Role (that is a Logto role), allocation

**Coordinator**:
A scoring staff member who oversees every category's scores and ranking, arranges subcategories and participant groups and records turned-in work, but never scores.
_Avoid_: Team, observer

**Phase**:
One round of scoring in an event (e.g. essay, test, top 10); an earlier phase narrows who goes on to the next. While a phase is current, jurors can score or correct only that phase's criteria and those that belong to no phase. Earlier phases' scores are locked for them, and only an admin can still correct them; a later phase's criteria are not open yet and open when it becomes current. In the UI: „Етап“.
_Avoid_: Round, stage

**Main category**:
The category a person registers in. Exactly one per registration, and it may be empty (a non-student, or a substitute before the registration is completed). Some categories are only ever additional and cannot be a main category. Changing it is done by an admin or coordinator, who also decides what happens to the additional categories that depend on it.
_Avoid_: Primary category, category (alone, when both kinds matter)

**Additional category**:
A separate competition with its own criteria, jury and ranking, in which someone takes part beside their main category. Staff add it on site; it is not offered at registration. A category may be open only to some roles, or require that the person already takes part in another one (a group recital requires the recital). In the UI: „Допълнителна категория“.
_Avoid_: Second category, extra category

**Label**:
A choice a participant makes at registration when their category has labels, for example „Дизайн“ or „Концепция“ in game development. It only helps the jury form groups that mix the choices, so it is shown beside people and in the groups screen and the scoring board, and can be filtered there. It has no effect on the ranking and is never shown in it. A category either has labels, and then each participant picks one, or has none. Staff manage a category's labels in its settings; one that participants have chosen cannot be removed. In the UI: „Етикет“.
_Avoid_: Tag, variant, role, subcategory (that is the grade bracket)

**Turned in**:
The mark that a participant's work in one category has been handed over, so it can be scored. Each participation carries its own; in a group category the whole Participant group is turned in at once. Never for someone marked Not coming. The scoring admin may also turn in, in one step, everyone who came in a category (or one of its age groups) where nothing is turned in yet. In the UI: „Предадена работа“.
_Avoid_: Submitted, handed in

**Participant group**:
A person's group in a category: participants of one category who are turned in, scored and ranked together, as one. Each Juror scores the group once and every member gets those scores. A person who competes in several group categories can be in a different group in each, and in at most one per category. Certificates stay personal. A group with a member marked Not coming cannot be scored, and until that is fixed it has no place in the ranking; it waits in „Чакат оправяне“. A category is either a group category or an individual one, never mixed; in a group category no one is turned in or scored without a group, and a group's members are fixed once it has turned in. In the UI: „Група“.
_Avoid_: Team, group (alone), travel group (that is accommodation)

**Duplicate**:
Two or more participants (or Participant groups) in one ranking with the same total. Every duplicate is marked, not only those at the Top-N cutoff, so the jury can resolve them by correcting their scores. In the UI: „Дубликати“.
_Avoid_: Tie (in UI copy), collision

**Points**:
What is given for a criterion, by a Juror (at most one decimal) or for an Automatic criterion, and every average and total built from them (rounded to two decimals). Wherever points are shown — screens, awards, protocols — they have exactly two decimals; an input keeps what the juror typed. In the UI: „Точки“.
_Avoid_: Score (in UI copy), marks

**Automatic criterion**:
A criterion whose Points come from an outside test, not from jurors. Staff insert them from a file („Вмъкване на автоматични точки“), or an outside service sends them. In a group category only the service can; a file cannot. In the UI: „Автоматичен критерий“.
_Avoid_: Computed criterion, „Изчислен критерий“, import (in UI copy)

**Pending result**:
A participant who has turned in but whose result is not yet official, because fewer jurors than required have finished. It has no place. In the UI: „В очакване“.
_Avoid_: Unofficial, incomplete (that is a registration)

**Place**:
A participant's (or Participant group's) position in a ranking. Equal totals share a place and the next place skips them: 1, 1, 3. In a group category places count groups, not members. Those not qualified for a Top-N phase are placed after the qualified, the places continuing, on the points of the phases they took part in. In the UI: „Място“.
_Avoid_: Rank (in UI copy), position

**Top-N**:
The participants (or groups) with the first N places that go on to a Top-N-only phase, counting everyone tied at the cutoff. It is frozen from the phases before that phase and applies while it or a later phase is current. In the UI: „Топ класирани“ (the N), „Само Top-N“ (the phase).
_Avoid_: Finalists, qualifiers (alone)

**Absent**:
A participant registered in the category and age group who has not turned in or is marked Not coming. Protocols list them under the ranked, without a place. In the UI: „Не се явил“ (the wording can be changed on each export).
_Avoid_: Not coming (that is the mark itself), no-show

**Certificate**:
A paper given to a person for one participation: for their place in a category, or, for someone who is not a student, for taking part. Each one is either not written yet, written, handwritten (written by hand), or not needed (none will be made for this participation, by the organisers' decision, not the person's); a handwritten one counts as written, a not-needed one is neither written nor still to write. In the UI: „Сертификат“; handwritten: „Ръчно написан“; not needed: „Без сертификат“.
_Avoid_: Diploma, award (alone)

**Protocol**:
A printed record of one category and age group's results, signed by the jury. A Public protocol („Публичен“) is the ranking with the contest's header. An Overall protocol („Общ“) has the average of all jurors per criterion and every juror's signature. A Juror protocol („Жури“) has one juror's own points and place, and only their signature. The Overall and Juror protocols together are the internal ones („Вътрешно“). In the UI: „Протокол“.
_Avoid_: Report, export (alone), sheet

**Protocol template**:
An Excel file the organizer prepares for a contest and chooses on every export of protocols; it is not kept. It has one sheet per kind of Protocol, and its Markers say where the data goes. Everything else on the sheet, such as the header with logo and background, is copied as it is. In the UI: „Шаблон“.
_Avoid_: Layout, form, preset

**Marker**:
A name in double braces in a Protocol template, such as `{{три имена}}`, that the export replaces with data. A row with participant markers is repeated for every participant, a column with a criterion marker for every criterion. In the UI: „Маркер“.
_Avoid_: Placeholder, tag, variable (in UI copy)

## Payment

**Payment status**:
Whether a participant has paid a part of their fees. The parts are accommodation, transport paid in advance and transport paid on the bus; each is recorded independently.
_Avoid_: Payment info (that is who pays and how, not whether they paid)

## Work declarations

**Work declaration**:
A declaration that people sign because they work on our contests (jurors, Team members, escorts), not because they take part in one. It belongs to no event: someone who signed it has it for every event. Only someone with an account can sign it. It may expire a set number of days after it was signed; without that it never expires. One that is no longer used is archived: it can no longer be signed, and what was signed stays. In the UI: „Служебна декларация“.
_Avoid_: Team declaration, „Декларация за екип“ (Event team is one event's list, and jurors are not on it), declaration (alone, since participants have their own)

**Work declaration signature**:
The fact that one person signed one Work declaration on one date, recorded by staff from the paper they signed; the date cannot be in the future. Signing again adds another one, so earlier ones stay as history, and only the one with the latest date counts. Counted from it, the person's declaration is valid, expiring soon (14 days or fewer left) or expired; active means valid or expiring soon. A signature of an archived declaration is never active. In the UI: „Подпис на служебна декларация“, and the people who have one are „Подписали“.
_Avoid_: Signature (alone, since jurors sign protocols), signed declaration (participants sign theirs too), consent

## Schedule

**Schedule**:
The programme of one event: every Schedule entry from the registration opening until a week after the event ends. Each event has exactly one, shown in the Portal only while it is marked visible.
_Avoid_: Program, programme (in code), timetable, agenda

**Schedule entry**:
One thing that happens on one date of the Schedule: a time, a title, a location, the audiences it is for, its owners and a description. An entry with no audience is for everyone.
_Avoid_: Event (that is a contest), activity, slot, item

**Audience**:
Who a Schedule entry is for, one of a fixed set: students, teachers, parents, chaperones, jury and staff. Portal audiences follow one's participation role in the event's registration.
_Avoid_: Group (that is a travel group), role (that is a Logto role)

**Staff**:
Everyone who holds at least one backoffice permission, unless that permission is only `scoring:jury`. Staff see the whole Schedule, including owners and tasks; its notes only Team members and whoever edits the Schedule.
_Avoid_: Event team (that is one event's hand-picked list), crew, admin

**Owner**:
A Team member responsible for a Schedule entry. An entry may have several.
_Avoid_: Responsible, host, assignee

**Task**:
What one Owner does in one Schedule entry. Seen only by Staff; each Owner sees their own under My tasks.
_Avoid_: Note (notes belong to the entry), duty

**Overlap**:
An Owner being in two Schedule entries whose times overlap on the same date. A warning, never a block, shown only to whoever edits the Schedule and to the Owner under My tasks.
_Avoid_: Conflict, double booking

**Hidden entry**:
A Schedule entry that exists but is not yet shown in the Portal or to the jury.
_Avoid_: Draft, unpublished

**Withdrawn entry**:
A deleted Schedule entry that stays visible, struck through, until its date has passed. In the UI the action is „Отмени“ and readers see the mark „отпада“.
_Avoid_: Cancelled, removed, deleted (in code and docs)

**Entry history**:
Every write to one Schedule entry: who, when, what kind of change, and each changed field before and after. Seen only by Staff. The latest one is shown on the entry as its last change.
_Avoid_: Audit log (that is the general log of every write request), changelog

**Location**:
Where a Schedule entry happens, chosen only from the Schedule's own list of locations.
_Avoid_: Venue, room (that is accommodation), place

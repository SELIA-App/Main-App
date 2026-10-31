// Shared fixture for the expanded participant table: participant rows as the
// event participant page builds them, and a router over the page's real URL
// handling.
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { validateParticipantsSearch } from '../../src/ui/lib/participantsSearch.ts';

export const EVENT_SLUG = 'selia-2026';
export const PARTICIPANTS_PATH = `/events/${EVENT_SLUG}/participants`;

const ROLE_LABELS = { student: 'Ученик', teacher: 'Учител', chaperone: 'Придружител' };

/** One row of the participant page; `overrides` replaces any top-level field. */
export function participant(id, {
  name,
  role = 'student',
  status = 'confirmed',
  category = null,
  subcategory = null,
  school = null,
  grade = null,
  settlement = null,
  transportationType = null,
  accommodationType = null,
  email = `${id}@example.com`,
  phone = '0888000000',
  participantGroupId = null,
  operational = status === 'confirmed' || status === 'waitlisted',
  ...overrides
}) {
  return {
    id,
    code: id.toUpperCase(),
    name,
    email,
    phone,
    category: category?.name ?? '—',
    subcategoryName: subcategory,
    schoolName: school?.fullName ?? null,
    schoolShortName: school?.shortName ?? null,
    role: ROLE_LABELS[role],
    teacherSubject: role === 'teacher' ? 'Математика' : null,
    status,
    attended: false,
    turnedInAt: null,
    cancellationReason: status.startsWith('cancelled') ? 'Болест' : null,
    cancelledAt: status.startsWith('cancelled') ? '2026-10-20T10:00:00Z' : null,
    cancelledBySubject: null,
    cancellationActorName: null,
    scoreState: category ? 'unassigned' : 'no-category',
    registration: {
      id,
      code: id.toUpperCase(),
      status,
      participationRole: role,
      categoryId: category?.id ?? null,
      subcategoryId: subcategory ? `${category?.id}-${subcategory}` : null,
      grade,
      schoolId: school?.id ?? null,
      participantGroupId,
      settlement,
      transportationType,
      accommodationType,
    },
    profile: { id: `sub-${id}`, email, phone, givenName: name },
    operational: operational
      ? {
          school: school ? { name: school.fullName, settlement: school.settlement } : null,
          bus: transportationType?.startsWith('organized') ? { id: 'bus-1', name: 'Автобус 1' } : null,
          logistics: { boardedAt: null, arrivedAt: null },
        }
      : null,
    ...overrides,
  };
}

export const MATH = { id: 'cat-math', name: 'Математика' };
export const IT = { id: 'cat-it', name: 'Информатика' };
export const SMG = { id: 'school-smg', fullName: 'Софийска математическа гимназия', shortName: 'СМГ', settlement: 'София' };
export const PMG = { id: 'school-pmg', fullName: 'ПМГ "Акад. Иван Ценов"', shortName: 'ПМГ Враца', settlement: 'Враца' };

/**
 * Different roles, statuses, schools, categories, groups and grades, plus a
 * row with every optional value empty. In page order (by code).
 */
export const participants = [
  participant('a01', {
    name: 'Мария Петрова', category: MATH, subcategory: '5-7 клас', grade: 6, school: SMG,
    settlement: 'София', transportationType: 'organized_sofia', accommodationType: 'organized',
    participantGroupId: 'group-smg',
  }),
  participant('a02', {
    name: 'Иван Георгиев', category: MATH, subcategory: '8-12 клас', grade: 11, school: PMG,
    settlement: 'Враца', transportationType: 'personal', accommodationType: 'personal',
  }),
  participant('a03', {
    name: 'Елена Димитрова', role: 'teacher', school: SMG, settlement: 'София',
    transportationType: 'organized_sofia', accommodationType: 'organized', participantGroupId: 'group-smg',
  }),
  participant('a04', {
    name: 'Петър Стоянов', status: 'waitlisted', category: IT, subcategory: '8-12 клас', grade: 9,
    school: PMG, settlement: 'Враца', transportationType: 'organized_plovdiv', accommodationType: 'organized',
  }),
  participant('a05', { name: 'Без Данни', role: 'chaperone', email: null, phone: null }),
  participant('a06', {
    name: 'Анна Отказала', status: 'cancelled_by_participant', category: MATH, grade: 7, school: SMG,
  }),
  participant('a07', {
    name: 'Борис Отказан', status: 'cancelled_by_admin', category: IT, grade: 10, school: PMG,
  }),
];

export const activeIds = ['a01', 'a02', 'a03', 'a04', 'a05'];

/**
 * A router over the participant page's URL handling, opened at `href` as on a
 * page load. Outside a browser the router answers a URL it rewrites into
 * canonical form with a redirect, which is followed here as the browser's
 * in-place replacement would be.
 */
export async function participantsRouter(href) {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: '/events/$eventSlug/participants',
    validateSearch: validateParticipantsSearch,
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [href] }),
  });
  await router.load();
  const location = router.state.redirect?.headers.get('Location');
  return location && location !== href ? participantsRouter(location) : router;
}

/** Navigates the participant page to `search(current)`, as its toolbar actions do. */
export async function navigateSearch(router, search) {
  await router.navigate({
    to: '/events/$eventSlug/participants',
    params: { eventSlug: EVENT_SLUG },
    search,
  });
}

/**
 * Browser Back or Forward, settled. Without a mounted `RouterProvider` nothing
 * reloads the router on a history change, so this does.
 */
export async function go(router, direction) {
  if (direction === 'back') router.history.back();
  else router.history.forward();
  await router.load();
}

/** The validated search the page reads, without unset keys. */
export const searchOf = (router) => Object.fromEntries(
  Object.entries(router.state.matches.at(-1).search).filter(([, value]) => value !== undefined),
);

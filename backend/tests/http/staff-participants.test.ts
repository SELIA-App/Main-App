import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError, type ParticipantProfile } from "../../src/core";
import { accommodationOpsRoutes } from "../../src/http/routes/accommodation-ops-routes";
import { registrationRoutes } from "../../src/http/routes/registration-routes";
import type { AppEnv } from "../../src/http/types";
import { withMainParticipation } from "../support/participations";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const REGISTRATION_ID = "22222222-2222-4222-8222-222222222222";
const SCHOOL_ID = "33333333-3333-4333-8333-333333333333";
const SUBCATEGORY_ID = "66666666-6666-4666-8666-666666666666";

const profile = {
  givenName: "Мария",
  middleName: "Иванова",
  familyName: "Петрова",
  birthdate: "1985-03-02",
  gender: "female" as const,
};

const teacherBody = {
  identifier: { email: "Maria@Example.com", phone: "0888123456" },
  profile,
  form: { participationRole: "teacher", schoolId: SCHOOL_ID },
};

/** A student, who is the only one with a main category. */
const studentBody = {
  ...teacherBody,
  profile: { ...profile, birthdate: "2012-03-02" },
  form: { participationRole: "student", schoolId: SCHOOL_ID, grade: 8 },
};

function setup(
  scopes: string[],
  existingAccount: ParticipantProfile | null = null,
  categories: Record<string, Record<string, unknown>> = {},
  labels: { id: string; categoryId: string; name: string }[] = [],
) {
  const calls = {
    created: [] as unknown[],
    createdAccounts: [] as unknown[],
    arrivals: [] as unknown[],
    payments: [] as unknown[],
    deletedAssignments: [] as string[][],
    deletedRoomAssignments: [] as string[][],
    updates: [] as unknown[],
    /** Writes of the main participation's fields. */
    participationUpdates: [] as unknown[],
  };
  const scope = {
    registrationRepository: {
      findBySubjectAndEvent: async () => null,
      findAdminCancelledBySubjectAndEvent: async () => null,
      create: async (input: Record<string, unknown>) => {
        calls.created.push(input);
        // Like the real one: the registration starts with its main participation.
        const { mainParticipation, ...fields } = input as {
          mainParticipation?: {
            categoryId?: string | null;
            subcategoryId?: string | null;
            categoryLabelId?: string | null;
          };
        } & Record<string, unknown>;
        return withMainParticipation({
          id: REGISTRATION_ID,
          status: "confirmed",
          ...fields,
          categoryId: mainParticipation?.categoryId ?? null,
          subcategoryId: mainParticipation?.subcategoryId ?? null,
          categoryLabelId: mainParticipation?.categoryLabelId ?? null,
        });
      },
      get: async () =>
        withMainParticipation({
          id: REGISTRATION_ID,
          eventId: EVENT_ID,
          status: "confirmed",
          transportationType: "organized_sofia",
        }),
      update: async (_id: string, input: Record<string, unknown>) => {
        calls.updates.push(input);
        return withMainParticipation({ id: REGISTRATION_ID, ...input });
      },
    },
    participationRepository: {
      updateMain: async (_registrationId: string, fields: Record<string, unknown>) => {
        calls.participationUpdates.push(fields);
        return null;
      },
    },
    participantRepository: {
      ensure: async () => {},
      ensureCode: async () => "12345",
    },
    schoolRepository: {
      get: async () => ({ region: "София-град", settlement: "София" }),
    },
    transportOptionGroupRepository: { listByEvent: async () => [] },
    busAssignmentRepository: {
      deleteByRegistrations: async (ids: string[]) => {
        calls.deletedAssignments.push(ids);
      },
    },
    roomAssignmentRepository: {
      deleteByRegistrations: async (ids: string[]) => {
        calls.deletedRoomAssignments.push(ids);
      },
    },
    participantLogisticsRepository: {
      upsertState: async (input: unknown) => {
        calls.arrivals.push(input);
        return input;
      },
    },
    participantPaymentRepository: {
      upsertState: async (input: unknown) => {
        calls.payments.push(input);
        return input;
      },
    },
  };
  const dependencies = {
    ...scope,
    eventRepository: { get: async () => ({ id: EVENT_ID }) },
    categoryRepository: { get: async (id: string) => categories[id] ?? null },
    subcategoryRepository: {
      listByCategory: async () => [{ id: SUBCATEGORY_ID, minGrade: null, maxGrade: null }],
    },
    categoryLabelRepository: {
      listByCategory: async (categoryId: string) =>
        labels.filter((l) => l.categoryId === categoryId),
    },
    participantDirectory: {
      lookupByExactIdentifier: async () => existingAccount,
      createUser: async (input: unknown) => {
        calls.createdAccounts.push(input);
        return { profile: { id: "new-user", ...profile }, created: true };
      },
      patchById: async () => true,
      findById: async () => null,
      mergeCustomData: async () => true,
    },
    loggerService: { debug() {}, info() {}, warn() {}, error() {} },
    unitOfWork: {
      run: async (work: (s: typeof scope) => Promise<unknown>) => work(scope),
    },
  } as unknown as ServerDependencies;
  const app = new Hono<AppEnv>()
    .use("*", async (c, next) => {
      c.set("principal", { type: "user", subject: "desk", scopes });
      return next();
    })
    .onError((error, c) =>
      isDomainError(error)
        ? c.json({ message: error.message }, error.status)
        : c.json({ message: String(error) }, 500),
    )
    .route("", accommodationOpsRoutes(dependencies))
    .route("", registrationRoutes(dependencies));
  return { app, calls };
}

const post = (app: Hono<AppEnv>, body: unknown) =>
  app.request(`/events/${EVENT_ID}/participants`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const patch = (app: Hono<AppEnv>, path: string, body: unknown) =>
  app.request(`/registrations/${REGISTRATION_ID}${path}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /events/:eventId/participants", () => {
  test("creates the account and a confirmed registration for the admins and reception", async () => {
    for (const scope of [
      "events:admin",
      "accommodation:admin",
      "accommodation:rooms",
    ]) {
      const { app, calls } = setup([scope]);
      const response = await post(app, teacherBody);
      expect(response.status).toBe(201);
      expect(calls.createdAccounts).toEqual([
        { email: "maria@example.com", phone: "359888123456", profile },
      ]);
      expect(calls.created).toHaveLength(1);
      expect(calls.arrivals).toEqual([]);
    }
  });

  test("refuses a „само допълнителна“ category as the main one", async () => {
    const ONLY = "77777777-7777-4777-8777-777777777777";
    const NORMAL = "88888888-8888-4888-8888-888888888888";
    const { app, calls } = setup(["events:admin"], null, {
      [ONLY]: { id: ONLY, eventId: EVENT_ID, name: "Групов рецитал", additionalOnly: true },
      [NORMAL]: { id: NORMAL, eventId: EVENT_ID, name: "Рецитал", additionalOnly: false },
    });
    const withCategory = (categoryId: string) => ({
      ...studentBody,
      form: { ...studentBody.form, categoryId },
    });

    const refused = await post(app, withCategory(ONLY));
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { message: string }).message).toContain(
      "само допълнителна",
    );
    expect(calls.created).toHaveLength(0);
    expect(calls.createdAccounts).toHaveLength(0);

    expect((await post(app, withCategory(NORMAL))).status).toBe(201);
  });

  test("a non-student cannot have a main category: refused with a Bulgarian 400, before anything is written", async () => {
    const NORMAL = "88888888-8888-4888-8888-888888888888";
    const { app, calls } = setup(["events:admin"], null, {
      [NORMAL]: { id: NORMAL, eventId: EVENT_ID, name: "Рецитал", additionalOnly: false },
    });
    const response = await post(app, {
      ...teacherBody,
      form: { ...teacherBody.form, categoryId: NORMAL },
    });
    expect(response.status).toBe(400);
    expect(((await response.json()) as { message: string }).message).toContain(
      "Допълнителни категории",
    );
    expect(calls.created).toHaveLength(0);
    expect(calls.createdAccounts).toHaveLength(0);
    // Without a category the teacher is registered, with an empty main participation.
    expect((await post(app, teacherBody)).status).toBe(201);
    expect(calls.created[0]).toMatchObject({ mainParticipation: { categoryId: null } });
  });

  test("a category with labels needs one of its labels; the label is saved on the main participation", async () => {
    const GAME = "77777777-7777-4777-8777-777777777771";
    const PLAIN = "77777777-7777-4777-8777-777777777772";
    const DESIGN = "99999999-9999-4999-8999-999999999991";
    const FOREIGN = "99999999-9999-4999-8999-999999999992";
    const { app, calls } = setup(
      ["events:admin"],
      null,
      {
        [GAME]: { id: GAME, eventId: EVENT_ID, name: "Гейм дев" },
        [PLAIN]: { id: PLAIN, eventId: EVENT_ID, name: "Рецитал" },
      },
      [{ id: DESIGN, categoryId: GAME, name: "Дизайн" }],
    );
    const withForm = (form: Record<string, unknown>) => ({
      ...studentBody,
      form: { ...studentBody.form, ...form },
    });
    const refuse = async (form: Record<string, unknown>, text: string) => {
      const response = await post(app, withForm(form));
      expect(response.status).toBe(400);
      expect(((await response.json()) as { message: string }).message).toContain(text);
    };

    await refuse({ categoryId: GAME }, "Изберете етикет");
    await refuse({ categoryId: GAME, categoryLabelId: FOREIGN }, "не е от избраната категория");
    await refuse({ categoryId: PLAIN, categoryLabelId: DESIGN }, "няма етикети");
    {
      const response = await post(app, {
        ...teacherBody,
        form: { ...teacherBody.form, categoryLabelId: DESIGN },
      });
      expect(response.status).toBe(400);
      expect(((await response.json()) as { message: string }).message).toContain(
        "само заедно с категория",
      );
    }
    // Refused before the account or the registration is made.
    expect(calls.created).toHaveLength(0);
    expect(calls.createdAccounts).toHaveLength(0);

    expect((await post(app, withForm({ categoryId: GAME, categoryLabelId: DESIGN }))).status).toBe(201);
    expect(calls.created[0]).toMatchObject({
      mainParticipation: { categoryId: GAME, categoryLabelId: DESIGN },
    });
    expect((await post(app, withForm({ categoryId: PLAIN }))).status).toBe(201);
  });

  test("refuses anyone without a desk permission", async () => {
    const { app, calls } = setup(["logistics:admin", "scoring:admin"]);
    expect((await post(app, teacherBody)).status).toBe(403);
    expect(calls.created).toEqual([]);
  });

  test("refuses the Registry desk, which only substitutes", async () => {
    const { app, calls } = setup(["accommodation:arrivals"]);
    expect((await post(app, { ...teacherBody, markArrived: true })).status).toBe(403);
    expect(calls.createdAccounts).toEqual([]);
    expect(calls.created).toEqual([]);
  });

  test("marking arrived is for the accommodation admin only", async () => {
    for (const scope of ["events:admin", "accommodation:rooms"]) {
      const { app, calls } = setup([scope]);
      const response = await post(app, { ...teacherBody, markArrived: true });
      expect(response.status).toBe(403);
      expect(calls.createdAccounts).toEqual([]);
      expect(calls.created).toEqual([]);
    }
    for (const scope of ["accommodation:admin"]) {
      const { app, calls } = setup([scope]);
      const response = await post(app, { ...teacherBody, markArrived: true });
      expect(response.status).toBe(201);
      expect(calls.arrivals).toHaveLength(1);
      expect(calls.arrivals[0]).toMatchObject({
        registrationId: REGISTRATION_ID,
        willAttend: true,
      });
    }
  });

  test("a payment field outside the caller's permissions refuses the whole request", async () => {
    const { app, calls } = setup(["events:admin"]);
    const response = await post(app, {
      ...teacherBody,
      payment: { accommodationStatus: "cash" },
    });
    expect(response.status).toBe(403);
    expect(calls.created).toEqual([]);
    const desk = setup(["accommodation:rooms"]);
    expect(
      (
        await post(desk.app, {
          ...teacherBody,
          payment: { accommodationStatus: "cash" },
        })
      ).status,
    ).toBe(201);
    expect(desk.calls.payments).toHaveLength(1);
  });

  test("an existing complete account is reused and not recreated", async () => {
    const { app, calls } = setup(["accommodation:rooms"], {
      id: "existing-user",
      ...profile,
    } as unknown as ParticipantProfile);
    const response = await post(app, teacherBody);
    expect(response.status).toBe(201);
    expect(calls.createdAccounts).toEqual([]);
    expect(calls.created[0]).toMatchObject({ logtoSubject: "existing-user" });
  });

  test("a teacher must be an adult", async () => {
    const { app, calls } = setup(["accommodation:rooms"]);
    const response = await post(app, {
      ...teacherBody,
      profile: { ...profile, birthdate: "2015-01-01" },
    });
    expect(response.status).toBe(400);
    expect(calls.created).toEqual([]);
  });

  test("the body has no way to set the sign-in e-mail or phone of an existing account", async () => {
    const { app, calls } = setup(["accommodation:rooms"], {
      id: "existing-user",
      email: "old@example.com",
      phone: "359888000000",
      ...profile,
    } as unknown as ParticipantProfile);
    await post(app, teacherBody);
    expect(calls.createdAccounts).toEqual([]);
  });
});

describe("PATCH /registrations/:id", () => {
  test("the three desks and events:admin may edit form fields", async () => {
    for (const scope of [
      "events:admin",
      "accommodation:admin",
      "accommodation:rooms",
      "accommodation:arrivals",
    ]) {
      const { app } = setup([scope]);
      expect((await patch(app, "", { diet: "vegetarian" })).status).toBe(200);
    }
    expect((await patch(setup(["logistics:admin"]).app, "", { diet: "vegetarian" })).status).toBe(403);
  });

  test("attended is not part of the body (arrival is recorded at the Registry)", async () => {
    const { app, calls } = setup(["events:admin"]);
    await patch(app, "", { attended: true, diet: "no_pork" });
    expect(calls.updates).toEqual([{ diet: "no_pork" }]);
  });

  test("status and phone/e-mail are not part of the body", async () => {
    const { app, calls } = setup(["events:admin"]);
    await patch(app, "", { status: "waitlisted", phone: "0888", email: "a@b.bg", diet: "no_pork" });
    expect(calls.updates).toEqual([{ diet: "no_pork" }]);
  });

  test("switching to personal transport takes the participant off their coach", async () => {
    const { app, calls } = setup(["accommodation:rooms"]);
    expect((await patch(app, "", { transportationType: "personal" })).status).toBe(200);
    expect(calls.deletedAssignments).toEqual([[REGISTRATION_ID]]);
    const other = setup(["accommodation:rooms"]);
    await patch(other.app, "", { transportationType: "organized_sofia" });
    expect(other.calls.deletedAssignments).toEqual([]);
  });

  test("switching to own accommodation takes the participant out of their room", async () => {
    const { app, calls } = setup(["accommodation:rooms"]);
    expect((await patch(app, "", { accommodationType: "personal" })).status).toBe(200);
    expect(calls.deletedRoomAssignments).toEqual([[REGISTRATION_ID]]);
    expect(calls.updates).toEqual([{ accommodationType: "personal" }]);
    const other = setup(["accommodation:rooms"]);
    await patch(other.app, "", { accommodationType: "organized" });
    expect(other.calls.deletedRoomAssignments).toEqual([]);
  });
});

describe("PATCH /registrations/:id/status", () => {
  test("is events:admin or accommodation:admin", async () => {
    for (const scope of ["events:admin", "accommodation:admin"]) {
      const { app, calls } = setup([scope]);
      expect((await patch(app, "/status", { status: "waitlisted" })).status).toBe(200);
      expect(calls.updates).toEqual([{ status: "waitlisted" }]);
    }
    for (const scope of ["accommodation:rooms", "accommodation:arrivals"]) {
      expect((await patch(setup([scope]).app, "/status", { status: "waitlisted" })).status).toBe(403);
    }
  });

  test("cancellation is not a status you can set", async () => {
    const { app } = setup(["events:admin"]);
    expect((await patch(app, "/status", { status: "cancelled_by_admin" })).status).toBe(400);
  });
});

describe("POST /events/:eventId/participants/lookup", () => {
  test("is open to whoever adds participants and returns the profile only", async () => {
    const { app } = setup(["accommodation:rooms"], {
      id: "u1",
      email: "a@b.bg",
      phone: "359888",
      ...profile,
    } as unknown as ParticipantProfile);
    const response = await app.request(`/events/${EVENT_ID}/participants/lookup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "a@b.bg" }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ found: true, subject: "u1" });
    for (const scope of ["scoring:jury", "accommodation:arrivals"]) {
      const denied = setup([scope]);
      expect(
        (
          await denied.app.request(`/events/${EVENT_ID}/participants/lookup`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email: "a@b.bg" }),
          })
        ).status,
      ).toBe(403);
    }
  });
});

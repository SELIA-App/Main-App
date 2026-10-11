import { describe, expect, test } from "bun:test";
import type {
  EventRepository,
  JuryAssignment,
  JuryAssignmentRepository,
  RegistrationRepository,
} from "../../src/core";
import {
  SCORING_PRESENCE_TTL_MS,
  ScoringRealtimeHub,
  type ScoringSocket,
} from "../../src/realtime/scoring-realtime-hub";

const eventId = "00000000-0000-4000-8000-000000000001";
const categoryId = "00000000-0000-4000-8000-000000000002";
const subcategoryId = "00000000-0000-4000-8000-000000000003";
const phaseId = "00000000-0000-4000-8000-000000000004";
const registrationId = "00000000-0000-4000-8000-000000000005";

function assignment(
  jurySubject: string,
  overrides: Partial<JuryAssignment> = {},
): JuryAssignment {
  return {
    id: crypto.randomUUID(),
    eventId,
    categoryId,
    subcategoryId,
    phaseId,
    jurySubject,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function socket(subject: string, assignments: JuryAssignment[]) {
  const messages: unknown[] = [];
  const value: ScoringSocket = {
    data: { subject, assignments },
    send(data) {
      messages.push(JSON.parse(data));
      return data.length;
    },
  };
  return { value, messages };
}

function hub(now: () => number) {
  return new ScoringRealtimeHub(
    {
      juryAssignmentRepository: {
        listBySubject: async () => [],
      } as unknown as JuryAssignmentRepository,
      registrationRepository: {
        get: async (id: string) =>
          id === registrationId
            ? ({
                id,
                eventId,
                categoryId,
                subcategoryId,
              } as Awaited<ReturnType<RegistrationRepository["get"]>>)
            : null,
      } as unknown as RegistrationRepository,
      eventRepository: {
        get: async () => ({ currentPhaseId: phaseId }),
      } as unknown as EventRepository,
    },
    now,
  );
}

describe("ScoringRealtimeHub", () => {
  test("broadcasts only to judges assigned to the participant scope and phase", async () => {
    const realtime = hub(() => 0);
    const sender = socket("judge-1", [assignment("judge-1")]);
    const categoryJudge = socket("judge-2", [
      assignment("judge-2", { subcategoryId: null, phaseId: null }),
    ]);
    const otherPhase = socket("judge-3", [
      assignment("judge-3", { phaseId: crypto.randomUUID() }),
    ]);
    realtime.open(sender.value);
    realtime.open(categoryJudge.value);
    realtime.open(otherPhase.value);

    await realtime.message(
      sender.value,
      JSON.stringify({ type: "scoring", registrationId }),
    );

    expect(sender.messages.at(-1)).toEqual({
      type: "scoring",
      registrationId,
      activeScorers: 1,
    });
    expect(categoryJudge.messages.at(-1)).toEqual({
      type: "scoring",
      registrationId,
      activeScorers: 1,
    });
    expect(otherPhase.messages).toEqual([{ type: "state", participants: [] }]);
  });

  test("counts judges rather than tabs and expires stale presence", async () => {
    let clock = 0;
    const realtime = hub(() => clock);
    const firstTab = socket("judge-1", [assignment("judge-1")]);
    const secondTab = socket("judge-1", [assignment("judge-1")]);
    const observer = socket("judge-2", [assignment("judge-2")]);
    realtime.open(firstTab.value);
    realtime.open(secondTab.value);
    realtime.open(observer.value);

    await realtime.message(
      firstTab.value,
      JSON.stringify({ type: "scoring", registrationId }),
    );
    await realtime.message(
      secondTab.value,
      JSON.stringify({ type: "scoring", registrationId }),
    );
    expect(observer.messages.at(-1)).toMatchObject({ activeScorers: 1 });

    clock = SCORING_PRESENCE_TTL_MS + 1;
    realtime.expireStalePresence();
    expect(observer.messages.at(-1)).toEqual({
      type: "stop_scoring",
      registrationId,
      activeScorers: 0,
    });
  });

  test("a new connection receives the current visible presence snapshot", async () => {
    const realtime = hub(() => 0);
    const sender = socket("judge-1", [assignment("judge-1")]);
    realtime.open(sender.value);
    await realtime.message(
      sender.value,
      JSON.stringify({ type: "scoring", registrationId }),
    );

    const observer = socket("judge-2", [assignment("judge-2")]);
    realtime.open(observer.value);
    expect(observer.messages).toEqual([
      {
        type: "state",
        participants: [{ registrationId, activeScorers: 1 }],
      },
    ]);
  });

  test("serializes a quick start then stop without leaving ghost presence", async () => {
    const realtime = hub(() => 0);
    const sender = socket("judge-1", [assignment("judge-1")]);
    realtime.open(sender.value);

    await Promise.all([
      realtime.message(
        sender.value,
        JSON.stringify({ type: "scoring", registrationId }),
      ),
      realtime.message(
        sender.value,
        JSON.stringify({ type: "stop_scoring", registrationId }),
      ),
    ]);

    const observer = socket("judge-2", [assignment("judge-2")]);
    realtime.open(observer.value);
    expect(observer.messages).toEqual([{ type: "state", participants: [] }]);
  });
});

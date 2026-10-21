import type {
  JuryAssignment,
  JuryAssignmentRepository,
  ParticipantDirectory,
  RegistrationRepository,
  EventRepository,
} from "../core";

export const SCORING_REALTIME_PATH = "/ws/scoring";
export const SCORING_REALTIME_PROTOCOL = "selia-scoring";
export const SCORING_PRESENCE_TTL_MS = 30_000;

export interface ScoringSocketData {
  subject: string;
  assignments: JuryAssignment[];
  /**
   * An organizer (`manage:events`): sees every participant's presence and
   * changes, with who is scoring and who changed what, but announces no
   * presence of their own unless an assignment covers the participant.
   */
  organizer?: boolean;
}

/** What happened to a participant's scoring, as reported by the REST writes. */
export type ScoringChangeKind = "draft" | "finished" | "turned_in" | "corrected";

export interface ScoringChange {
  registrationId: string;
  kind: ScoringChangeKind;
  /** Who made the change (a juror, the desk, or an organizer). */
  actorSubject: string;
  /** Whose scores changed, when it was scores. */
  jurySubject?: string;
}

export interface ScoringSocket {
  readonly data: ScoringSocketData;
  send(data: string): number;
}

type ClientMessage = {
  type: "scoring" | "stop_scoring" | "scored";
  registrationId: string;
};

interface ParticipantScope {
  registrationId: string;
  code: string;
  eventId: string;
  categoryId: string;
  subcategoryId: string | null;
  phaseId: string | null;
}

interface Presence {
  scope: ParticipantScope;
  lastSeenAt: number;
}

interface Dependencies {
  juryAssignmentRepository: JuryAssignmentRepository;
  registrationRepository: RegistrationRepository;
  eventRepository: EventRepository;
  /** Resolves display names for organizers' activity feed (cached upstream). */
  participantDirectory?: Pick<ParticipantDirectory, "findById">;
}

/**
 * Ephemeral, process-local judge presence, plus fan-out of the changes the
 * REST scoring writes report (`scoringChanged`). It deliberately neither saves
 * nor blocks scores: the REST scoring use cases remain the source of truth, and
 * a change message only tells clients what to refresh.
 */
export class ScoringRealtimeHub {
  private readonly sockets = new Set<ScoringSocket>();
  private readonly presence = new Map<ScoringSocket, Presence>();
  private readonly messageQueues = new Map<ScoringSocket, Promise<void>>();

  constructor(
    private readonly dependencies: Dependencies,
    private readonly now: () => number = Date.now,
  ) {}

  async assignmentsFor(subject: string): Promise<JuryAssignment[]> {
    return this.dependencies.juryAssignmentRepository.listBySubject(subject);
  }

  open(socket: ScoringSocket): void {
    this.sockets.add(socket);
    const counts = this.countsVisibleTo(socket);
    this.send(socket, {
      type: "state",
      participants: [...counts].map(([registrationId, activeScorers]) => ({
        registrationId,
        activeScorers,
        ...(socket.data.organizer
          ? { scorers: this.scorerSubjects(registrationId) }
          : {}),
      })),
    });
  }

  /**
   * Called by the REST writes after they commit. Jurors covering the
   * participant get a refresh signal for finished scores, turn-ins and
   * corrections (another juror's draft does not change their board);
   * organizers get every change with who made it. Fire-and-forget.
   */
  scoringChanged(change: ScoringChange): void {
    void this.resolveScope(change.registrationId)
      .then(async (scope) => {
        if (!scope) return;
        const hasOrganizer = [...this.sockets].some((s) => s.data.organizer);
        const actorName = hasOrganizer
          ? await this.displayName(change.actorSubject)
          : null;
        const juryName =
          hasOrganizer && change.jurySubject
            ? await this.displayName(change.jurySubject)
            : null;
        const at = new Date(this.now()).toISOString();
        for (const socket of this.sockets) {
          if (socket.data.organizer) {
            this.send(socket, {
              type: "changed",
              registrationId: change.registrationId,
              code: scope.code,
              kind: change.kind,
              actorSubject: change.actorSubject,
              actorName,
              jurySubject: change.jurySubject ?? null,
              juryName,
              at,
            });
          } else if (
            change.kind !== "draft" &&
            assignmentCovers(socket.data.assignments, scope)
          ) {
            this.send(socket, {
              type: "changed",
              registrationId: change.registrationId,
              kind: change.kind,
            });
          }
        }
      })
      .catch(() => undefined);
  }

  close(socket: ScoringSocket): void {
    this.sockets.delete(socket);
    this.stop(socket, "stop_scoring");
  }

  message(
    socket: ScoringSocket,
    raw: string | ArrayBuffer,
  ): Promise<void> {
    const previous = this.messageQueues.get(socket) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => this.handleMessage(socket, raw));
    this.messageQueues.set(socket, next);
    const cleanup = () => {
      if (this.messageQueues.get(socket) === next) {
        this.messageQueues.delete(socket);
      }
    };
    void next.then(cleanup, cleanup);
    return next;
  }

  private async handleMessage(
    socket: ScoringSocket,
    raw: string | ArrayBuffer,
  ): Promise<void> {
    const message = parseClientMessage(raw);
    if (!message) {
      this.send(socket, { type: "error", code: "invalid_message" });
      return;
    }

    if (message.type === "stop_scoring") {
      const current = this.presence.get(socket);
      if (current?.scope.registrationId === message.registrationId) {
        this.stop(socket, "stop_scoring");
      }
      return;
    }

    const scope = await this.resolveScope(message.registrationId);
    if (!this.sockets.has(socket)) return;
    if (!scope || !assignmentCovers(socket.data.assignments, scope)) {
      this.send(socket, { type: "error", code: "not_assigned" });
      return;
    }

    if (message.type === "scored") {
      for (const [activeSocket, current] of this.presence) {
        if (
          activeSocket.data.subject === socket.data.subject &&
          current.scope.registrationId === message.registrationId
        ) {
          this.presence.delete(activeSocket);
        }
      }
      this.broadcast(scope, "scored");
      return;
    }

    const previous = this.presence.get(socket);
    if (previous && previous.scope.registrationId !== scope.registrationId) {
      this.presence.delete(socket);
      this.broadcast(previous.scope, "stop_scoring");
    }
    this.presence.set(socket, { scope, lastSeenAt: this.now() });
    this.broadcast(scope, "scoring");
  }

  expireStalePresence(): void {
    const cutoff = this.now() - SCORING_PRESENCE_TTL_MS;
    for (const [socket, item] of this.presence) {
      if (item.lastSeenAt >= cutoff) continue;
      this.presence.delete(socket);
      this.broadcast(item.scope, "stop_scoring");
    }
  }

  private stop(socket: ScoringSocket, type: "stop_scoring"): void {
    const item = this.presence.get(socket);
    if (!item) return;
    this.presence.delete(socket);
    this.broadcast(item.scope, type);
  }

  private async resolveScope(
    registrationId: string,
  ): Promise<ParticipantScope | null> {
    const registration =
      await this.dependencies.registrationRepository.get(registrationId);
    if (!registration?.categoryId) return null;
    const event = await this.dependencies.eventRepository.get(
      registration.eventId,
    );
    if (!event) return null;
    return {
      registrationId,
      code: registration.code,
      eventId: registration.eventId,
      categoryId: registration.categoryId,
      subcategoryId: registration.subcategoryId ?? null,
      phaseId: event.currentPhaseId,
    };
  }

  private broadcast(
    scope: ParticipantScope,
    type: "scoring" | "stop_scoring" | "scored",
  ): void {
    const message = {
      type,
      registrationId: scope.registrationId,
      activeScorers: this.activeScorers(scope.registrationId),
    };
    const payload = JSON.stringify(message);
    const organizerPayload = JSON.stringify({
      ...message,
      scorers: this.scorerSubjects(scope.registrationId),
    });
    for (const socket of this.sockets) {
      if (socket.data.organizer) socket.send(organizerPayload);
      else if (assignmentCovers(socket.data.assignments, scope))
        socket.send(payload);
    }
  }

  private async displayName(subject: string): Promise<string | null> {
    const profile = await this.dependencies.participantDirectory
      ?.findById(subject)
      .catch(() => null);
    if (!profile) return null;
    const fullName = [profile.givenName, profile.familyName]
      .filter(Boolean)
      .join(" ");
    return (
      profile.name || fullName || profile.username || profile.email || null
    );
  }

  private scorerSubjects(registrationId: string): string[] {
    const subjects = new Set<string>();
    for (const [socket, item] of this.presence) {
      if (item.scope.registrationId === registrationId) {
        subjects.add(socket.data.subject);
      }
    }
    return [...subjects];
  }

  private activeScorers(registrationId: string): number {
    return this.scorerSubjects(registrationId).length;
  }

  private countsVisibleTo(socket: ScoringSocket): Map<string, number> {
    const result = new Map<string, number>();
    const scopes = new Map<string, ParticipantScope>();
    for (const item of this.presence.values()) {
      scopes.set(item.scope.registrationId, item.scope);
    }
    for (const [registrationId, scope] of scopes) {
      if (
        socket.data.organizer ||
        assignmentCovers(socket.data.assignments, scope)
      ) {
        result.set(registrationId, this.activeScorers(registrationId));
      }
    }
    return result;
  }

  private send(socket: ScoringSocket, message: unknown): void {
    socket.send(JSON.stringify(message));
  }
}

function assignmentCovers(
  assignments: JuryAssignment[],
  scope: ParticipantScope,
): boolean {
  return assignments.some(
    (assignment) =>
      assignment.eventId === scope.eventId &&
      assignment.categoryId === scope.categoryId &&
      (assignment.subcategoryId === null ||
        assignment.subcategoryId === scope.subcategoryId) &&
      (assignment.phaseId === null || assignment.phaseId === scope.phaseId),
  );
}

function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  try {
    const text = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
    if (text.length > 2_048) return null;
    const value = JSON.parse(text) as Record<string, unknown>;
    if (
      (value.type !== "scoring" &&
        value.type !== "stop_scoring" &&
        value.type !== "scored") ||
      typeof value.registrationId !== "string" ||
      value.registrationId.length === 0
    ) {
      return null;
    }
    return {
      type: value.type,
      registrationId: value.registrationId,
    };
  } catch {
    return null;
  }
}

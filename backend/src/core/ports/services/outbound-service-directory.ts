/**
 * Outbound cross-service access pattern.
 *
 * Data owned by OTHER microservices (e.g. teams → team-management, rooms →
 * hotel accommodation) is read over REST, secured by machine-to-machine auth,
 * and MUST flow through a port defined here — never by reaching into another
 * service's database. Concrete clients are added when those services exist;
 * this interface fixes the shape so consumers stay decoupled from ownership.
 *
 * Example (team-management), intentionally not implemented yet:
 */
export interface Team {
  id: string;
  name: string;
}

export interface TeamDirectory {
  findById(teamId: string): Promise<Team | null>;
}

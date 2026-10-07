export type SchoolOwnership =
  "municipal" | "state" | "private" | "spiritual" | "international_contract";

export type SchoolOperationStatus =
  "active" | "temporarily_inactive" | "inactive";

export interface SchoolDto {
  id: string;
  /** Institution code from the national school registry (НЕИСПУО). */
  instid: number | null;
  /** ЕИК / БУЛСТАТ. */
  eik: string | null;
  fullName: string;
  shortName: string | null;
  region: string;
  settlement: string;
  ownership: SchoolOwnership;
  operationStatus: SchoolOperationStatus;
  /** Institution kind as labelled by the МОН registry. */
  type: string;
  /** Седалище и адрес на управление. */
  registeredAddress: string | null;
  /** Основен адрес на дейността. */
  activityAddress: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolCityDto {
  settlement: string;
  region: string;
}

export interface CreateSchoolDto {
  instid: number;
  eik?: string | null;
  fullName: string;
  shortName?: string | null;
  region: string;
  settlement: string;
  ownership: SchoolOwnership;
  operationStatus?: SchoolOperationStatus;
  type: string;
  registeredAddress?: string | null;
  activityAddress?: string | null;
}

export interface UpdateSchoolDto {
  instid?: number;
  eik?: string | null;
  fullName?: string;
  shortName?: string | null;
  region?: string;
  settlement?: string;
  ownership?: SchoolOwnership;
  operationStatus?: SchoolOperationStatus;
  type?: string;
  registeredAddress?: string | null;
  activityAddress?: string | null;
}

export interface ListSchoolsQuery {
  region?: string;
  city?: string;
  type?: string;
  search?: string;
  status?: SchoolOperationStatus | "all";
}

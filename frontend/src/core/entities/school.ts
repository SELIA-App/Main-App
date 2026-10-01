export type SchoolOwnership =
  "municipal" | "state" | "private" | "spiritual" | "international_contract";

export type SchoolOperationStatus =
  "active" | "temporarily_inactive" | "inactive";

export interface SchoolTypeDto {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolDto {
  id: string;
  fullName: string;
  shortName: string | null;
  region: string;
  settlement: string;
  ownership: SchoolOwnership;
  operationStatus: SchoolOperationStatus;
  typeId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolCityDto {
  settlement: string;
  region: string;
}

export interface CreateSchoolDto {
  fullName: string;
  shortName?: string | null;
  region: string;
  settlement: string;
  ownership: SchoolOwnership;
  operationStatus?: SchoolOperationStatus;
  typeId: string;
}

export interface UpdateSchoolDto {
  fullName?: string;
  shortName?: string | null;
  region?: string;
  settlement?: string;
  ownership?: SchoolOwnership;
  operationStatus?: SchoolOperationStatus;
  typeId?: string;
}

export interface ListSchoolsQuery {
  region?: string;
  city?: string;
  search?: string;
  status?: SchoolOperationStatus | "all";
}

export type SchoolOwnership =
  | "municipal"
  | "state"
  | "private"
  | "spiritual"
  | "international_contract";

export type SchoolOperationStatus =
  | "active"
  | "temporarily_inactive"
  | "inactive";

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

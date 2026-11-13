import type {
  CreateWorkDeclarationInput,
  CreateWorkDeclarationSignatureInput,
  DatabaseService,
  WorkDeclaration,
  WorkDeclarationRepository,
  WorkDeclarationSignature,
  WorkDeclarationSignatureRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getWorkDeclarationRepository(
  databaseService: DatabaseService,
): WorkDeclarationRepository {
  return getGenericRepository<WorkDeclaration, CreateWorkDeclarationInput>(
    DatabaseTable.WORK_DECLARATIONS,
    databaseService,
  );
}

export function getWorkDeclarationSignatureRepository(
  databaseService: DatabaseService,
): WorkDeclarationSignatureRepository {
  return getGenericRepository<
    WorkDeclarationSignature,
    CreateWorkDeclarationSignatureInput
  >(DatabaseTable.WORK_DECLARATION_SIGNATURES, databaseService);
}

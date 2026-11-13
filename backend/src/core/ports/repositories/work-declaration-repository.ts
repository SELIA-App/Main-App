import type {
  CreateWorkDeclarationInput,
  CreateWorkDeclarationSignatureInput,
  WorkDeclaration,
  WorkDeclarationSignature,
} from "../../entities/work-declaration";
import type { GenericRepository } from "./generic-repository";

/** Work declarations: the kinds of declaration people sign. */
export type WorkDeclarationRepository = GenericRepository<
  WorkDeclaration,
  CreateWorkDeclarationInput
>;

/** Every signing of a Work declaration, history included. */
export type WorkDeclarationSignatureRepository = GenericRepository<
  WorkDeclarationSignature,
  CreateWorkDeclarationSignatureInput
>;

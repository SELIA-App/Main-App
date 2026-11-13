import type {
  WorkDeclaration,
  WorkDeclarationChange,
  WorkDeclarationInput,
  WorkDeclarationSignatureInput,
  WorkDeclarationSigner,
  WorkDeclarationView,
} from "../../entities/work-declaration";

/** „Служебни декларации“ (`system:admin`). */
export interface WorkDeclarationsGateway {
  /** `GET /work-declarations`. */
  list(): Promise<WorkDeclarationView[]>;
  /** `POST /work-declarations`. */
  create(input: WorkDeclarationInput): Promise<WorkDeclaration>;
  /** `PATCH /work-declarations/:id`. */
  update(id: string, change: WorkDeclarationChange): Promise<WorkDeclaration>;
  /** `DELETE /work-declarations/:id`: only one nobody signed. */
  remove(id: string): Promise<void>;
  /** `GET /work-declarations/signers`. */
  listSigners(): Promise<WorkDeclarationSigner[]>;
  /** `POST /work-declaration-signatures`. */
  sign(input: WorkDeclarationSignatureInput): Promise<void>;
  /** `PATCH /work-declaration-signatures/:id`. */
  changeSignedOn(id: string, signedOn: string): Promise<void>;
  /** `DELETE /work-declaration-signatures/:id`. */
  removeSignature(id: string): Promise<void>;
}

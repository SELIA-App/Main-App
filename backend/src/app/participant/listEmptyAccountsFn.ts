import type { ParticipantDirectory, RegistrationRepository } from "../../core";

export interface EmptyAccount {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  givenName: string | null;
  middleName: string | null;
  familyName: string | null;
  createdAt: Date;
}

export async function listEmptyAccountsFn(dependencies: {
  participantDirectory: ParticipantDirectory;
  registrationRepository: RegistrationRepository;
}): Promise<EmptyAccount[]> {
  const [accounts, registeredSubjects] = await Promise.all([
    dependencies.participantDirectory.listAccounts(),
    dependencies.registrationRepository.listSubjectsWithRegistrations(),
  ]);
  const registeredSubjectSet = new Set(registeredSubjects);

  return accounts
    .filter((account) => !account.hasRole && !registeredSubjectSet.has(account.id))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map(({ id, email, phone, name, givenName, middleName, familyName, createdAt }) => ({
      id,
      email,
      phone,
      name,
      givenName,
      middleName,
      familyName,
      createdAt,
    }));
}

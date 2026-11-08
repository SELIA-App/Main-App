import { makeAccommodationDeps } from "../../accommodation/fakes";
import { describe, expect, it } from "bun:test";
import ExcelJS from "exceljs";
import {
  exportParticipantsFn,
  type ExportParticipantsDependencies,
} from "../../../src/app/registration/exportParticipantsFn";
import { withMainParticipation } from "../../support/participations";
import type { Registration } from "../../../src/core";

const mockEvent = {
  id: "e1111111-1111-1111-1111-111111111111",
  name: "SELIA 2026",
  slug: "selia-2026",
  eventTypeId: "et1",
  status: "open" as const,
  startsAt: new Date(),
  endsAt: new Date(),
  registrationOpensAt: new Date(),
  registrationClosesAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRegistrations = ([
  {
    id: "r1",
    code: "10001",
    logtoSubject: "user_student_1",
    eventId: mockEvent.id,
    participationRole: "student",
    categoryId: "cat1",
    subcategoryId: "subcat1",
    grade: 10,
    schoolId: "sch1",
    participantGroupId: null,
    region: "Русе",
    settlement: "Русе",
    diet: "vegetarian",
    tshirtSize: "m",
    tshirtGender: "male",
    guardianType: "parent",
    parentName: "Георги Иванов",
    parentPhoneNumber: "0888123456",
    guardianName: null,
    guardianPhoneNumber: null,
    guardianSubject: null,
    transportationType: "personal",
    transportationOptions: null,
    accommodationType: "personal",
    payment: null,
    certificateWritten: false,
    handwrittenCertificate: false,
    turnedInAt: new Date("2026-09-03T09:00:00Z"),
    status: "confirmed",
    cancellationReason: null,
    cancelledAt: null,
    cancelledBySubject: null,
    createdAt: new Date("2026-09-01T10:00:00Z"),
    updatedAt: new Date("2026-09-01T10:00:00Z"),
  },
  {
    id: "r2",
    code: "10002",
    logtoSubject: "user_teacher_1",
    eventId: mockEvent.id,
    participationRole: "teacher",
    categoryId: null,
    subcategoryId: null,
    grade: null,
    schoolId: "sch1",
    participantGroupId: null,
    region: "Русе",
    settlement: "Русе",
    diet: "omnivore",
    tshirtSize: "l",
    tshirtGender: "female",
    guardianType: null,
    parentName: null,
    parentPhoneNumber: null,
    guardianName: null,
    guardianPhoneNumber: null,
    guardianSubject: null,
    transportationType: "organized_sofia",
    transportationOptions: null,
    accommodationType: "organized",
    payment: null,
    certificateWritten: false,
    handwrittenCertificate: false,
    turnedInAt: null,
    status: "waitlisted",
    cancellationReason: null,
    cancelledAt: null,
    cancelledBySubject: null,
    createdAt: new Date("2026-09-02T11:00:00Z"),
    updatedAt: new Date("2026-09-02T11:00:00Z"),
  },
] as const).map((r) => withMainParticipation(r as never)) as unknown as Registration[];

const mockSchools = new Map([
  [
    "sch1",
    {
      id: "sch1",
      fullName: 'МГ "Баба Тонка"',
      shortName: "МГ Русе",
      region: "Русе",
      settlement: "Русе",
      ownership: "municipal" as const,
      operationStatus: "active" as const,
      instid: null,
      eik: null,
      type: "профилирана гимназия",
      registeredAddress: null,
      activityAddress: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
]);

const mockProfiles = new Map([
  [
    "user_student_1",
    {
      id: "user_student_1",
      username: "ivan",
      email: "ivan@example.com",
      phone: "+359888111222",
      name: "Иван Георгиев Иванов",
      givenName: "Иван",
      middleName: "Георгиев",
      familyName: "Иванов",
      birthdate: "2010-05-15",
      gender: "male",
      githubUsername: "ivan-dev",
      discordId: "ivan#1",
      avatar: null,
      customData: {},
    },
  ],
  [
    "user_teacher_1",
    {
      id: "user_teacher_1",
      username: "elena",
      email: "elena@example.com",
      phone: "+359888333444",
      name: "Елена Петрова Димитрова",
      givenName: "Елена",
      middleName: "Петрова",
      familyName: "Димитрова",
      birthdate: "1980-01-20",
      gender: "female",
      githubUsername: null,
      discordId: null,
      avatar: null,
      customData: { teacherSubject: "Информатика" },
    },
  ],
]);

function createMockDeps(
  registrations: Registration[] = mockRegistrations,
  logistics: { id: string; [key: string]: unknown }[] = [],
): ExportParticipantsDependencies {
  return {
    ...(makeAccommodationDeps({ registrations, logistics })
      .dependencies as ExportParticipantsDependencies),
    transportOptionGroupRepository: {
      listByEvent: async () => [{ id: "stop", label: "Спирка" }],
    } as any,
    eventRepository: {
      get: async (id: string) =>
        id === mockEvent.id ? (mockEvent as any) : null,
    } as any,
    registrationRepository: {
      listByEvent: async () => registrations,
    } as any,
    schoolRepository: {
      get: async (id: string) => mockSchools.get(id) ?? null,
    } as any,
    categoryRepository: {
      listByEvent: async () => [
        {
          id: "cat1",
          name: "Програмиране",
          eventTypeId: null,
          eventId: mockEvent.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    } as any,
    subcategoryRepository: {
      listByCategory: async () => [
        {
          id: "subcat1",
          categoryId: "cat1",
          name: "9-10 клас",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    } as any,
    participantDirectory: {
      findById: async (subject: string) => mockProfiles.get(subject) ?? null,
      ensureAllIds: async () => {},
    } as any,
  };
}

describe("exportParticipantsFn", () => {
  it("resolves all relations and generates an Excel export with default columns", async () => {
    const deps = createMockDeps();
    const result = await exportParticipantsFn({ eventId: mockEvent.id }, deps);

    expect(result.rowCount).toBe(2);
    expect(result.filename).toContain("selia-2026");
    expect(result.buffer).toBeInstanceOf(Uint8Array);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(result.buffer as any);
    const ws = wb.worksheets[0];
    expect(ws.name).toContain("SELIA 2026");

    // Student row
    expect(ws.getRow(2).getCell(1).value).toBe("10001"); // code
    expect(ws.getRow(2).getCell(2).value).toBe("Иван Георгиев Иванов"); // name
    expect(ws.getRow(2).getCell(3).value).toBe("ivan@example.com"); // email

    // Teacher row
    expect(ws.getRow(3).getCell(1).value).toBe("10002"); // code
    expect(ws.getRow(3).getCell(2).value).toBe("Елена Петрова Димитрова"); // name
    expect(ws.getRow(3).getCell(3).value).toBe("elena@example.com"); // email
  });

  it("filters participants by role and status", async () => {
    const deps = createMockDeps();

    // Only teachers
    const teacherResult = await exportParticipantsFn(
      {
        eventId: mockEvent.id,
        filters: { roles: ["teacher"] },
      },
      deps,
    );
    expect(teacherResult.rowCount).toBe(1);

    const wbTeacher = new ExcelJS.Workbook();
    await wbTeacher.xlsx.load(teacherResult.buffer as any);
    const wsTeacher = wbTeacher.worksheets[0];
    expect(wsTeacher.rowCount).toBe(2); // 1 header + 1 data row
    expect(wsTeacher.getRow(2).getCell(1).value).toBe("10002");

    // Only confirmed
    const confirmedResult = await exportParticipantsFn(
      {
        eventId: mockEvent.id,
        filters: { status: ["confirmed"] },
      },
      deps,
    );
    expect(confirmedResult.rowCount).toBe(1);
    expect(confirmedResult.rowCount).toBe(1);
  });

  it("derives the attended column and filter from the recorded arrival", async () => {
    const deps = createMockDeps(mockRegistrations, [
      {
        id: "log-1",
        eventId: mockEvent.id,
        registrationId: mockRegistrations[0].id,
        arrivedAt: new Date("2026-09-20T08:00:00Z"),
      },
    ]);

    const arrived = await exportParticipantsFn(
      { eventId: mockEvent.id, columns: ["code", "attended"], filters: { attended: true } },
      deps,
    );
    expect(arrived.rowCount).toBe(1);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrived.buffer as any);
    expect(wb.worksheets[0].getRow(2).getCell(1).value).toBe("10001");
    expect(wb.worksheets[0].getRow(2).getCell(2).value).toBe("Да");

    const absent = await exportParticipantsFn(
      { eventId: mockEvent.id, filters: { attended: false } },
      deps,
    );
    expect(absent.rowCount).toBe(1);
  });

  it("filters participants by grade group", async () => {
    const deps = createMockDeps();
    const result = await exportParticipantsFn(
      {
        eventId: mockEvent.id,
        filters: { subcategoryId: "subcat1" },
      },
      deps,
    );

    expect(result.rowCount).toBe(1);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(result.buffer as any);
    expect(wb.worksheets[0].getRow(2).getCell(1).value).toBe("10001");
  });

  it("exports company details and teacher school invoice details by service", async () => {
    const splitCompanyRegistration: Registration = {
      ...mockRegistrations[0],
      payment: {
        accommodation: {
          payerType: "company",
          transactionType: "bank-transfer",
          invoiceDetails: {
            eik: "111111111",
            name: "Хотелска фирма ООД",
            address: "гр. Гама, ул. Хотелска 1",
            vat: "BG111111111",
            mol: "Хотелски управител",
          },
        },
        transport: {
          payerType: "company",
          transactionType: "bank-transfer",
          invoiceDetails: {
            eik: "222222222",
            name: "Транспортна фирма ООД",
            address: "гр. София, ул. Транспортна 2",
            vat: "BG222222222",
            mol: "Транспортен управител",
          },
        },
      },
    };
    const sharedCompanyRegistration: Registration = {
      ...mockRegistrations[1],
      payment: {
        all: {
          payerType: "company",
          transactionType: "bank-transfer",
          invoiceDetails: {
            eik: "333333333",
            name: "Обща фирма ООД",
            address: "гр. Пловдив, ул. Обща 3",
            vat: "BG333333333",
            mol: "Общ управител",
          },
        },
      },
    };
    const schoolRegistration: Registration = {
      ...mockRegistrations[0],
      id: "r-school-payer",
      code: "10003",
      payment: {
        all: {
          payerType: "school",
          invoiceDetails: {
            eik: "987654321",
            name: "Училищни фактурни данни",
          },
        },
      },
    };
    const teacherSchoolRegistration: Registration = {
      ...mockRegistrations[1],
      id: "r-teacher-school-payer",
      code: "10004",
      payment: {
        all: {
          payerType: "school",
          transactionType: "bank-transfer",
          invoiceDetails: {
            eik: "444444444",
            name: "Училищни фактурни данни",
            address: "гр. Русе, ул. Училищна 4",
            vat: "BG444444444",
            mol: "Директор на училището",
          },
        },
      },
    };
    const deps = createMockDeps([
      splitCompanyRegistration,
      sharedCompanyRegistration,
      schoolRegistration,
      teacherSchoolRegistration,
    ]);
    const result = await exportParticipantsFn(
      {
        eventId: mockEvent.id,
        columns: [
          "accommodationCompanyEik",
          "transportCompanyEik",
          "accommodationCompanyName",
          "transportCompanyName",
          "accommodationCompanyAddress",
          "transportCompanyAddress",
          "accommodationCompanyVat",
          "transportCompanyVat",
          "accommodationCompanyMol",
          "transportCompanyMol",
        ],
      },
      deps,
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(result.buffer as any);
    const ws = wb.worksheets[0];
    const rowValues = (row: number) =>
      (ws.getRow(row).values as ExcelJS.CellValue[]).slice(1);

    expect(rowValues(2)).toEqual([
      "111111111",
      "222222222",
      "Хотелска фирма ООД",
      "Транспортна фирма ООД",
      "гр. Гама, ул. Хотелска 1",
      "гр. София, ул. Транспортна 2",
      "BG111111111",
      "BG222222222",
      "Хотелски управител",
      "Транспортен управител",
    ]);
    expect(rowValues(3)).toEqual([
      "333333333",
      "333333333",
      "Обща фирма ООД",
      "Обща фирма ООД",
      "гр. Пловдив, ул. Обща 3",
      "гр. Пловдив, ул. Обща 3",
      "BG333333333",
      "BG333333333",
      "Общ управител",
      "Общ управител",
    ]);
    expect(rowValues(4).every((value: ExcelJS.CellValue) => !value)).toBe(true);
    expect(rowValues(5)).toEqual([
      "444444444",
      "444444444",
      "Училищни фактурни данни",
      "Училищни фактурни данни",
      "гр. Русе, ул. Училищна 4",
      "гр. Русе, ул. Училищна 4",
      "BG444444444",
      "BG444444444",
      "Директор на училището",
      "Директор на училището",
    ]);
  });

  it("respects custom column order", async () => {
    const deps = createMockDeps();
    const result = await exportParticipantsFn(
      {
        eventId: mockEvent.id,
        columns: ["name", "schoolFullName", "diet", "tshirtSize"],
      },
      deps,
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(result.buffer as any);
    const ws = wb.worksheets[0];

    // Check Headers
    expect(ws.getRow(1).getCell(1).value).toBe("Трите имена");
    expect(ws.getRow(1).getCell(2).value).toBe("Училище (пълно име)");
    expect(ws.getRow(1).getCell(3).value).toBe("Меню / Хранене");
    expect(ws.getRow(1).getCell(4).value).toBe("Размер тениска");

    // Check Values
    expect(ws.getRow(2).getCell(1).value).toBe("Иван Георгиев Иванов");
    expect(ws.getRow(2).getCell(2).value).toBe('МГ "Баба Тонка"');
    expect(ws.getRow(2).getCell(3).value).toBe("Вегетарианско");
    expect(ws.getRow(2).getCell(4).value).toBe("M");
  });
  it("exports both transport payments, the coach and the transport answers", async () => {
    const regs = mockRegistrations.map((r, i) =>
      i === 0 ? { ...r, transportationOptions: { stop: "Пловдив" } } : r,
    );
    const deps = createMockDeps(regs as Registration[]);
    const result = await exportParticipantsFn(
      {
        eventId: mockEvent.id,
        columns: ["code", "transportAnswers", "transportAdvancePayment", "transportOnBusPayment", "bus"],
      },
      deps,
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(result.buffer as any);
    const header = wb.worksheets[0].getRow(1).values as unknown[];
    expect(header).toContain("Транспорт — платен предварително");
    expect(header).toContain("Транспорт — платен в автобуса");
    expect(wb.worksheets[0].getRow(2).getCell(2).value).toBe("Спирка: Пловдив");
  });
});

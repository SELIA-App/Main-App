import { describe, expect, test } from "bun:test";
import {
  deleteCategoryFn,
  CategoryHasRegistrationsError,
} from "../../src/app/category/deleteCategoryFn";
import { updateCategoryFn } from "../../src/app/category/updateCategoryFn";
import {
  deleteSubcategoryFn,
  updateSubcategoryFn,
  SubcategoryHasRegistrationsError,
} from "../../src/app/subcategory/subcategoryFns";
import {
  deleteRoomFn,
  removeEventHotelFn,
  deleteBusFn,
  InventoryInUseError,
} from "../../src/app/accommodation/inventoryFns";
import {
  deleteParticipantGroupFn,
  GroupHasMembersError,
} from "../../src/app/scoring/participantGroupFns";
import {
  deleteCriterionFn,
  updateCriterionFn,
  CriterionHasScoresError,
} from "../../src/app/scoring/criteriaFns";
import {
  deletePhaseFn,
  PhaseHasScoresError,
} from "../../src/app/scoring/phaseFns";

describe("Deletion Locks (Pre-flight participant checks)", () => {
  describe("deleteCategoryFn", () => {
    test("rejects deletion with 409 if category has registrations", async () => {
      const deletedIds: string[] = [];
      const categoryRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const registrationRepository = {
        getAll: async () => [{ id: "reg-1", categoryId: "cat-1" }],
      } as any;

      await expect(
        deleteCategoryFn(
          { id: "cat-1" },
          { categoryRepository, registrationRepository },
        ),
      ).rejects.toBeInstanceOf(CategoryHasRegistrationsError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when category has 0 registrations", async () => {
      const deletedIds: string[] = [];
      const categoryRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const registrationRepository = {
        getAll: async () => [],
      } as any;

      await deleteCategoryFn(
        { id: "cat-1" },
        { categoryRepository, registrationRepository },
      );

      expect(deletedIds).toEqual(["cat-1"]);
    });
  });

  describe("deleteSubcategoryFn", () => {
    test("rejects deletion with 409 if subcategory has registrations", async () => {
      const deletedIds: string[] = [];
      const subcategoryRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const registrationRepository = {
        getAll: async () => [{ id: "reg-1", subcategoryId: "subcat-1" }],
      } as any;

      await expect(
        deleteSubcategoryFn(
          { id: "subcat-1" },
          { subcategoryRepository, registrationRepository },
        ),
      ).rejects.toBeInstanceOf(SubcategoryHasRegistrationsError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when subcategory has 0 registrations", async () => {
      const deletedIds: string[] = [];
      const subcategoryRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const registrationRepository = {
        getAll: async () => [],
      } as any;

      await deleteSubcategoryFn(
        { id: "subcat-1" },
        { subcategoryRepository, registrationRepository },
      );

      expect(deletedIds).toEqual(["subcat-1"]);
    });
  });

  describe("deleteRoomFn", () => {
    test("rejects deletion with 409 if room has assignments", async () => {
      const deletedIds: string[] = [];
      const roomRepository = {
        get: async (id: string) => ({ id, name: "Room 101" }),
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const roomAssignmentRepository = {
        listByRooms: async () => [{ id: "assign-1", roomId: "room-1" }],
      } as any;

      await expect(
        deleteRoomFn(
          { roomId: "room-1" },
          { roomRepository, roomAssignmentRepository },
        ),
      ).rejects.toBeInstanceOf(InventoryInUseError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when room has 0 assignments", async () => {
      const deletedIds: string[] = [];
      const roomRepository = {
        get: async (id: string) => ({ id, name: "Room 101" }),
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const roomAssignmentRepository = {
        listByRooms: async () => [],
      } as any;

      await deleteRoomFn(
        { roomId: "room-1" },
        { roomRepository, roomAssignmentRepository },
      );

      expect(deletedIds).toEqual(["room-1"]);
    });
  });

  describe("deleteParticipantGroupFn", () => {
    test("rejects deletion with 409 if group has members", async () => {
      const deletedIds: string[] = [];
      const participantGroupRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const registrationRepository = {
        getAll: async () => [{ id: "reg-1", participantGroupId: "grp-1" }],
      } as any;

      await expect(
        deleteParticipantGroupFn(
          { id: "grp-1" },
          { participantGroupRepository, registrationRepository },
        ),
      ).rejects.toBeInstanceOf(GroupHasMembersError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when group has 0 members", async () => {
      const deletedIds: string[] = [];
      const participantGroupRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const registrationRepository = {
        getAll: async () => [],
      } as any;

      await deleteParticipantGroupFn(
        { id: "grp-1" },
        { participantGroupRepository, registrationRepository },
      );

      expect(deletedIds).toEqual(["grp-1"]);
    });
  });

  describe("deleteCriterionFn", () => {
    test("rejects deletion with 409 if criterion has scores", async () => {
      const deletedIds: string[] = [];
      const criterionRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const scoreRepository = {
        getAll: async () => [{ id: "score-1", criterionId: "crit-1" }],
      } as any;

      await expect(
        deleteCriterionFn(
          { id: "crit-1" },
          { criterionRepository, scoreRepository },
        ),
      ).rejects.toBeInstanceOf(CriterionHasScoresError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when criterion has 0 scores", async () => {
      const deletedIds: string[] = [];
      const criterionRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const scoreRepository = {
        getAll: async () => [],
      } as any;

      await deleteCriterionFn(
        { id: "crit-1" },
        { criterionRepository, scoreRepository },
      );

      expect(deletedIds).toEqual(["crit-1"]);
    });
  });

  describe("removeEventHotelFn", () => {
    test("rejects deletion with 409 if individual participants are assigned to rooms in the hotel", async () => {
      const deletedIds: string[] = [];
      const eventHotelRepository = {
        get: async (id: string) => ({ id, eventId: "ev-1" }),
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const groupPlacementRepository = {
        listByEventHotel: async () => [],
      } as any;
      const roomRepository = {
        listByEventHotel: async () => [{ id: "room-1", eventHotelId: "hotel-1" }],
      } as any;
      const roomAssignmentRepository = {
        listByRooms: async () => [{ id: "assign-1", roomId: "room-1" }],
      } as any;

      await expect(
        removeEventHotelFn(
          { eventId: "ev-1", eventHotelId: "hotel-1" },
          {
            eventHotelRepository,
            groupPlacementRepository,
            roomRepository,
            roomAssignmentRepository,
          },
        ),
      ).rejects.toBeInstanceOf(InventoryInUseError);

      expect(deletedIds).toEqual([]);
    });

    test("rejects deletion with 409 if groups are placed in the hotel", async () => {
      const deletedIds: string[] = [];
      const eventHotelRepository = {
        get: async (id: string) => ({ id, eventId: "ev-1" }),
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const groupPlacementRepository = {
        listByEventHotel: async () => [{ id: "gp-1", eventHotelId: "hotel-1" }],
      } as any;
      const roomRepository = {
        listByEventHotel: async () => [],
      } as any;
      const roomAssignmentRepository = {
        listByRooms: async () => [],
      } as any;

      await expect(
        removeEventHotelFn(
          { eventId: "ev-1", eventHotelId: "hotel-1" },
          {
            eventHotelRepository,
            groupPlacementRepository,
            roomRepository,
            roomAssignmentRepository,
          },
        ),
      ).rejects.toBeInstanceOf(InventoryInUseError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when 0 groups and 0 participants are assigned to rooms", async () => {
      const deletedIds: string[] = [];
      const eventHotelRepository = {
        get: async (id: string) => ({ id, eventId: "ev-1" }),
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const groupPlacementRepository = {
        listByEventHotel: async () => [],
      } as any;
      const roomRepository = {
        listByEventHotel: async () => [{ id: "room-1", eventHotelId: "hotel-1" }],
      } as any;
      const roomAssignmentRepository = {
        listByRooms: async () => [],
      } as any;

      await removeEventHotelFn(
        { eventId: "ev-1", eventHotelId: "hotel-1" },
        {
          eventHotelRepository,
          groupPlacementRepository,
          roomRepository,
          roomAssignmentRepository,
        },
      );

      expect(deletedIds).toEqual(["hotel-1"]);
    });
  });

  describe("deleteBusFn", () => {
    test("rejects deletion with 409 if participants are assigned to the bus", async () => {
      const deletedIds: string[] = [];
      const busRepository = {
        get: async (id: string) => ({ id, eventId: "ev-1" }),
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const busAssignmentRepository = {
        listByBus: async () => [{ id: "ba-1", busId: "bus-1" }],
      } as any;

      await expect(
        deleteBusFn(
          { eventId: "ev-1", busId: "bus-1" },
          { busRepository, busAssignmentRepository },
        ),
      ).rejects.toBeInstanceOf(InventoryInUseError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when 0 participants are assigned to the bus", async () => {
      const deletedIds: string[] = [];
      const busRepository = {
        get: async (id: string) => ({ id, eventId: "ev-1" }),
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const busAssignmentRepository = {
        listByBus: async () => [],
      } as any;

      await deleteBusFn(
        { eventId: "ev-1", busId: "bus-1" },
        { busRepository, busAssignmentRepository },
      );

      expect(deletedIds).toEqual(["bus-1"]);
    });
  });

  describe("deletePhaseFn", () => {
    test("rejects deletion with 409 if phase criteria have scores", async () => {
      const deletedIds: string[] = [];
      const phaseRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const criterionRepository = {
        getAll: async () => [{ id: "crit-1", phaseId: "phase-1" }],
      } as any;
      const scoreRepository = {
        getAll: async () => [{ id: "score-1", criterionId: "crit-1" }],
      } as any;

      await expect(
        deletePhaseFn(
          { id: "phase-1" },
          { phaseRepository, criterionRepository, scoreRepository },
        ),
      ).rejects.toBeInstanceOf(PhaseHasScoresError);

      expect(deletedIds).toEqual([]);
    });

    test("successfully deletes when phase criteria have 0 scores", async () => {
      const deletedIds: string[] = [];
      const phaseRepository = {
        delete: async (id: string) => {
          deletedIds.push(id);
        },
      } as any;
      const criterionRepository = {
        getAll: async () => [{ id: "crit-1", phaseId: "phase-1" }],
      } as any;
      const scoreRepository = {
        getAll: async () => [],
      } as any;

      await deletePhaseFn(
        { id: "phase-1" },
        { phaseRepository, criterionRepository, scoreRepository },
      );

      expect(deletedIds).toEqual(["phase-1"]);
    });
  });

  describe("updateCategoryFn (scoreTemplate criteria pruning)", () => {
    test("rejects removing a criterion from scoreTemplate if it has scores", async () => {
      const categoryRepository = {
        get: async () => ({
          id: "cat-1",
          name: "Informatics",
          eventId: "ev-1",
          scoreTemplate: {
            criteria: [
              { label: "Algorithms", maxPoints: 100, computed: false },
              { label: "Presentation", maxPoints: 20, computed: false },
            ],
          },
        }),
        update: async () => ({}),
      } as any;

      const criterionRepository = {
        getAll: async () => [
          { id: "crit-alg", categoryId: "cat-1", name: "Algorithms" },
          { id: "crit-pres", categoryId: "cat-1", name: "Presentation" },
        ],
      } as any;

      const scoreRepository = {
        getAll: async (options: any) => {
          // If checking for removed criteria ("Presentation"), report scores exist
          const ids = options?.constraints?.[0]?.value ?? [];
          if (ids.includes("crit-pres")) {
            return [{ id: "score-1", criterionId: "crit-pres" }];
          }
          return [];
        },
      } as any;

      // Update payload removes "Presentation"
      await expect(
        updateCategoryFn(
          {
            id: "cat-1",
            input: {
              scoreTemplate: {
                criteria: [{ label: "Algorithms", maxPoints: 100, computed: false }],
              },
            },
          },
          { categoryRepository, criterionRepository, scoreRepository },
        ),
      ).rejects.toBeInstanceOf(CriterionHasScoresError);
    });

    test("successfully updates scoreTemplate when removed criterion has 0 scores", async () => {
      let updatedPatch: any = null;
      const categoryRepository = {
        get: async () => ({
          id: "cat-1",
          name: "Informatics",
          eventId: "ev-1",
          scoreTemplate: {
            criteria: [
              { label: "Algorithms", maxPoints: 100, computed: false },
              { label: "Presentation", maxPoints: 20, computed: false },
            ],
          },
        }),
        update: async (_id: string, patch: any) => {
          updatedPatch = patch;
          return { id: "cat-1", ...patch };
        },
      } as any;

      const criterionRepository = {
        getAll: async () => [
          { id: "crit-alg", categoryId: "cat-1", name: "Algorithms" },
          { id: "crit-pres", categoryId: "cat-1", name: "Presentation" },
        ],
      } as any;

      const scoreRepository = {
        getAll: async () => [], // No scores
      } as any;

      const result = await updateCategoryFn(
        {
          id: "cat-1",
          input: {
            scoreTemplate: {
              criteria: [{ label: "Algorithms", maxPoints: 100, computed: false }],
            },
          },
        },
        { categoryRepository, criterionRepository, scoreRepository },
      );

      expect(result).not.toBeNull();
      expect(updatedPatch.scoreTemplate.criteria).toHaveLength(1);
    });

    test("rejects modifying maxPoints on a criterion that has scores", async () => {
      const categoryRepository = {
        get: async () => ({
          id: "cat-1",
          name: "Informatics",
          eventId: "ev-1",
          scoreTemplate: {
            criteria: [
              { label: "Algorithms", maxPoints: 100, minScore: 50, computed: false },
            ],
          },
        }),
        update: async () => ({}),
      } as any;

      const criterionRepository = {
        getAll: async () => [
          { id: "crit-alg", categoryId: "cat-1", name: "Algorithms", maxPoints: 100 },
        ],
      } as any;

      const scoreRepository = {
        getAll: async () => [{ id: "score-1", criterionId: "crit-alg" }],
      } as any;

      // Admin tries to change maxPoints from 100 to 120
      await expect(
        updateCategoryFn(
          {
            id: "cat-1",
            input: {
              scoreTemplate: {
                criteria: [
                  { label: "Algorithms", maxPoints: 120, minScore: 50, computed: false },
                ],
              },
            },
          },
          { categoryRepository, criterionRepository, scoreRepository },
        ),
      ).rejects.toThrow("Критерият \"Algorithms\" има въведени оценки и точките му (мин/макс) не могат да бъдат променяни");
    });

    test("rejects modifying minScore on a criterion that has scores", async () => {
      const categoryRepository = {
        get: async () => ({
          id: "cat-1",
          name: "Informatics",
          eventId: "ev-1",
          scoreTemplate: {
            criteria: [
              { label: "Algorithms", maxPoints: 100, minScore: 50, computed: false },
            ],
          },
        }),
        update: async () => ({}),
      } as any;

      const criterionRepository = {
        getAll: async () => [
          { id: "crit-alg", categoryId: "cat-1", name: "Algorithms", maxPoints: 100 },
        ],
      } as any;

      const scoreRepository = {
        getAll: async () => [{ id: "score-1", criterionId: "crit-alg" }],
      } as any;

      // Admin tries to change minScore from 50 to 60
      await expect(
        updateCategoryFn(
          {
            id: "cat-1",
            input: {
              scoreTemplate: {
                criteria: [
                  { label: "Algorithms", maxPoints: 100, minScore: 60, computed: false },
                ],
              },
            },
          },
          { categoryRepository, criterionRepository, scoreRepository },
        ),
      ).rejects.toThrow("Критерият \"Algorithms\" има въведени оценки и точките му (мин/макс) не могат да бъдат променяни");
    });

    test("allows modifying maxPoints and minScore on criteria that have NO scores", async () => {
      let updatedPatch: any = null;
      const categoryRepository = {
        get: async () => ({
          id: "cat-1",
          name: "Informatics",
          eventId: "ev-1",
          scoreTemplate: {
            criteria: [
              { label: "Algorithms", maxPoints: 100, minScore: 50, computed: false },
            ],
          },
        }),
        update: async (_id: string, patch: any) => {
          updatedPatch = patch;
          return { id: "cat-1", ...patch };
        },
      } as any;

      const criterionRepository = {
        getAll: async () => [
          { id: "crit-alg", categoryId: "cat-1", name: "Algorithms", maxPoints: 100 },
        ],
      } as any;

      const scoreRepository = {
        getAll: async () => [],
      } as any;

      const result = await updateCategoryFn(
        {
          id: "cat-1",
          input: {
            scoreTemplate: {
              criteria: [
                { label: "Algorithms", maxPoints: 120, minScore: 60, computed: false },
              ],
            },
          },
        },
        { categoryRepository, criterionRepository, scoreRepository },
      );

      expect(result).not.toBeNull();
      expect(updatedPatch.scoreTemplate.criteria[0].maxPoints).toBe(120);
      expect(updatedPatch.scoreTemplate.criteria[0].minScore).toBe(60);
    });
  });

  describe("updateCriterionFn (direct criterion update lock)", () => {
    test("rejects modifying maxPoints with 409 if criterion has scores", async () => {
      const criterionRepository = {
        get: async () => ({
          id: "crit-1",
          name: "Algorithms",
          maxPoints: 100,
        }),
        update: async () => ({}),
      } as any;

      const scoreRepository = {
        getAll: async () => [{ id: "score-1", criterionId: "crit-1" }],
      } as any;

      await expect(
        updateCriterionFn(
          { id: "crit-1", input: { maxPoints: 80 } },
          { criterionRepository, scoreRepository },
        ),
      ).rejects.toBeInstanceOf(CriterionHasScoresError);
    });

    test("allows modifying maxPoints if criterion has NO scores", async () => {
      let updatedPatch: any = null;
      const criterionRepository = {
        get: async () => ({
          id: "crit-1",
          name: "Algorithms",
          maxPoints: 100,
        }),
        update: async (_id: string, patch: any) => {
          updatedPatch = patch;
          return { id: "crit-1", ...patch };
        },
      } as any;

      const scoreRepository = {
        getAll: async () => [],
      } as any;

      const result = await updateCriterionFn(
        { id: "crit-1", input: { maxPoints: 120 } },
        { criterionRepository, scoreRepository },
      );

      expect(result).not.toBeNull();
      expect(updatedPatch.maxPoints).toBe(120);
    });

    test("allows modifying position or name even if scores exist", async () => {
      let updatedPatch: any = null;
      const criterionRepository = {
        get: async () => ({
          id: "crit-1",
          name: "Algorithms",
          maxPoints: 100,
          position: 0,
        }),
        update: async (_id: string, patch: any) => {
          updatedPatch = patch;
          return { id: "crit-1", ...patch };
        },
      } as any;

      const scoreRepository = {
        getAll: async () => [{ id: "score-1", criterionId: "crit-1" }],
      } as any;

      const result = await updateCriterionFn(
        { id: "crit-1", input: { position: 1, name: "Algorithms V2" } },
        { criterionRepository, scoreRepository },
      );

      expect(result).not.toBeNull();
      expect(updatedPatch.position).toBe(1);
      expect(updatedPatch.name).toBe("Algorithms V2");
    });
  });

  describe("updateSubcategoryFn (grade boundary changes)", () => {
    test("rejects changing minGrade/maxGrade if existing registrations fall outside", async () => {
      const subcategoryRepository = {
        get: async () => ({
          id: "sub-1",
          name: "8-9 клас",
          minGrade: 8,
          maxGrade: 9,
        }),
        update: async () => ({}),
      } as any;

      const registrationRepository = {
        getAll: async () => [
          { id: "reg-1", subcategoryId: "sub-1", grade: 8 },
        ],
      } as any;

      // Admin tries to change bracket to 10-11
      await expect(
        updateSubcategoryFn(
          { id: "sub-1", input: { minGrade: 10, maxGrade: 11 } },
          { subcategoryRepository, registrationRepository },
        ),
      ).rejects.toBeInstanceOf(SubcategoryHasRegistrationsError);
    });

    test("allows updating name or boundaries that still encompass existing registrations", async () => {
      let updatedPatch: any = null;
      const subcategoryRepository = {
        get: async () => ({
          id: "sub-1",
          name: "8-9 клас",
          minGrade: 8,
          maxGrade: 9,
        }),
        update: async (_id: string, patch: any) => {
          updatedPatch = patch;
          return { id: "sub-1", ...patch };
        },
      } as any;

      const registrationRepository = {
        getAll: async () => [
          { id: "reg-1", subcategoryId: "sub-1", grade: 8 },
        ],
      } as any;

      // Expanding bracket to 7-9 is valid for an 8th grader
      const result = await updateSubcategoryFn(
        { id: "sub-1", input: { name: "7-9 клас", minGrade: 7 } },
        { subcategoryRepository, registrationRepository },
      );

      expect(result).not.toBeNull();
      expect(updatedPatch.name).toBe("7-9 клас");
      expect(updatedPatch.minGrade).toBe(7);
    });
  });
});

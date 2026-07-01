import type { DatabaseService } from "../core";
import { db } from "../infrastructure/db/client";
import { createDatabaseService } from "../infrastructure/db/database-service";

export const databaseService: DatabaseService = createDatabaseService(db);

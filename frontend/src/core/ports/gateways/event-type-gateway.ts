import type { CategoryDto, EventTypeDto } from "../../entities";
import type { CreateCategoryInput } from "./category-gateway";

export interface CreateEventTypeInput {
  name: string;
}
export interface UpdateEventTypeInput {
  name?: string;
}

export interface EventTypeGateway {
  list(): Promise<EventTypeDto[]>;
  create(input: CreateEventTypeInput): Promise<EventTypeDto>;
  update(id: string, input: UpdateEventTypeInput): Promise<EventTypeDto>;
  remove(id: string): Promise<void>;
  /** Default (template) categories owned by this type. */
  listCategories(typeId: string): Promise<CategoryDto[]>;
  createCategory(
    typeId: string,
    input: CreateCategoryInput,
  ): Promise<CategoryDto>;
}

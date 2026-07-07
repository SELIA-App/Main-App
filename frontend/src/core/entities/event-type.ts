// Domain types mirror the registration API's DTOs. Dates arrive as ISO strings
// over JSON.

export interface EventTypeDto {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

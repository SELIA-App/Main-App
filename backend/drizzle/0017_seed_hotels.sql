-- Seed the hotel catalog with three example hotels (Alpha, Beta, Gamma),
-- under Bulgarian names. "Без настаняване" is not a hotel: personal
-- accommodation is modelled by `registrations.accommodation_type`.
--
-- Catalog only: capacity and rooms are per event (`event_hotels`, `rooms`), so
-- they are configured — or copied from another event — in the admin console.
-- Idempotent: an existing hotel with the same name is left untouched.

INSERT INTO "hotels" ("name", "short_name") VALUES
	('Хотел „Алфа“', 'Алфа'),
	('Хотел „Бета“', 'Бета'),
	('СПА хотел „Гама“', 'Гама')
ON CONFLICT ("name") DO NOTHING;

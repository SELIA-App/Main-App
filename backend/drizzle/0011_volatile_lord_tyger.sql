CREATE TYPE "public"."guardian_type" AS ENUM('standalone', 'teacher', 'parent', 'other');--> statement-breakpoint
CREATE TYPE "public"."tshirt_gender" AS ENUM('male', 'female');--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "tshirt_gender" "tshirt_gender";--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "guardian_type" "guardian_type";--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "guardian_name" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "guardian_phone_number" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "parent_name" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "parent_phone_number" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "payment" jsonb;--> statement-breakpoint
ALTER TABLE "registrations" DROP COLUMN "transportation_details";--> statement-breakpoint
ALTER TABLE "registrations" DROP COLUMN "benefactor_type";--> statement-breakpoint
ALTER TABLE "registrations" DROP COLUMN "benefactor_details";--> statement-breakpoint
ALTER TABLE "registrations" DROP COLUMN "benefactor_eik";--> statement-breakpoint
ALTER TABLE "registrations" DROP COLUMN "benefactor_company_name";
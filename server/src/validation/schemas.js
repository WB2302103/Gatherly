import { z } from "zod";

const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const nameSchema = z.string().trim().min(1).max(100);
const uuidSchema = z.string().uuid();

export const signupSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: z.string().min(8).max(72),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(72),
});

const eventFields = {
  title: z.string().trim().min(1).max(200),
  category: z.enum(["Music", "Business", "Workshop", "Sports", "Technology"]),
  description: z.string().trim().min(1).max(5000),
  startsAt: z.string().datetime({ offset: true }),
  location: z.string().trim().min(1).max(300),
  price: z.number().finite().min(0).max(10000000),
  capacity: z.number().int().positive().nullable().optional(),
  imageUrl: z.string().url().max(2000).nullable().optional(),
};

export const createEventSchema = z.object(eventFields);
export const updateEventSchema = z.object(eventFields).partial().refine((value) => Object.keys(value).length > 0, {
  message: "At least one event field must be provided",
});

export const eventQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  category: z.enum(["Music", "Business", "Workshop", "Sports", "Technology"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const bookingSchema = z.object({
  eventId: uuidSchema,
  quantity: z.number().int().min(1).max(10).default(1),
});

export const savedEventSchema = z.object({ eventId: uuidSchema });

export const contactSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  message: z.string().trim().min(1).max(5000),
});

export { uuidSchema };

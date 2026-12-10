import { z } from "zod";

const INDIAN_PHONE_REGEX = /^(?:\+91[\-\s]?)?[6-9]\d{9}$/;
const FREE_FIRE_UID_REGEX = /^\d{5,15}$/;
const UTR_REGEX = /^[A-Za-z0-9]{8,24}$/;

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91${digits.slice(2)}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  return phone.trim();
}

export const individualRegistrationSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(80),
  free_fire_name: z.string().trim().min(2, "Free Fire IGN must be at least 2 characters").max(40),
  free_fire_uid: z
    .string()
    .trim()
    .regex(FREE_FIRE_UID_REGEX, "Free Fire UID must be 5 to 15 digits"),
  email: z.string().trim().email("Enter a valid email address").max(120),
  phone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit Indian mobile number"),
  state: z.string().trim().max(60).optional().default(""),
  city: z.string().trim().max(60).optional().default(""),
  avatar_url: z.string().trim().max(400).optional().nullable(),
  age_confirmed: z.literal(true, {
    errorMap: () => ({ message: "You must confirm age & fair-play eligibility" }),
  }),
});

export const squadMemberBaseSchema = z.object({
  full_name: z.string().trim().max(80).optional().default(""),
  free_fire_name: z.string().trim().min(2, "Free Fire name is required").max(40),
  free_fire_uid: z
    .string()
    .trim()
    .regex(FREE_FIRE_UID_REGEX, "Free Fire UID must be 5 to 15 digits"),
});

export const squadPlayerOneSchema = squadMemberBaseSchema.extend({
  phone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit mobile number")
    .optional()
    .or(z.literal("")),
});

export const squadRegistrationSchema = z
  .object({
    squad_name: z.string().trim().min(2, "Squad name must be at least 2 characters").max(50),
    captain_name: z.string().trim().min(2, "Captain name is required").max(80),
    captain_email: z.string().trim().email("Enter a valid captain email").max(120),
    captain_phone: z
      .string()
      .trim()
      .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit captain phone number"),
    age_confirmed: z.literal(true, {
      errorMap: () => ({ message: "Captain must confirm squad eligibility" }),
    }),
    player1: squadPlayerOneSchema,
    player2: squadMemberBaseSchema,
    player3: squadMemberBaseSchema,
    player4: squadMemberBaseSchema,
  })
  .superRefine((data, ctx) => {
    const uids = [
      data.player1.free_fire_uid.trim(),
      data.player2.free_fire_uid.trim(),
      data.player3.free_fire_uid.trim(),
      data.player4.free_fire_uid.trim(),
    ];
    const seen = new Set<string>();
    uids.forEach((uid, index) => {
      if (seen.has(uid)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate Free Fire UID detected inside squad (Player ${index + 1})`,
          path: [`player${index + 1}`, "free_fire_uid"],
        });
      }
      seen.add(uid);
    });
  });

export const upiPaymentProofSchema = z.object({
  registration_code: z.string().trim().min(5).max(32),
  utr_number: z
    .string()
    .trim()
    .regex(UTR_REGEX, "Enter a valid 8-24 character alphanumeric UTR / Reference number"),
  screenshot_path: z.string().trim().min(5, "Payment screenshot upload is required").max(300),
});

export type IndividualRegistrationInput = z.infer<typeof individualRegistrationSchema>;
export type SquadRegistrationInput = z.infer<typeof squadRegistrationSchema>;
export type UpiPaymentProofInput = z.infer<typeof upiPaymentProofSchema>;

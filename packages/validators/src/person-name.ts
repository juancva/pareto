import { z } from "zod/v4";

const personName = (label: string) =>
  z
    .string()
    .trim()
    .min(2, `${label} must be at least 2 characters`)
    .max(100, `${label} must be 100 characters or fewer`);

export const personNamesSchema = z.object({
  firstName: personName("First name"),
  lastName: personName("Last name"),
});

type PersonNames = z.infer<typeof personNamesSchema>;

export const unchangedOrValidName = (field: keyof PersonNames, saved: PersonNames) =>
  z.string().superRefine((name, context) => {
    if (name === saved[field]) return;
    const problems = personNamesSchema.shape[field].safeParse(name).error?.issues ?? [];
    for (const { message } of problems) context.addIssue(message);
  });

import { z } from "zod/v4";

const personName = (label: string) =>
  z
    .string()
    .trim()
    .min(2, `${label} must be at least 2 characters`)
    .max(100, `${label} must be 100 characters or fewer`);

const NAME_RULES = {
  firstName: personName("First name"),
  lastName: personName("Last name"),
};

export const fullNameSchema = z.object(NAME_RULES);
export type FullName = z.infer<typeof fullNameSchema>;

type NameField = keyof typeof NAME_RULES;
export type SavedNames = Record<NameField, string | null>;

const isChanged = (field: NameField, saved: SavedNames, name: string) =>
  name.trim() !== (saved[field] ?? "");

const unchangedOrValidName = (field: NameField, saved: SavedNames) =>
  z.string().superRefine((name, context) => {
    if (!isChanged(field, saved, name)) return;
    const problems = NAME_RULES[field].safeParse(name).error?.issues ?? [];
    for (const { message } of problems) context.addIssue(message);
  });

export const editedNamesSchema = (saved: SavedNames) =>
  z.object({
    firstName: unchangedOrValidName("firstName", saved),
    lastName: unchangedOrValidName("lastName", saved),
  });

export function changedNames(
  saved: SavedNames,
  { firstName, lastName }: Record<NameField, string>,
): Partial<Record<NameField, string>> {
  return {
    ...(isChanged("firstName", saved, firstName) && { firstName: firstName.trim() }),
    ...(isChanged("lastName", saved, lastName) && { lastName: lastName.trim() }),
  };
}

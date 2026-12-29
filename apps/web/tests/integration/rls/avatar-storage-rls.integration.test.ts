// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "../../utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("who writes avatars (integration)", () => {
  const service = serviceClient();
  let person: TestPerson;
  let stranger: TestPerson;
  let admin: TestPerson;
  const photos: string[] = [];

  beforeAll(async () => {
    [person, stranger, admin] = (await Promise.all(
      ["person", "stranger", "admin"].map((label) => createSignedInPerson(service, label)),
    )) as [TestPerson, TestPerson, TestPerson];
    const promoted = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", admin.id);
    expect(promoted.error).toBeNull();
  });

  afterAll(async () => {
    await service.storage.from("avatars").remove(photos);
    for (const user of [person, stranger, admin]) await deleteTestUser(service, user?.id);
  });

  const newPhoto = () => {
    const photo = `${person.id}/${randomUUID()}.webp`;
    photos.push(photo);
    return photo;
  };
  const upload = (by: TestPerson, photo: string, options = {}) =>
    by.client.storage
      .from("avatars")
      .upload(photo, new Blob(["x"], { type: "image/webp" }), options);

  it("the person and an admin add a photo to the person's folder", async () => {
    expect((await upload(person, newPhoto())).error).toBeNull();
    expect((await upload(admin, newPhoto())).error).toBeNull();
  });

  it("another person does not", async () => {
    expect((await upload(stranger, newPhoto())).error).toMatchObject({ statusCode: "403" });
  });

  it("nobody overwrites a photo, because a cached address would keep the old one", async () => {
    const photo = newPhoto();
    expect((await upload(person, photo)).error).toBeNull();
    for (const user of [person, admin]) {
      expect((await upload(user, photo, { upsert: true })).error).toMatchObject({
        statusCode: "403",
      });
    }
  });
});

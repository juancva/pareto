import { createUser } from "../backend.mjs";

export const walks = [
  {
    id: "smoke-login",
    rows: ["N45"],
    async run({ make, check }) {
      const page = make();
      await page.open("/login");
      await page.see("Enter your email below");
      const facts = await page.shot("login");
      check("one h1", facts.h1.length === 1, facts.h1);
      const user = await createUser("smoke");
      await page.login(user.email);
      check("lands on the portal", (await page.at("/portal")).startsWith("/portal"));
      await page.shot("after-login");
    },
  },
];

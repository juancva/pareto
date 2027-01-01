import { clickButton, fill, waitForSelector, waitForUrlContains } from "./agent-browser";

export async function sayWhoYouAre() {
  await waitForUrlContains("/welcome", 20_000);
  await waitForSelector("input[name=firstName]");
  await fill("input[name=firstName]", "Ada");
  await fill("input[name=lastName]", "Lovelace");
  await clickButton("Continue");
}

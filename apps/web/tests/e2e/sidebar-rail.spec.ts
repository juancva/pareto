import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  close,
  evalJs,
  hover,
  moveMouse,
  open,
  press,
  readDocumentCookie,
  setCookie,
  setViewport,
  waitForHydration,
  waitForSelector,
} from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { createOrganization, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { serviceClient } from "@/tests/utils/suite-clients";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 90_000;

const TRIGGER = "[data-sidebar=trigger]";
const PANEL = "[data-slot=sidebar-container]";
const PERSON = "[data-sidebar=footer] button";
const ORGANIZATION = "[data-sidebar=header] button";
const FIRST_LINK = "[data-sidebar=content] a";
const WAIT = { timeout: 20_000, interval: 100 };
const RAIL_WIDTH = "48";
const FULL_WIDTH = "256";

const VISIBLE_TOOLTIPS = `[...document.querySelectorAll("[data-slot=tooltip-content]")]
  .filter((tooltip) => tooltip.offsetWidth > 0).length`;

const TOOLTIP_OF_THE_FOCUSED_ICON = `(() => {
  const icon = document.activeElement;
  const tooltip = document.getElementById(icon.getAttribute("aria-describedby"));
  const spoken = icon.cloneNode(true);
  spoken.querySelectorAll("[aria-hidden=true]").forEach((hidden) => hidden.remove());
  const isVisible = tooltip?.closest("[data-slot=tooltip-content]")?.offsetWidth > 0;
  return isVisible && spoken.textContent.includes(tooltip.textContent) ? tooltip.textContent : "";
})()`;

describe.skipIf(!RUN)("The rail of the sidebar (E2E)", () => {
  let person: FixtureHandle;

  beforeEach(async () => {
    person = await provisionOAuthFixture({ appRole: "admin" });
    await setViewport(1280, 800);
    await open(`${APP_URL}/`);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
    await open(`${APP_URL}/admin/users`);
    await waitForHydration(TRIGGER);
  });

  afterEach(async () => {
    await close();
    await person.cleanup();
  });

  const panelIsWide = (width: string) =>
    expect.poll(() => evalJs(`document.querySelector("${PANEL}").offsetWidth`), WAIT).toBe(width);

  const savedChoice = async () => /sidebar_state=(\w+)/.exec(await readDocumentCookie())?.[1];

  const menuIsOpen = (isOpen: string) =>
    expect.poll(() => evalJs("document.querySelector('[role=menu]') !== null"), WAIT).toBe(isOpen);

  it(
    "shows the name of an icon on hover, without opening the rail or writing the choice",
    async () => {
      await panelIsWide(RAIL_WIDTH);
      await hover(FIRST_LINK);
      await expect.poll(() => evalJs(VISIBLE_TOOLTIPS), WAIT).toBe("1");
      await panelIsWide(RAIL_WIDTH);
      expect(await savedChoice()).toBeUndefined();
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "switches with the icon and with Cmd+B, and a reload keeps the choice",
    async () => {
      const keeps = async (cookie: string, width: string) => {
        await panelIsWide(width);
        expect(await savedChoice()).toBe(cookie);
        await evalJs("location.reload()");
        await waitForHydration(TRIGGER);
        await panelIsWide(width);
      };
      await click(TRIGGER);
      await keeps("true", FULL_WIDTH);
      await moveMouse(900, 500);
      await press("Meta+b");
      await keeps("false", RAIL_WIDTH);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "names every icon and shows its tooltip with the keyboard, and moves the focus inside the menu",
    async () => {
      const shown: string[] = [];
      const count = Number(
        await evalJs(`document.querySelectorAll("${PANEL} [data-sidebar=menu-button]").length`),
      );
      await evalJs(`document.querySelector("${PANEL} [data-sidebar=menu-button]").focus()`);
      for (let icon = 0; icon < count; icon += 1) {
        await expect.poll(() => evalJs(TOOLTIP_OF_THE_FOCUSED_ICON), WAIT).not.toBe("");
        shown.push(await evalJs(TOOLTIP_OF_THE_FOCUSED_ICON));
        if (icon < count - 1) await press("Tab");
      }
      expect(shown).toHaveLength(count);
      expect(shown).toEqual(
        expect.arrayContaining(["Dashboard", "Users", "Audit logs", "Emails", "App settings"]),
      );

      await press("Enter");
      await waitForSelector("[role=menu]");
      const focused = () => evalJs("document.activeElement.textContent");
      const first = await focused();
      await press("ArrowDown");
      await expect.poll(focused, WAIT).not.toBe(first);
      expect(await evalJs("document.activeElement.role")).toBe("menuitem");
      await press("Escape");
      await menuIsOpen("false");
      expect(await evalJs(`document.activeElement === document.querySelector("${PERSON}")`)).toBe(
        "true",
      );
      await panelIsWide(RAIL_WIDTH);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "names the organization in its tooltip",
    async () => {
      const acme = await createOrganization(serviceClient(), "Acme");
      try {
        await setMembership(serviceClient(), acme, person.userId, "owner");
        await open(
          `${APP_URL}/portal/o/${await publicIdOf(serviceClient(), "organizations", acme)}`,
        );
        await waitForHydration(ORGANIZATION);
        await evalJs(`document.querySelector("${ORGANIZATION}").focus()`);
        await expect.poll(() => evalJs(TOOLTIP_OF_THE_FOCUSED_ICON), WAIT).toBe("Acme");
      } finally {
        await serviceClient().from("organizations").delete().eq("id", acme);
      }
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "opens and closes as a sheet on a phone",
    async () => {
      await setViewport(390, 844);
      await waitForSelector(TRIGGER);
      await click(TRIGGER);
      await waitForSelector("[role=dialog][data-sidebar=sidebar] a");
      expect(await evalJs("document.querySelector('[data-mobile=true]').innerText")).toContain(
        "Audit logs",
      );
      await press("Escape");
      await expect
        .poll(() => evalJs("document.querySelector('[data-mobile=true]') === null"), WAIT)
        .toBe("true");
    },
    E2E_TEST_TIMEOUT_MS,
  );
});

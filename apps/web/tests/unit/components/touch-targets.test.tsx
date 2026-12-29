import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { XIcon } from "lucide-react";
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { EmailField } from "@/components/auth/email-field";
import { BreadcrumbLink } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PaginationLinkButton } from "@/components/ui/pagination";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { SidebarMenuButton, SidebarProvider } from "@/components/ui/sidebar";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";

Element.prototype.scrollIntoView = () => undefined;

const TOUCH_RULES =
  readFileSync(join(__dirname, "../../../app/globals.css"), "utf8")
    .split("@media (pointer: coarse) {")[1]
    ?.split("\n  }\n")[0] ?? "";

function touchSizeOf(control: Element) {
  const rules = [...TOUCH_RULES.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
  const isFor = (selector: string) =>
    control.matches(selector.replace("::before", "").trim()) &&
    (!selector.includes("::before") || control.classList.contains("relative"));
  const declared = rules
    .filter(([, selectors = ""]) => selectors.split(",").some(isFor))
    .map(([, , body = ""]) => body)
    .join();
  return {
    isTall: /height: 2\.75rem/.test(declared),
    isWide: /width: 2\.75rem/.test(declared),
  };
}

function EmailForm() {
  const form = useForm({ defaultValues: { email: "" } });
  return (
    <FormProvider {...form}>
      <EmailField control={form.control} name="email" />
    </FormProvider>
  );
}

const menu = (
  <DropdownMenu open>
    <DropdownMenuTrigger asChild>
      <Button>Open</Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem asChild>
        <a href="https://example.test">Item</a>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

const select = (
  <Select open value="a">
    <SelectTrigger aria-label="Role">A</SelectTrigger>
    <SelectContent>
      <SelectItem value="a">Item</SelectItem>
    </SelectContent>
  </Select>
);

const text: [string, string, ReactElement][] = [
  ["a button", "button", <Button key="b">Save</Button>],
  [
    "a link that looks like a button",
    "link",
    <a key="a" href="https://example.test" className={buttonVariants({ variant: "link" })}>
      Home
    </a>,
  ],
  ["a button that opens a menu", "button", menu],
  ["an item of a menu", "menuitem", menu],
  ["an input", "textbox", <Input key="i" />],
  ["an input of a form", "textbox", <EmailForm key="f" />],
  ["a select", "combobox", select],
  ["an option of a select", "option", select],
  [
    "a tab",
    "tab",
    <Tabs key="t">
      <TabsList>
        <TabsTrigger value="a">A</TabsTrigger>
      </TabsList>
    </Tabs>,
  ],
  [
    "an entry of the sidebar",
    "button",
    <SidebarProvider key="n">
      <SidebarMenuButton>Users</SidebarMenuButton>
    </SidebarProvider>,
  ],
  [
    "a link of the breadcrumbs",
    "link",
    <BreadcrumbLink key="l" href="/">
      Home
    </BreadcrumbLink>,
  ],
];

it.each(text)("%s is 44px tall on a touch screen", (_what, role, ui) => {
  render(ui);
  const [control] = screen.getAllByRole(role, { hidden: true });
  expect(touchSizeOf(control!).isTall).toBe(true);
});

it.each<[string, string, ReactElement]>([
  [
    "a button with only an icon",
    "button",
    <Button key="b" size="icon-sm" aria-label="Close">
      <XIcon />
    </Button>,
  ],
  [
    "a toggle with only an icon",
    "button",
    <Toggle key="t" aria-label="Bold">
      <XIcon />
    </Toggle>,
  ],
  ["the number of a page", "button", <PaginationLinkButton key="p">2</PaginationLinkButton>],
  ["a checkbox", "checkbox", <Checkbox key="c" />],
  [
    "a radio",
    "radio",
    <RadioGroup key="r">
      <RadioGroupItem value="a" />
    </RadioGroup>,
  ],
  ["a switch", "switch", <Switch key="s" />],
])("%s is also 44px wide", (_what, role, ui) => {
  render(ui);
  expect(touchSizeOf(screen.getByRole(role))).toEqual({ isTall: true, isWide: true });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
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
import { Sidebar, SidebarMenuButton, SidebarProvider } from "@/components/ui/sidebar";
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

const ROLES_WITH_TEXT = ["button", "link", "menuitem", "textbox", "combobox", "option", "tab"];
const ROLES_WITHOUT_TEXT = ["checkbox", "radio", "switch"];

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

it("gives every control 44px on a touch screen, and also in width where it has only an icon", () => {
  render(
    <>
      {menu}
      {select}
      <Button>Save</Button>
      <a href="https://example.test" className={buttonVariants({ variant: "link" })}>
        Home
      </a>
      <Input />
      <EmailForm />
      <Tabs>
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
      </Tabs>
      <SidebarProvider>
        <SidebarMenuButton>Users</SidebarMenuButton>
      </SidebarProvider>
      <SidebarProvider defaultOpen={false}>
        <Sidebar collapsible="icon">
          <SidebarMenuButton aria-label="Icon of the rail">Users</SidebarMenuButton>
        </Sidebar>
      </SidebarProvider>
      <BreadcrumbLink href="/">Home</BreadcrumbLink>
      <Button size="icon-sm" aria-label="Icon of a button">
        <XIcon />
      </Button>
      <Toggle aria-label="Icon of a toggle">
        <XIcon />
      </Toggle>
      <PaginationLinkButton aria-label="Icon of a page">2</PaginationLinkButton>
      <Checkbox />
      <RadioGroup>
        <RadioGroupItem value="a" />
      </RadioGroup>
      <Switch />
    </>,
  );
  const all = (role: string) => screen.getAllByRole(role, { hidden: true });
  const small = [...ROLES_WITH_TEXT, ...ROLES_WITHOUT_TEXT]
    .flatMap(all)
    .filter((control) => !touchSizeOf(control).isTall);
  const narrow = [
    ...ROLES_WITHOUT_TEXT.flatMap(all),
    ...screen.getAllByLabelText(/^Icon of/),
  ].filter((control) => !touchSizeOf(control).isWide);
  expect({ small, narrow }).toEqual({ small: [], narrow: [] });
});

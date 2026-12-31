import { useState } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { OptionFilter } from "@/components/data-table/option-filter";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  mayOpen,
  type OpenScreen,
  type Screen,
  screenAt,
  screensFor,
} from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { COLUMN_ROW, NothingFound, ToolbarColumn } from "./toolbar-column";

type Area = Screen["area"];

const ALL = "All";
const MOST_AREAS_IN_TABS = 4;
const ROW = "w-full justify-start gap-3 font-normal";

interface ScreensColumnProps {
  choice: TestUserChoice;
  isCurrentUser: boolean;
  address: string;
  onOpen: (address: string) => void;
}

interface AreaFilterProps {
  areas: Area[];
  value: Area | null;
  isSearching: boolean;
  onChange: (area: Area | null) => void;
}

function AreaFilter({ areas, value, isSearching, onChange }: AreaFilterProps) {
  if (areas.length < 2) return null;
  if (areas.length > MOST_AREAS_IN_TABS) {
    return (
      <OptionFilter
        label="Filter by area"
        allLabel={ALL}
        value={isSearching ? null : value}
        options={areas.map((area) => ({ value: area, label: area }))}
        onChange={onChange}
        className="w-auto data-[size=default]:h-8"
      />
    );
  }
  return (
    <Tabs
      value={isSearching ? "" : (value ?? ALL)}
      onValueChange={(chosen) => onChange(areas.find((area) => area === chosen) ?? null)}
    >
      <TabsList aria-label="Areas" className="h-8!">
        {[ALL, ...areas].map((area) => (
          <TabsTrigger key={area} value={area} className="text-xs">
            {area}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

interface PageRowProps {
  screen: Screen;
  open: OpenScreen | undefined;
  startsExpanded: boolean;
  onOpen: (address: string) => void;
}

function PageRow({ screen, open, startsExpanded, onOpen }: PageRowProps) {
  const [isExpanded, setIsExpanded] = useState(startsExpanded);
  const { label, path, inside } = screen;
  const isOpen = open?.route === screen.route;

  return (
    <li className="flex shrink-0 flex-col gap-1">
      <div className={cn("hover:bg-accent flex items-center rounded-md", isOpen && "bg-muted")}>
        <Button
          {...COLUMN_ROW}
          variant="ghost"
          title={path}
          aria-current={isOpen && "page"}
          className={cn(
            ROW,
            "h-10 w-auto min-w-0 flex-1 px-3 hover:bg-transparent",
            isOpen && "font-medium",
          )}
          onClick={() => onOpen(path)}
        >
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          {isOpen && <CheckIcon aria-label="Current screen" />}
        </Button>
        {inside.length > 0 ? (
          <Button
            size="icon"
            variant="ghost"
            className="text-muted-foreground"
            aria-expanded={isExpanded}
            aria-label={`Inside ${label}`}
            onClick={() => setIsExpanded(!isExpanded)}
          >
            <ChevronDownIcon className={cn("transition-transform", isExpanded && "rotate-180")} />
          </Button>
        ) : (
          <span className="w-9" />
        )}
      </div>
      {isExpanded && inside.length > 0 && (
        <ul aria-label={`Inside ${label}`} className="ml-4 flex flex-col gap-1 border-l pl-2">
          {inside.map((item) => (
            <InsideRow
              key={item.path}
              item={item}
              isOpen={isOpen && open.inside?.path === item.path}
              onOpen={() => onOpen(item.path)}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

interface InsideRowProps {
  item: Screen["inside"][number];
  isOpen: boolean;
  onOpen: () => void;
}

function InsideRow({ item, isOpen, onOpen }: InsideRowProps) {
  return (
    <li>
      <Button
        {...COLUMN_ROW}
        variant="ghost"
        title={item.path}
        aria-current={isOpen && "page"}
        className={cn(ROW, "h-9 px-2")}
        onClick={onOpen}
      >
        <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
        {isOpen && <CheckIcon aria-label="Current screen" />}
        <span className="text-muted-foreground text-xs">{item.kind}</span>
      </Button>
    </li>
  );
}

function StayRow({ choice, address, onOpen }: Omit<ScreensColumnProps, "isCurrentUser">) {
  return (
    <li>
      <Button
        {...COLUMN_ROW}
        variant="outline"
        className={cn(ROW, "h-10 px-3")}
        onClick={() => onOpen(address)}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          Stay on {screenAt(address)?.label ?? "this page"}
        </span>
        {mayOpen(choice, address) === false && (
          <span className="text-muted-foreground text-xs">No access</span>
        )}
      </Button>
    </li>
  );
}

export function ScreensColumn({ choice, isCurrentUser, address, onOpen }: ScreensColumnProps) {
  const [area, setArea] = useState<Area | null>(null);
  const [search, setSearch] = useState("");
  const isSearching = search.trim() !== "";
  const areas = [...new Set(screensFor(choice).map((screen) => screen.area))];
  const found = screensFor(choice, search.trim());
  const shownAreas = areas.filter(
    (name) =>
      (isSearching || area === null || name === area) &&
      found.some((screen) => screen.area === name),
  );

  return (
    <ToolbarColumn
      title={choice === SIGNED_OUT ? "Public screens" : `${choice.firstName}’s screens`}
      searchLabel="Find a screen"
      search={search}
      onSearch={setSearch}
      filter={
        <AreaFilter
          areas={areas}
          value={area}
          isSearching={isSearching}
          onChange={(chosen) => {
            setSearch("");
            setArea(chosen);
          }}
        />
      }
    >
      {!isCurrentUser && !isSearching && (
        <StayRow choice={choice} address={address} onOpen={onOpen} />
      )}
      {shownAreas.length === 0 && <NothingFound>No screen with that name.</NothingFound>}
      {shownAreas.map((name) => (
        <li key={name} className="flex shrink-0 flex-col gap-1">
          <p className="text-muted-foreground px-3 pt-2 text-xs font-medium">{name}</p>
          <ul aria-label={name} className="flex flex-col gap-1">
            {found
              .filter((screen) => screen.area === name)
              .map((screen) => (
                <PageRow
                  key={`${screen.route} ${isSearching}`}
                  screen={screen}
                  open={isCurrentUser ? screenAt(address) : undefined}
                  startsExpanded={isSearching}
                  onOpen={onOpen}
                />
              ))}
          </ul>
        </li>
      ))}
    </ToolbarColumn>
  );
}

import { type ComponentProps, type ReactNode, useState } from "react";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LockIcon,
  MapPinIcon,
} from "lucide-react";
import { cn } from "@repo/utils";
import { OptionFilter } from "@/components/data-table/option-filter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { roleOf } from "@/lib/dev-toolbar/role-of";
import {
  expectedOf,
  type Place,
  type Screen,
  screenAt,
  screensFor,
  whoMayOpen,
} from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { NothingFound, StepHeader, StepRow, ToolbarStep } from "./toolbar-step";

const isDeactivated = (choice: TestUserChoice) => choice !== SIGNED_OUT && choice.isDeactivated;

const AREAS = (["Admin", "Portal", "Public"] as const).map((area) => ({
  value: area,
  label: area,
}));

type Open = (choice: TestUserChoice, address: string) => void;

function YouAreHere() {
  return (
    <Badge variant="secondary">
      <MapPinIcon />
      You are here
    </Badge>
  );
}

interface RefusalProps {
  choice: TestUserChoice;
  path: string;
  onOpen: Open;
}

function Refusal({ choice, path, onOpen }: RefusalProps) {
  const other = isDeactivated(choice) ? undefined : whoMayOpen(path);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">{expectedOf(choice, path)}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" data-toolbar-row onClick={() => onOpen(choice, path)}>
          {choice === SIGNED_OUT ? "Try signed out" : `Try as ${choice.firstName}`}
        </Button>
        {other && (
          <Button size="sm" variant="outline" data-toolbar-row onClick={() => onOpen(other, path)}>
            {other === SIGNED_OUT
              ? "Open signed out"
              : `Open as ${other.firstName}, ${roleOf(other)}`}
          </Button>
        )}
      </div>
    </div>
  );
}

interface PlaceRowProps {
  place: Place;
  kind?: string;
  choice: TestUserChoice;
  isExplained: boolean;
  onExplain: () => void;
  onOpen: Open;
}

function PlaceRow({ place, kind, choice, isExplained, onExplain, onOpen }: PlaceRowProps) {
  const { label, path, isHere, isLocked } = place;
  return (
    <div
      className={cn(
        "min-w-0 flex-1 rounded-lg",
        isExplained && "bg-card ring-border ring-1 ring-inset",
      )}
    >
      <StepRow
        title={path}
        aria-current={isHere && "page"}
        aria-expanded={isLocked ? isExplained : undefined}
        className={cn(
          "h-9",
          (isHere || isExplained) && "font-medium",
          isExplained &&
            "hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent",
        )}
        onClick={() => (isLocked ? onExplain() : onOpen(choice, path))}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {isExplained && <LockIcon />}
          <span className="truncate">{label}</span>
          {isHere && <YouAreHere />}
        </span>
        {kind && <span className="text-muted-foreground text-xs">{kind}</span>}
        {isLocked && !isExplained && (
          <LockIcon aria-label="No access" className="text-muted-foreground" />
        )}
      </StepRow>
      {isExplained && (
        <div className="pr-3 pb-3 pl-8">
          <Refusal choice={choice} path={path} onOpen={onOpen} />
        </div>
      )}
    </div>
  );
}

interface PageProps {
  screen: Screen;
  startsExpanded: boolean;
  rowOf: (place: Place, kind?: string) => ReactNode;
}

function Page({ screen, startsExpanded, rowOf }: PageProps) {
  const [isExpanded, setIsExpanded] = useState(startsExpanded);
  const { label, inside } = screen;

  return (
    <li className="flex shrink-0 flex-col gap-1">
      <div className="flex items-start">
        {rowOf(screen)}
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
          <span className="w-9 shrink-0" />
        )}
      </div>
      {isExpanded && inside.length > 0 && (
        <ul aria-label={`Inside ${label}`} className="ml-4 flex flex-col gap-1 border-l pr-9 pl-2">
          {inside.map((item) => (
            <li key={item.path} className="flex">
              {rowOf(item, item.kind)}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

interface AreaProps {
  name: string;
  screens: Screen[];
  isSearching: boolean;
  isAlwaysOpen: boolean;
  rowOf: PageProps["rowOf"];
}

function Area({ name, screens, isSearching, isAlwaysOpen, rowOf }: AreaProps) {
  const [isUnfolded, setIsUnfolded] = useState(false);
  const isOpen = isAlwaysOpen || isUnfolded;
  const hidesThisPage =
    !isOpen && screens.some(({ isHere, inside }) => isHere || inside.some((item) => item.isHere));
  const refuses = !isSearching && screens.every(({ isLocked }) => isLocked);

  return (
    <li className="flex shrink-0 flex-col gap-1 border-b pb-1 last:border-b-0">
      <StepRow
        aria-expanded={isOpen}
        disabled={isAlwaysOpen}
        className="h-9 font-medium disabled:opacity-100"
        onClick={() => setIsUnfolded(!isUnfolded)}
      >
        <ChevronRightIcon
          className={cn("text-muted-foreground transition-transform", isOpen && "rotate-90")}
        />
        <span className="flex flex-1 items-center gap-2">
          {name}
          {hidesThisPage && <YouAreHere />}
        </span>
        {refuses && <span className="text-muted-foreground text-xs font-normal">No access</span>}
      </StepRow>
      {isOpen && (
        <ul aria-label={name} className="flex flex-col gap-1 pl-7">
          {screens.map((screen) => (
            <Page
              key={`${screen.path} ${isSearching}`}
              screen={screen}
              startsExpanded={isSearching || screen.inside.some(({ isHere }) => isHere)}
              rowOf={rowOf}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function BackToUsers(props: Pick<ComponentProps<typeof Button>, "autoFocus" | "onClick">) {
  return (
    <Button
      aria-label="Back to users"
      title="Back to users"
      size="icon"
      variant="ghost"
      className="text-muted-foreground -ml-2.5"
      {...props}
    >
      <ChevronLeftIcon />
    </Button>
  );
}

interface ScreensStepProps {
  choice: TestUserChoice;
  address: string;
  onBack: () => void;
  onOpen: Open;
}

export function ScreensStep({ choice, address, onBack, onOpen }: ScreensStepProps) {
  const [search, setSearch] = useState("");
  const [area, setArea] = useState<Screen["area"] | null>(null);
  const [explained, setExplained] = useState<string | null>(address);
  const isSearching = search.trim() !== "";
  const here = screenAt(address);
  const screens = screensFor(choice, { search: search.trim(), address }).filter(
    (screen) => !area || screen.area === area,
  );
  const areas = [...new Set(screens.map((screen) => screen.area))];

  const rowOf = (place: Place, kind?: string) => (
    <PlaceRow
      place={place}
      kind={kind}
      choice={choice}
      isExplained={place.isLocked && place.path === explained}
      onExplain={() => setExplained(place.path === explained ? null : place.path)}
      onOpen={onOpen}
    />
  );
  const title =
    choice === SIGNED_OUT ? "Open a screen signed out" : `Open a screen as ${choice.firstName}`;
  const back = <BackToUsers autoFocus={isDeactivated(choice)} onClick={onBack} />;

  if (isDeactivated(choice)) {
    return (
      <section aria-label={title} className="flex flex-col gap-3 py-5">
        <StepHeader title={title} back={back} />
        <div className="bg-card mx-5 rounded-lg border p-4">
          <Refusal choice={choice} path={address} onOpen={onOpen} />
        </div>
      </section>
    );
  }

  return (
    <ToolbarStep
      title={title}
      back={back}
      filter={
        <OptionFilter
          label="Filter by area"
          allLabel="All areas"
          value={area}
          options={AREAS}
          onChange={setArea}
          className="w-auto"
        />
      }
      searchLabel="Find a screen"
      search={search}
      onSearch={setSearch}
    >
      {!here && !isSearching && (
        <li>
          <StepRow variant="outline" className="h-9" onClick={() => onOpen(choice, address)}>
            Stay on this page
          </StepRow>
        </li>
      )}
      {areas.length === 0 && <NothingFound>No screen with that name.</NothingFound>}
      {areas.map((name) => (
        <Area
          key={name}
          name={name}
          screens={screens.filter((screen) => screen.area === name)}
          isSearching={isSearching}
          isAlwaysOpen={isSearching || area !== null}
          rowOf={rowOf}
        />
      ))}
    </ToolbarStep>
  );
}

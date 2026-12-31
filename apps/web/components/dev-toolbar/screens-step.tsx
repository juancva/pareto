import { type ReactNode, useState } from "react";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, LockIcon } from "lucide-react";
import { cn } from "@repo/utils";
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

type Open = (choice: TestUserChoice, address: string) => void;

interface RefusalProps {
  choice: TestUserChoice;
  path: string;
  onOpen: Open;
}

function Refusal({ choice, path, onOpen }: RefusalProps) {
  const other = isDeactivated(choice) ? undefined : whoMayOpen(path);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-warning text-xs">{expectedOf(choice, path)}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" data-toolbar-row onClick={() => onOpen(choice, path)}>
          {choice === SIGNED_OUT ? "Try signed out" : `Try as ${choice.firstName}`}
        </Button>
        {other && other !== choice && (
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
        "min-w-0 flex-1 rounded-md",
        isHere && "bg-muted",
        isExplained && "bg-warning/10 ring-warning/30 ring-1 ring-inset",
      )}
    >
      <StepRow
        title={path}
        aria-current={isHere && "page"}
        aria-expanded={isLocked ? isExplained : undefined}
        className={cn("h-9", isHere && "font-medium", isExplained && "hover:bg-transparent")}
        onClick={() => (isLocked ? onExplain() : onOpen(choice, path))}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {isExplained && <LockIcon className="text-warning" />}
          <span className="truncate">{label}</span>
          {isHere && (
            <Badge variant="outline" className="bg-background">
              You are here
            </Badge>
          )}
        </span>
        {kind && <span className="text-muted-foreground text-xs">{kind}</span>}
        {isLocked && !isExplained && (
          <LockIcon aria-label="No access" className="text-muted-foreground" />
        )}
      </StepRow>
      {isExplained && (
        <div className="pr-3 pb-3 pl-9">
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
  startsOpen: boolean;
  rowOf: PageProps["rowOf"];
}

function Area({ name, screens, isSearching, startsOpen, rowOf }: AreaProps) {
  const [isUnfolded, setIsUnfolded] = useState(startsOpen);
  const isOpen = isSearching || isUnfolded;
  const refuses = screens.every(({ isLocked }) => isLocked);

  return (
    <li className="flex shrink-0 flex-col gap-1 border-b pb-1 last:border-b-0">
      <StepRow
        aria-expanded={isOpen}
        disabled={isSearching}
        className="h-9 font-medium disabled:opacity-100"
        onClick={() => setIsUnfolded(!isUnfolded)}
      >
        <ChevronRightIcon
          className={cn("text-muted-foreground transition-transform", isOpen && "rotate-90")}
        />
        <span className="flex-1 text-left">{name}</span>
        {refuses && <span className="text-muted-foreground text-xs font-normal">No access</span>}
      </StepRow>
      {isOpen && (
        <ul aria-label={name} className="flex flex-col gap-1 pl-10">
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

interface ScreensStepProps {
  choice: TestUserChoice;
  address: string;
  onBack: () => void;
  onOpen: Open;
}

export function ScreensStep({ choice, address, onBack, onOpen }: ScreensStepProps) {
  const [search, setSearch] = useState("");
  const [explained, setExplained] = useState<string | null>(address);
  const isSearching = search.trim() !== "";
  const here = screenAt(address);
  const screens = screensFor(choice, { search: search.trim(), address });
  const areas = [...new Set(screens.map(({ area }) => area))];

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
  const back = (
    <Button
      autoFocus={isDeactivated(choice)}
      aria-label="Back to users"
      size="sm"
      variant="ghost"
      className="text-muted-foreground -ml-2"
      onClick={onBack}
    >
      <ChevronLeftIcon />
      Users
    </Button>
  );

  if (isDeactivated(choice)) {
    return (
      <section aria-label={title} className="flex flex-col gap-3 py-4">
        <StepHeader title={title} back={back} />
        <div className="bg-warning/10 ring-warning/30 mx-4 rounded-md p-3 ring-1 ring-inset">
          <Refusal choice={choice} path={address} onOpen={onOpen} />
        </div>
      </section>
    );
  }

  return (
    <ToolbarStep
      title={title}
      back={back}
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
          screens={screens.filter(({ area }) => area === name)}
          isSearching={isSearching}
          startsOpen={here?.area === name}
          rowOf={rowOf}
        />
      ))}
    </ToolbarStep>
  );
}

import { type ReactNode, useState } from "react";
import { ChevronDownIcon, ChevronRightIcon, LockIcon, MapPinIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { OptionFilter } from "@/components/data-table/option-filter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { roleOf } from "@/lib/dev-toolbar/role-of";
import {
  type Place,
  type Screen,
  screenAt,
  screensFor,
  whoMayOpen,
} from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { type OpenAs, Refusal, REFUSED_ROW, TOGGLE_OF_A_REFUSED_ROW } from "./refusal";
import { changeInView, NothingFound, StepRow, StepSearch, ToolbarStep } from "./toolbar-step";

const AREAS = (["Admin", "Portal", "Public"] as const).map((area) => ({
  value: area,
  label: area,
}));

const scrollToIt = (row: HTMLElement | null) => row?.scrollIntoView({ block: "nearest" });

function userWhoMayOpen(path: string) {
  const choice = whoMayOpen(path);
  if (!choice) return undefined;
  const label =
    choice === SIGNED_OUT ? "Open signed out" : `Open as ${choice.firstName}, ${roleOf(choice)}`;
  return { label, choice, path };
}

function YouAreHere({ textClassName }: { textClassName?: string }) {
  return (
    <Badge variant="secondary">
      <MapPinIcon />
      <span className={textClassName}>You are here</span>
    </Badge>
  );
}

interface PlaceRowProps {
  place: Place;
  detail?: string;
  choice: TestUserChoice;
  isExplained: boolean;
  onExplain: () => void;
  onOpen: OpenAs;
}

function PlaceRow({ place, detail, choice, isExplained, onExplain, onOpen }: PlaceRowProps) {
  const { label, path, isHere, isLocked } = place;
  return (
    <div
      ref={isHere ? scrollToIt : undefined}
      className={cn("min-w-0 flex-1 rounded-lg", isExplained && REFUSED_ROW)}
    >
      <StepRow
        title={path}
        aria-current={isHere && "page"}
        aria-expanded={isLocked ? isExplained : undefined}
        className={cn(
          "h-9",
          (isHere || isExplained) && "font-medium",
          isExplained && TOGGLE_OF_A_REFUSED_ROW,
        )}
        onClick={(event) => (isLocked ? changeInView(event, onExplain) : onOpen(choice, path))}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {isExplained && <LockIcon />}
          <span className="truncate">{label}</span>
          {isHere && <YouAreHere textClassName={cn(detail && "max-sm:sr-only")} />}
        </span>
        {detail && <span className="text-muted-foreground text-xs">{detail}</span>}
        {isLocked && !isExplained && (
          <LockIcon aria-label="No access" className="text-muted-foreground" />
        )}
      </StepRow>
      {isExplained && (
        <div className="pr-3 pb-3 pl-8">
          <Refusal choice={choice} path={path} instead={userWhoMayOpen(path)} onOpen={onOpen} />
        </div>
      )}
    </div>
  );
}

interface PageProps {
  screen: Screen;
  isExpanded: boolean;
  onToggle: () => void;
  rowOf: (page: Screen, place: Place, detail?: string) => ReactNode;
}

function Page({ screen, isExpanded, onToggle, rowOf }: PageProps) {
  const { label, inside } = screen;

  return (
    <li className="flex shrink-0 flex-col gap-1">
      <div className="flex items-start">
        {rowOf(screen, screen, screen.organization)}
        {inside.length > 0 ? (
          <Button
            size="icon"
            variant="ghost"
            className="text-muted-foreground not-hover:aria-expanded:bg-transparent"
            aria-expanded={isExpanded}
            aria-label={`Inside ${label}`}
            onClick={onToggle}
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
              {rowOf(screen, item, item.kind)}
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
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function Area({ name, screens, isSearching, isAlwaysOpen, isOpen, onToggle, children }: AreaProps) {
  const hidesThisPage =
    !isOpen && screens.some(({ isHere, inside }) => isHere || inside.some((item) => item.isHere));
  const refuses = !isSearching && screens.every(({ isLocked }) => isLocked);

  return (
    <li className="flex shrink-0 flex-col gap-1 border-b pb-1 last:border-b-0">
      <StepRow
        aria-expanded={isOpen}
        disabled={isAlwaysOpen}
        className="h-9 font-medium disabled:opacity-100"
        onClick={(event) => changeInView(event, onToggle)}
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
          {children}
        </ul>
      )}
    </li>
  );
}

interface AreaFilterProps {
  value: Screen["area"] | null;
  onChange: (area: Screen["area"] | null) => void;
}

function AreaFilter(props: AreaFilterProps) {
  return (
    <OptionFilter
      label="Filter by area"
      allLabel="All areas"
      options={AREAS}
      className="w-auto"
      {...props}
    />
  );
}

function useFolding(address: string) {
  const [openArea, setOpenArea] = useState<string | null>(screenAt(address)?.area ?? null);
  const [foldedPages, setFoldedPages] = useState<string[]>([]);
  const [explained, setExplained] = useState<string | null>(address);

  const togglePage = (path: string) =>
    setFoldedPages(
      foldedPages.includes(path)
        ? foldedPages.filter((folded) => folded !== path)
        : [...foldedPages, path],
    );
  const toggleArea = (name: string) => {
    setOpenArea(name === openArea ? null : name);
    setFoldedPages([]);
  };
  const explain = (place: Place, page: Screen, screens: Screen[]) => {
    const isClosing = place.path === explained;
    setExplained(isClosing ? null : place.path);
    setFoldedPages(isClosing ? [] : screens.filter((s) => s !== page).map(({ path }) => path));
  };
  const showAllPages = () => setFoldedPages([]);
  return { openArea, foldedPages, explained, togglePage, toggleArea, explain, showAllPages };
}

interface ScreensStepProps {
  choice: TestUserChoice;
  address: string;
  onOpen: OpenAs;
}

export function ScreensStep({ choice, address, onOpen }: ScreensStepProps) {
  const [search, setSearch] = useState("");
  const [area, setArea] = useState<Screen["area"] | null>(null);
  const folding = useFolding(address);
  const isSearching = search.trim() !== "";
  const screens = screensFor(choice, { search: search.trim(), address }).filter(
    (screen) => !area || screen.area === area,
  );
  const areas = [...new Set(screens.map((screen) => screen.area))];

  const rowOf: PageProps["rowOf"] = (page, place, detail) => (
    <PlaceRow
      place={place}
      detail={detail}
      choice={choice}
      isExplained={place.isLocked && place.path === folding.explained}
      onExplain={() => folding.explain(place, page, screens)}
      onOpen={onOpen}
    />
  );
  const title =
    choice === SIGNED_OUT ? "Open a screen signed out" : `Open a screen as ${choice.firstName}`;

  return (
    <ToolbarStep title={title} filter={<AreaFilter value={area} onChange={setArea} />}>
      <StepSearch
        autoFocus
        label="Find a screen"
        search={search}
        onSearch={(text) => {
          setSearch(text);
          folding.showAllPages();
        }}
        className="mx-5 mb-3"
      />
      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-4">
        {areas.length === 0 && <NothingFound>No screen with that name.</NothingFound>}
        {areas.map((name) => {
          const inArea = screens.filter((screen) => screen.area === name);
          const isAlwaysOpen = isSearching || area !== null;
          return (
            <Area
              key={name}
              name={name}
              screens={inArea}
              isSearching={isSearching}
              isAlwaysOpen={isAlwaysOpen}
              isOpen={isAlwaysOpen || folding.openArea === name}
              onToggle={() => folding.toggleArea(name)}
            >
              {inArea.map((screen) => (
                <Page
                  key={screen.path}
                  screen={screen}
                  isExpanded={!folding.foldedPages.includes(screen.path)}
                  onToggle={() => folding.togglePage(screen.path)}
                  rowOf={rowOf}
                />
              ))}
            </Area>
          );
        })}
      </ul>
    </ToolbarStep>
  );
}

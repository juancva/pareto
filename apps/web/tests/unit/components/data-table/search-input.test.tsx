import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { SearchInput } from "@/components/data-table/search-input";

const onChange = vi.fn();
const input = () => screen.getByRole("textbox", { name: "Search" });
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  onChange.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("SearchInput", () => {
  it("searches once, 300 ms after the last key", () => {
    render(<SearchInput onChange={onChange} />);
    type("ada");
    wait(299);
    type("adal");
    wait(299);
    expect(onChange).not.toHaveBeenCalled();
    wait(1);
    expect(onChange).toHaveBeenCalledExactlyOnceWith("adal");
  });

  it("does not search on mount", () => {
    render(<SearchInput onChange={onChange} defaultValue="ada" />);
    wait(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("explains a text that is too short and does not search it", () => {
    render(<SearchInput onChange={onChange} />);
    type("ad");
    wait(1000);
    expect(onChange).not.toHaveBeenCalled();
    expect(input()).toHaveAccessibleDescription("Type at least 3 characters");
  });

  it("drops the search once when the text becomes too short", () => {
    render(<SearchInput onChange={onChange} defaultValue="ada" />);
    type("ad");
    wait(300);
    expect(onChange).toHaveBeenCalledExactlyOnceWith("");
    type("a");
    wait(300);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the clear button", () => fireEvent.click(screen.getByRole("button"))],
    ["Escape", () => fireEvent.keyDown(input(), { key: "Escape" })],
  ])("%s clears at once and cancels the pending search", (_name, clear) => {
    render(<SearchInput onChange={onChange} />);
    type("ada");
    clear();
    expect(input()).toHaveValue("");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("");
    wait(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("does not repeat a search that was cleared from outside", () => {
    const { rerender } = render(<SearchInput onChange={onChange} />);
    type("ada");
    wait(300);
    rerender(<SearchInput onChange={onChange} defaultValue="ada" />);
    rerender(<SearchInput onChange={onChange} defaultValue="" />);
    wait(1000);
    expect(onChange).toHaveBeenCalledExactlyOnceWith("ada");
    type("ada");
    wait(300);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("follows a value changed from outside, except while the user types", () => {
    const { rerender } = render(<SearchInput onChange={onChange} defaultValue="ada" />);
    rerender(<SearchInput onChange={onChange} defaultValue="" />);
    expect(input()).toHaveValue("");

    act(() => input().focus());
    type("grace");
    rerender(<SearchInput onChange={onChange} defaultValue="gra" />);
    expect(input()).toHaveValue("grace");
  });
});

import { useState, type ComponentProps, type ComponentType, type FormEvent } from "react";
import type { Editor } from "@tiptap/react";
import { Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToolbarButton } from "@/components/ui/minimal-tiptap/components/toolbar-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RICH_TEXT_LINK_INPUT_PATTERN } from "@/lib/rich-text/formats";

export interface LinkAddressProps {
  address: string;
  problem: string | null;
  onChange: (address: string) => void;
}

export interface LinkField {
  Address: ComponentType<LinkAddressProps>;
  problemOf: (address: string) => string | null;
  defaultText: (address: string) => string;
}

function SavedLinkAddress({ address, onChange }: LinkAddressProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="rich-text-link-url">URL</Label>
      <Input
        id="rich-text-link-url"
        type="url"
        required
        aria-required="true"
        pattern={RICH_TEXT_LINK_INPUT_PATTERN}
        title="Start with http://, https:// or mailto:"
        placeholder="https://example.com"
        value={address}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

const SAVED_LINK_FIELD: LinkField = {
  Address: SavedLinkAddress,
  problemOf: () => null,
  defaultText: (address) => address,
};

export function LinkPopoverContent(props: ComponentProps<typeof PopoverContent>) {
  return (
    <PopoverContent
      collisionPadding={8}
      className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] overflow-y-auto"
      {...props}
    />
  );
}

interface LinkFormProps {
  links: LinkField;
  initialUrl: string;
  initialText: string;
  onSave: (url: string, text: string) => void;
  onRemove?: () => void;
}

function LinkForm({
  links: { Address, problemOf },
  initialUrl,
  initialText,
  onSave,
  onRemove,
}: LinkFormProps) {
  const [url, setUrl] = useState(initialUrl);
  const [text, setText] = useState(initialText);
  const [isRefused, setIsRefused] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (problemOf(url)) setIsRefused(true);
    else onSave(url, text);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Address address={url} problem={isRefused ? problemOf(url) : null} onChange={setUrl} />
      <div className="grid gap-2">
        <Label htmlFor="rich-text-link-text">Text (optional)</Label>
        <Input
          id="rich-text-link-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2">
        {onRemove && (
          <Button type="button" variant="outline" size="sm" onClick={onRemove}>
            Remove link
          </Button>
        )}
        <Button type="submit" size="sm">
          Save link
        </Button>
      </div>
    </form>
  );
}

interface LinkPopoverProps {
  editor: Editor;
  links?: LinkField;
}

export function LinkPopover({ editor, links = SAVED_LINK_FIELD }: LinkPopoverProps) {
  const [open, setOpen] = useState(false);
  const isLink = editor.isActive("link");

  function handleOpenChange(next: boolean) {
    if (next && isLink) editor.commands.extendMarkRange("link");
    setOpen(next);
  }

  function handleSave(href: string, text: string) {
    const link = { type: "link", attrs: { href } };
    if (text !== "" && text === selectedText) editor.commands.setLink({ href });
    else {
      const shown = text || links.defaultText(href);
      editor.commands.insertContent({ type: "text", text: shown, marks: [link] });
    }
    setOpen(false);
  }

  function handleRemove() {
    editor.commands.unsetLink();
    setOpen(false);
  }

  const { from, to } = editor.state.selection;
  const selectedText = editor.state.doc.textBetween(from, to, " ");

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <ToolbarButton isActive={isLink} tooltip="Link" aria-label="Link">
          <Link2 className="size-5" aria-hidden />
        </ToolbarButton>
      </PopoverTrigger>
      <LinkPopoverContent
        align="end"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!editor.isDestroyed) editor.commands.focus();
        }}
      >
        <LinkForm
          links={links}
          initialUrl={isLink ? editor.getAttributes("link").href : ""}
          initialText={selectedText}
          onSave={handleSave}
          onRemove={isLink ? handleRemove : undefined}
        />
      </LinkPopoverContent>
    </Popover>
  );
}

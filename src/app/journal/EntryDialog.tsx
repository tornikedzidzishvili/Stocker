"use client";

import { useEffect, useState } from "react";
import {
  Button,
  Dialog,
  Input,
  Textarea,
  useToast,
} from "@/components/ui";
import { errorMessage, useCreateJournalEntry, useUpdateJournalEntry } from "@/lib/hooks";
import type { JournalEntry } from "@/lib/types";

export interface EntryDialogProps {
  open: boolean;
  onClose: () => void;
  /** Null creates a new entry; an entry edits it in place. */
  entry: JournalEntry | null;
}

function parseTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  );
}

/**
 * Write or revise a rationale. Editing an entry is deliberately allowed — the
 * point is to revisit what you thought, and a note you cannot fix is a note you
 * stop writing.
 */
export function EntryDialog({ open, onClose, entry }: EntryDialogProps) {
  const create = useCreateJournalEntry();
  const update = useUpdateJournalEntry();
  const { toast } = useToast();

  const [title, setTitle] = useState("");
  const [symbol, setSymbol] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Refill the form whenever the dialog opens on a different entry.
  useEffect(() => {
    if (!open) return;
    setTitle(entry?.title ?? "");
    setSymbol(entry?.symbol ?? "");
    setBody(entry?.body ?? "");
    setTags(entry?.tags.join(", ") ?? "");
    setError(null);
  }, [open, entry]);

  const pending = create.isPending || update.isPending;

  const submit = () => {
    if (!title.trim()) {
      setError("Give the entry a title so you can find it later.");
      return;
    }
    const payload = {
      title: title.trim(),
      body: body.trim(),
      symbol: symbol.trim() ? symbol.trim().toUpperCase() : null,
      tags: parseTags(tags),
    };

    const onError = (cause: Error) =>
      toast({ tone: "error", title: "Could not save the entry", description: errorMessage(cause) });

    if (entry) {
      update.mutate(
        { id: entry.id, ...payload },
        {
          onSuccess: () => {
            toast({ tone: "success", title: "Entry updated" });
            onClose();
          },
          onError,
        },
      );
    } else {
      create.mutate(payload, {
        onSuccess: () => {
          toast({ tone: "success", title: "Entry saved" });
          onClose();
        },
        onError,
      });
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissOnBackdrop={false}
      title={entry ? "Edit entry" : "New journal entry"}
      description={
        entry
          ? "Revise what you wrote, or add what you have learned since."
          : "What are you thinking, and what would prove you wrong? Both are worth writing down."
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={pending}>
            {entry ? "Save changes" : "Save entry"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label="Title"
          placeholder="Why I am buying AAPL"
          value={title}
          error={error ?? undefined}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError(null);
          }}
        />
        <Input
          label="Symbol"
          hint="Optional. Linking an entry to a symbol lets Stocker show you how the trade turned out."
          placeholder="AAPL"
          value={symbol}
          onChange={(event) => setSymbol(event.target.value.toUpperCase())}
        />
        <Textarea
          label="What you are thinking"
          hint="The thesis, the risk, and what would change your mind."
          rows={6}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <Input
          label="Tags"
          hint="Comma separated, e.g. earnings, breakout, mistake."
          placeholder="earnings, breakout"
          value={tags}
          onChange={(event) => setTags(event.target.value)}
        />
      </div>
    </Dialog>
  );
}

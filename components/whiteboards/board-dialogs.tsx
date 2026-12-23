"use client";

import { useActionState, useEffect } from "react";
import { CalendarPlus, Pencil, Plus, Trash2 } from "@/components/ui/icons";
import { DialogButton } from "@/components/ui/modal";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { createWhiteboard, deleteWhiteboard, joinWhiteboard, renameWhiteboard, scheduleWhiteboard } from "@/app/[orgSlug]/whiteboards/actions";
import { idle } from "@/lib/action-state";
import { useT } from "@/lib/terminology/context";
import { lower } from "@/lib/terminology/t";
import { keepValues } from "@/lib/forms";

export function NewWhiteboardButton({
  orgSlug,
  projects,
  projectId,
  defaultOpen = false,
  variant = "primary",
}: {
  orgSlug: string;
  projects: { id: string; name: string }[];
  projectId?: string;
  defaultOpen?: boolean;
  variant?: "primary" | "secondary";
}) {
  const t = useT();
  const word = lower(t("whiteboard"));
  return (
    <DialogButton
      defaultOpen={defaultOpen}
      variant={variant}
      label={`New ${word}`}
      icon={<Plus aria-hidden weight="bold" className="size-5" />}
      title={`New ${word}`}
    >
      {() => <NewWhiteboardForm orgSlug={orgSlug} projects={projects} projectId={projectId} />}
    </DialogButton>
  );
}

function NewWhiteboardForm({ orgSlug, projects, projectId }: { orgSlug: string; projects: { id: string; name: string }[]; projectId?: string }) {
  const t = useT();
  const [state, action] = useActionState(createWhiteboard, idle);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} onSubmit={keepValues(action)} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="orgSlug" value={orgSlug} />
      <Field label="Name" htmlFor="wb-title" error={errors.title}>
        <Input id="wb-title" name="title" required maxLength={120} autoFocus invalid={Boolean(errors.title)} placeholder="Spring planning" />
      </Field>
      <Field
        label={`Who can see it`}
        htmlFor="wb-project"
        hint={`Everyone in the organization, or only the people on one ${lower(t("project"))}.`}
      >
        <Select id="wb-project" name="projectId" defaultValue={projectId ?? ""}>
          <option value="">Everyone</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="self-start">Start {lower(t("whiteboard"))}</SubmitButton>
    </form>
  );
}

export function JoinWhiteboardForm({ orgSlug }: { orgSlug: string }) {
  const [state, action] = useActionState(joinWhiteboard, idle);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-wrap items-end gap-3" noValidate>
      <input type="hidden" name="orgSlug" value={orgSlug} />
      <Field label="Join with a code" htmlFor="wb-code" error={errors.code ?? (state.status === "error" ? state.message : undefined)}>
        <Input
          id="wb-code"
          name="code"
          inputMode="numeric"
          autoComplete="off"
          maxLength={7}
          placeholder="123456"
          className="w-36 tracking-[0.2em] tabular-nums"
          invalid={state.status === "error"}
        />
      </Field>
      <SubmitButton variant="secondary">Join</SubmitButton>
    </form>
  );
}

export function RenameWhiteboardButton({ orgSlug, id, title }: { orgSlug: string; id: string; title: string }) {
  return (
    <DialogButton variant="secondary" size="sm" label="Rename" icon={<Pencil aria-hidden className="size-4" />} title="Rename">
      {(close) => <RenameForm orgSlug={orgSlug} id={id} title={title} onDone={close} />}
    </DialogButton>
  );
}

function RenameForm({ orgSlug, id, title, onDone }: { orgSlug: string; id: string; title: string; onDone: () => void }) {
  const [state, action] = useActionState(renameWhiteboard, idle);
  useEffect(() => {
    if (state.status === "success") onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="orgSlug" value={orgSlug} />
      <input type="hidden" name="id" value={id} />
      <Field label="Name" htmlFor="wb-rename" error={state.fieldErrors?.title}>
        <Input id="wb-rename" name="title" defaultValue={title} required maxLength={120} autoFocus />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="self-start">Save</SubmitButton>
    </form>
  );
}

export function ScheduleWhiteboardButton({ orgSlug, id, today }: { orgSlug: string; id: string; today: string }) {
  const t = useT();
  return (
    <DialogButton
      variant="secondary"
      size="sm"
      label="Schedule"
      icon={<CalendarPlus aria-hidden className="size-4" />}
      title="Add to the calendar"
      description={`Adds it to the calendar with a link back to this ${lower(t("whiteboard"))}.`}
    >
      {(close) => <ScheduleForm orgSlug={orgSlug} id={id} today={today} onDone={close} />}
    </DialogButton>
  );
}

function ScheduleForm({ orgSlug, id, today, onDone }: { orgSlug: string; id: string; today: string; onDone: () => void }) {
  const [state, action] = useActionState(scheduleWhiteboard, idle);
  const errors = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.status === "success") onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="orgSlug" value={orgSlug} />
      <input type="hidden" name="id" value={id} />
      <Field label="Date" htmlFor="wb-date" error={errors.date}>
        <Input id="wb-date" name="date" type="date" defaultValue={today} min={today} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts" htmlFor="wb-start" error={errors.start}>
          <Input id="wb-start" name="start" type="time" defaultValue="10:00" required />
        </Field>
        <Field label="Ends" htmlFor="wb-end" error={errors.end}>
          <Input id="wb-end" name="end" type="time" defaultValue="11:00" required />
        </Field>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="self-start">Add to calendar</SubmitButton>
    </form>
  );
}

export function DeleteWhiteboardButton({ orgSlug, id, title }: { orgSlug: string; id: string; title: string }) {
  const t = useT();
  return (
    <DialogButton variant="danger" size="sm" label="Delete" icon={<Trash2 aria-hidden className="size-4" />} title={`Delete “${title}”?`}>
      {() => <DeleteForm orgSlug={orgSlug} id={id} word={lower(t("whiteboard"))} />}
    </DialogButton>
  );
}

function DeleteForm({ orgSlug, id, word }: { orgSlug: string; id: string; word: string }) {
  const [state, action] = useActionState(deleteWhiteboard, idle);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="orgSlug" value={orgSlug} />
      <input type="hidden" name="id" value={id} />
      <p>Everything on this {word} is removed for everyone. This can&apos;t be undone.</p>
      <FormMessage state={state} />
      <SubmitButton variant="danger" className="self-start">
        Delete {word}
      </SubmitButton>
    </form>
  );
}

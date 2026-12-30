"use client";

import { useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { login } from "@/features/auth/actions";
import { Brand } from "@/shared/ui/brand";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";
import { PrimaryButton } from "@/shared/ui/primary-button";

export function LoginForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(login, null);
  return (
    <Panel className="w-full max-w-sm space-y-8 p-7">
      <Brand />
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Label>Password</Label>
        <input name="password" type="password" autoFocus required autoComplete="current-password" className="field" />
        {error && <p className="label-mono text-signal">{error}</p>}
        <PrimaryButton type="submit" disabled={pending} className="w-full">
          {pending ? "Memeriksa…" : "Masuk"} <ArrowRight className="size-4" />
        </PrimaryButton>
      </form>
    </Panel>
  );
}

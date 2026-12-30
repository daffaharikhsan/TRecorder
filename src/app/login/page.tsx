import { Suspense } from "react";
import { LoginForm } from "@/features/auth/components/login-form";

async function Form({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : "/"} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="dot-grid flex min-h-dvh items-center justify-center p-4">
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

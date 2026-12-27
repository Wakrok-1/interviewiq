import AuthForm from "@/components/AuthForm";
import { safeNext } from "@/lib/safe-next";

export default async function AuthPage({ searchParams }: PageProps<"/auth">) {
  const { error, next } = await searchParams;
  return <AuthForm loginFailed={error !== undefined} next={safeNext(typeof next === "string" ? next : null)} />;
}

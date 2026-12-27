import AuthForm from "@/components/AuthForm";

export default async function AuthPage({ searchParams }: PageProps<"/auth">) {
  const { error } = await searchParams;
  return <AuthForm loginFailed={error !== undefined} />;
}

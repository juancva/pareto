import { Hero } from "@/components/hero";
import { ConnectSupabaseSteps } from "@/components/tutorial/connect-supabase-steps";
import { SignUpUserSteps } from "@/components/tutorial/sign-up-user-steps";
import { hasEnvVars } from "@/lib/utils";

export default function Home() {
  return (
    <main className="flex-1 flex flex-col items-center w-full">
      <div className="flex-1 flex flex-col gap-20 max-w-5xl p-5">
        <Hero />
        <section className="flex-1 flex flex-col gap-6 px-4">
          <h2 className="font-medium text-xl mb-4">Next steps</h2>
          {hasEnvVars ? <SignUpUserSteps /> : <ConnectSupabaseSteps />}
        </section>
      </div>
    </main>
  );
}

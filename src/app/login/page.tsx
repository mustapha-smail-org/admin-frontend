import { EventPhoto } from "@/components/EventPhoto";
import { withTimeout } from "@/lib/checks";
import { cachedHero } from "@/lib/homepage";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // Decoration only: a slow site never delays the login form.
  const hero = await withTimeout(cachedHero(), 1_500).catch(() => undefined);
  return (
    <main className="mx-auto grid min-h-screen max-w-[1100px] items-center justify-items-center gap-10 px-5 py-8 md:grid-cols-[1.2fr_1fr]">
      <div className="photo hidden w-full aspect-[4/3] md:block">
        <EventPhoto src={hero?.image} />
        <p className="caption"><strong className="disp block text-[26px] tracking-tight">Paris se découvre ici.</strong>{hero && <span className="block truncate text-[13px]">À l’affiche : {hero.title}</span>}</p>
      </div>
      <LoginForm />
    </main>
  );
}

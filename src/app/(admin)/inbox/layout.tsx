import { InboxList } from "./InboxList";

// List and message side by side on desktop; on a phone the list hides while a message is open.
export default function InboxLayout({ children }: { children: React.ReactNode }) {
  return (
    <section aria-labelledby="inbox-h" className="flex flex-col gap-5">
      <h1 id="inbox-h" className="h1 m-0 hidden md:block">Boîte de réception</h1>
      <div className="flex items-start gap-6">
        <InboxList />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </section>
  );
}

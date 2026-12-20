import { InboxList } from "./InboxList";

export default function InboxPage() {
  return (
    <section className="space-y-6">
      <div>
        <p className="eyebrow mb-2">Boîte de réception</p>
        <h1 className="text-2xl font-semibold">Retours et signalements</h1>
      </div>
      <InboxList />
    </section>
  );
}

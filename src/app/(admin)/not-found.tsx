import Link from "next/link";
import { Empty } from "@/components/ui";

export default function NotFound() {
  return <Empty icon="search" title="Introuvable" text="Cette page ou ce message n’existe pas, ou plus."><Link href="/" className="btn btn-primary">Vue d’ensemble</Link></Empty>;
}

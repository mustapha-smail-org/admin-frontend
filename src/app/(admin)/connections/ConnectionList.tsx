"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { IconButton, LevelMark } from "@/components/ui";
import { CONNECTIONS, type Connection, type ConnectionKey } from "@/lib/connection-types";

function Copy({ text }: { text: string }) {
  const toast = useToast();
  const copy = () => navigator.clipboard.writeText(text).then(() => toast("Adresse copiée"), () => toast("Copie refusée, sélectionnez l’adresse", { bad: true }));
  return <span className="mt-1.5 flex items-center gap-2"><code className="fld flex items-center truncate font-sans text-[13px]">{text}</code><IconButton icon="copy" label="Copier l’adresse" onClick={() => void copy()} /></span>;
}
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className="btn" href={href} target="_blank" rel="noopener noreferrer"><Icon name="out" />{children}</a>;

// What to do, by service and by the reason it gave.
function steps({ key, reason }: Connection, account?: string): { list: ReactNode[]; link?: ReactNode } {
  if (reason === "down" || reason === "quota") return { list: ["Le service ne répond pas pour l’instant. Réessayez dans quelques minutes.", "Si cela dure, regardez les journaux du conteneur admin sur le serveur."] };
  const address = account ? <Copy text={account} /> : " (absente : la clé du compte de service n’est pas lisible sur le serveur)";
  switch (key) {
    case "gsc":
      if (reason === "disabled") return { list: ["Dans Google Cloud, activez l’API Google Search Console pour le projet du compte de service.", "Attendez une ou deux minutes, puis vérifiez."], link: <Out href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com">Ouvrir Google Cloud</Out> };
      if (reason === "denied") return { list: [<>Copiez l’adresse du compte de service.{address}</>, "Dans Search Console, ouvrez panamespot.fr, puis Paramètres, Utilisateurs et autorisations.", "Ajoutez l’adresse avec l’autorisation « Limitée »."], link: <Out href="https://search.google.com/search-console/users">Ouvrir Search Console</Out> };
      return { list: ["Vérifiez GSC_SITE_URL et la clé du compte de service dans le fichier des secrets du serveur.", "Redémarrez la régie."] };
    case "ga":
      if (reason === "disabled") return { list: ["Dans Google Cloud, activez l’API Google Analytics Data."], link: <Out href="https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com">Ouvrir Google Cloud</Out> };
      if (reason === "denied") return { list: [<>Copiez l’adresse du compte de service.{address}</>, "Dans Google Analytics, Administration, Gestion des accès à la propriété, ajoutez-la comme Lecteur."], link: <Out href="https://analytics.google.com/">Ouvrir Google Analytics</Out> };
      return { list: ["Vérifiez GA_PROPERTY_ID et la clé du compte de service dans le fichier des secrets du serveur.", "Redémarrez la régie."] };
    case "telegram": return { list: [reason === "denied" ? "Écrivez un premier message au bot, ou ajoutez-le au groupe : il ne peut pas commencer seul." : "Vérifiez TELEGRAM_BOT_TOKEN dans le fichier des secrets du serveur. Le jeton vient de @BotFather.", "Vérifiez TELEGRAM_CHAT_ID, puis redémarrez la régie si vous l’avez changé."] };
    case "carto": return { list: ["Créez une clé gratuite chez CARTO.", "Ajoutez-la sur le serveur, dans le fichier des secrets, pour le site et pour la régie (CARTO_API_KEY).", "Redémarrez les deux."], link: <Out href="https://carto.com/basemaps">Ouvrir CARTO</Out> };
    default: return { list: ["Regardez les journaux du service sur le serveur."] };
  }
}

function Row({ k, account, asked }: { k: ConnectionKey; account?: string; asked: boolean }) {
  const [c, setC] = useState<Connection>();
  const [busy, setBusy] = useState(true);
  const [open, setOpen] = useState(asked);
  const toast = useToast();

  const read = useCallback(async (): Promise<Connection> => {
    const res = await fetch(`/api/connections?key=${k}`).catch(() => undefined);
    return res?.ok ? ((await res.json()) as Connection) : { key: k, ok: false, reason: "down", detail: "La régie n’a pas pu faire le test" };
  }, [k]);
  useEffect(() => {
    let live = true;
    void read().then((x) => { if (live) { setC(x); setBusy(false); } });
    return () => { live = false; };
  }, [read]);
  async function again() {
    setBusy(true);
    const x = await read();
    setC(x);
    setBusy(false);
    toast(`${CONNECTIONS[k]} : ${x.ok ? "connecté" : x.detail.toLowerCase()}`, { bad: !x.ok });
  }

  const fix = c && !c.ok ? steps(c, account) : undefined;
  return (
    <li>
      <div className="item flex-wrap">
        <div className="flex-[1_1_200px]"><strong className="font-medium">{CONNECTIONS[k]}</strong><p className="text-[13px] text-muted">{c?.detail ?? "Test en cours…"}</p></div>
        {c ? <LevelMark level={c.ok ? "ok" : "crit"}>{c.ok ? "Connecté" : "À réparer"}</LevelMark> : <span className="skeleton h-5 w-24" />}
        {fix && <button type="button" className={`btn ${open ? "" : "btn-primary"}`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Replier" : "Réparer"}</button>}
        {!fix && <IconButton icon="refresh" label={`Revérifier ${CONNECTIONS[k]}`} className="btn-quiet" busy={busy} disabled={busy} onClick={() => void again()} />}
      </div>
      {fix && open && (
        <div className="flex flex-col gap-4 px-4 pb-4">
          <ol className="flex list-decimal flex-col gap-2 ps-5">{fix.list.map((s, i) => <li key={typeof s === "string" ? s : `step-${i + 1}`}>{s}</li>)}</ol>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void again()}><Icon name="refresh" className={busy ? "spin" : ""} />{busy ? "Vérification…" : "Vérifier la connexion"}</button>
            {fix.link}
          </div>
        </div>
      )}
    </li>
  );
}

export function ConnectionList({ account, fix }: { account?: string; fix?: ConnectionKey }) {
  return <ul className="list">{(Object.keys(CONNECTIONS) as ConnectionKey[]).map((k) => <Row key={k} k={k} account={account} asked={k === fix} />)}</ul>;
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/ui";
import { useActions } from "@/components/useActions";

export function MuteMenu({ checkKey, label }: { checkKey: string; label: string }) {
  const [open, setOpen] = useState(false);
  const { mute } = useActions();
  return (
    <>
      <IconButton icon="more" label={`Autres actions pour ${label}`} className="btn-quiet" aria-haspopup="dialog" onClick={() => setOpen(true)} />
      {open && (
        <Dialog title={label} onClose={() => setOpen(false)}>
          {([[1, "Couper 1 h"], [24, "Couper 24 h"], [168, "Couper 7 jours"]] as const).map(([h, text]) => (
            <button key={h} type="button" className="menu-item" onClick={() => { setOpen(false); void mute(checkKey, label, h); }}><Icon name="mute" />{text}</button>
          ))}
          <Link href={`/alerts?check=${checkKey}`} className="menu-item"><Icon name="cog" />Régler les seuils</Link>
        </Dialog>
      )}
    </>
  );
}

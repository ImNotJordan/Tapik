"use client";

import { useId, useMemo, useState } from "react";
import { CardRenderer } from "@/components/card/card-renderer";
import { DevicePreview } from "@/components/ui/device-preview";
import type { CardBundle } from "@/lib/types";

export type ThemeChoice = { id: string; name: string; background: string; primary: string };

/** Height (CSS px) of the phone on a template page; .tpl-phone in gallery.css matches it. */
const PHONE_HEIGHT = 680;

/** A template's sample card, live in a phone, with its color themes to switch between. */
export function TemplateLive({ bundle, themes, initialTheme }: { bundle: CardBundle; themes: ThemeChoice[]; initialTheme: string }) {
  const [themeId, setThemeId] = useState(initialTheme);
  const shown = useMemo(() => ({ ...bundle, card: { ...bundle.card, themeId } }), [bundle, themeId]);
  const name = useId();

  return (
    <div className="tpl-live">
      <div className="tpl-phone">
        <DevicePreview device="phone" fitHeight={PHONE_HEIGHT}>
          <CardRenderer bundle={shown} mode="preview" viewportHeight="844px" />
        </DevicePreview>
      </div>
      <p className="tpl-hint">Scroll and tap inside the phone.</p>
      {themes.length > 1 ? (
        <fieldset className="tpl-themes">
          <legend>Colors</legend>
          {themes.map((t) => (
            <label key={t.id}>
              <input type="radio" name={name} value={t.id} checked={t.id === themeId} onChange={() => setThemeId(t.id)} />
              <span className="swatch" aria-hidden style={{ background: `linear-gradient(135deg, ${t.background} 50%, ${t.primary} 50%)` }} />
              {t.name}
            </label>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}

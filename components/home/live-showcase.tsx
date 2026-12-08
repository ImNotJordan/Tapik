"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { CardRenderer } from "@/components/card/card-renderer";
import { DevicePreview } from "@/components/ui/device-preview";
import type { CardBundle } from "@/lib/types";
import { preview as dispatch } from "@/templates/dispatch/preview";
import { preview as keepsake } from "@/templates/keepsake/preview";
import { preview as landmark } from "@/templates/landmark/preview";
import { preview as placeFirst } from "@/templates/place-first/preview";

/** Center phone, then the three that sit in the drawer. Clicking one trades places. */
const SHOWCASE: CardBundle[] = [keepsake, landmark, placeFirst, dispatch];

export function LiveShowcase() {
  const [order, setOrder] = useState([0, 1, 2, 3]);
  const [lift, setLift] = useState<string | null>(null);
  const [drop, setDrop] = useState<string | null>(null);
  const [live, setLive] = useState(SHOWCASE[0].card.templateId);
  const [ready, setReady] = useState(false);
  const orderRef = useRef(order);
  orderRef.current = order;

  useEffect(() => {
    setReady(true);
  }, []);

  function settle() {
    setLive(SHOWCASE[orderRef.current[0]].card.templateId);
    setLift(null);
    setDrop(null);
  }

  function shuffle(place: number) {
    const incoming = SHOWCASE[order[place]]?.card.templateId;
    const outgoing = SHOWCASE[order[0]]?.card.templateId;
    if (!incoming || incoming === outgoing) return;
    setLift(incoming);
    setDrop(outgoing ?? null);
    setOrder((current) => {
      const next = [...current];
      [next[0], next[place]] = [next[place], next[0]];
      return next;
    });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLive(incoming);
      setLift(null);
      setDrop(null);
    }
  }

  return (
    <div className={ready ? "deck deck-on" : "deck"}>
      {SHOWCASE.map((bundle, templateIndex) => {
        const place = order.indexOf(templateIndex);
        const id = bundle.card.templateId;
        const center = place === 0;
        const moving = lift === id ? " is-lift" : drop === id ? " is-drop" : "";
        return (
          <div
            key={id}
            className={`deck-phone${moving}`}
            data-slot={center ? "center" : String(place - 1)}
            onTransitionEnd={(event) => {
              if (event.propertyName === "left" && lift === id) settle();
            }}
            // Phone widths stack the deck without sliding it (no "left" transition), so the swap
            // settles when the lift ends. Without this the new middle card stayed inert there.
            // Only this phone's own lift: the card inside runs animations of its own.
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && lift === id) settle();
            }}
          >
            <div className="deck-screen" inert={id === live ? undefined : true}>
              <DevicePreview device="phone">
                {/* Only the middle card is built (and the one leaving the middle, until the swap settles).
                    The drawer shows a still picture of each card: three whole cards' photos, fonts and
                    markup would otherwise load with the page. Pictures: scripts/template-posters.ts. */}
                {center || id === live ? (
                  <CardRenderer bundle={bundle} mode={id === live ? "preview" : "thumbnail"} viewportHeight="844px" />
                ) : (
                  <Image src={`/posters/${id}.webp`} alt="" width={390} height={844} sizes="(max-width: 980px) 33vw, 160px" className="deck-poster" />
                )}
              </DevicePreview>
            </div>
            <button
              type="button"
              className="deck-hit"
              tabIndex={center ? -1 : 0}
              aria-hidden={center}
              onClick={() => shuffle(place)}
            >
              {bundle.card.company}
            </button>
          </div>
        );
      })}
    </div>
  );
}

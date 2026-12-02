import { makePreview } from "../preview-kit";
import { manifest } from "./manifest";

/** Sample card for DMV Gates & Security, using the logo and gate photo from their site. */
const base = makePreview(manifest, {
  name: "DMV Gates",
  title: "Custom Gates & Security Solutions",
  company: "DMV Gates & Security",
  quote: "Security that still looks like it belongs on the property.",
  description:
    "Custom gates and perimeter security for homes, commercial sites, and government work. Swing gates, sliding gates, barrier arms, and access control, built and installed across the Mid-Atlantic and Southeast.",
  phone: "+1 888 958 5815",
  messageChannel: "sms",
  email: "office@dmvgates.com",
  bookingUrl: "https://dmvgates.com/product/book-your-appointment/",
  bookingLabel: "Free estimate",
  bookingNote: "Residential, commercial, or government",
  services: ["Residential", "Commercial", "Government", "Access control"],
  backgroundPhotoUrl: "/mock/dmv-gates/cover.jpg",
  backgroundPhotoAlt: "Black iron driveway gate between two stone pillars",
  backgroundFocalPoint: { x: 0.5, y: 0.42 },
  overlayOpacity: 0.15,
  logoUrl: "/mock/dmv-gates/logo.jpg",
  logoAlt: "DMV Gates",
  links: [["website", "https://dmvgates.com/", "dmvgates.com"]],
});

export const preview = base;

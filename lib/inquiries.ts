/**
 * A message from a public page: the landing page ("asked for a card"), or a card's
 * contact form (then `cardId` and `cardName` say whose card, and `topic` is the dropdown pick).
 */
export type Inquiry = {
  id: string;
  name: string;
  contact: string;
  note: string;
  topic?: string;
  cardId?: string;
  cardName?: string;
  seen: boolean;
  createdAt: string;
};

/** Mock mode keeps messages in the browser. Firebase mode uses Firestore. */
export const INQUIRY_LOCAL_KEY = "tapik:inquiries";

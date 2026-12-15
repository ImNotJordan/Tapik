/** Someone on the public page asked for a card. (A card's contact form is emailed to its owner, never stored here.) */
export type Inquiry = {
  id: string;
  name: string;
  contact: string;
  note: string;
  seen: boolean;
  createdAt: string;
};

/** Mock mode keeps messages in the browser. Firebase mode uses Firestore. */
export const INQUIRY_LOCAL_KEY = "tapik:inquiries";

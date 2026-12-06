// Business details shown on the legal and pricing pages. Set them in the
// environment before launch (see LAUNCH.md); they are public by design.
export const LEGAL = {
  name: process.env.NEXT_PUBLIC_SENTINEL_LEGAL_NAME || 'Sentinel',
  email: process.env.NEXT_PUBLIC_SENTINEL_CONTACT_EMAIL || '',
  law: process.env.NEXT_PUBLIC_SENTINEL_GOVERNING_LAW || '',
  updated: 'December 6, 2026',
};
export const contactLine = () =>
  LEGAL.email ? `email ${LEGAL.email}` : 'contact us from your account page';

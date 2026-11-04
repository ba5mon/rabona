// Operator details shown on the Privacy Policy and Terms. Set these in the host's environment.
export const LEGAL = {
  name: process.env.NEXT_PUBLIC_LEGAL_NAME || "the operator of RABONA",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  state: process.env.NEXT_PUBLIC_GOVERNING_STATE || "",
  effective: "4 November 2026",
};

export const contactLine = () => (LEGAL.email ? LEGAL.email : "the contact address on this website");

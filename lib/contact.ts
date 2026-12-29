export const PHONE_HREF = "tel:+963947511335";
/** Chat link for a Syrian mobile number; null for landlines. */
export function whatsappHref(phone: string): string | null {
  const digits = phone
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/\D/g, "");
  const mobile = /^(?:00963|963|0)?(9\d{8})$/.exec(digits);
  return mobile ? `https://wa.me/963${mobile[1]}` : null;
}

export const INSTAGRAM_HREF = "https://www.instagram.com/26_alehsan";

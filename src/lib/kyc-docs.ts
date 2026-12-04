/** Format-only checks. These do not prove a document is genuine. */

export const PAN_ERROR = "Enter a 9-digit PAN number.";
export const NID_ERROR = "Enter a 10 to 13 digit NID number.";
export const CITIZENSHIP_ERROR = "Enter a citizenship number like 12-34-56-78901 (11 digits).";
export const PASSPORT_ERROR = "Enter a Nepal passport number like PA1234567 (1-2 letters and 6-7 digits).";
export const COMPANY_REG_ERROR = "Enter the company registration number as printed on the certificate.";
export const VAT_ERROR = "Enter a 9-digit VAT certificate number.";

export function sanitizePan(value: string) {
  return String(value ?? "").replace(/\D/g, "").slice(0, 9);
}

export function panError(value: string) {
  const digits = sanitizePan(value);
  if (digits.length !== 9) return PAN_ERROR;
  return "";
}

export function sanitizeDocNumber(docType: string, value: string) {
  const raw = String(value ?? "");
  if (docType === "passport") {
    return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 9);
  }
  if (docType === "nid") {
    return raw.replace(/\D/g, "").slice(0, 13);
  }
  return raw.replace(/[^\d-]/g, "").slice(0, 17);
}

export function docNumberError(docType: string, value: string) {
  const trimmed = String(value ?? "").trim();
  if (docType === "nid") {
    const digits = trimmed.replace(/\D/g, "");
    if (!/^\d{10,13}$/.test(digits)) return NID_ERROR;
    return "";
  }
  if (docType === "passport") {
    const code = trimmed.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (!/^[A-Z]{1,2}\d{6,7}$/.test(code)) return PASSPORT_ERROR;
    return "";
  }
  const digits = trimmed.replace(/\D/g, "");
  if (!/^\d{11}$/.test(digits)) return CITIZENSHIP_ERROR;
  return "";
}

export function sanitizeCompanyReg(value: string) {
  return String(value ?? "").replace(/[^A-Za-z0-9/-]/g, "").toUpperCase().slice(0, 24);
}

export function companyRegError(value: string) {
  const code = sanitizeCompanyReg(value);
  if (code.replace(/[^A-Z0-9]/g, "").length < 5) return COMPANY_REG_ERROR;
  return "";
}

export function sanitizeVat(value: string) {
  return String(value ?? "").replace(/\D/g, "").slice(0, 9);
}

export function vatError(value: string) {
  if (sanitizeVat(value).length !== 9) return VAT_ERROR;
  return "";
}

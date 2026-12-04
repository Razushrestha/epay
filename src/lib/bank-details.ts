/** Format-only Nepal bank account checks. These do not prove the account exists. */

export const BANK_HOLDER_ERROR = "Enter the account holder name as it appears on the bank book.";
export const BANK_NAME_ERROR = "Choose a Nepal bank.";
export const BANK_ACCOUNT_ERROR = "Enter a 9 to 20 digit bank account number.";
export const BANK_REQUIRED_ERROR = "Save your bank details before you list or request a payout.";

export const NEPAL_BANKS = [
  "NMB Bank",
  "Nabil Bank",
  "NIC Asia Bank",
  "Global IME Bank",
  "Himalayan Bank",
  "Everest Bank",
  "Prabhu Bank",
  "Machhapuchchhre Bank",
  "Kumari Bank",
  "Nepal Bank",
  "Rastriya Banijya Bank",
  "Sanima Bank",
  "Siddhartha Bank",
  "Laxmi Sunrise Bank",
  "Citizens Bank",
  "Prime Commercial Bank",
  "Standard Chartered Bank Nepal",
  "Nepal Investment Mega Bank",
  "Agricultural Development Bank",
  "Other",
] as const;

export type BankDetails = {
  holderName: string;
  bankName: string;
  accountNumber: string;
  branch: string;
};

export function emptyBankDetails(): BankDetails {
  return { holderName: "", bankName: "", accountNumber: "", branch: "" };
}

export function sanitizeAccountNumber(value: string) {
  return String(value ?? "").replace(/\D/g, "").slice(0, 20);
}

export function canonicalizeBankName(value: string) {
  const needle = String(value ?? "").trim().toLowerCase();
  return NEPAL_BANKS.find((bank) => bank.toLowerCase() === needle) || "";
}

export function parseBankDetails(raw: unknown): BankDetails {
  let obj: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      obj = { accountNumber: raw };
    }
  } else if (raw && typeof raw === "object") {
    obj = raw as Record<string, unknown>;
  }
  const accountNumber = sanitizeAccountNumber(String(obj.accountNumber ?? obj.value ?? ""));
  return {
    holderName: String(obj.holderName ?? "").trim().replace(/\s+/g, " ").slice(0, 80),
    bankName: canonicalizeBankName(String(obj.bankName ?? "")),
    accountNumber,
    branch: String(obj.branch ?? "").trim().replace(/\s+/g, " ").slice(0, 80),
  };
}

export function holderNameError(value: string) {
  const name = String(value ?? "").trim();
  if (name.replace(/[^A-Za-z\p{L}]/gu, "").length < 3) return BANK_HOLDER_ERROR;
  return "";
}

export function bankNameError(value: string) {
  if (!canonicalizeBankName(value)) return BANK_NAME_ERROR;
  return "";
}

export function accountNumberError(value: string) {
  const digits = sanitizeAccountNumber(value);
  if (digits.length < 9) return BANK_ACCOUNT_ERROR;
  return "";
}

export function bankDetailsError(raw: unknown) {
  const details = parseBankDetails(raw);
  return holderNameError(details.holderName) || bankNameError(details.bankName) || accountNumberError(details.accountNumber);
}

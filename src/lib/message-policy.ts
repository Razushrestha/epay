export const MESSAGE_NUMBERS_ERROR = "You are not allowed to send numbers.";

export function messageHasNumbers(value: string) {
  return /\d|\p{Nd}/u.test(String(value ?? ""));
}

export function messageSendError(value: string) {
  const text = String(value ?? "").trim();
  if (!text) return "Write a message";
  if (messageHasNumbers(text)) return MESSAGE_NUMBERS_ERROR;
  return "";
}

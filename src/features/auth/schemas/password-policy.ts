export const minimumPasswordLength = 15;
export const maximumPasswordLength = 128;
export const passwordLengthMessage = `Use a password between ${minimumPasswordLength} and ${maximumPasswordLength} characters.`;

export function isValidNewPassword(password: string) {
  return password.length >= minimumPasswordLength && password.length <= maximumPasswordLength;
}

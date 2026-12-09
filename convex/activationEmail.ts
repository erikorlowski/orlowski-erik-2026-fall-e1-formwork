"use node";
// Sends FormWork's emails (activation keys and password reset codes) from a Gmail account,
// through Gmail's SMTP server with an app password (Google account → Security →
// 2-Step Verification → App passwords). Set GMAIL_ADDRESS and
// GMAIL_APP_PASSWORD on the deployment. Without them (e.g. on a dev
// deployment) the key is written to the deployment's logs instead, so
// registering can still be tried out.
import nodemailer from "nodemailer";
import { env, internalAction } from "./_generated/server";
import { v } from "convex/values";

/** Sends `text` from the Gmail account, or writes `key` to the logs when Gmail isn't set up. */
async function sendEmail(to: string, subject: string, text: string, unsent: { what: string; teamName: string; key: string }) {
  if (!env.GMAIL_ADDRESS || !env.GMAIL_APP_PASSWORD) {
    console.warn(
      `Email isn't set up (GMAIL_ADDRESS and GMAIL_APP_PASSWORD), so the ${unsent.what} ` +
        `for the team "${unsent.teamName}" wasn't emailed. Key: ${unsent.key}`,
    );
    return;
  }
  const transport = nodemailer.createTransport({
    service: "gmail",
    // Google shows app passwords in groups of four; the spaces don't belong
    auth: { user: env.GMAIL_ADDRESS, pass: env.GMAIL_APP_PASSWORD.replace(/\s/g, "") },
  });
  try {
    await transport.sendMail({ from: { name: "FormWork", address: env.GMAIL_ADDRESS }, to, subject, text });
  } catch (error) {
    // Never log the key or the address here: only what went wrong
    const e = error as { code?: string; responseCode?: number; message?: string };
    console.error(`Sending an email failed: ${e.code ?? ""} ${e.responseCode ?? ""} ${e.message ?? String(error)}`);
  }
}

/** The activation key for a newly registered Team (accounts.ts). */
export const send = internalAction({
  args: { to: v.string(), teamName: v.string(), key: v.string() },
  returns: v.null(),
  handler: async (_ctx, { to, teamName, key }) => {
    await sendEmail(
      to,
      "Your FormWork activation key",
      `Here is the activation key for the FormWork team "${teamName}":\n\n` +
        `${key}\n\n` +
        `Enter it in FormWork to activate your account. It works for 24 hours.\n\n` +
        `If you didn't register this team, you can ignore this email.`,
      { what: "activation key", teamName, key },
    );
    return null;
  },
});

/** A code for resetting a Team's password (passwordReset.ts). */
export const sendPasswordResetCode = internalAction({
  args: { to: v.string(), teamName: v.string(), code: v.string() },
  returns: v.null(),
  handler: async (_ctx, { to, teamName, code }) => {
    await sendEmail(
      to,
      "Reset your FormWork password",
      `Someone asked to reset the password of the FormWork team "${teamName}". Here is the code:\n\n` +
        `${code}\n\n` +
        `Enter it in FormWork with a new password. It works for 30 minutes. Changing the password ` +
        `logs out every computer your team is logged in on.\n\n` +
        `If you didn't ask for this, you can ignore this email: your password stays the same.`,
      { what: "password reset code", teamName, key: code },
    );
    return null;
  },
});

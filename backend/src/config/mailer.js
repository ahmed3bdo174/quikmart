// Nodemailer wrapper. Falls back to a JSON transport (logs instead of sending)
// when SMTP_HOST is not configured, so the app still works in development.
const nodemailer = require("nodemailer");
const env = require("./env");
const isConfigured = Boolean(env.smtp.host);
// jsonTransport captures messages in memory instead of delivering them
const transporter = isConfigured
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user
        ? { user: env.smtp.user, pass: env.smtp.pass }
        : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });
const verifyMailer = async () => {
  if (!isConfigured) {
    console.warn("SMTP_HOST is not set. Emails will not be sent.");
    return;
  }
  await transporter.verify();
  console.log("Mail server ready to send emails.");
};
const sendEmail = async ({ to, subject, html, text, replyTo }) => {
  const info = await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject,
    text,
    html,
    replyTo,
  });
  return info;
};
module.exports = {
  transporter,
  isConfigured,
  verifyMailer,
  sendEmail,
};
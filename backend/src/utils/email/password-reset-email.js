import nodemailer from 'nodemailer';

export const sendPasswordResetEmail = async ({ email, resetToken }) => {
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST || 'smtp.hostinger.com';

  if (!smtpUser || !smtpPass) {
    throw new Error(
      'SMTP configuration is incomplete. Set SMTP_USER and SMTP_PASS.',
    );
  }

  if (smtpHost.includes('@') || smtpHost.includes('://')) {
    throw new Error(
      'SMTP_HOST must be a mail server hostname, not an email address.',
    );
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: Number(process.env.SMTP_PORT || 465),
    secure: process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE === 'true'
      : true,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  const frontendUrl = (
    process.env.FRONTEND_URL || 'http://localhost:5173'
  ).replace(/\/$/, '');
  const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;
  const mailFrom = process.env.MAIL_FROM || smtpUser;

  await transporter.sendMail({
    from: `Evangadi Forum <${mailFrom}>`,
    to: email,
    subject: 'Reset Your Evangadi Forum Password',
    html: `
      <div style="margin:0;background:#f6f7fb;padding:24px;font-family:Arial,sans-serif;color:#1f2937;">
        <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;border:1px solid #e5e7eb;">
          <h1 style="margin-top:0;color:#ea580c;">Evangadi Forum</h1>
          <p>Hello,</p>
          <p>We received a request to reset your Evangadi Forum password.</p>
          <p style="margin:28px 0;text-align:center;">
            <a href="${resetUrl}" style="display:inline-block;background:#ea580c;color:#ffffff;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:bold;">
              Reset Password
            </a>
          </p>
          <p><strong>This link expires in five minutes.</strong></p>
          <p>If you did not request this reset, you can ignore this email. Your password will not change.</p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
          <p style="font-size:12px;color:#6b7280;">Evangadi Forum Team</p>
        </div>
      </div>
    `,
  });
};

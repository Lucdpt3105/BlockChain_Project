import { Resend } from "resend";

const defaultSender = "ArtKrypt <noreply@artkrypt.tech>";

type ActionEmail = {
  subject: string;
  message: string;
  button: string;
  link: string;
};

async function sendActionEmail(toEmail: string, { subject, message, button, link }: ActionEmail): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error("RESEND_API_KEY is missing");

  const safeLink = link.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const fallback = "Nếu nút không hoạt động, hãy sao chép liên kết sau vào trình duyệt.";
  const footer = "Nếu bạn không thực hiện yêu cầu này, bạn có thể bỏ qua email.";
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${subject}</title>
</head>
<body style="margin:0;background:#0f172a;color:#f8fafc;font:16px/1.6 Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0f172a">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;table-layout:fixed;border:1px solid #334155;border-radius:16px;background:#1e293b;text-align:left">
        <tr><td style="padding:28px 24px">
          <p style="margin:0 0 16px;color:#38bdf8;font-weight:700">ArtKrypt</p>
          <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;color:#f8fafc">${subject}</h1>
          <p style="margin:0 0 22px;color:#e2e8f0">${message}</p>
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td bgcolor="#38bdf8" style="border-radius:8px">
              <a href="${safeLink}" style="display:inline-block;padding:12px 20px;color:#0f172a;font-weight:700;text-decoration:none">${button}</a>
            </td>
          </tr></table>
          <p style="margin:24px 0 4px;font-size:14px;color:#cbd5e1">${fallback}</p>
          <p style="margin:0;font-size:14px;overflow-wrap:anywhere;word-break:break-all"><a href="${safeLink}" style="color:#38bdf8">${safeLink}</a></p>
          <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #334155;font-size:14px;color:#cbd5e1">${footer}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  const { error } = await new Resend(apiKey).emails.send({
    from: process.env.EMAIL_FROM?.trim() || defaultSender,
    to: toEmail,
    subject,
    html,
    text: [subject, message, `${button}: ${link}`, footer].join("\n\n"),
  });
  if (error) throw new Error(`Resend rejected the email (${error.name})`);
}

export function sendVerificationEmail(toEmail: string, verifyLink: string): Promise<void> {
  return sendActionEmail(toEmail, {
    subject: "Xác thực email ArtKrypt",
    message: "Hãy xác thực địa chỉ email này để tiếp tục sử dụng tài khoản ArtKrypt của bạn.",
    button: "Xác thực email",
    link: verifyLink,
  });
}

export function sendPasswordResetEmail(toEmail: string, resetLink: string): Promise<void> {
  return sendActionEmail(toEmail, {
    subject: "Đặt lại mật khẩu ArtKrypt",
    message: "Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu cho tài khoản ArtKrypt của bạn. Hãy mở liên kết bên dưới để tạo mật khẩu mới.",
    button: "Đặt lại mật khẩu",
    link: resetLink,
  });
}

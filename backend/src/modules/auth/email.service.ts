import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Resend } from "resend";

const defaultSender = "ArtKrypt <noreply@artkrypt.tech>";
const logoFilename = "artkrypt-logo.png";
const logoContentId = "artkrypt-logo";

type ActionEmail = {
  subject: string;
  heading: string;
  message: string;
  button: string;
  link: string;
};

async function sendActionEmail(toEmail: string, { subject, heading, message, button, link }: ActionEmail): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error("RESEND_API_KEY is missing");

  const safeLink = link.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const fallback = "Nếu nút không hoạt động, hãy sao chép liên kết này vào trình duyệt.";
  const footer = "Bạn có thể bỏ qua email này nếu không thực hiện yêu cầu.";
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>${subject}</title>
  <style>
    @media screen and (max-width: 480px) {
      .frame { padding: 24px 14px !important; }
      .brand { padding: 20px !important; }
      .content { padding: 28px 20px !important; }
      .heading { font-size: 34px !important; }
    }
  </style>
</head>
<body style="margin:0;background:#0f172a;color:#f8fafc;font-family:Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${message}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0f172a">
    <tr><td class="frame" align="center" style="padding:44px 20px">
      <!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;table-layout:fixed;text-align:left">
        <tr><td>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td width="20%" height="4" bgcolor="#38bdf8" style="font-size:0;line-height:0">&nbsp;</td>
              <td width="9%" bgcolor="#22d3ee" style="font-size:0;line-height:0">&nbsp;</td>
              <td bgcolor="#26354d" style="font-size:0;line-height:0">&nbsp;</td>
            </tr>
          </table>
        </td></tr>
        <tr><td class="brand" bgcolor="#111c30" style="padding:23px 36px;border:1px solid #30415a;border-top:0">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td><img src="cid:${logoContentId}" width="118" height="30" alt="ArtKrypt" style="display:block;border:0;color:#f8fafc;font-size:16px;font-weight:bold"></td>
              <td align="right" style="color:#a9bbd3;font:12px/1.4 Consolas,'Courier New',monospace">artkrypt.tech</td>
            </tr>
          </table>
        </td></tr>
        <tr><td class="content" bgcolor="#142137" style="padding:35px 36px 30px;border:1px solid #30415a;border-top:0">
          <h1 class="heading" style="margin:0 0 14px;color:#f8fafc;font-size:42px;line-height:1.12;letter-spacing:-1px">${heading}</h1>
          <p style="margin:0 0 26px;color:#ccd7e7;font-size:16px;line-height:1.6">${message}</p>
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td bgcolor="#38bdf8" style="border-radius:5px;mso-padding-alt:14px 20px">
              <a href="${safeLink}" style="display:inline-block;padding:14px 20px;color:#081321;font-size:15px;line-height:20px;font-weight:bold;text-decoration:none;mso-padding-alt:0">${button}<span aria-hidden="true">&nbsp;&nbsp;&#8599;</span></a>
            </td>
          </tr></table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;table-layout:fixed">
            <tr><td bgcolor="#0d1729" style="padding:12px 14px;border:1px solid #30415a;border-left:3px solid #38bdf8">
              <p style="margin:0 0 6px;color:#b6c5da;font-size:13px;line-height:1.5">${fallback}</p>
              <a href="${safeLink}" style="color:#7dd3fc;font:12px/1.65 Consolas,'Courier New',monospace;overflow-wrap:anywhere;word-break:break-all">${safeLink}</a>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:16px 1px 0;color:#a9bbd3;font-size:13px;line-height:1.5">${footer}</td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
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
    attachments: [{
      filename: logoFilename,
      content: (await readFile(join(__dirname, logoFilename))).toString("base64"),
      contentId: logoContentId,
      contentType: "image/png",
    }],
  });
  if (error) throw new Error(`Resend rejected the email (${error.name})`);
}

export function sendVerificationEmail(toEmail: string, verifyLink: string): Promise<void> {
  return sendActionEmail(toEmail, {
    subject: "Xác thực email ArtKrypt",
    heading: "Xác thực email của bạn",
    message: "Xác nhận địa chỉ email để tiếp tục sử dụng tài khoản ArtKrypt của bạn.",
    button: "Xác thực email",
    link: verifyLink,
  });
}

export function sendIdentityVerificationEmail(toEmail: string, signInLink: string): Promise<void> {
  return sendActionEmail(toEmail, {
    subject: "Xác thực để tiếp tục đăng nhập ArtKrypt",
    heading: "Xác thực email của bạn",
    message: "Mở liên kết bên dưới để xác thực địa chỉ email và tiếp tục đăng nhập ArtKrypt.",
    button: "Xác thực và đăng nhập",
    link: signInLink,
  });
}

export function sendPasswordResetEmail(toEmail: string, resetLink: string): Promise<void> {
  return sendActionEmail(toEmail, {
    subject: "Đặt lại mật khẩu ArtKrypt",
    heading: "Đặt lại mật khẩu",
    message: "Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản ArtKrypt. Hãy mở liên kết bên dưới để tạo mật khẩu mới.",
    button: "Đặt lại mật khẩu",
    link: resetLink,
  });
}

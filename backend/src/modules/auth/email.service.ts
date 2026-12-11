import nodemailer from "nodemailer";

export const mailReady = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_FROM);

function mailTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_FROM) throw new Error("Chưa cấu hình dịch vụ email SMTP.");
  return {
    from: SMTP_FROM,
    transport: nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: Number(SMTP_PORT) === 465,
      auth: SMTP_USER && SMTP_PASSWORD ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    }),
  };
}

export async function sendAccountEmail(to: string, purpose: "verify-email" | "reset-password", token: string) {
  const { from, transport } = mailTransport();
  const client = new URL(process.env.CLIENT_URL || "http://127.0.0.1:3000");
  client.pathname = `/${purpose}`;
  client.searchParams.set("token", token);
  const subject = purpose === "verify-email" ? "Xác thực email KRYPT" : "Đặt lại mật khẩu KRYPT";
  const action = purpose === "verify-email" ? "xác thực email" : "đặt lại mật khẩu";
  await transport.sendMail({
    from, to, subject,
    text: `Mở liên kết sau để ${action}: ${client.toString()}\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
  });
}

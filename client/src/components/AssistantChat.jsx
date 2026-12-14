import React, { useEffect, useRef, useState } from "react";
import { FiMessageCircle, FiSend, FiX } from "react-icons/fi";
import { api } from "../utils/api";

const AssistantChat = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [availability, setAvailability] = useState("checking");
  const [provider, setProvider] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    const check = async () => {
      try {
        const status = await api("/assistant/status", { cache: "no-store" });
        if (active) { setAvailability(status.available ? "ready" : "offline"); setProvider(status.provider || null); }
      } catch {
        if (active) setAvailability("offline");
      }
    };
    check();
    const interval = window.setInterval(check, 30000);
    return () => { active = false; window.clearInterval(interval); };
  }, [isOpen]);

  const toggle = () => {
    setIsOpen((value) => !value);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const send = async (event) => {
    event.preventDefault();
    const question = message.trim();
    if (!question || isSending || availability !== "ready") return;
    setMessages((items) => [...items, { role: "user", text: question }]);
    setMessage("");
    setIsSending(true);
    try {
      const response = await api("/assistant/chat", { method: "POST", body: { message: question } });
      if (response.provider) setProvider(response.provider);
      setMessages((items) => [...items, { role: "assistant", text: response.answer, citations: response.citations || [] }]);
    } catch (error) {
      setMessages((items) => [...items, { role: "assistant", text: error.message, isError: true }]);
      if (error.status === 503) setAvailability("offline");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <aside className="assistant-widget" aria-label="Trợ lý Krypt ArtMarket">
      {isOpen && (
        <section className="assistant-panel" aria-live="polite">
          <header>
            <div>
              <strong>Trợ lý ArtMarket</strong>
              <span>{availability === "ready" ? provider === "groq" ? "Đang dùng Groq vì AI local chưa sẵn sàng" : "Hỏi về mint, mua bán, MetaMask" : availability === "checking" ? "Đang kiểm tra AI…" : "AI trên máy chủ local đang tắt"}</span>
            </div>
            <button className="assistant-close" type="button" onClick={toggle} aria-label="Đóng trợ lý"><FiX /></button>
          </header>
          <div className="assistant-messages">
            {!messages.length && <p className="assistant-welcome">Mình chỉ trả lời theo tài liệu của dự án. Đừng gửi seed phrase hoặc private key.</p>}
            {availability === "offline" && <p className="assistant-message error" role="status">AI trên máy chủ local đang tắt và Groq chưa sẵn sàng nên hiện chưa sử dụng được. Xem <a href="/how-it-works">Hướng dẫn sử dụng</a> và thử lại khi bot được bật.</p>}
            {messages.map((item, index) => (
              <article className={`assistant-message ${item.role} ${item.isError ? "error" : ""}`} key={`${item.role}-${index}`}>
                <p>{item.text}</p>
                {!!item.citations?.length && (
                  <small>Nguồn: {item.citations.map((citation) => `${citation.source} — ${citation.heading}`).join("; ")}</small>
                )}
              </article>
            ))}
            {isSending && <p className="assistant-typing">Đang tìm trong tài liệu…</p>}
          </div>
          <form onSubmit={send} className="assistant-form">
            <input ref={inputRef} value={message} onChange={(event) => setMessage(event.target.value)} maxLength="1200" placeholder={availability === "ready" ? "Nhập câu hỏi…" : "AI chưa sẵn sàng"} aria-label="Câu hỏi cho trợ lý" disabled={availability !== "ready"} />
            <button type="submit" disabled={!message.trim() || isSending || availability !== "ready"} aria-label="Gửi câu hỏi"><FiSend /></button>
          </form>
        </section>
      )}
      <button type="button" className="assistant-launcher" onClick={toggle} aria-expanded={isOpen} aria-label={isOpen ? "Đóng trợ lý" : "Mở trợ lý"}>
        {isOpen ? <FiX /> : <FiMessageCircle />} <span>Hỏi trợ lý</span>
      </button>
    </aside>
  );
};

export { AssistantChat };

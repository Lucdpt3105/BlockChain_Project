import React, { useRef, useState } from "react";
import { FiMessageCircle, FiSend, FiX } from "react-icons/fi";
import { api } from "../utils/api";

const AssistantChat = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const inputRef = useRef(null);

  const toggle = () => {
    setIsOpen((value) => !value);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const send = async (event) => {
    event.preventDefault();
    const question = message.trim();
    if (!question || isSending) return;
    setMessages((items) => [...items, { role: "user", text: question }]);
    setMessage("");
    setIsSending(true);
    try {
      const response = await api("/assistant/chat", { method: "POST", body: { message: question } });
      setMessages((items) => [...items, { role: "assistant", text: response.answer, citations: response.citations || [] }]);
    } catch (error) {
      setMessages((items) => [...items, { role: "assistant", text: error.message, isError: true }]);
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
              <span>Hỏi về mint, mua bán, MetaMask</span>
            </div>
            <button className="assistant-close" type="button" onClick={toggle} aria-label="Đóng trợ lý"><FiX /></button>
          </header>
          <div className="assistant-messages">
            {!messages.length && <p className="assistant-welcome">Mình chỉ trả lời theo tài liệu của dự án. Đừng gửi seed phrase hoặc private key.</p>}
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
            <input ref={inputRef} value={message} onChange={(event) => setMessage(event.target.value)} maxLength="1200" placeholder="Nhập câu hỏi…" aria-label="Câu hỏi cho trợ lý" />
            <button type="submit" disabled={!message.trim() || isSending} aria-label="Gửi câu hỏi"><FiSend /></button>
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

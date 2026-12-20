import React, { useEffect, useRef, useState } from "react";
import { FiMessageCircle, FiSend, FiX } from "react-icons/fi";
import Image from "next/image";
import logo from "../assets/logo.png";
import { api } from "../utils/api";
import { useAuth } from "../context/AuthContext";

const suggestedQuestions = ["NFT trên sàn này là gì?", "Tôi tạo tác phẩm rồi mint thế nào?", "Ảnh gốc lưu ở đâu?"];

const AssistantChat = ({ initialOpen = false }) => {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [availability, setAvailability] = useState("checking");
  const [quota, setQuota] = useState(null);
  const { user, status: authStatus, getAccessToken } = useAuth();
  const inputRef = useRef(null);
  const messagesRef = useRef(null);
  const account = useRef(user?.id);
  account.current = user?.id;

  useEffect(() => {
    setMessages([]);
    setMessage("");
    setQuota(null);
    setIsSending(false);
  }, [user?.id]);

  useEffect(() => {
    if (!isOpen || !user?.id) return undefined;
    let active = true;
    const check = async () => {
      try {
        const token = await getAccessToken();
        const result = await api("/assistant/quota", { token, cache: "no-store" });
        if (active) setQuota(result);
      } catch { if (active) setQuota(null); }
    };
    check();
    const interval = window.setInterval(check, 30000);
    // Refresh as soon as the oldest request leaves the rolling 24-hour window.
    const untilReset = quota?.resetsAt ? Date.parse(quota.resetsAt) - Date.now() : 0;
    const timeout = untilReset > 0 ? window.setTimeout(check, untilReset + 100) : null;
    return () => { active = false; window.clearInterval(interval); window.clearTimeout(timeout); };
  }, [isOpen, user?.id, getAccessToken, quota?.resetsAt]);

  useEffect(() => {
    messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isSending]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    const check = async () => {
      try {
        const status = await api("/assistant/status", { cache: "no-store" });
        if (active) setAvailability(status.available ? "ready" : "offline");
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

  const canChat = authStatus === "authenticated" && quota?.remaining > 0 && availability === "ready";
  const send = async (event, suggestion) => {
    event.preventDefault();
    const question = (suggestion || message).trim();
    if (!question || isSending || !canChat) return;
    const sender = user.id;
    setMessages((items) => [...items, { role: "user", text: question }]);
    setMessage("");
    setIsSending(true);
    try {
      const token = await getAccessToken();
      if (account.current !== sender) return;
      const response = await api("/assistant/chat", { method: "POST", token, body: { message: question } });
      if (account.current !== sender) return;
      setQuota(response.quota);
      setMessages((items) => [...items, { role: "assistant", text: response.answer }]);
    } catch (error) {
      if (account.current !== sender) return;
      setMessages((items) => [...items, { role: "assistant", text: error.message, isError: true }]);
      if (error.quota) setQuota(error.quota);
      if (error.status === 503) setAvailability("offline");
    } finally {
      if (account.current === sender) setIsSending(false);
    }
  };

  return (
    <aside className="assistant-widget" aria-label="Trợ lý Krypt ArtMarket">
      {isOpen && (
        <section className="assistant-panel" aria-live="polite">
          <header>
            <Image src={logo} alt="KRYPT" className="assistant-brand" />
            <button className="assistant-close" type="button" onClick={toggle} aria-label="Đóng trợ lý"><FiX /></button>
          </header>
          <div className="assistant-messages" ref={messagesRef}>
            {!messages.length && <p className="assistant-welcome">Hello 👋</p>}
            {!messages.length && <div className="assistant-suggestions" aria-label="Câu hỏi gợi ý">{suggestedQuestions.map(question => <button key={question} type="button" disabled={!canChat || isSending} onClick={event => send(event, question)}>{question}</button>)}</div>}
            {availability === "offline" && <p className="assistant-message error" role="status">Trợ lý tạm thời chưa sẵn sàng. Xem <a href="/how-it-works">Hướng dẫn sử dụng</a> và thử lại sau.</p>}
            {messages.map((item, index) => (
              <article className={`assistant-message ${item.role} ${item.isError ? "error" : ""}`} key={`${item.role}-${index}`}>
                <p>{item.text}</p>
              </article>
            ))}
            {isSending && <p className="assistant-typing">Đang trả lời…</p>}
          </div>
          <p className="assistant-quota" role="status">
            {authStatus === "loading" ? "Đang kiểm tra tài khoản…" : !user ? <><a href="/login">Đăng nhập</a> để chat 3 lượt trong 24 giờ.</> : !quota ? "Chưa tải được số lượt. Đang kiểm tra lại…" : quota.remaining > 0 ? `Còn ${quota.remaining}/3 lượt trong 24 giờ.` : `Đã hết 3 lượt. Có lượt tiếp theo lúc ${new Date(quota.resetsAt).toLocaleString("vi-VN")}.`}
          </p>
          <form onSubmit={send} className="assistant-form">
            <input ref={inputRef} value={message} onChange={(event) => setMessage(event.target.value)} maxLength="1200" placeholder={!user ? "Đăng nhập để chat" : quota?.remaining === 0 ? "Đã hết lượt chat" : availability === "ready" ? "Nhập câu hỏi…" : "AI chưa sẵn sàng"} aria-label="Câu hỏi cho trợ lý" disabled={!canChat || isSending} />
            <button type="submit" disabled={!message.trim() || isSending || !canChat} aria-label="Gửi câu hỏi"><FiSend /></button>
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

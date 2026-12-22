"use client";

// AI 纹身生成 参考 Tat Ink: the contact form. The site's own code posts it to the site's own
// Worker, which keeps the message in D1; the status line says whether it was stored.
import { useId, useState, type FormEvent } from "react";
import { PrimaryAction } from "../Layout";

export default function ContactForm() {
  const id = useId();
  const [status, setStatus] = useState("字段都填好后发送，我们回信到你的邮箱。");
  const [sending, setSending] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setSending(true);
    setStatus("正在发送…");
    try {
      const res = await fetch("/api/_site/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...data, path: window.location.pathname }) });
      if (!res.ok) throw new Error(String(res.status));
      setStatus("已收到你的留言，我们会尽快回复到你的邮箱。");
      form.reset();
    } catch {
      setStatus("这次没有发出去。请稍后再试，或直接写信到页面上列出的邮箱。");
    } finally {
      setSending(false);
    }
  }

  return (
    <form data-shipsite-contact onSubmit={submit} className="ss-stack" noValidate={false}>
      <div className="ss-field">
        <label className="ss-field-label" htmlFor={`${id}-name`}>称呼</label>
        <div className="ss-field-control"><input id={`${id}-name`} name="name" autoComplete="name" required maxLength={80} /></div>
      </div>
      <div className="ss-field">
        <label className="ss-field-label" htmlFor={`${id}-email`}>回复到这个邮箱</label>
        <div className="ss-field-control"><input id={`${id}-email`} type="email" name="email" autoComplete="email" required /></div>
      </div>
      <div className="ss-field">
        <label className="ss-field-label" htmlFor={`${id}-message`}>想说的话</label>
        <div className="ss-field-control"><textarea id={`${id}-message`} name="message" rows={6} required maxLength={4000} /></div>
      </div>
      <PrimaryAction type="submit" disabled={sending}>{sending ? "正在发送…" : "发送留言"}</PrimaryAction>
      <p data-shipsite-status role="status" aria-live="polite">{status}</p>
    </form>
  );
}

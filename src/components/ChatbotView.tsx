import { useEffect, useState } from 'react';
import { Bot, Phone, Send, User } from 'lucide-react';
import type { LanguageCode, UserProfile } from '../types/car.ts';
import { apiFetch } from '../lib/firebase.ts';
import { useT } from '../lib/i18n.ts';

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export function ChatbotView({
  lang,
  user,
}: {
  lang: LanguageCode;
  user: UserProfile | null;
}) {
  const t = useT(lang);
  const [messages, setMessages] = useState<ChatTurn[]>([
    { role: 'assistant', content: t.chatbot.greeting },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Keep the welcome greeting synchronized when switching languages before the first user turn
  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === 'assistant'
        ? [{ role: 'assistant', content: t.chatbot.greeting }]
        : prev,
    );
  }, [t.chatbot.greeting]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    const nextHistory: ChatTurn[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          language: lang,
          history: nextHistory.slice(-10),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.common.noData);
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err instanceof Error ? err.message : t.common.noData,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#1D4ED8]">
            {t.chatbot.eyebrow} · {t.chatbot.roleLabel}: {t.roles[user?.role ?? 'guest'] ?? 'Guest'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E] mt-0.5">
            {t.common.assistant}
          </h1>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#DC2626] font-medium">
          <Phone className="w-3.5 h-3.5" />
          {t.chatbot.dial112}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {t.chatbot.starters.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void sendMessage(prompt)}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#1D4ED8] text-slate-700 cursor-pointer"
          >
            {prompt}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col h-[500px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex items-start gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}
            >
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-[#12265E] text-[#FBBF24] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#12265E] text-white'
                    : 'bg-slate-50 border border-slate-200 text-[#12265E]'
                }`}
              >
                {m.content}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-[#1D4ED8]/15 text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
          {loading && <div className="text-xs text-slate-500 pl-11">{t.chatbot.thinking}</div>}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-4 border-t border-slate-200 bg-slate-50 flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.chatbot.placeholder}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {t.chatbot.send}
          </button>
        </form>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Bot, Calendar, Info, Languages, Send, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AssistantLanguage, ExpenseRecord } from '../types';
import { AssistantQueryResult, runGroundedAssistantQuery } from '../utils/aiAssistant';
import { convertFromINR, formatCurrency } from '../utils/currency';
import { StatusBadge } from '../components/StatusBadge';

interface ConversationTurn {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  result?: AssistantQueryResult;
  timestamp: string;
}

const PROMPTS_BY_LANG: Record<AssistantLanguage, string[]> = {
  en: [
    'How much did I spend this month?',
    'What is my Financial Health Score?',
    'Predict next month expenses',
    'Compare my food expenses for the last three months.',
    'Show my top five expense categories.',
    'Are there any duplicate receipts or fraud alerts?',
  ],
  hi: [
    'इस महीने मैंने कितना खर्च किया?',
    'मेरा फाइनेंशियल हेल्थ स्कोर क्या है?',
    'अगले महीने का खर्च अनुमान बताएं',
    'पिछले तीन महीनों के खर्च की तुलना करें',
    'शीर्ष श्रेणियाँ दिखाएं',
    'क्या कोई डुप्लीकेट रसीद या धोखाधड़ी अलर्ट है?',
  ],
  mr: [
    'या महिन्यात मी किती खर्च केला?',
    'माझा फायनान्शियल हेल्थ स्कोर किती आहे?',
    'पुढच्या महिन्याचा खर्च अंदाज सांगा',
    'मागील तीन महिन्यांच्या खर्चाची तुलना करा',
    'टॉप खर्च कॅटेगरी दाखवा',
    'कोणत्याही डुप्लिकेट पावत्या किंवा संशयास्पद व्यवहार आहेत का?',
  ],
};

const LANG_OPTIONS: Array<{ code: AssistantLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'mr', label: 'मराठी (Marathi)' },
];

export const AssistantPage: React.FC = () => {
  const {
    visibleExpenses,
    visibleIncomes,
    visibleGoals,
    visibleSubscriptions,
    monthlyLimitINR,
    assistantLanguage,
    setAssistantLanguage,
    currentUser,
    displayCurrency,
    setSelectedExpenseId,
  } = useApp();

  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const lastPersonaKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const key = `${currentUser.id}-${assistantLanguage}`;
    if (lastPersonaKeyRef.current === key) return;
    lastPersonaKeyRef.current = key;

    const greeting =
      assistantLanguage === 'hi'
        ? `नमस्ते ${currentUser.name}। मैं आपके ${visibleExpenses.length} सत्यापित खर्च रिकॉर्ड, बजट और लक्ष्यों से जुड़ा हूँ। नीचे दिए गए प्रश्न चुनें या हिंदी में पूछें।`
        : assistantLanguage === 'mr'
        ? `नमस्कार ${currentUser.name}. मी तुमच्या ${visibleExpenses.length} खर्चाच्या नोंदी, बजेट आणि बचत उद्दिष्टांशी जोडलेला आहे. खालील प्रश्न निवडा किंवा मराठीत विचारा.`
        : `Hello ${currentUser.name}. I am grounded in ${
            currentUser.role === 'employee' || currentUser.role === 'personal'
              ? `your ${visibleExpenses.length} ledger records`
              : `the ${visibleExpenses.length} organization-wide ledger records`
          }, plus your income, goals, and subscriptions. Ask in English, Hindi, or Marathi.`;

    setTurns([
      {
        id: `init-${key}`,
        sender: 'assistant',
        text: greeting,
        timestamp: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ]);
  }, [currentUser.id, currentUser.name, currentUser.role, visibleExpenses.length, assistantLanguage]);

  const submitQuery = (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    const nowTime = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userTurn: ConversationTurn = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: nowTime,
    };

    const computed = runGroundedAssistantQuery(
      trimmed,
      visibleExpenses,
      currentUser.role,
      displayCurrency,
      assistantLanguage,
      {
        incomes: visibleIncomes,
        goals: visibleGoals,
        subscriptions: visibleSubscriptions,
        monthlyLimitINR,
      }
    );

    const assistantTurn: ConversationTurn = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: computed.answer,
      result: computed,
      timestamp: nowTime,
    };

    setTurns((prev) => [...prev, userTurn, assistantTurn]);
    setInput('');
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuery(input);
  };

  const prompts = PROMPTS_BY_LANG[assistantLanguage] ?? PROMPTS_BY_LANG.en;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Multilingual AI Expense Assistant
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Conversational financial intelligence in English, Hindi, and Marathi with clickable ledger citations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <Languages className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ml-1.5 mr-0.5" />
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setAssistantLanguage(opt.code)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  assistantLanguage === opt.code
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {currentUser.role === 'employee' || currentUser.role === 'personal'
                ? 'Personal Scope'
                : 'Org-Wide Ledger'}{' '}
              ({visibleExpenses.length})
            </span>
          </div>
        </div>
      </div>

      {/* Suggested Prompt Chips */}
      <div className="flex flex-wrap gap-2">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => submitQuery(prompt)}
            className="px-3 py-1.5 text-xs font-medium text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 rounded-lg transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-h-[460px] max-h-[68vh]">
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`flex items-start gap-3 ${
                turn.sender === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {turn.sender === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-xl p-4 text-xs leading-relaxed ${
                  turn.sender === 'user'
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                <p className="text-sm font-medium">{turn.text}</p>

                {turn.result && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                        <Calendar className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        Period: {turn.result.dataPeriod}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Supporting Records:{' '}
                        <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                          {turn.result.supportingExpenses.length}
                        </span>
                      </span>
                    </div>

                    {turn.result.highlights && turn.result.highlights.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {turn.result.highlights.map((h) => (
                          <div
                            key={h.label}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5"
                          >
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {h.label}
                            </p>
                            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                              {h.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {turn.result.supportingExpenses.length > 0 ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                            Citations:
                          </span>
                          {turn.result.supportingExpenses.map((exp: ExpenseRecord) => (
                            <button
                              key={`cite-${exp.id}`}
                              type="button"
                              onClick={() => setSelectedExpenseId(exp.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-md transition-colors"
                            >
                              <span className="font-mono tabular-nums">{exp.id}</span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-800 dark:text-slate-200">
                                {exp.merchant}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                {formatCurrency(
                                  convertFromINR(exp.amountInINR, displayCurrency),
                                  displayCurrency
                                )}
                              </span>
                              <ArrowUpRight className="w-3 h-3 text-indigo-500 shrink-0" />
                            </button>
                          ))}
                        </div>

                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                              <tr>
                                <th className="py-2 px-3">Claim</th>
                                <th className="py-2 px-3">Merchant</th>
                                <th className="py-2 px-3">Date</th>
                                <th className="py-2 px-3">Status</th>
                                <th className="py-2 px-3 text-right">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {turn.result.supportingExpenses.map((exp: ExpenseRecord) => (
                                <tr
                                  key={exp.id}
                                  onClick={() => setSelectedExpenseId(exp.id)}
                                  className="hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 cursor-pointer"
                                >
                                  <td className="py-2 px-3 font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                                    {exp.id}
                                  </td>
                                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                                    {exp.merchant}
                                  </td>
                                  <td className="py-2 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                    {exp.date}
                                  </td>
                                  <td className="py-2 px-3">
                                    <StatusBadge status={exp.status} />
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                                    {formatCurrency(
                                      convertFromINR(exp.amountInINR, displayCurrency),
                                      displayCurrency
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : (
                      <div className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
                        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          0 matching records in your authorized scope — no estimated figures were fabricated.
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[10px] font-mono tabular-nums mt-2 text-slate-400">
                  {turn.timestamp}
                </p>
              </div>

              {turn.sender === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={handleFormSubmit}
          className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-2 rounded-b-xl"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              assistantLanguage === 'hi'
                ? 'खर्च, स्वास्थ्य स्कोर, अगले महीने का अनुमान या डुप्लीकेट के बारे में पूछें...'
                : assistantLanguage === 'mr'
                ? 'खर्च, हेल्थ स्कोर, पुढच्या महिन्याचा अंदाज किंवा डुप्लिकेट पावत्या विचारा...'
                : 'Ask about monthly spend, health score, next month forecast, duplicate receipts...'
            }
            className="flex-1 px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-lg transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
};

import {
  AssistantLanguage,
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  IncomeRecord,
  SavingsGoal,
  SubscriptionItem,
  UserRole,
} from '../types';
import { convertFromINR, formatCurrency } from './currency';
import {
  computeFinancialHealthScore,
  evaluateFraudRisk,
  forecastNextMonthSpend,
} from './intelligenceEngine';

export interface AssistantQueryResult {
  answer: string;
  language: AssistantLanguage;
  dataPeriod: string;
  supportingExpenses: ExpenseRecord[];
  highlights?: Array<{ label: string; value: string }>;
}

export interface AssistantContextExtras {
  incomes?: IncomeRecord[];
  goals?: SavingsGoal[];
  subscriptions?: SubscriptionItem[];
  monthlyLimitINR?: number;
}

const ALL_CATEGORIES: ExpenseCategory[] = [
  'Travel',
  'Food',
  'Accommodation',
  'Utilities',
  'Office Supplies',
  'Subscriptions',
  'Healthcare',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatHumanDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${SHORT_MONTHS[m - 1]} ${d}, ${y}`;
}

function formatMonthTitle(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return `${SHORT_MONTHS[m - 1]} ${y}`;
}

function getPeriodLabel(expenses: ExpenseRecord[]): string {
  if (expenses.length === 0) return 'No records in active scope';
  const sorted = [...expenses].sort((a, b) => a.date.localeCompare(b.date));
  const start = sorted[0].date;
  const end = sorted[sorted.length - 1].date;
  if (start === end) return formatHumanDate(start);
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (sy === ey && sm === em) {
    return `${SHORT_MONTHS[sm - 1]} ${sd}–${ed}, ${sy}`;
  }
  return `${SHORT_MONTHS[sm - 1]} ${sd}, ${sy} – ${SHORT_MONTHS[em - 1]} ${ed}, ${ey}`;
}

function getRecentMonths(referenceDate: Date, count: number): string[] {
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    months.push(
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
    );
  }
  return months;
}

function localizeText(
  lang: AssistantLanguage,
  copy: { en: string; hi: string; mr: string }
): string {
  return copy[lang] ?? copy.en;
}

export function detectQueryLanguage(
  rawQuery: string,
  fallback: AssistantLanguage
): AssistantLanguage {
  const q = rawQuery.toLowerCase();
  if (/[\u0900-\u097F]/.test(rawQuery)) {
    // Distinguish Marathi-specific Devanagari words vs Hindi
    if (
      q.includes('आहे') ||
      q.includes('किती') ||
      q.includes('खर्च झाला') ||
      q.includes('कॅटेगरी') ||
      q.includes('पुढच्या') ||
      q.includes('दाखवा') ||
      q.includes('पावत्या') ||
      q.includes('महिना') ||
      q.includes('महिन्यात')
    ) {
      return 'mr';
    }
    return fallback === 'mr' ? 'mr' : 'hi';
  }
  if (q.includes('kiti') || q.includes('kharch zala') || q.includes('dakhva')) return 'mr';
  if (q.includes('kitna') || q.includes('kharch hua') || q.includes('dikhao')) return 'hi';
  return fallback;
}

export function runGroundedAssistantQuery(
  rawQuery: string,
  authorizedExpenses: ExpenseRecord[],
  userRole: UserRole,
  displayCurrency: CurrencyCode,
  preferredLanguage: AssistantLanguage = 'en',
  extras: AssistantContextExtras = {}
): AssistantQueryResult {
  const lang = detectQueryLanguage(rawQuery, preferredLanguage);
  const query = rawQuery.trim().toLowerCase();
  const fmt = (inrAmount: number) =>
    formatCurrency(convertFromINR(inrAmount, displayCurrency), displayCurrency);

  const scopeWord =
    userRole === 'employee' || userRole === 'personal' ? 'your personal' : 'organization-wide';

  if (authorizedExpenses.length === 0) {
    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Data unavailable: no expense records exist in ${scopeWord} dataset. Submit an expense to analyze spending.`,
        hi: 'डेटा उपलब्ध नहीं है: वर्तमान खाते में कोई खर्च रिकॉर्ड मौजूद नहीं है। विश्लेषण के लिए नया खर्च जोड़ें।',
        mr: 'डेटा उपलब्ध नाही: सध्याच्या खात्यात कोणताही खर्च नोंदवलेला नाही. विश्लेषणासाठी नवीन खर्च जोडा.',
      }),
      dataPeriod: 'No data available',
      supportingExpenses: [],
    };
  }

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentDay = now.getDate();
  const currentMonthRangeLabel = `${SHORT_MONTHS[now.getMonth()]} 1–${currentDay}, ${now.getFullYear()}`;
  const fullPeriod = getPeriodLabel(authorizedExpenses);

  // 0A. Financial Health Score query
  if (
    query.includes('health score') ||
    query.includes('financial health') ||
    query.includes('हेल्थ स्कोर') ||
    query.includes('फाइनेंशियल हेल्थ') ||
    query.includes('फायनान्शियल हेल्थ')
  ) {
    const fhs = computeFinancialHealthScore({
      expenses: authorizedExpenses,
      incomes: extras.incomes ?? [],
      monthlyLimitINR: extras.monthlyLimitINR ?? 35000,
      goals: extras.goals ?? [],
      subscriptions: extras.subscriptions ?? [],
    });
    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Your Financial Health Score is ${fhs.score}/100 (${fhs.grade}). Top action: ${fhs.tips[0]}`,
        hi: `आपका फाइनेंशियल हेल्थ स्कोर ${fhs.score}/100 (${fhs.grade}) है। मुख्य सुझाव: ${fhs.tips[0]}`,
        mr: `तुमचा फायनान्शियल हेल्थ स्कोर ${fhs.score}/100 (${fhs.grade}) आहे. मुख्य सूचना: ${fhs.tips[0]}`,
      }),
      dataPeriod: fullPeriod,
      highlights: fhs.factors.slice(0, 4).map((f) => ({
        label: f.label,
        value: `${f.score}/${f.maxScore}`,
      })),
      supportingExpenses: [...authorizedExpenses].slice(0, 4),
    };
  }

  // 0B. Predictive Forecast query
  if (
    query.includes('forecast') ||
    query.includes('predict') ||
    query.includes('next month') ||
    query.includes('अनुमान') ||
    query.includes('अगले महीने') ||
    query.includes('अंदाज') ||
    query.includes('पुढच्या महिन्या')
  ) {
    const forecast = forecastNextMonthSpend(
      authorizedExpenses,
      extras.subscriptions ?? [],
      extras.incomes ?? []
    );
    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Predicted spend for ${forecast.nextMonthLabel} is ${fmt(forecast.predictedTotalINR)} (range ${fmt(forecast.lowBandINR)} – ${fmt(forecast.highBandINR)}), a ${forecast.deltaPct >= 0 ? '+' : ''}${forecast.deltaPct}% shift from the latest month.`,
        hi: `${forecast.nextMonthLabel} के लिए अनुमानित खर्च ${fmt(forecast.predictedTotalINR)} (${fmt(forecast.lowBandINR)} – ${fmt(forecast.highBandINR)}) है, जो पिछले महीने से ${forecast.deltaPct >= 0 ? '+' : ''}${forecast.deltaPct}% बदलाव दर्शाता है।`,
        mr: `${forecast.nextMonthLabel} साठी अंदाजित खर्च ${fmt(forecast.predictedTotalINR)} (${fmt(forecast.lowBandINR)} – ${fmt(forecast.highBandINR)}) आहे, जो मागील महिन्यापेक्षा ${forecast.deltaPct >= 0 ? '+' : ''}${forecast.deltaPct}% बदल दर्शवतो.`,
      }),
      dataPeriod: `${fullPeriod} → ${forecast.nextMonthLabel}`,
      highlights: [
        { label: forecast.nextMonthLabel, value: fmt(forecast.predictedTotalINR) },
        { label: 'Low Band', value: fmt(forecast.lowBandINR) },
        { label: 'High Band', value: fmt(forecast.highBandINR) },
        { label: 'Projected Change', value: `${forecast.deltaPct >= 0 ? '+' : ''}${forecast.deltaPct}%` },
      ],
      supportingExpenses: [...authorizedExpenses].slice(0, 5),
    };
  }

  // 1. Multi-month comparison
  if (
    query.includes('compare') ||
    query.includes('last three months') ||
    query.includes('last 3 months') ||
    query.includes('past three months') ||
    query.includes('past 3 months') ||
    query.includes('three months') ||
    query.includes('3 months') ||
    query.includes('month over month') ||
    query.includes('तीन महीने') ||
    query.includes('तीन महिन्या')
  ) {
    const targetCategory = ALL_CATEGORIES.find((cat) =>
      query.includes(cat.toLowerCase())
    );
    const months = getRecentMonths(now, 3);
    const startMonth = months[0];
    const [sy, sm] = startMonth.split('-').map(Number);
    const periodSpanLabel = `${SHORT_MONTHS[sm - 1]} 1 – ${SHORT_MONTHS[now.getMonth()]} ${currentDay}, ${now.getFullYear()}`;

    const scopedByCategory = targetCategory
      ? authorizedExpenses.filter((e) => e.category === targetCategory)
      : authorizedExpenses;

    const monthlyStats = months.map((ym) => {
      const items = scopedByCategory.filter((e) => e.date.startsWith(ym));
      const totalINR = items.reduce((sum, e) => sum + e.amountInINR, 0);
      return {
        ym,
        label: formatMonthTitle(ym),
        items,
        count: items.length,
        totalINR,
      };
    });

    const supporting = monthlyStats
      .flatMap((m) => m.items)
      .sort((a, b) => b.date.localeCompare(a.date));

    const catLabel = targetCategory ? `${targetCategory} ` : '';

    if (supporting.length === 0) {
      return {
        language: lang,
        answer: localizeText(lang, {
          en: `Data unavailable: 0 ${catLabel}expense records were found in ${scopeWord} ledger across ${periodSpanLabel}.`,
          hi: `डेटा उपलब्ध नहीं है: ${periodSpanLabel} में कोई ${catLabel}खर्च रिकॉर्ड नहीं मिला।`,
          mr: `डेटा उपलब्ध नाही: ${periodSpanLabel} मध्ये कोणतीही ${catLabel}खर्च नोंद आढळली नाही.`,
        }),
        dataPeriod: periodSpanLabel,
        highlights: monthlyStats.map((m) => ({
          label: m.label,
          value: 'Data unavailable (0)',
        })),
        supportingExpenses: [],
      };
    }

    const breakdownText = monthlyStats
      .map((m) =>
        m.count === 0
          ? `${m.label}: Data unavailable (0)`
          : `${m.label}: ${fmt(m.totalINR)} (${m.count})`
      )
      .join(' · ');

    const prevMonth = monthlyStats[1];
    const currMonth = monthlyStats[2];
    let deltaHighlight = 'N/A';

    if (prevMonth.count > 0 && currMonth.count > 0) {
      const diffINR = currMonth.totalINR - prevMonth.totalINR;
      const pct = Math.round((diffINR / prevMonth.totalINR) * 1000) / 10;
      const sign = diffINR >= 0 ? '+' : '';
      deltaHighlight = `${sign}${pct}% (${prevMonth.label} → ${currMonth.label})`;
    }

    return {
      language: lang,
      answer: localizeText(lang, {
        en: `${targetCategory ?? 'Total'} spend comparison across the last 3 months (${periodSpanLabel}): ${breakdownText}.`,
        hi: `पिछले 3 महीनों (${periodSpanLabel}) में ${targetCategory ?? 'कुल'} खर्च की तुलना: ${breakdownText}।`,
        mr: `मागील ३ महिन्यांतील (${periodSpanLabel}) ${targetCategory ?? 'एकूण'} खर्चाची तुलना: ${breakdownText}.`,
      }),
      dataPeriod: periodSpanLabel,
      highlights: [
        ...monthlyStats.map((m) => ({
          label: m.label,
          value: m.count === 0 ? 'Data unavailable' : `${fmt(m.totalINR)} (${m.count})`,
        })),
        { label: 'MoM Delta', value: deltaHighlight },
      ],
      supportingExpenses: supporting,
    };
  }

  // 2. "How much did I spend this month?" (EN / HI / MR)
  if (
    query.includes('this month') ||
    query.includes('current month') ||
    (query.includes('how much') && query.includes('spend')) ||
    query.includes('इस महीने') ||
    query.includes('कितना खर्च') ||
    query.includes('या महिन्यात') ||
    query.includes('किती खर्च') ||
    query.includes('kharch zala') ||
    query.includes('kharch hua')
  ) {
    const monthly = authorizedExpenses.filter((e) =>
      e.date.startsWith(currentMonthPrefix)
    );
    if (monthly.length === 0) {
      return {
        language: lang,
        answer: localizeText(lang, {
          en: `Data unavailable: no recorded expenses were found for ${currentMonthRangeLabel} in ${scopeWord} ledger. Available records span ${fullPeriod}.`,
          hi: `${currentMonthRangeLabel} के लिए कोई खर्च दर्ज नहीं है। उपलब्ध रिकॉर्ड ${fullPeriod} तक के हैं।`,
          mr: `${currentMonthRangeLabel} साठी कोणताही खर्च नोंदवलेला नाही. उपलब्ध नोंदी ${fullPeriod} दरम्यानच्या आहेत.`,
        }),
        dataPeriod: `${currentMonthRangeLabel} (0 claims)`,
        supportingExpenses: [],
      };
    }
    const totalINR = monthly.reduce((sum, e) => sum + e.amountInINR, 0);
    const approvedINR = monthly
      .filter((e) => e.status === 'Approved' || e.status === 'Paid')
      .reduce((sum, e) => sum + e.amountInINR, 0);
    const pendingINR = monthly
      .filter((e) => e.status === 'Pending Approval' || e.status === 'Submitted')
      .reduce((sum, e) => sum + e.amountInINR, 0);

    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Across ${monthly.length} expense claim${monthly.length === 1 ? '' : 's'} in ${formatMonthTitle(currentMonthPrefix)}, ${userRole === 'employee' || userRole === 'personal' ? 'your total spend is' : 'total tracked spend is'} ${fmt(totalINR)}.`,
        hi: `${formatMonthTitle(currentMonthPrefix)} में कुल ${monthly.length} खर्च दावों का योग ${fmt(totalINR)} है (स्वीकृत/भुगतान: ${fmt(approvedINR)}, लंबित: ${fmt(pendingINR)})।`,
        mr: `${formatMonthTitle(currentMonthPrefix)} मध्ये एकूण ${monthly.length} खर्चांची रक्कम ${fmt(totalINR)} आहे (मंजूर/भरलेले: ${fmt(approvedINR)}, प्रलंबित: ${fmt(pendingINR)}).`,
      }),
      dataPeriod: currentMonthRangeLabel,
      highlights: [
        { label: 'Total Spend', value: fmt(totalINR) },
        { label: 'Approved / Paid', value: fmt(approvedINR) },
        { label: 'Pending Review', value: fmt(pendingINR) },
        { label: 'Claim Count', value: `${monthly.length}` },
      ],
      supportingExpenses: monthly.sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  // 3. Top categories (EN / HI / MR)
  if (
    (query.includes('top') && query.includes('categor')) ||
    query.includes('शीर्ष') ||
    query.includes('श्रेण') ||
    query.includes('टॉप') ||
    query.includes('कॅटेगरी')
  ) {
    const totals = new Map<ExpenseCategory, { total: number; count: number }>();
    for (const exp of authorizedExpenses) {
      const prev = totals.get(exp.category) ?? { total: 0, count: 0 };
      totals.set(exp.category, {
        total: prev.total + exp.amountInINR,
        count: prev.count + 1,
      });
    }
    const ranked = Array.from(totals.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 5);

    const summaryLines = ranked
      .map(([cat, stats], idx) => `${idx + 1}. ${cat}: ${fmt(stats.total)} (${stats.count})`)
      .join(' · ');

    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Top ${ranked.length} expense categories ranked by total INR value: ${summaryLines}.`,
        hi: `कुल मूल्य के आधार पर शीर्ष ${ranked.length} खर्च श्रेणियाँ: ${summaryLines}।`,
        mr: `एकूण रकमेनुसार टॉप ${ranked.length} खर्च कॅटेगरी: ${summaryLines}.`,
      }),
      dataPeriod: fullPeriod,
      highlights: ranked.map(([cat, stats]) => ({
        label: cat,
        value: `${fmt(stats.total)} (${stats.count})`,
      })),
      supportingExpenses: [...authorizedExpenses]
        .sort((a, b) => b.amountInINR - a.amountInINR)
        .slice(0, 8),
    };
  }

  // 4. Pending approvals (EN / HI / MR)
  if (
    query.includes('pending') ||
    query.includes('लंबित') ||
    query.includes('प्रलंबित') ||
    query.includes('मंजूरी')
  ) {
    const pending = authorizedExpenses.filter(
      (e) => e.status === 'Pending Approval' || e.status === 'Submitted'
    );
    if (pending.length === 0) {
      return {
        language: lang,
        answer: localizeText(lang, {
          en: `There are currently 0 expenses pending approval in ${scopeWord} records (${fullPeriod}).`,
          hi: `वर्तमान में कोई खर्च मंजूरी के लिए लंबित नहीं है (${fullPeriod})।`,
          mr: `सध्या मंजुरीसाठी कोणताही खर्च प्रलंबित नाही (${fullPeriod}).`,
        }),
        dataPeriod: fullPeriod,
        supportingExpenses: [],
      };
    }
    const totalPending = pending.reduce((sum, e) => sum + e.amountInINR, 0);
    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Found ${pending.length} claim${pending.length === 1 ? '' : 's'} awaiting approval totaling ${fmt(totalPending)}.`,
        hi: `मंजूरी के लिए ${pending.length} लंबित दावे मिले हैं, जिनका कुल मूल्य ${fmt(totalPending)} है।`,
        mr: `मंजुरीसाठी ${pending.length} प्रलंबित दावे आढळले आहेत, ज्यांची एकूण रक्कम ${fmt(totalPending)} आहे.`,
      }),
      dataPeriod: fullPeriod,
      highlights: [
        { label: 'Pending Claims', value: `${pending.length}` },
        { label: 'Total Pending Value', value: fmt(totalPending) },
      ],
      supportingExpenses: pending.sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  // 5. Fraud, Duplicates & Anomalies (EN / HI / MR)
  if (
    query.includes('duplicate') ||
    query.includes('fraud') ||
    query.includes('suspicious') ||
    query.includes('flag') ||
    query.includes('anomal') ||
    query.includes('डुप्लीकेट') ||
    query.includes('धोखाधड़ी') ||
    query.includes('डुप्लिकेट') ||
    query.includes('संशयास्पद')
  ) {
    const suspicious = authorizedExpenses.filter((e) => {
      const risk = evaluateFraudRisk(e, authorizedExpenses);
      return e.flags.length > 0 || risk.level !== 'Low';
    });

    if (suspicious.length === 0) {
      return {
        language: lang,
        answer: localizeText(lang, {
          en: `No duplicate receipts, fraud alerts, or anomalies were detected across ${scopeWord} records (${fullPeriod}).`,
          hi: `किसी भी रिकॉर्ड में डुप्लीकेट रसीद या धोखाधड़ी का संकेत नहीं मिला (${fullPeriod})।`,
          mr: `कोणत्याही नोंदीमध्ये डुप्लिकेट पावती किंवा संशयास्पद व्यवहार आढळला नाही (${fullPeriod}).`,
        }),
        dataPeriod: fullPeriod,
        supportingExpenses: [],
      };
    }

    const dupCount = suspicious.filter((e) => e.flags.some((f) => f.type === 'duplicate')).length;
    const highRiskCount = suspicious.filter(
      (e) => evaluateFraudRisk(e, authorizedExpenses).level === 'High'
    ).length;

    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Detected ${suspicious.length} flagged or elevated-risk transaction(s) (${dupCount} duplicate alert(s), ${highRiskCount} high fraud-score claim(s)). Inspect any citation below for full AI reasoning.`,
        hi: `कुल ${suspicious.length} संदिग्ध या फ्लैग किए गए खर्च मिले (${dupCount} डुप्लीकेट, ${highRiskCount} उच्च जोखिम)। विवरण देखने के लिए नीचे दिए गए दावे पर क्लिक करें।`,
        mr: `एकूण ${suspicious.length} संशयास्पद किंवा फ्लॅग केलेले व्यवहार आढळले (${dupCount} डुप्लिकेट, ${highRiskCount} उच्च धोका). तपशीलासाठी खालील नोंदीवर क्लिक करा.`,
      }),
      dataPeriod: fullPeriod,
      highlights: [
        { label: 'Flagged Claims', value: `${suspicious.length}` },
        { label: 'Duplicate Alerts', value: `${dupCount}` },
        { label: 'High Fraud Risk', value: `${highRiskCount}` },
      ],
      supportingExpenses: suspicious,
    };
  }

  // 6. Threshold search (above ₹5,000)
  if (
    query.includes('above') ||
    query.includes('over') ||
    query.includes('greater than') ||
    query.includes('more than') ||
    query.includes('>') ||
    query.includes('अधिक') ||
    query.includes('पेक्षा जास्त')
  ) {
    const numMatch = query.replace(/,/g, '').match(/(\d+(\.\d+)?)/);
    const thresholdINR = numMatch ? Number(numMatch[1]) : 5000;
    const matched = authorizedExpenses.filter((e) => e.amountInINR > thresholdINR);
    if (matched.length === 0) {
      return {
        language: lang,
        answer: localizeText(lang, {
          en: `Data unavailable: no expenses above ${formatCurrency(thresholdINR, 'INR')} were found in ${scopeWord} records (${fullPeriod}).`,
          hi: `${formatCurrency(thresholdINR, 'INR')} से अधिक का कोई खर्च रिकॉर्ड नहीं मिला (${fullPeriod})।`,
          mr: `${formatCurrency(thresholdINR, 'INR')} पेक्षा जास्त रकमेचा कोणताही खर्च आढळला नाही (${fullPeriod}).`,
        }),
        dataPeriod: fullPeriod,
        supportingExpenses: [],
      };
    }
    const total = matched.reduce((s, e) => s + e.amountInINR, 0);
    return {
      language: lang,
      answer: localizeText(lang, {
        en: `Found ${matched.length} expense(s) above ${formatCurrency(thresholdINR, 'INR')}, totaling ${fmt(total)}.`,
        hi: `${formatCurrency(thresholdINR, 'INR')} से अधिक के ${matched.length} खर्च मिले, जिनका योग ${fmt(total)} है।`,
        mr: `${formatCurrency(thresholdINR, 'INR')} पेक्षा जास्त रकमेचे ${matched.length} खर्च आढळले, एकूण ${fmt(total)}.`,
      }),
      dataPeriod: fullPeriod,
      highlights: [
        { label: 'Matching Claims', value: `${matched.length}` },
        { label: 'Combined Total', value: fmt(total) },
      ],
      supportingExpenses: matched.sort((a, b) => b.amountInINR - a.amountInINR),
    };
  }

  // 7. Category-specific query
  const matchedCat = ALL_CATEGORIES.find((cat) =>
    query.includes(cat.toLowerCase())
  );
  if (matchedCat) {
    const catExpenses = authorizedExpenses.filter(
      (e) => e.category === matchedCat
    );
    if (catExpenses.length === 0) {
      return {
        language: lang,
        answer: localizeText(lang, {
          en: `Data unavailable: no ${matchedCat} expenses were found (${fullPeriod}).`,
          hi: `${matchedCat} श्रेणी में कोई खर्च रिकॉर्ड नहीं मिला (${fullPeriod})।`,
          mr: `${matchedCat} कॅटेगरीमध्ये कोणताही खर्च आढळला नाही (${fullPeriod}).`,
        }),
        dataPeriod: fullPeriod,
        supportingExpenses: [],
      };
    }
    const total = catExpenses.reduce((s, e) => s + e.amountInINR, 0);
    return {
      language: lang,
      answer: localizeText(lang, {
        en: `${matchedCat} accounts for ${catExpenses.length} claim(s) totaling ${fmt(total)}.`,
        hi: `${matchedCat} में कुल ${catExpenses.length} खर्च हैं जिनकी राशि ${fmt(total)} है।`,
        mr: `${matchedCat} मध्ये एकूण ${catExpenses.length} नोंदी असून त्यांची रक्कम ${fmt(total)} आहे.`,
      }),
      dataPeriod: fullPeriod,
      highlights: [
        { label: `${matchedCat} Total`, value: fmt(total) },
        { label: 'Claims', value: `${catExpenses.length}` },
      ],
      supportingExpenses: catExpenses.sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  // 8. Keyword fallback
  const tokens = query
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        ![
          'find',
          'show',
          'what',
          'which',
          'expenses',
          'expense',
          'did',
          'the',
          'for',
          'with',
          'from',
          'all',
        ].includes(t)
    );

  if (tokens.length > 0) {
    const keywordMatches = authorizedExpenses.filter((e) =>
      tokens.some(
        (tok) =>
          e.merchant.toLowerCase().includes(tok) ||
          e.description.toLowerCase().includes(tok) ||
          e.employeeName.toLowerCase().includes(tok) ||
          e.id.toLowerCase().includes(tok)
      )
    );
    if (keywordMatches.length > 0) {
      const total = keywordMatches.reduce((s, e) => s + e.amountInINR, 0);
      return {
        language: lang,
        answer: localizeText(lang, {
          en: `Found ${keywordMatches.length} matching expense record(s) totaling ${fmt(total)}.`,
          hi: `मेल खाने वाले ${keywordMatches.length} खर्च रिकॉर्ड मिले, कुल राशि ${fmt(total)}।`,
          mr: `जुळणारे ${keywordMatches.length} खर्च आढळले, एकूण रक्कम ${fmt(total)}.`,
        }),
        dataPeriod: fullPeriod,
        supportingExpenses: keywordMatches,
      };
    }
  }

  return {
    language: lang,
    answer: localizeText(lang, {
      en: `Data unavailable: no matching metrics found (${authorizedExpenses.length} records spanning ${fullPeriod}). Try asking about monthly spend, next month forecast, financial health score, top categories, pending approvals, or duplicate/fraud alerts.`,
      hi: `इस प्रश्न के लिए डेटा नहीं मिला (${authorizedExpenses.length} रिकॉर्ड, ${fullPeriod})। आप इस महीने का खर्च, अगले महीने का अनुमान, फाइनेंशियल हेल्थ स्कोर, शीर्ष श्रेणियाँ या डुप्लीकेट रसीद पूछ सकते हैं।`,
      mr: `या प्रश्नासाठी जुळणारी माहिती आढळली नाही (${authorizedExpenses.length} नोंदी, ${fullPeriod}). तुम्ही या महिन्याचा खर्च, पुढच्या महिन्याचा अंदाज, फायनान्शियल हेल्थ स्कोर किंवा डुप्लिकेट पावत्यांबद्दल विचारू शकता.`,
    }),
    dataPeriod: fullPeriod,
    supportingExpenses: [],
  };
}

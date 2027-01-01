// Triage engine: built-in explainable rule engine + optional Gemini API integration
// Always falls back gracefully so GitHub Pages demos never break.

window.CAMPUS_TRIAGE = (() => {
  const SPAM_PATTERNS = [
    /\bcrypto\b/i,
    /\bairdrop\b/i,
    /\bfree\s+iphone\b/i,
    /\bgift\s*card\b/i,
    /\blottery\b/i,
    /\bcasino\b/i,
    /\bwin\s+\$?\d+/i,
    /\bclaim\s+your\s+(free|exclusive|prize)/i,
    /\bearn\s+\$?\d+/i,
    /\bclick\s+(this\s+link|here\s+immediately)/i,
    /\bdouble\s+your\s+cash\b/i,
    /\bbuy\s+now\b/i,
    /\blimited\s+time\s+offer\b/i
  ];

  const CATEGORY_KEYWORDS = {
    mess: {
      strong: ["insect", "cockroach", "worm", "hair in food", "spoiled", "poison", "rotten", "sour milk", "curdled", "stale", "mess", "sambar", "canteen", "dining", "hygiene", "food safety", "unhygienic", "vomit", "nauseous", "stomach", "dirty plate", "drinking water"],
      weak: ["lunch", "dinner", "breakfast", "food", "rice", "meal", "milk", "kitchen", "taste"]
    },
    exam: {
      strong: ["hall ticket", "admit card", "exam", "examination", "subject code", "controller of exam", "provisional ticket", "roll list", "seat number", "exam hall", "re-exam"],
      weak: ["portal error", "download pdf", "midterm", "semester exam", "tomorrow"]
    },
    lostfound: {
      strong: ["lost", "found", "misplaced", "missing wallet", "stolen", "left my", "id card", "lost id", "lab coat", "keys", "phone", "laptop", "airpods", "earbuds", "umbrella", "backpack", "bag", "spectacles", "glasses", "watch", "water bottle"],
      weak: ["library", "cctv", "security desk", "dropped", "forgot my", "reading room"]
    },
    fees: {
      strong: ["fee receipt", "receipt", "tuition", "deducted", "transaction id", "utr", "payment", "refund", "scholarship", "reconciliation", "net banking", "upi", "challan", "semester fee", "hostel fee", "paid twice"],
      weak: ["bank", "finance", "accounts", "rs.", "rupees", "invoice", "duplicate copy", "education loan"]
    },
    wifi: {
      strong: ["wi-fi", "wifi", "internet", "network", "router", "access point", "captive portal", "campus-hostel", "disconnect", "no internet", "slow internet", "lan port", "bandwidth"],
      weak: ["block", "floor", "room", "password", "connect", "outage", "lms", "online quiz", "roommates"]
    }
  };

  const CRITICAL_SIGNALS = [
    { re: /\b(insect|cockroach|worm|poison|rotten|vomit|nauseous|blood|glass in|fungus|mold|dead\s+\w+)\b/i, reason: "Immediate health/food safety hazard detected" },
    { re: /\b(spoiled|curdled|sour milk|food poisoning|stomach ache|hospital|sick)\b/i, reason: "Potential contamination affecting student health" },
    { re: /\b(exam.{0,24}(tomorrow|today|tonight|morning|hours|24h))\b/i, reason: "Exam deadline is within 24 hours" },
    { re: /\b((tomorrow|today|tonight).{0,24}(exam|hall ticket|admit card))\b/i, reason: "Student risks missing an imminent exam" },
    { re: /\b(won'?t be allowed|cannot enter|error 500|not generated)\b/i, reason: "Hard blocker preventing exam hall entry" },
    { re: /\b(stolen|emergency|threat|unsafe|bleeding|fire)\b/i, reason: "Urgent safety/security incident" },
    { re: /\b(deducted twice|deadline.{0,18}(today|tomorrow|closes))\b/i, reason: "Time-critical payment deadline or double charge" }
  ];

  const HIGH_SIGNALS = [
    { re: /\b(lost|stolen|missing|misplaced).{0,30}(phone|laptop|wallet|id card|passport|keys)\b/i, reason: "High-value or identity item needs quick recovery" },
    { re: /\b(found).{0,20}(id card|wallet|phone|laptop)\b/i, reason: "Found identity/valuable item awaiting owner match" },
    { re: /\b(entire|whole|all rooms|everyone|corridor|completely down|outage|dead since|no internet)\b/i, reason: "Multi-student outage or service disruption" },
    { re: /\b(deducted|not generated|still shows unpaid|pending verification|2 days ago|yesterday)\b/i, reason: "Payment mismatch requiring manual accounts check" },
    { re: /\b(urgent|asap|immediately|wrong subject|mismatch|tonight)\b/i, reason: "Time-sensitive request needing staff attention" },
    { re: /\b(exam|hall ticket|admit card)\b/i, reason: "Exam-related issue requiring staff verification" }
  ];

  const NORMAL_SIGNALS = [
    /\bhow (to|do i|can i)\b/i,
    /\bwhere (is|can i)\b/i,
    /\bwhat are the\b/i,
    /\bduplicate copy\b/i,
    /\breset.{0,20}password\b/i,
    /\btimings?\b/i,
    /\bsteps to\b/i,
    /\bcould you (please )?share\b/i,
    /\brequest copy\b/i
  ];

  function extractEntities(text, providedRollNo) {
    const rollMatch = (providedRollNo || "").trim() || (text.match(/\b\d{2}[A-Z]{2,3}\d{3,4}\b/i)?.[0]?.toUpperCase() || "");
    const blockMatch = text.match(/\b(block\s*[a-z0-9]|north\s*mess|south\s*mess|mess\s*[a-z0-9]|hostel\s*[a-z0-9]|lab\s*\d+|central library|main gate)\b/i)?.[0] || "";
    const roomMatch = text.match(/\b(room\s*\d{2,4}|\d(?:st|nd|rd|th)\s*floor)\b/i)?.[0] || "";
    const txnMatch = text.match(/\b((?:TXN|UTR|REF)[\s:-]*[A-Z0-9]{6,16})\b/i)?.[1] || "";
    const amountMatch = text.match(/\b(Rs\.?\s*[\d,]+|₹\s*[\d,]+)\b/i)?.[0] || "";
    const timeMatch = text.match(/\b(\d{1,2}:\d{2}\s*(?:AM|PM)|tomorrow|today|tonight|yesterday)\b/i)?.[0] || "";

    return {
      rollNo: rollMatch,
      location: [blockMatch, roomMatch].filter(Boolean).join(", "),
      transactionId: txnMatch,
      amount: amountMatch,
      timeRef: timeMatch
    };
  }

  function detectMissingInfo(categoryId, entities, text, hasAttachment) {
    const missing = [];
    if (!entities.rollNo) missing.push("Roll Number");

    if (categoryId === "mess") {
      if (!entities.location) missing.push("Mess Hall / Block");
      if (!hasAttachment && /insect|spoiled|dirty|hair|worm|sour|curdled/i.test(text)) {
        missing.push("Photo Evidence");
      }
    } else if (categoryId === "exam") {
      if (!/\b[A-Z]{2,3}\s?\d{3}\b/i.test(text) && !/\bsubject\b/i.test(text)) {
        missing.push("Subject Code");
      }
    } else if (categoryId === "lostfound") {
      if (!entities.location) missing.push("Last Seen Location");
    } else if (categoryId === "fees") {
      if (/deducted|unpaid|twice|mismatch/i.test(text) && !entities.transactionId) {
        missing.push("Transaction / UTR ID");
      }
    } else if (categoryId === "wifi") {
      if (!entities.location) missing.push("Hostel Block / Room");
    }
    return missing;
  }

  function renderTemplate(template, vars) {
    return (template || "").replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? "");
  }

  function buildReplyDraft({ category, urgency, ticketId, senderName, entities, collegeName, hasPhoto }) {
    const owner = urgency === "critical" ? category.criticalOwner : category.staffOwner;
    const isNormal = urgency === "normal";
    const template = isNormal ? category.autoReplyTemplate : category.staffDraftTemplate;
    return renderTemplate(template, {
      name: senderName || "Student",
      ticketId,
      collegeName: collegeName || "CampusDesk",
      owner,
      rollNo: entities.rollNo || "(please share)",
      location: entities.location || "your hostel block",
      photoNote: hasPhoto ? " along with the attached photo evidence" : ""
    });
  }

  function detectClusterKey(categoryId, text, entities) {
    const lower = text.toLowerCase();
    if (categoryId === "wifi") {
      const block = lower.match(/\bblock\s*([a-z0-9])\b/i)?.[1]?.toUpperCase();
      if (block) return `wifi-block-${block}`;
      if (/outage|all rooms|entire floor|down/i.test(lower)) return "wifi-campus-outage";
    }
    if (categoryId === "mess") {
      const mess = lower.match(/\b(north mess|south mess|mess\s*[a-z0-9])\b/i)?.[1]?.toLowerCase().replace(/\s+/g, "-");
      if (mess && /insect|spoiled|curdled|sour|worm|sick|poison/i.test(lower)) {
        return `mess-incident-${mess}`;
      }
    }
    if (categoryId === "exam" && /error 500|portal|not generated|unavailable/i.test(lower)) {
      return "exam-portal-blocker";
    }
    return null;
  }

  // Deterministic, explainable rule-based classifier
  function classifyHeuristic(input, categories, settings, ticketId) {
    const combined = `${input.subject || ""} ${input.body || ""}`.trim();
    const hasPhoto = (input.attachments || []).length > 0;
    const entities = extractEntities(combined, input.rollNo);

    // 1. Spam check
    if (settings.spamFilterEnabled) {
      const spamHits = SPAM_PATTERNS.filter((re) => re.test(combined));
      const senderLooksSpam = /(free-bonus|win-prize|easy-crypto|promo@|lottery|xyz|biz$)/i.test(input.senderEmail || "");
      if (spamHits.length >= 2 || (spamHits.length >= 1 && senderLooksSpam)) {
        return {
          isSpam: true,
          categoryId: "spam",
          urgency: "normal",
          confidence: Math.min(99, 86 + spamHits.length * 4),
          categoryReason: "Promotional / phishing keywords detected",
          urgencyReason: "Automatically filtered so staff stay focused",
          matchedKeywords: ["spam/promo signal"],
          entities,
          missingInfo: [],
          route: "spam",
          assignedOwner: "Spam Filter (Auto-Closed)",
          status: "spam",
          suggestedReply: "",
          clusterKey: null,
          engineUsed: "Rule Engine"
        };
      }
    }

    // 2. Category classification
    let bestCatId = categories[categories.length - 1]?.id || "wifi";
    let bestScore = -1;
    let bestKeywords = [];

    for (const cat of categories) {
      const kw = CATEGORY_KEYWORDS[cat.id];
      if (!kw) continue;
      let score = 0;
      const hits = [];
      const lower = combined.toLowerCase();
      for (const word of kw.strong) {
        if (lower.includes(word)) {
          score += 3;
          hits.push(word);
        }
      }
      for (const word of kw.weak) {
        if (lower.includes(word)) {
          score += 1;
          hits.push(word);
        }
      }
      // Subtle photo bonus for Mess Hygiene if food words appear
      if (cat.id === "mess" && hasPhoto && /food|plate|bowl|meal|mess|lunch|dinner|breakfast/i.test(lower)) {
        score += 2;
      }
      if (score > bestScore) {
        bestScore = score;
        bestCatId = cat.id;
        bestKeywords = hits.slice(0, 5);
      }
    }

    const category = categories.find((c) => c.id === bestCatId) || categories[0];

    // 3. Urgency scoring (inside the message/email)
    let urgency = "normal";
    let urgencyReason = "Routine request matching standard self-service FAQ";

    const critHit = CRITICAL_SIGNALS.find((s) => s.re.test(combined));
    const highHit = HIGH_SIGNALS.find((s) => s.re.test(combined));
    const normalHit = NORMAL_SIGNALS.some((re) => re.test(combined));

    if (critHit) {
      urgency = "critical";
      urgencyReason = critHit.reason;
    } else if (category.id === "mess" && hasPhoto && !normalHit) {
      urgency = "critical";
      urgencyReason = "Food hygiene report includes attached photo evidence";
    } else if (highHit && !(normalHit && !/urgent|outage|deducted|lost|found|error|tomorrow/i.test(combined))) {
      urgency = "high";
      urgencyReason = highHit.reason;
    } else if (category.id === "mess" && /dirty|bad|complaint|hair|cold|stale/i.test(combined) && !normalHit) {
      urgency = "high";
      urgencyReason = "Quality/hygiene complaint in dining hall requires staff review";
    } else if (category.id === "lostfound" && /\b(lost|found|misplaced)\b/i.test(combined) && !/timings?|where is/i.test(combined)) {
      urgency = "high";
      urgencyReason = "Active lost/found item report routed to helpdesk";
    }

    const confidence = bestScore >= 6 ? 96 : bestScore >= 3 ? 89 : bestScore >= 1 ? 78 : 65;
    const missingInfo = detectMissingInfo(category.id, entities, combined, hasPhoto);
    const route = urgency === "normal" ? (settings.autoReplyNormal ? "auto_reply" : "staff") : "staff";
    const status = route === "auto_reply" ? "auto_replied" : "open";
    const assignedOwner = route === "auto_reply" ? "CampusDesk Auto-Reply Bot" : (urgency === "critical" ? category.criticalOwner : category.staffOwner);
    const suggestedReply = buildReplyDraft({
      category,
      urgency,
      ticketId,
      senderName: input.senderName,
      entities,
      collegeName: settings.collegeName,
      hasPhoto
    });

    const clusterKey = detectClusterKey(category.id, combined, entities);

    return {
      isSpam: false,
      categoryId: category.id,
      urgency,
      confidence,
      categoryReason: bestKeywords.length
        ? `Matched "${bestKeywords.slice(0, 3).join('", "')}"`
        : `Best match for ${category.shortName}`,
      urgencyReason,
      matchedKeywords: bestKeywords,
      entities,
      missingInfo,
      route,
      assignedOwner,
      status,
      suggestedReply,
      clusterKey,
      engineUsed: "Rule Engine"
    };
  }

  // Optional live Gemini API classification (only used if user pastes their own key in Settings)
  async function classifyWithGemini(input, categories, settings, ticketId) {
    const key = (settings.geminiApiKey || "").trim();
    if (!key) return null;

    const categoryList = categories.map((c) => `${c.id}: ${c.name} (${c.description})`).join("\n");
    const prompt = `You are a college support triage classifier.
Classify this incoming support message into JSON only.

Categories:
${categoryList}
spam: Obvious promotional spam, phishing, crypto/lottery scams.

Urgency rules:
- critical: Immediate health/food safety hazard, exam within 24 hours/hard blocker, severe safety issue, or urgent double-charge on deadline.
- high: Time-sensitive issue, multi-student outage, lost/found item, deducted payment without receipt, needs human staff review.
- normal: Routine question/FAQ, how-to steps, duplicate receipt copy, password reset instructions.

Message:
Subject: ${input.subject}
From: ${input.senderName} <${input.senderEmail}>
Roll No field: ${input.rollNo || "not provided"}
Attachments: ${(input.attachments || []).length}
Body: ${input.body}

Return JSON with exact keys:
{
  "isSpam": boolean,
  "categoryId": "mess" | "exam" | "lostfound" | "fees" | "wifi" | "spam",
  "urgency": "critical" | "high" | "normal",
  "confidence": number (50-99),
  "categoryReason": "short 1-line reason",
  "urgencyReason": "short 1-line reason",
  "missingInfo": string[],
  "suggestedReply": "concise polite reply for the student"
}`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.geminiModel || "gemini-2.5-flash")}:generateContent?key=${encodeURIComponent(key)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
      })
    });
    if (!res.ok) throw new Error(`Gemini API ${res.status}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty Gemini response");
    const parsed = JSON.parse(text);

    const combined = `${input.subject || ""} ${input.body || ""}`.trim();
    const entities = extractEntities(combined, input.rollNo);

    if (parsed.isSpam || parsed.categoryId === "spam") {
      return {
        isSpam: true,
        categoryId: "spam",
        urgency: "normal",
        confidence: parsed.confidence || 95,
        categoryReason: parsed.categoryReason || "AI flagged promotional spam",
        urgencyReason: parsed.urgencyReason || "Filtered automatically",
        matchedKeywords: ["AI classified"],
        entities,
        missingInfo: [],
        route: "spam",
        assignedOwner: "Spam Filter (Auto-Closed)",
        status: "spam",
        suggestedReply: "",
        clusterKey: null,
        engineUsed: "Gemini AI"
      };
    }

    const cat = categories.find((c) => c.id === parsed.categoryId) || categories[0];
    const urgency = ["critical", "high", "normal"].includes(parsed.urgency) ? parsed.urgency : "high";
    const route = urgency === "normal" ? (settings.autoReplyNormal ? "auto_reply" : "staff") : "staff";
    const status = route === "auto_reply" ? "auto_replied" : "open";
    return {
      isSpam: false,
      categoryId: cat.id,
      urgency,
      confidence: Math.min(99, Math.max(50, Number(parsed.confidence) || 92)),
      categoryReason: parsed.categoryReason || `AI matched ${cat.shortName}`,
      urgencyReason: parsed.urgencyReason || `AI scored urgency as ${urgency}`,
      matchedKeywords: ["AI classified"],
      entities,
      missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo : [],
      route,
      assignedOwner: route === "auto_reply" ? "CampusDesk Auto-Reply Bot" : (urgency === "critical" ? cat.criticalOwner : cat.staffOwner),
      status,
      suggestedReply: parsed.suggestedReply || buildReplyDraft({
        category: cat,
        urgency,
        ticketId,
        senderName: input.senderName,
        entities,
        collegeName: settings.collegeName,
        hasPhoto: (input.attachments || []).length > 0
      }),
      clusterKey: detectClusterKey(cat.id, combined, entities),
      engineUsed: "Gemini AI"
    };
  }

  async function classify(input, categories, settings, ticketId) {
    if ((settings.geminiApiKey || "").trim()) {
      try {
        const aiResult = await classifyWithGemini(input, categories, settings, ticketId);
        if (aiResult) return aiResult;
      } catch (err) {
        console.warn("Gemini fallback to Rule Engine:", err);
        const fallback = classifyHeuristic(input, categories, settings, ticketId);
        fallback.engineUsed = "Rule Engine (AI fallback)";
        return fallback;
      }
    }
    return classifyHeuristic(input, categories, settings, ticketId);
  }

  function buildMissingInfoReply(ticket, category, settings) {
    const list = ticket.missingInfo.map((m) => `- ${m}`).join("\n");
    return `Hello ${ticket.senderName || "Student"},\n\nThank you for contacting ${settings.collegeName} regarding ${category?.name || "your request"} (${ticket.id}).\n\nTo resolve this quickly, please reply with the following missing details:\n${list}\n\nOnce received, our team will process your ticket right away.\n\nRegards,\n${ticket.assignedOwner}`;
  }

  return {
    classify,
    classifyHeuristic,
    buildReplyDraft,
    buildMissingInfoReply
  };
})();

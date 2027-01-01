// Main application state, rendering, persistence, and interactions

(() => {
  const STORAGE_KEY = "starlight_academy_helpdesk_v1";
  const URGENCY_RANK = { critical: 0, high: 1, normal: 2 };

  const state = {
    settings: structuredClone(CAMPUS_DATA.defaultSettings),
    categories: structuredClone(CAMPUS_DATA.defaultCategories),
    tickets: [],
    activeTab: "queue",
    selectedTicketId: null,
    statusFilter: "staff", // staff | critical | high | auto_replied | resolved | spam | all
    categoryFilter: "all",
    searchQuery: "",
    sortMode: "cat_then_urg",
    pendingPhotos: [],
    nextSeq: 1001
  };

  // ---------- Utilities ----------
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatRelative(iso) {
    const diffMs = Date.now() - new Date(iso).getTime();
    const min = Math.max(0, Math.round(diffMs / 60000));
    if (min < 1) return "Just now";
    if (min < 60) return `${min}m ago`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return `${Math.round(hr / 24)}d ago`;
  }

  function formatClock(iso) {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function showToast(msg, type = "info") {
    const container = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s";
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function getCategory(id) {
    if (id === "spam") {
      return {
        id: "spam",
        name: "Spam / Promotional",
        shortName: "Spam",
        priority: 99,
        color: "#64748b",
        bg: "#f1f5f9",
        slaCritical: "-",
        slaHigh: "-",
        slaNormal: "-"
      };
    }
    return state.categories.find((c) => c.id === id) || state.categories[0];
  }

  function getSlaLabel(ticket) {
    const cat = getCategory(ticket.categoryId);
    if (ticket.isSpam) return "Filtered";
    if (ticket.urgency === "critical") return `SLA ${cat.slaCritical}`;
    if (ticket.urgency === "high") return `SLA ${cat.slaHigh}`;
    return "Instant";
  }

  function makeTicketId() {
    const id = `TK-${state.nextSeq}`;
    state.nextSeq += 1;
    return id;
  }

  // ---------- Persistence ----------
  function saveState() {
    try {
      const payload = {
        settings: state.settings,
        categories: state.categories,
        tickets: state.tickets,
        nextSeq: state.nextSeq
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn("Storage quota warning (large photo):", err);
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.tickets) && Array.isArray(parsed.categories)) {
          state.settings = { ...CAMPUS_DATA.defaultSettings, ...(parsed.settings || {}) };
          state.categories = parsed.categories;
          state.tickets = parsed.tickets;
          state.nextSeq = parsed.nextSeq || 1001 + parsed.tickets.length;
          return true;
        }
      }
    } catch (err) {
      console.warn("Failed loading saved state:", err);
    }
    return false;
  }

  function buildTicketFromInput(input, triage) {
    const id = input.id || makeTicketId();
    const createdAt = input.createdAt || new Date().toISOString();
    const timeline = [
      { text: "Message received via student portal/email intake", time: createdAt },
      {
        text: triage.isSpam
          ? `Spam Filter flagged message (${triage.confidence}% confidence)`
          : `Classified as #${getCategory(triage.categoryId).priority} ${getCategory(triage.categoryId).shortName} • ${triage.urgency.toUpperCase()} (${triage.engineUsed})`,
        time: createdAt
      }
    ];

    if (triage.route === "auto_reply") {
      timeline.push({ text: "Instant auto-reply sent automatically to student", time: createdAt });
    } else if (triage.route === "spam") {
      timeline.push({ text: "Auto-closed in Spam folder (staff inbox kept clean)", time: createdAt });
    } else {
      timeline.push({ text: `Escalated to ${triage.assignedOwner} with draft reply ready`, time: createdAt });
    }

    return {
      id,
      subject: input.subject.trim(),
      senderName: input.senderName.trim() || "Student",
      senderEmail: input.senderEmail.trim() || "student@starlight.edu",
      rollNo: (triage.entities?.rollNo || input.rollNo || "").trim(),
      body: input.body.trim(),
      createdAt,
      attachments: input.attachments || [],
      isSpam: triage.isSpam,
      categoryId: triage.categoryId,
      urgency: triage.urgency,
      confidence: triage.confidence,
      categoryReason: triage.categoryReason,
      urgencyReason: triage.urgencyReason,
      matchedKeywords: triage.matchedKeywords || [],
      entities: triage.entities || {},
      missingInfo: triage.missingInfo || [],
      route: triage.route,
      assignedOwner: triage.assignedOwner,
      status: triage.status, // open | auto_replied | resolved | spam
      suggestedReply: triage.suggestedReply || "",
      sentReply: triage.route === "auto_reply" ? triage.suggestedReply : "",
      sentAt: triage.route === "auto_reply" ? createdAt : null,
      draftUsed: false,
      clusterKey: triage.clusterKey,
      engineUsed: triage.engineUsed,
      timeline
    };
  }

  function seedInitialData() {
    state.settings = structuredClone(CAMPUS_DATA.defaultSettings);
    state.categories = structuredClone(CAMPUS_DATA.defaultCategories);
    state.tickets = [];
    state.nextSeq = 1001;
    for (const raw of CAMPUS_DATA.createSeedTickets()) {
      const id = makeTicketId();
      const triage = CAMPUS_TRIAGE.classifyHeuristic(raw, state.categories, state.settings, id);
      state.tickets.push(buildTicketFromInput({ ...raw, id }, triage));
    }
    saveState();
  }

  // ---------- Filtering, Sorting & Clusters ----------
  function getSortedCategories() {
    return [...state.categories].sort((a, b) => a.priority - b.priority);
  }

  function getFilteredTickets() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = state.tickets.filter((t) => {
      if (state.statusFilter === "staff") {
        if (t.isSpam || t.status !== "open") return false;
      } else if (state.statusFilter === "critical") {
        if (t.isSpam || t.urgency !== "critical" || t.status === "resolved") return false;
      } else if (state.statusFilter === "high") {
        if (t.isSpam || t.urgency !== "high" || t.status === "resolved") return false;
      } else if (state.statusFilter === "auto_replied") {
        if (t.status !== "auto_replied") return false;
      } else if (state.statusFilter === "resolved") {
        if (t.status !== "resolved") return false;
      } else if (state.statusFilter === "spam") {
        if (!t.isSpam && t.status !== "spam") return false;
      }

      if (state.categoryFilter !== "all" && t.categoryId !== state.categoryFilter) {
        return false;
      }

      if (q) {
        const hay = `${t.id} ${t.subject} ${t.senderName} ${t.senderEmail} ${t.rollNo} ${t.body} ${t.assignedOwner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const catA = getCategory(a.categoryId).priority;
      const catB = getCategory(b.categoryId).priority;
      const urgA = URGENCY_RANK[a.urgency] ?? 3;
      const urgB = URGENCY_RANK[b.urgency] ?? 3;
      const timeDiff = new Date(b.createdAt) - new Date(a.createdAt);

      if (state.sortMode === "cat_then_urg") {
        if (catA !== catB) return catA - catB;
        if (urgA !== urgB) return urgA - urgB;
        return timeDiff;
      }
      if (state.sortMode === "urg_then_cat") {
        if (urgA !== urgB) return urgA - urgB;
        if (catA !== catB) return catA - catB;
        return timeDiff;
      }
      return timeDiff;
    });
    return list;
  }

  function getActiveClusters() {
    const map = new Map();
    for (const t of state.tickets) {
      if (t.isSpam || t.status !== "open" || !t.clusterKey) continue;
      if (!map.has(t.clusterKey)) map.set(t.clusterKey, []);
      map.get(t.clusterKey).push(t);
    }
    const clusters = [];
    for (const [key, items] of map.entries()) {
      if (items.length < 2) continue;
      const cat = getCategory(items[0].categoryId);
      let label = `${cat.shortName} Incident`;
      if (key.startsWith("wifi-block-")) {
        label = `Hostel Block ${key.replace("wifi-block-", "")} Wi-Fi Outage`;
      } else if (key === "wifi-campus-outage") {
        label = "Hostel Wi-Fi Outage Cluster";
      } else if (key.startsWith("mess-incident-")) {
        const hall = key.replace("mess-incident-", "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        label = `Food Safety Incident — ${hall}`;
      } else if (key === "exam-portal-blocker") {
        label = "Exam Hall Ticket Portal Error";
      }
      const isCrit = items.some((x) => x.urgency === "critical");
      clusters.push({ key, label, items, category: cat, isCrit });
    }
    return clusters.sort((a, b) => Number(b.isCrit) - Number(a.isCrit) || b.items.length - a.items.length);
  }

  // ---------- Rendering ----------
  function updateHeader() {
    document.getElementById("brandCollegeName").textContent = state.settings.collegeName || "Starlight Academy";
    document.title = `${state.settings.collegeName || "Starlight Academy"} — Smart Support Triage Hub`;

    const hasAiKey = Boolean((state.settings.geminiApiKey || "").trim());
    document.getElementById("engineStatusDot").className = `mode-dot ${hasAiKey ? "ai" : ""}`;
    document.getElementById("engineStatusText").textContent = hasAiKey ? "Gemini AI + Fallback" : "Smart Rule Engine";

    const openStaff = state.tickets.filter((t) => !t.isSpam && t.status === "open").length;
    document.getElementById("tabStaffCount").textContent = openStaff;
  }

  function renderKpis() {
    const openStaff = state.tickets.filter((t) => !t.isSpam && t.status === "open");
    const openCritical = openStaff.filter((t) => t.urgency === "critical").length;
    const autoReplied = state.tickets.filter((t) => t.status === "auto_replied").length;
    const spamFiltered = state.tickets.filter((t) => t.isSpam || t.status === "spam").length;
    const draftsUsed = state.tickets.filter((t) => t.draftUsed).length;
    const minutesSaved = Math.round(autoReplied * 3.5 + spamFiltered * 1.0 + draftsUsed * 2.0);
    const totalValid = state.tickets.filter((t) => !t.isSpam).length;
    const autoPct = totalValid ? Math.round((autoReplied / totalValid) * 100) : 0;

    document.getElementById("kpiStrip").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Needs Staff Action</div>
        <div class="kpi-value" style="color:var(--primary)">${openStaff.length}</div>
        <div class="kpi-sub">High &amp; Critical open queue</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Critical Alerts ${openCritical > 0 ? '<span class="pulse-dot"></span>' : ''}</div>
        <div class="kpi-value" style="color:var(--crit)">${openCritical}</div>
        <div class="kpi-sub">Target response: 15–30 min</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Auto-Replied (Normal)</div>
        <div class="kpi-value" style="color:var(--norm)">${autoReplied}</div>
        <div class="kpi-sub">${autoPct}% of valid student messages</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Spam Filtered</div>
        <div class="kpi-value" style="color:var(--spam)">${spamFiltered}</div>
        <div class="kpi-sub">Kept out of staff queue</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Staff Time Saved</div>
        <div class="kpi-value">${minutesSaved}<span style="font-size:14px;font-weight:700;color:var(--text-soft)"> min</span></div>
        <div class="kpi-sub">Est. vs manual triage &amp; typing</div>
      </div>
    `;
  }

  function renderIncidentBanners() {
    const clusters = getActiveClusters();
    const el = document.getElementById("incidentStack");
    if (!clusters.length) {
      el.innerHTML = "";
      return;
    }
    el.innerHTML = clusters
      .map(
        (c) => `
      <div class="incident-banner ${c.isCrit ? "crit" : ""}">
        <div class="incident-info">
          <span style="font-size:18px;">${c.isCrit ? "🚨" : "⚡"}</span>
          <div>
            <div class="incident-title">Active Incident Detected: ${escapeHtml(c.label)} (${c.items.length} reports grouped)</div>
            <div style="font-size:12px;opacity:0.9;">Instead of replying ${c.items.length} times individually, send one coordinated update to all affected students.</div>
          </div>
        </div>
        <button class="btn btn-sm ${c.isCrit ? "btn-danger" : "btn-primary"}" data-broadcast-key="${escapeHtml(c.key)}">
          Broadcast Reply to All ${c.items.length}
        </button>
      </div>`
      )
      .join("");
  }

  function renderFilterChips() {
    const counts = {
      staff: state.tickets.filter((t) => !t.isSpam && t.status === "open").length,
      critical: state.tickets.filter((t) => !t.isSpam && t.urgency === "critical" && t.status !== "resolved").length,
      high: state.tickets.filter((t) => !t.isSpam && t.urgency === "high" && t.status !== "resolved").length,
      auto_replied: state.tickets.filter((t) => t.status === "auto_replied").length,
      resolved: state.tickets.filter((t) => t.status === "resolved").length,
      spam: state.tickets.filter((t) => t.isSpam || t.status === "spam").length,
      all: state.tickets.length
    };

    const statusDefs = [
      { id: "staff", label: "Staff Queue" },
      { id: "critical", label: "Critical" },
      { id: "high", label: "High" },
      { id: "auto_replied", label: "Auto-Replied" },
      { id: "resolved", label: "Resolved" },
      { id: "spam", label: "Spam" },
      { id: "all", label: "All" }
    ];

    document.getElementById("statusFilterChips").innerHTML = statusDefs
      .map(
        (d) => `
      <button class="chip ${state.statusFilter === d.id ? "active" : ""}" data-status-filter="${d.id}">
        ${d.label} <span style="opacity:0.75">${counts[d.id]}</span>
      </button>`
      )
      .join("");

    const sortedCats = getSortedCategories();
    document.getElementById("categoryFilterChips").innerHTML =
      `<button class="chip cat-chip ${state.categoryFilter === "all" ? "active" : ""}" data-cat-filter="all">All Categories</button>` +
      sortedCats
        .map(
          (cat) => `
        <button class="chip cat-chip ${state.categoryFilter === cat.id ? "active" : ""}" data-cat-filter="${cat.id}">
          <span class="rank-num">#${cat.priority}</span>
          ${escapeHtml(cat.shortName)}
        </button>`
        )
        .join("");

    document.getElementById("sortSelect").value = state.sortMode;
    document.getElementById("sortSummaryLabel").textContent =
      state.sortMode === "cat_then_urg"
        ? "Sorted: #1–#5 → Urgency"
        : state.sortMode === "urg_then_cat"
        ? "Sorted: Critical → #1–#5"
        : "Sorted: Newest first";
  }

  function renderTicketList(filtered) {
    document.getElementById("listCountLabel").textContent = `${filtered.length} message${filtered.length === 1 ? "" : "s"}`;
    const listEl = document.getElementById("ticketList");

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div style="font-size:28px;">✨</div>
          <h3>Inbox clear in this view</h3>
          <p style="font-size:12.5px;margin:0;">Try switching filters, or click <strong>Simulate Rush (+8)</strong> to inject new messages.</p>
        </div>`;
      return;
    }

    if (!filtered.some((t) => t.id === state.selectedTicketId)) {
      state.selectedTicketId = filtered[0].id;
    }

    listEl.innerHTML = filtered
      .map((t) => {
        const cat = getCategory(t.categoryId);
        const urgClass = t.isSpam ? "urg-spam" : `urg-${t.urgency}`;
        const urgBadge = t.isSpam
          ? `<span class="badge badge-spam">SPAM</span>`
          : `<span class="badge badge-${t.urgency}">${t.urgency.toUpperCase()}</span>`;
        const catBadge = t.isSpam
          ? ""
          : `<span class="badge" style="background:${cat.bg};color:${cat.color};border:1px solid ${cat.color}33;">#${cat.priority} ${escapeHtml(cat.shortName)}</span>`;
        const statusChip =
          t.status === "resolved"
            ? `<span class="badge badge-normal">Resolved</span>`
            : t.status === "auto_replied"
            ? `<span class="badge badge-normal">Auto-Replied</span>`
            : "";

        return `
        <button class="ticket-item ${urgClass} ${t.id === state.selectedTicketId ? "selected" : ""}" data-select-ticket="${t.id}">
          <div class="ticket-top">
            <div class="ticket-badges">${catBadge}${urgBadge}${statusChip}</div>
            <span class="ticket-time">${formatRelative(t.createdAt)}</span>
          </div>
          <div class="ticket-subject">${escapeHtml(t.subject)}</div>
          <div class="ticket-preview">${escapeHtml(t.body)}</div>
          <div class="ticket-meta">
            <span>${escapeHtml(t.senderName)}${t.rollNo ? ` · ${escapeHtml(t.rollNo)}` : ""}</span>
            <span class="meta-icons">
              ${t.attachments?.length ? `<span title="Photo attached">📷 ${t.attachments.length}</span>` : ""}
              ${t.missingInfo?.length && t.status === "open" ? `<span class="badge badge-warn">Missing info</span>` : ""}
              <span style="font-weight:700;font-size:11px;color:var(--text-soft)">${escapeHtml(getSlaLabel(t))}</span>
            </span>
          </div>
        </button>`;
      })
      .join("");
  }

  function renderTicketDetail(filtered) {
    const el = document.getElementById("ticketDetail");
    const ticket = state.tickets.find((t) => t.id === state.selectedTicketId);
    if (!ticket || (!filtered.some((x) => x.id === ticket.id) && filtered.length === 0)) {
      el.innerHTML = `
        <div class="empty-state" style="padding:80px 20px;">
          <div style="font-size:34px;">📥</div>
          <h3>Select a message to inspect</h3>
          <p style="font-size:13px;margin:0;">Every ticket displays its priority rank, urgency reasoning, attached photos, and a ready-to-send reply.</p>
        </div>`;
      return;
    }

    const cat = getCategory(ticket.categoryId);
    const catOptions = getSortedCategories()
      .map((c) => `<option value="${c.id}" ${ticket.categoryId === c.id ? "selected" : ""}>#${c.priority} ${escapeHtml(c.shortName)}</option>`)
      .join("");

    const attachmentsHtml = ticket.attachments?.length
      ? `
      <div class="attachment-grid">
        ${ticket.attachments
          .map(
            (a, idx) => `
          <button type="button" class="attachment-thumb" data-open-photo="${ticket.id}:${idx}">
            <img src="${a.dataUrl}" alt="${escapeHtml(a.name)}" />
            <div class="attachment-caption">📷 ${escapeHtml(a.name)}</div>
          </button>`
          )
          .join("")}
      </div>`
      : "";

    const missingHtml = ticket.missingInfo?.length && !ticket.isSpam
      ? `<div style="margin-top:10px;padding:9px 12px;border-radius:8px;background:#fef9c3;border:1px solid #fde047;color:#713f12;font-size:12.5px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span><strong>Missing details detected:</strong> ${ticket.missingInfo.map(escapeHtml).join(", ")}</span>
          ${ticket.status === "open" ? `<button type="button" class="btn btn-sm" data-insert-missing="${ticket.id}">Insert Missing-Info Request</button>` : ""}
        </div>`
      : "";

    const entitiesList = [];
    if (ticket.rollNo) entitiesList.push(`<span class="entity-pill">Roll No: <strong>${escapeHtml(ticket.rollNo)}</strong></span>`);
    if (ticket.entities?.location) entitiesList.push(`<span class="entity-pill">Location: <strong>${escapeHtml(ticket.entities.location)}</strong></span>`);
    if (ticket.entities?.transactionId) entitiesList.push(`<span class="entity-pill">Txn/UTR: <strong>${escapeHtml(ticket.entities.transactionId)}</strong></span>`);
    if (ticket.entities?.amount) entitiesList.push(`<span class="entity-pill">Amount: <strong>${escapeHtml(ticket.entities.amount)}</strong></span>`);
    if (ticket.entities?.timeRef) entitiesList.push(`<span class="entity-pill">Time ref: <strong>${escapeHtml(ticket.entities.timeRef)}</strong></span>`);

    const replySection = ticket.isSpam
      ? `
      <div class="section-card" style="background:var(--spam-bg);">
        <div class="section-title">Spam Protection</div>
        <p style="margin:0 0 10px;font-size:13px;color:var(--text-muted);">
          This message was automatically filtered out so staff don't waste time reading promotional/phishing emails.
        </p>
        <button class="btn btn-sm" data-restore-spam="${ticket.id}">Not Spam — Restore to Queue</button>
      </div>`
      : ticket.status === "auto_replied" || ticket.status === "resolved"
      ? `
      <div class="section-card" style="background:var(--norm-bg);border-color:var(--norm-border);">
        <div class="section-title" style="color:#065f46;">
          <span>${ticket.status === "auto_replied" ? "Auto-Reply Sent Automatically" : "Reply Sent / Ticket Resolved"}</span>
          <span>${ticket.sentAt ? formatClock(ticket.sentAt) : ""}</span>
        </div>
        <div class="message-body" style="font-size:13px;color:#064e3b;">${escapeHtml(ticket.sentReply || ticket.suggestedReply || "Marked resolved by staff.")}</div>
        <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm" data-reopen-ticket="${ticket.id}">Reopen for Staff Follow-up</button>
        </div>
      </div>`
      : `
      <div class="reply-box">
        <div class="reply-head">
          <span>Pre-Drafted Staff Reply (grounded in Knowledge Base)</span>
          <span style="font-size:11.5px;color:var(--text-soft);">To: ${escapeHtml(ticket.senderEmail)}</span>
        </div>
        <textarea class="reply-textarea" id="replyDraftEditor">${escapeHtml(ticket.suggestedReply)}</textarea>
        <div class="reply-foot">
          <span style="font-size:11.5px;color:var(--text-soft);">Human-in-the-loop: review or edit before sending</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" data-resolve-only="${ticket.id}">Mark Resolved</button>
            <button class="btn btn-success btn-sm" data-send-reply="${ticket.id}">Approve &amp; Send Reply</button>
          </div>
        </div>
      </div>`;

    el.innerHTML = `
      <div class="detail-header">
        <div>
          <div class="ticket-badges">
            <span class="badge badge-info">${escapeHtml(ticket.id)}</span>
            ${ticket.isSpam
              ? `<span class="badge badge-spam">SPAM</span>`
              : `<span class="badge" style="background:${cat.bg};color:${cat.color};border:1px solid ${cat.color}33;">Priority #${cat.priority} · ${escapeHtml(cat.name)}</span>
                 <span class="badge badge-${ticket.urgency}">${ticket.urgency.toUpperCase()}</span>`}
            <span class="badge" style="background:#f1f5f9;color:var(--text-muted);">${escapeHtml(getSlaLabel(ticket))}</span>
          </div>
          <h2 class="detail-title">${escapeHtml(ticket.subject)}</h2>
          <div class="detail-sender">
            From <strong>${escapeHtml(ticket.senderName)}</strong> &lt;${escapeHtml(ticket.senderEmail)}&gt;
            ${ticket.rollNo ? ` · Roll No: <strong>${escapeHtml(ticket.rollNo)}</strong>` : ""}
            · ${formatRelative(ticket.createdAt)}
          </div>
        </div>
        <div class="detail-actions-top">
          ${!ticket.isSpam ? `<button class="btn btn-sm" data-mark-spam="${ticket.id}">Mark Spam</button>` : ""}
          <button class="btn btn-ghost btn-sm" data-delete-ticket="${ticket.id}" title="Delete ticket">Delete</button>
        </div>
      </div>

      <!-- Original Student Message + Evidence Photos -->
      <div class="section-card" style="background:#fff;">
        <div class="section-title">
          <span>Student Message</span>
          ${ticket.attachments?.length ? `<span>${ticket.attachments.length} photo(s) attached — click to zoom</span>` : ""}
        </div>
        <div class="message-body">${escapeHtml(ticket.body)}</div>
        ${attachmentsHtml}
      </div>

      <!-- Explainable Triage Breakdown -->
      <div class="section-card">
        <div class="section-title">
          <span>Why Routed This Way?</span>
          <span>${escapeHtml(ticket.engineUsed)} · ${ticket.confidence}% confidence</span>
        </div>
        <div class="triage-grid">
          <div class="triage-fact">
            <div class="triage-fact-label">1. Category Priority</div>
            <div class="triage-fact-val">${ticket.isSpam ? "Spam Filter" : `#${cat.priority} ${escapeHtml(cat.name)}`}</div>
            <div class="triage-fact-reason">${escapeHtml(ticket.categoryReason)}</div>
          </div>
          <div class="triage-fact">
            <div class="triage-fact-label">2. Urgency Assessment</div>
            <div class="triage-fact-val">${ticket.isSpam ? "Filtered Out" : `${ticket.urgency.toUpperCase()} → ${ticket.route === "auto_reply" ? "Auto-Reply" : "Staff Escalation"}`}</div>
            <div class="triage-fact-reason">${escapeHtml(ticket.urgencyReason)}</div>
          </div>
        </div>
        <div class="entity-row">
          <span class="entity-pill">Owner: <strong>${escapeHtml(ticket.assignedOwner)}</strong></span>
          ${entitiesList.join("")}
        </div>
        ${missingHtml}

        ${!ticket.isSpam ? `
        <div class="reclassify-bar">
          <span>Override:</span>
          <select class="select" id="overrideCatSelect" style="padding:4px 8px;font-size:12px;">${catOptions}</select>
          <select class="select" id="overrideUrgSelect" style="padding:4px 8px;font-size:12px;">
            <option value="critical" ${ticket.urgency === "critical" ? "selected" : ""}>Critical</option>
            <option value="high" ${ticket.urgency === "high" ? "selected" : ""}>High</option>
            <option value="normal" ${ticket.urgency === "normal" ? "selected" : ""}>Normal</option>
          </select>
          <button class="btn btn-sm" data-apply-override="${ticket.id}">Re-Route &amp; Refresh Draft</button>
        </div>` : ""}
      </div>

      <!-- Reply Box / Status -->
      ${replySection}

      <!-- Activity Timeline -->
      <div class="section-card" style="background:#fff;">
        <div class="section-title">Activity Timeline</div>
        <div class="timeline">
          ${(ticket.timeline || [])
            .map(
              (ev) => `
            <div class="timeline-item">
              <span class="timeline-dot"></span>
              <span>${escapeHtml(ev.text)}</span>
              <span class="timeline-time">${formatClock(ev.time)}</span>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function renderQueueTab() {
    renderKpis();
    renderIncidentBanners();
    renderFilterChips();
    const filtered = getFilteredTickets();
    renderTicketList(filtered);
    renderTicketDetail(filtered);
  }

  function renderSamples() {
    const el = document.getElementById("sampleButtons");
    el.innerHTML = CAMPUS_DATA.sampleMessages
      .map(
        (s, idx) => `
      <button type="button" class="sample-btn" data-sample-idx="${idx}">
        <span>${escapeHtml(s.label)}</span>
        <span class="badge ${s.badge.includes("Critical") ? "badge-critical" : s.badge.includes("High") ? "badge-high" : s.badge === "Spam" ? "badge-spam" : "badge-normal"}">${escapeHtml(s.badge)}</span>
      </button>`
      )
      .join("");
  }

  function renderPhotoPreview() {
    const el = document.getElementById("formPhotoPreview");
    if (!state.pendingPhotos.length) {
      el.innerHTML = "";
      return;
    }
    el.innerHTML = state.pendingPhotos
      .map(
        (p, idx) => `
      <div class="attachment-thumb" style="position:relative;">
        <img src="${p.dataUrl}" alt="${escapeHtml(p.name)}" />
        <div class="attachment-caption" style="display:flex;justify-content:space-between;align-items:center;">
          <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</span>
          <button type="button" data-remove-photo="${idx}" style="border:none;background:none;color:var(--crit);font-weight:800;padding:0 2px;">×</button>
        </div>
      </div>`
      )
      .join("");
  }

  function renderAnalyticsTab() {
    const sorted = getSortedCategories();
    const maxCount = Math.max(
      1,
      ...sorted.map((c) => state.tickets.filter((t) => t.categoryId === c.id).length)
    );

    document.getElementById("categoryChart").innerHTML = sorted
      .map((cat) => {
        const items = state.tickets.filter((t) => t.categoryId === cat.id);
        const crit = items.filter((t) => t.status === "open" && t.urgency === "critical").length;
        const high = items.filter((t) => t.status === "open" && t.urgency === "high").length;
        const auto = items.filter((t) => t.status === "auto_replied").length;
        const res = items.filter((t) => t.status === "resolved").length;
        const pct = (n) => `${(n / maxCount) * 100}%`;
        return `
        <div class="bar-row">
          <div class="bar-label-row">
            <span><strong style="color:${cat.color};">#${cat.priority}</strong> ${escapeHtml(cat.name)}</span>
            <span>${items.length} ticket${items.length === 1 ? "" : "s"}</span>
          </div>
          <div class="bar-track">
            <div class="bar-seg" style="width:${pct(crit)};background:var(--crit);" title="Critical: ${crit}"></div>
            <div class="bar-seg" style="width:${pct(high)};background:var(--high);" title="High: ${high}"></div>
            <div class="bar-seg" style="width:${pct(auto)};background:var(--norm);" title="Auto-Replied: ${auto}"></div>
            <div class="bar-seg" style="width:${pct(res)};background:#94a3b8;" title="Resolved: ${res}"></div>
          </div>
        </div>`;
      })
      .join("");

    // SVG Donut chart for Routing Breakdown
    const staffCount = state.tickets.filter((t) => !t.isSpam && (t.status === "open" || (t.status === "resolved" && t.route === "staff"))).length;
    const autoCount = state.tickets.filter((t) => t.status === "auto_replied" || (t.status === "resolved" && t.route === "auto_reply")).length;
    const spamCount = state.tickets.filter((t) => t.isSpam).length;
    const total = Math.max(1, staffCount + autoCount + spamCount);
    const r = 64;
    const circ = 2 * Math.PI * r;
    const seg1 = (autoCount / total) * circ;
    const seg2 = (spamCount / total) * circ;
    const seg3 = (staffCount / total) * circ;
    const autoHandledPct = Math.round(((autoCount + spamCount) / total) * 100);

    document.getElementById("routingDonut").innerHTML = `
      <svg width="170" height="170" viewBox="0 0 170 170">
        <circle cx="85" cy="85" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="22"></circle>
        <circle cx="85" cy="85" r="${r}" fill="none" stroke="var(--norm)" stroke-width="22"
          stroke-dasharray="${seg1} ${circ}" stroke-dashoffset="0" transform="rotate(-90 85 85)"></circle>
        <circle cx="85" cy="85" r="${r}" fill="none" stroke="#94a3b8" stroke-width="22"
          stroke-dasharray="${seg2} ${circ}" stroke-dashoffset="${-seg1}" transform="rotate(-90 85 85)"></circle>
        <circle cx="85" cy="85" r="${r}" fill="none" stroke="var(--primary)" stroke-width="22"
          stroke-dasharray="${seg3} ${circ}" stroke-dashoffset="${-(seg1 + seg2)}" transform="rotate(-90 85 85)"></circle>
        <text x="85" y="81" text-anchor="middle" font-size="26" font-weight="800" fill="#0f172a">${autoHandledPct}%</text>
        <text x="85" y="100" text-anchor="middle" font-size="11" font-weight="600" fill="#64748b">Hands-Free</text>
      </svg>
      <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
        <div><span class="legend-dot" style="background:var(--norm);display:inline-block;margin-right:8px;"></span><strong>${autoCount}</strong> Auto-Replied (Normal)</div>
        <div><span class="legend-dot" style="background:#94a3b8;display:inline-block;margin-right:8px;"></span><strong>${spamCount}</strong> Spam Filtered Out</div>
        <div><span class="legend-dot" style="background:var(--primary);display:inline-block;margin-right:8px;"></span><strong>${staffCount}</strong> Escalated to Staff (High/Critical)</div>
      </div>
    `;

    // Matrix Table
    document.getElementById("matrixTable").innerHTML = `
      <thead>
        <tr style="text-align:left;border-bottom:2px solid var(--border);color:var(--text-soft);font-size:12px;">
          <th style="padding:10px 8px;">Rank</th>
          <th style="padding:10px 8px;">Category</th>
          <th style="padding:10px 8px;">Critical Owner (SLA)</th>
          <th style="padding:10px 8px;">High Owner (SLA)</th>
          <th style="padding:10px 8px;">Normal Handling</th>
        </tr>
      </thead>
      <tbody>
        ${sorted
          .map(
            (c) => `
          <tr style="border-bottom:1px solid var(--border);">
            <td style="padding:10px 8px;"><span class="priority-pill" style="background:${c.color};">#${c.priority}</span></td>
            <td style="padding:10px 8px;font-weight:700;">${escapeHtml(c.name)}${c.supportsPhoto ? ' <span class="badge badge-info">Photo</span>' : ""}</td>
            <td style="padding:10px 8px;">${escapeHtml(c.criticalOwner)} <span class="badge badge-critical">${escapeHtml(c.slaCritical)}</span></td>
            <td style="padding:10px 8px;">${escapeHtml(c.staffOwner)} <span class="badge badge-high">${escapeHtml(c.slaHigh)}</span></td>
            <td style="padding:10px 8px;"><span class="badge badge-normal">${state.settings.autoReplyNormal ? "Instant Auto-Reply" : "Staff Queue"}</span></td>
          </tr>`
          )
          .join("")}
      </tbody>`;
  }

  function renderRulesTab() {
    const sorted = getSortedCategories();
    document.getElementById("rulesEditorList").innerHTML = sorted
      .map(
        (cat, idx) => `
      <div class="rule-card">
        <div class="rule-head">
          <div class="rule-title-group">
            <span class="priority-pill" style="background:${cat.color};">Priority #${cat.priority}</span>
            <strong>${escapeHtml(cat.name)}</strong>
            ${cat.supportsPhoto ? `<span class="badge badge-info">📷 Photo Upload</span>` : ""}
          </div>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-sm" data-move-cat="${cat.id}:up" ${idx === 0 ? "disabled" : ""} title="Raise priority">↑</button>
            <button class="btn btn-sm" data-move-cat="${cat.id}:down" ${idx === sorted.length - 1 ? "disabled" : ""} title="Lower priority">↓</button>
          </div>
        </div>
        <div class="form-grid" style="margin-bottom:8px;">
          <div class="form-field">
            <label class="form-label">Critical Owner</label>
            <input class="input" data-rule-field="${cat.id}:criticalOwner" value="${escapeHtml(cat.criticalOwner)}" />
          </div>
          <div class="form-field">
            <label class="form-label">High / Staff Owner</label>
            <input class="input" data-rule-field="${cat.id}:staffOwner" value="${escapeHtml(cat.staffOwner)}" />
          </div>
        </div>
        <div class="form-field" style="margin-bottom:8px;">
          <label class="form-label">Normal Auto-Reply Template</label>
          <textarea class="textarea" rows="3" data-rule-field="${cat.id}:autoReplyTemplate">${escapeHtml(cat.autoReplyTemplate)}</textarea>
        </div>
        <div class="form-field">
          <label class="form-label">High / Critical Staff Draft Template</label>
          <textarea class="textarea" rows="3" data-rule-field="${cat.id}:staffDraftTemplate">${escapeHtml(cat.staffDraftTemplate)}</textarea>
        </div>
        <div style="margin-top:8px;text-align:right;">
          <button class="btn btn-primary btn-sm" data-save-rule="${cat.id}">Save Category Rule</button>
        </div>
      </div>`
      )
      .join("");

    document.getElementById("settingCollegeName").value = state.settings.collegeName || "Starlight Academy";
    document.getElementById("toggleAutoReply").checked = Boolean(state.settings.autoReplyNormal);
    document.getElementById("toggleSpamFilter").checked = Boolean(state.settings.spamFilterEnabled);
    document.getElementById("settingGeminiKey").value = state.settings.geminiApiKey || "";
  }

  function renderAll() {
    updateHeader();
    if (state.activeTab === "queue") renderQueueTab();
    if (state.activeTab === "analytics") renderAnalyticsTab();
    if (state.activeTab === "rules") renderRulesTab();
  }

  function switchTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("hidden", p.id !== `tab-${tabId}`);
    });
    renderAll();
  }

  // ---------- Actions ----------
  async function ingestSingleMessage(input, { selectAfter = false } = {}) {
    const id = makeTicketId();
    const triage = await CAMPUS_TRIAGE.classify(input, state.categories, state.settings, id);
    const ticket = buildTicketFromInput({ ...input, id }, triage);
    state.tickets.unshift(ticket);
    if (selectAfter) {
      state.selectedTicketId = ticket.id;
    }
    saveState();
    return ticket;
  }

  async function runRushWave() {
    const btn1 = document.getElementById("simulateRushBtn");
    const btn2 = document.getElementById("simulateRushBtn2");
    if (btn1) btn1.disabled = true;
    if (btn2) btn2.disabled = true;

    let crit = 0, high = 0, auto = 0, spam = 0;
    const now = Date.now();
    for (let i = 0; i < CAMPUS_DATA.rushWave.length; i++) {
      const msg = CAMPUS_DATA.rushWave[i];
      const createdAt = new Date(now - i * 45000).toISOString();
      const ticket = await ingestSingleMessage({ ...msg, attachments: [], createdAt });
      if (ticket.isSpam) spam++;
      else if (ticket.route === "auto_reply") auto++;
      else if (ticket.urgency === "critical") crit++;
      else high++;
    }

    if (btn1) btn1.disabled = false;
    if (btn2) btn2.disabled = false;

    showToast(`Rush triaged: ${crit} Critical, ${high} High, ${auto} Auto-Replied, ${spam} Spam filtered`, "success");
    state.statusFilter = "staff";
    switchTab("queue");
  }

  function exportCsv() {
    const headers = ["ID", "CreatedAt", "Category", "PriorityRank", "Urgency", "Route", "Status", "AssignedOwner", "SenderName", "SenderEmail", "RollNo", "Subject", "MissingInfo"];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = state.tickets.map((t) => {
      const cat = getCategory(t.categoryId);
      return [
        t.id,
        t.createdAt,
        cat.name,
        t.isSpam ? "-" : cat.priority,
        t.isSpam ? "spam" : t.urgency,
        t.route,
        t.status,
        t.assignedOwner,
        t.senderName,
        t.senderEmail,
        t.rollNo,
        t.subject,
        (t.missingInfo || []).join("; ")
      ].map(esc).join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `starlight-academy-support-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    showToast("Exported tickets to CSV", "success");
  }

  function readImageFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    files.slice(0, 3).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        state.pendingPhotos.push({
          name: file.name,
          type: file.type,
          dataUrl: reader.result,
          size: file.size
        });
        renderPhotoPreview();
      };
      reader.readAsDataURL(file);
    });
  }

  function openPhotoModal(title, src) {
    document.getElementById("photoModalTitle").textContent = title;
    document.getElementById("photoModalImg").src = src;
    document.getElementById("photoModal").classList.remove("hidden");
  }

  function showSubmitResult(ticket) {
    const cat = getCategory(ticket.categoryId);
    const area = document.getElementById("submitResultArea");
    const cls = ticket.isSpam ? "spam" : ticket.urgency;
    const actionText = ticket.isSpam
      ? "Automatically filtered into Spam folder (staff inbox stayed clean)."
      : ticket.route === "auto_reply"
      ? "Normal message → Instant Auto-Reply sent to the student!"
      : `${ticket.urgency.toUpperCase()} message → Escalated to ${ticket.assignedOwner} with draft reply ready.`;

    area.innerHTML = `
      <div class="result-card ${cls}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <strong>${escapeHtml(ticket.id)} Triaged Successfully</strong>
          <div style="display:flex;gap:5px;">
            ${!ticket.isSpam ? `<span class="badge" style="background:${cat.bg};color:${cat.color};">#${cat.priority} ${escapeHtml(cat.shortName)}</span>` : ""}
            <span class="badge badge-${ticket.isSpam ? "spam" : ticket.urgency}">${ticket.isSpam ? "SPAM" : ticket.urgency.toUpperCase()}</span>
          </div>
        </div>
        <div style="font-size:13px;margin-bottom:8px;">${escapeHtml(actionText)}</div>
        ${ticket.missingInfo?.length ? `<div style="font-size:12px;margin-bottom:8px;"><strong>Missing info spotted:</strong> ${ticket.missingInfo.map(escapeHtml).join(", ")}</div>` : ""}
        <button class="btn btn-sm btn-primary" data-jump-ticket="${ticket.id}">View in Staff Queue →</button>
      </div>`;
  }

  function parseCsvLine(line) {
    const out = [];
    let cur = "", inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === "," && !inQ) {
        out.push(cur.trim()); cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    // Nav tabs
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Header actions
    document.getElementById("simulateRushBtn").addEventListener("click", runRushWave);
    document.getElementById("simulateRushBtn2").addEventListener("click", runRushWave);
    document.getElementById("exportCsvHeaderBtn").addEventListener("click", exportCsv);
    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);

    // Search & sort
    document.getElementById("searchInput").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderQueueTab();
    });
    document.getElementById("sortSelect").addEventListener("change", (e) => {
      state.sortMode = e.target.value;
      renderQueueTab();
    });

    // Student portal form
    const dropzone = document.getElementById("photoDropzone");
    const fileInput = document.getElementById("stuPhotoInput");
    dropzone.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => readImageFiles(e.target.files));
    dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("drag"); });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag");
      readImageFiles(e.dataTransfer.files);
    });

    document.getElementById("clearFormBtn").addEventListener("click", () => {
      document.getElementById("studentForm").reset();
      state.pendingPhotos = [];
      renderPhotoPreview();
      document.getElementById("submitResultArea").innerHTML = "";
    });

    document.getElementById("studentForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("submitTicketBtn");
      btn.disabled = true;
      btn.textContent = "Triaging...";

      const input = {
        senderName: document.getElementById("stuName").value,
        senderEmail: document.getElementById("stuEmail").value,
        rollNo: document.getElementById("stuRoll").value,
        subject: document.getElementById("stuSubject").value,
        body: document.getElementById("stuBody").value,
        attachments: [...state.pendingPhotos]
      };

      const ticket = await ingestSingleMessage(input, { selectAfter: true });
      btn.disabled = false;
      btn.textContent = "Submit & Auto-Triage";
      document.getElementById("studentForm").reset();
      state.pendingPhotos = [];
      renderPhotoPreview();
      showSubmitResult(ticket);
      updateHeader();
      showToast(
        ticket.isSpam
          ? `Spam blocked (${ticket.id})`
          : ticket.route === "auto_reply"
          ? `Auto-replied instantly (${ticket.id})`
          : `Escalated to ${ticket.assignedOwner} (${ticket.id})`,
        ticket.urgency === "critical" ? "danger" : "success"
      );
    });

    // Bulk paste
    document.getElementById("runBulkPasteBtn").addEventListener("click", async () => {
      const text = document.getElementById("bulkPasteArea").value.trim();
      if (!text) return showToast("Paste at least one line first", "danger");
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let count = 0;
      for (const line of lines) {
        const parts = line.split("|");
        const subject = (parts[0] || "Support Inquiry").trim();
        const body = (parts[1] || parts[0] || "").trim();
        await ingestSingleMessage({
          senderName: `Student ${state.nextSeq}`,
          senderEmail: `student${state.nextSeq}@starlight.edu`,
          rollNo: "",
          subject,
          body,
          attachments: []
        });
        count++;
      }
      document.getElementById("bulkPasteArea").value = "";
      document.getElementById("bulkResultArea").innerHTML = `
        <div class="result-card">
          <strong>Triaged ${count} message(s) successfully!</strong>
          <div style="margin-top:8px;"><button class="btn btn-primary btn-sm" id="gotoQueueAfterBulk">Open Staff Triage Queue →</button></div>
        </div>`;
      updateHeader();
      showToast(`Imported & triaged ${count} messages`, "success");
    });

    // Bulk CSV upload
    document.getElementById("csvUploadInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) return showToast("CSV needs a header row and at least 1 data row", "danger");
      let count = 0;
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        if (!cols[0] && !cols[3]) continue;
        await ingestSingleMessage({
          senderName: cols[0] || "Student",
          senderEmail: cols[1] || "student@starlight.edu",
          rollNo: cols[2] || "",
          subject: cols[3] || "Support Request",
          body: cols[4] || cols[3] || "",
          attachments: []
        });
        count++;
      }
      e.target.value = "";
      document.getElementById("bulkResultArea").innerHTML = `
        <div class="result-card">
          <strong>CSV imported: ${count} message(s) triaged!</strong>
          <div style="margin-top:8px;"><button class="btn btn-primary btn-sm" id="gotoQueueAfterBulk">Open Staff Triage Queue →</button></div>
        </div>`;
      updateHeader();
      showToast(`Imported ${count} messages from CSV`, "success");
    });

    document.getElementById("downloadSampleCsvBtn").addEventListener("click", () => {
      const csv = [
        "Name,Email,RollNo,Subject,Message",
        'Rohan Verma,rohan@starlight.edu,22CS1042,Insect in Mess B lunch,"Found an insect in sambar today at 1 PM, urgent inspection needed!"',
        'Ananya Iyer,ananya@starlight.edu,21EC0891,Exam tomorrow no hall ticket,"My exam is tomorrow 9 AM and portal says ticket unavailable."',
        'Karan Patel,karan@starlight.edu,23ME0118,How to reset hostel Wi-Fi password?,"I forgot my Wi-Fi password, please share reset steps."'
      ].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "sample-support-messages.csv";
      a.click();
    });

    // Settings
    document.getElementById("saveSettingsBtn").addEventListener("click", () => {
      state.settings.collegeName = document.getElementById("settingCollegeName").value.trim() || "Starlight Academy";
      state.settings.autoReplyNormal = document.getElementById("toggleAutoReply").checked;
      state.settings.spamFilterEnabled = document.getElementById("toggleSpamFilter").checked;
      saveState();
      renderAll();
      showToast("Settings saved", "success");
    });

    document.getElementById("saveAiKeyBtn").addEventListener("click", () => {
      state.settings.geminiApiKey = document.getElementById("settingGeminiKey").value.trim();
      saveState();
      updateHeader();
      showToast(state.settings.geminiApiKey ? "Live Gemini AI mode enabled (browser-only)" : "Switched back to built-in Smart Rule Engine", "success");
    });

    document.getElementById("resetDemoBtn").addEventListener("click", () => {
      if (!confirm("Reset all tickets and rules back to the fresh Starlight Academy demo dataset?")) return;
      seedInitialData();
      state.statusFilter = "staff";
      state.categoryFilter = "all";
      state.selectedTicketId = null;
      renderAll();
      showToast("Demo data reset cleanly", "success");
    });

    // Modal close
    document.getElementById("closePhotoModalBtn").addEventListener("click", () => {
      document.getElementById("photoModal").classList.add("hidden");
    });
    document.getElementById("photoModal").addEventListener("click", (e) => {
      if (e.target.id === "photoModal") document.getElementById("photoModal").classList.add("hidden");
    });

    // Global delegated clicks
    document.addEventListener("click", (e) => {
      const target = e.target.closest("button");
      if (!target) return;

      if (target.id === "gotoQueueAfterBulk") {
        state.statusFilter = "staff";
        switchTab("queue");
        return;
      }

      if (target.dataset.statusFilter) {
        state.statusFilter = target.dataset.statusFilter;
        renderQueueTab();
        return;
      }
      if (target.dataset.catFilter) {
        state.categoryFilter = target.dataset.catFilter;
        renderQueueTab();
        return;
      }
      if (target.dataset.selectTicket) {
        state.selectedTicketId = target.dataset.selectTicket;
        renderQueueTab();
        return;
      }
      if (target.dataset.sampleIdx !== undefined) {
        const s = CAMPUS_DATA.sampleMessages[Number(target.dataset.sampleIdx)];
        if (s) {
          document.getElementById("stuName").value = s.senderName;
          document.getElementById("stuEmail").value = s.senderEmail;
          document.getElementById("stuRoll").value = s.rollNo;
          document.getElementById("stuSubject").value = s.subject;
          document.getElementById("stuBody").value = s.body;
          showToast(`Loaded sample: ${s.label}`);
        }
        return;
      }
      if (target.dataset.removePhoto !== undefined) {
        state.pendingPhotos.splice(Number(target.dataset.removePhoto), 1);
        renderPhotoPreview();
        return;
      }
      if (target.dataset.jumpTicket) {
        const t = state.tickets.find((x) => x.id === target.dataset.jumpTicket);
        if (t) {
          state.selectedTicketId = t.id;
          state.categoryFilter = "all";
          state.statusFilter = t.isSpam ? "spam" : t.status === "auto_replied" ? "auto_replied" : "staff";
          switchTab("queue");
        }
        return;
      }
      if (target.dataset.openPhoto) {
        const [tid, idx] = target.dataset.openPhoto.split(":");
        const t = state.tickets.find((x) => x.id === tid);
        const att = t?.attachments?.[Number(idx)];
        if (att) openPhotoModal(att.name, att.dataUrl);
        return;
      }
      if (target.dataset.insertMissing) {
        const t = state.tickets.find((x) => x.id === target.dataset.insertMissing);
        const ed = document.getElementById("replyDraftEditor");
        if (t && ed) {
          ed.value = CAMPUS_TRIAGE.buildMissingInfoReply(t, getCategory(t.categoryId), state.settings);
          showToast("Missing-info request inserted into draft");
        }
        return;
      }
      if (target.dataset.sendReply) {
        const t = state.tickets.find((x) => x.id === target.dataset.sendReply);
        const ed = document.getElementById("replyDraftEditor");
        if (t && ed) {
          const text = ed.value.trim();
          if (!text) return showToast("Reply cannot be empty", "danger");
          t.sentReply = text;
          t.suggestedReply = text;
          t.sentAt = new Date().toISOString();
          t.status = "resolved";
          t.draftUsed = true;
          t.timeline.push({ text: `Staff approved & sent reply to ${t.senderEmail}`, time: t.sentAt });
          saveState();
          renderAll();
          showToast(`Reply sent & ${t.id} resolved`, "success");
        }
        return;
      }
      if (target.dataset.resolveOnly) {
        const t = state.tickets.find((x) => x.id === target.dataset.resolveOnly);
        if (t) {
          t.status = "resolved";
          t.sentAt = new Date().toISOString();
          t.timeline.push({ text: "Marked resolved by staff", time: t.sentAt });
          saveState();
          renderAll();
          showToast(`${t.id} marked resolved`, "success");
        }
        return;
      }
      if (target.dataset.reopenTicket) {
        const t = state.tickets.find((x) => x.id === target.dataset.reopenTicket);
        if (t) {
          t.status = "open";
          t.route = "staff";
          t.timeline.push({ text: "Reopened for staff follow-up", time: new Date().toISOString() });
          saveState();
          renderAll();
          showToast(`${t.id} reopened`);
        }
        return;
      }
      if (target.dataset.markSpam) {
        const t = state.tickets.find((x) => x.id === target.dataset.markSpam);
        if (t) {
          t.isSpam = true;
          t.status = "spam";
          t.route = "spam";
          t.timeline.push({ text: "Manually marked as Spam by staff", time: new Date().toISOString() });
          saveState();
          renderAll();
          showToast(`${t.id} moved to Spam`);
        }
        return;
      }
      if (target.dataset.restoreSpam) {
        const t = state.tickets.find((x) => x.id === target.dataset.restoreSpam);
        if (t) {
          t.isSpam = false;
          const refreshed = CAMPUS_TRIAGE.classifyHeuristic(t, state.categories, { ...state.settings, spamFilterEnabled: false }, t.id);
          Object.assign(t, {
            categoryId: refreshed.categoryId,
            urgency: refreshed.urgency,
            categoryReason: "Restored by staff",
            urgencyReason: refreshed.urgencyReason,
            assignedOwner: refreshed.assignedOwner,
            route: "staff",
            status: "open",
            suggestedReply: refreshed.suggestedReply
          });
          t.timeline.push({ text: "Restored from Spam to Staff Queue", time: new Date().toISOString() });
          saveState();
          renderAll();
          showToast(`${t.id} restored to queue`, "success");
        }
        return;
      }
      if (target.dataset.deleteTicket) {
        const id = target.dataset.deleteTicket;
        state.tickets = state.tickets.filter((x) => x.id !== id);
        if (state.selectedTicketId === id) state.selectedTicketId = null;
        saveState();
        renderAll();
        showToast(`Deleted ${id}`);
        return;
      }
      if (target.dataset.applyOverride) {
        const t = state.tickets.find((x) => x.id === target.dataset.applyOverride);
        if (t) {
          const newCatId = document.getElementById("overrideCatSelect").value;
          const newUrg = document.getElementById("overrideUrgSelect").value;
          const cat = getCategory(newCatId);
          t.categoryId = newCatId;
          t.urgency = newUrg;
          t.assignedOwner = newUrg === "critical" ? cat.criticalOwner : cat.staffOwner;
          t.categoryReason = "Manually reclassified by staff";
          t.urgencyReason = `Urgency set to ${newUrg.toUpperCase()} by staff`;
          t.suggestedReply = CAMPUS_TRIAGE.buildReplyDraft({
            category: cat,
            urgency: newUrg,
            ticketId: t.id,
            senderName: t.senderName,
            entities: t.entities || {},
            collegeName: state.settings.collegeName,
            hasPhoto: (t.attachments || []).length > 0
          });
          t.timeline.push({ text: `Staff reclassified to #${cat.priority} ${cat.shortName} • ${newUrg.toUpperCase()}`, time: new Date().toISOString() });
          saveState();
          renderAll();
          showToast(`${t.id} re-routed & draft refreshed`, "success");
        }
        return;
      }
      if (target.dataset.broadcastKey) {
        const cluster = getActiveClusters().find((c) => c.key === target.dataset.broadcastKey);
        if (!cluster) return;
        const msg = `Hello everyone,\n\nWe received multiple reports regarding ${cluster.label} and have escalated it as a priority incident to ${cluster.category.criticalOwner}.\n\nOur team is actively working on it and will post a follow-up update shortly. Thank you for your patience!\n\nRegards,\n${state.settings.collegeName} Support Team`;
        const nowIso = new Date().toISOString();
        cluster.items.forEach((t) => {
          t.sentReply = msg;
          t.suggestedReply = msg;
          t.sentAt = nowIso;
          t.status = "resolved";
          t.draftUsed = true;
          t.timeline.push({ text: `Resolved via Incident Broadcast Reply (${cluster.items.length} tickets)`, time: nowIso });
        });
        saveState();
        renderAll();
        showToast(`Broadcast reply sent to all ${cluster.items.length} students!`, "success");
        return;
      }
      if (target.dataset.moveCat) {
        const [catId, dir] = target.dataset.moveCat.split(":");
        const sorted = getSortedCategories();
        const idx = sorted.findIndex((c) => c.id === catId);
        const swapIdx = dir === "up" ? idx - 1 : idx + 1;
        if (idx >= 0 && swapIdx >= 0 && swapIdx < sorted.length) {
          const tmp = sorted[idx].priority;
          sorted[idx].priority = sorted[swapIdx].priority;
          sorted[swapIdx].priority = tmp;
          saveState();
          renderAll();
          showToast(`Priority order updated`);
        }
        return;
      }
      if (target.dataset.saveRule) {
        const catId = target.dataset.saveRule;
        const cat = state.categories.find((c) => c.id === catId);
        if (cat) {
          document.querySelectorAll(`[data-rule-field^="${catId}:"]`).forEach((inp) => {
            const [, field] = inp.dataset.ruleField.split(":");
            cat[field] = inp.value.trim();
          });
          saveState();
          renderAll();
          showToast(`Saved rules for ${cat.shortName}`, "success");
        }
        return;
      }
    });
  }

  // ---------- Init ----------
  function init() {
    if (!loadState()) seedInitialData();
    renderSamples();
    bindEvents();
    renderAll();
  }

  init();
})();

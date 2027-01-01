// Default configuration, SOP templates, and realistic seeded hackathon data

window.CAMPUS_DATA = (() => {
  // Clean SVG placeholder thumbnail representing a sample attached photo for pre-seeded Mess Hygiene ticket
  const sampleMessPhoto =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f1f5f9"/>
          <stop offset="100%" stop-color="#e2e8f0"/>
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#bg)"/>
      <rect x="24" y="24" width="592" height="352" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <circle cx="320" cy="185" r="96" fill="#f8fafc" stroke="#94a3b8" stroke-width="4"/>
      <circle cx="320" cy="185" r="76" fill="#fef3c7" opacity="0.75"/>
      <ellipse cx="295" cy="175" rx="22" ry="12" fill="#f59e0b" opacity="0.5"/>
      <ellipse cx="348" cy="195" rx="26" ry="14" fill="#d97706" opacity="0.4"/>
      <circle cx="315" cy="164" r="5" fill="#7f1d1d"/>
      <circle cx="323" cy="167" r="4" fill="#7f1d1d"/>
      <line x1="311" y1="160" x2="306" y2="155" stroke="#7f1d1d" stroke-width="2"/>
      <line x1="327" y1="163" x2="333" y2="159" stroke="#7f1d1d" stroke-width="2"/>
      <circle cx="319" cy="165" r="24" fill="none" stroke="#dc2626" stroke-width="3" stroke-dasharray="6 4"/>
      <rect x="44" y="44" width="176" height="32" rx="8" fill="#fef2f2" stroke="#fecaca"/>
      <text x="58" y="65" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="#dc2626">SAMPLE EVIDENCE PHOTO</text>
      <text x="320" y="318" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600" fill="#0f172a">Hostel Mess Hall B — Lunch Tray (Demo Attachment)</text>
      <text x="320" y="342" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#64748b">Upload any real photo in the Student Portal to test live previews</text>
    </svg>`);

  const sampleIdPhoto =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="380" viewBox="0 0 640 380">
      <rect width="640" height="380" fill="#f1f5f9"/>
      <rect x="110" y="65" width="420" height="250" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="110" y="65" width="420" height="58" rx="18" fill="#1e3a8a"/>
      <rect x="110" y="102" width="420" height="21" fill="#1e3a8a"/>
      <text x="140" y="100" font-family="system-ui, sans-serif" font-size="18" font-weight="700" fill="#ffffff">CAMPUS STUDENT ID (FOUND ITEM)</text>
      <rect x="140" y="150" width="96" height="118" rx="10" fill="#e2e8f0"/>
      <circle cx="188" cy="190" r="22" fill="#94a3b8"/>
      <path d="M154 256 C154 232, 222 232, 222 256" fill="#94a3b8"/>
      <rect x="260" y="160" width="180" height="18" rx="6" fill="#cbd5e1"/>
      <rect x="260" y="192" width="130" height="14" rx="5" fill="#e2e8f0"/>
      <rect x="260" y="218" width="160" height="14" rx="5" fill="#e2e8f0"/>
      <rect x="260" y="246" width="110" height="22" rx="6" fill="#dbeafe"/>
      <text x="272" y="261" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#1d4ed8">DEMO PHOTO</text>
      <text x="320" y="346" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" fill="#64748b">Found near Central Library Reading Room</text>
    </svg>`);

  const defaultSettings = {
    collegeName: "Starlight Academy",
    autoReplyNormal: true,
    spamFilterEnabled: true,
    geminiApiKey: "",
    geminiModel: "gemini-2.5-flash"
  };

  // Strict default priority order: 1 (highest) -> 5 (lowest)
  const defaultCategories = [
    {
      id: "mess",
      name: "Mess Food Safety & Hygiene",
      shortName: "Mess Hygiene",
      priority: 1,
      color: "#dc2626",
      bg: "#fef2f2",
      supportsPhoto: true,
      criticalOwner: "Mess Warden & Dean (Student Welfare)",
      staffOwner: "Mess Manager",
      slaCritical: "15 min",
      slaHigh: "2 hours",
      slaNormal: "24 hours",
      description: "Contaminated food, insects, spoiled meals, drinking water hygiene, and dining hall safety.",
      autoReplyTemplate:
        "Hello {{name}},\n\nThank you for sharing feedback with the Mess Committee. We have logged your note ({{ticketId}}) for our next daily quality check.\n\nIf you notice an immediate hygiene or safety hazard, please reply with the meal time, mess hall name, and a clear photo so the Warden can inspect right away.\n\nRegards,\n{{collegeName}} Mess Office",
      staffDraftTemplate:
        "Hello {{name}},\n\nThank you for alerting us immediately ({{ticketId}}). We take food safety very seriously and have escalated your report{{photoNote}} to the {{owner}} for an immediate kitchen inspection.\n\nIf you or any other student feels unwell, please visit the Campus Medical Center right away (24/7 Helpline: Ext. 108). We will share the inspection action taken shortly.\n\nRegards,\n{{owner}}\n{{collegeName}}"
    },
    {
      id: "exam",
      name: "Exam Hall Tickets",
      shortName: "Hall Tickets",
      priority: 2,
      color: "#7c3aed",
      bg: "#f5f3ff",
      supportsPhoto: false,
      criticalOwner: "Controller of Examinations (CoE)",
      staffOwner: "Exam Cell Desk",
      slaCritical: "20 min",
      slaHigh: "2 hours",
      slaNormal: "24 hours",
      description: "Missing hall tickets, download errors, wrong subject codes, photo mismatches, and room updates.",
      autoReplyTemplate:
        "Hello {{name}},\n\nHere is how to download your Exam Hall Ticket right away ({{ticketId}}):\n1. Log in to the Student Portal → Examinations → Admit Card.\n2. Confirm there are no pending library or fee holds.\n3. Clear browser cache or try an incognito window if the PDF fails to load.\n\nIf the issue continues or your exam is within 48 hours, reply with your Roll Number and Subject Code and our Exam Cell will assist you directly.\n\nRegards,\n{{collegeName}} Exam Cell",
      staffDraftTemplate:
        "Hello {{name}},\n\nWe have received your urgent Exam Hall Ticket request ({{ticketId}}) for Roll No. {{rollNo}} and escalated it to the {{owner}}.\n\nPlease bring your Student ID card and reply with your exam date, time, and subject code if not already attached so we can issue a verified provisional ticket before your exam.\n\nRegards,\n{{owner}}\n{{collegeName}}"
    },
    {
      id: "lostfound",
      name: "Lost and Found Issues",
      shortName: "Lost & Found",
      priority: 3,
      color: "#0284c7",
      bg: "#f0f9ff",
      supportsPhoto: true,
      criticalOwner: "Campus Security Chief",
      staffOwner: "Student Helpdesk & Lost/Found",
      slaCritical: "30 min",
      slaHigh: "4 hours",
      slaNormal: "24 hours",
      description: "Lost or found wallets, ID cards, phones, laptops, keys, lab coats, and hostel belongings.",
      autoReplyTemplate:
        "Hello {{name}},\n\nYour Lost & Found inquiry has been logged as {{ticketId}}.\n\nHow to check current items:\n- Visit the Security Desk (Main Gate, Block A) between 8:00 AM – 8:00 PM with your Student ID.\n- Found items are held for 30 days.\n\nReply with the item description, approximate time, and last seen location so we can match it quickly.\n\nRegards,\n{{collegeName}} Student Helpdesk",
      staffDraftTemplate:
        "Hello {{name}},\n\nWe have prioritized your Lost & Found report ({{ticketId}}) and alerted the {{owner}} to check CCTV logs and recent hand-ins around the reported location.\n\nIf this involves a lost Student ID, please keep a digital copy handy for entry while we process verification. We will notify you immediately once a match is found.\n\nRegards,\n{{owner}}\n{{collegeName}}"
    },
    {
      id: "fees",
      name: "Fee Receipts",
      shortName: "Fee Receipts",
      priority: 4,
      color: "#0f766e",
      bg: "#f0fdfa",
      supportsPhoto: true,
      criticalOwner: "Senior Accounts Officer",
      staffOwner: "Accounts & Fee Desk",
      slaCritical: "30 min",
      slaHigh: "4 hours",
      slaNormal: "24 hours",
      description: "Duplicate fee receipts, deducted payments without confirmation, scholarship adjustments, and refunds.",
      autoReplyTemplate:
        "Hello {{name}},\n\nYou can download your official Fee Receipt anytime ({{ticketId}}):\n1. Log in to the Student Portal → Finance → Payment History.\n2. Click 'Download PDF Receipt' next to the relevant semester.\n\nNote: Online payments typically reflect within 2–4 hours (up to 24 hours for NEFT/UPI). If money was deducted and no receipt appears after 24 hours, reply with your Transaction ID and payment screenshot.\n\nRegards,\n{{collegeName}} Accounts Office",
      staffDraftTemplate:
        "Hello {{name}},\n\nWe have escalated your Fee Receipt issue ({{ticketId}}, Roll No. {{rollNo}}) to the {{owner}} for manual bank reconciliation.\n\nPlease verify that your Transaction/UTR ID, payment date, and bank screenshot are attached. We will share your confirmed receipt once verified.\n\nRegards,\n{{owner}}\n{{collegeName}}"
    },
    {
      id: "wifi",
      name: "Hostel Wi-Fi Issues",
      shortName: "Hostel Wi-Fi",
      priority: 5,
      color: "#4f46e5",
      bg: "#eef2ff",
      supportsPhoto: false,
      criticalOwner: "Chief IT Admin",
      staffOwner: "IT Network Helpdesk",
      slaCritical: "30 min",
      slaHigh: "4 hours",
      slaNormal: "24 hours",
      description: "Slow Wi-Fi, login/captive portal failures, forgotten passwords, and hostel block outages.",
      autoReplyTemplate:
        "Hello {{name}},\n\nThanks for reaching out! Most Hostel Wi-Fi issues ({{ticketId}}) are fixed with these quick steps:\n1. Forget the network 'Starlight-Hostel-5G' and reconnect.\n2. Open http://wifi.starlight.edu in your browser and sign in with your Roll Number.\n3. Restart your device and make sure VPN / Private DNS is turned off.\n\nIf you still cannot connect, reply with your Hostel Block, Room Number, and whether your roommates are affected too.\n\nRegards,\n{{collegeName}} IT Helpdesk",
      staffDraftTemplate:
        "Hello {{name}},\n\nWe have flagged your Hostel Wi-Fi report ({{ticketId}}) for {{location}} and routed it to the {{owner}}.\n\nOur network team is checking the floor access point / router status and will update affected students once service is restored.\n\nRegards,\n{{owner}}\n{{collegeName}}"
    }
  ];

  // Quick-fill samples for the Student Portal demo
  const sampleMessages = [
    {
      label: "Insect in Mess Food",
      badge: "Critical #1",
      subject: "URGENT: Insect found in lunch sambar at Mess B",
      senderName: "Rohan Verma",
      senderEmail: "rohan.v@starlight.edu",
      rollNo: "22CS1042",
      body: "Today during lunch (1:15 PM) in Hostel Mess B, I found an insect inside my sambar bowl. Several students saw it and two friends already feel nauseous. Please inspect the kitchen immediately!"
    },
    {
      label: "Exam Tomorrow — No Ticket",
      badge: "Critical #2",
      subject: "Hall ticket missing for tomorrow morning's exam!",
      senderName: "Ananya Iyer",
      senderEmail: "ananya.iyer@starlight.edu",
      rollNo: "21EC0891",
      body: "My Data Structures exam is tomorrow at 9:00 AM and the portal says 'Hall ticket not generated'. I have zero pending fees. Please help urgently or I won't be allowed into the exam hall."
    },
    {
      label: "Lost Phone in Lab",
      badge: "High #3",
      subject: "Lost my black OnePlus phone in Computer Lab 3",
      senderName: "Karan Patel",
      senderEmail: "karan.p@starlight.edu",
      rollNo: "",
      body: "I accidentally left my black OnePlus phone near the back row of Computer Lab 3 around 3 PM today. It has a blue case. Please check with lab security!"
    },
    {
      label: "Fee Receipt Copy (Routine)",
      badge: "Normal #4",
      subject: "How to download my semester 4 fee receipt?",
      senderName: "Meera Nair",
      senderEmail: "meera.nair@starlight.edu",
      rollNo: "23ME0412",
      body: "Hi, I need a duplicate copy of my semester 4 fee receipt for my education loan application. Where can I download it from?"
    },
    {
      label: "Wi-Fi Outage Block B",
      badge: "High #5",
      subject: "Block B 3rd floor Wi-Fi completely down",
      senderName: "Siddharth Rao",
      senderEmail: "sid.rao@starlight.edu",
      rollNo: "22CS1188",
      body: "The Wi-Fi on Hostel Block B 3rd floor has been completely down since morning. Our entire floor cannot access the portal for tonight's assignment submission."
    },
    {
      label: "Obvious Spam",
      badge: "Spam",
      subject: "CONGRATULATIONS! Claim your FREE $500 Crypto Bonus Now",
      senderName: "Promo Rewards",
      senderEmail: "winner@free-bonus-xyz.biz",
      rollNo: "",
      body: "Click here immediately to claim your exclusive gift card and earn $2000/week working from your dorm! Limited time offer!!!"
    }
  ];

  // Rush wave injected via "Simulate Rush (+8 Messages)"
  const rushWave = [
    {
      subject: "Spoiled milk served at North Mess breakfast",
      senderName: "Priya Menon",
      senderEmail: "priya.m@starlight.edu",
      rollNo: "23BT0114",
      body: "The milk served at breakfast in North Mess today smelled sour and curdled. At least 10 students threw it away. Urgent health check needed."
    },
    {
      subject: "Wrong subject code printed on my hall ticket",
      senderName: "Arjun Desai",
      senderEmail: "arjun.d@starlight.edu",
      rollNo: "21CS0320",
      body: "My exam starts tomorrow afternoon and my hall ticket shows CS301 instead of CS305. Please fix this right away."
    },
    {
      subject: "Block B 2nd floor Wi-Fi dead — no internet",
      senderName: "Tanvi Joshi",
      senderEmail: "tanvi.j@starlight.edu",
      rollNo: "22EE0519",
      body: "No internet on Block B 2nd floor since 11 AM. Everyone in rooms 201-220 lost connection and router lights are red."
    },
    {
      subject: "Hostel Block B Wi-Fi not connecting for all roommates",
      senderName: "Nikhil Gupta",
      senderEmail: "nikhil.g@starlight.edu",
      rollNo: "22CS0971",
      body: "Block B Wi-Fi outage! My whole wing (room 214) keeps getting 'No Internet' error. Urgent since online quiz is tonight."
    },
    {
      subject: "Money deducted twice for hostel fee — no receipt",
      senderName: "Divya Kulkarni",
      senderEmail: "divya.k@starlight.edu",
      rollNo: "22IT0643",
      body: "I paid Rs. 42,000 via UPI yesterday (UTR 439281746512) and money was deducted twice, yet no fee receipt was generated. Deadline is today!"
    },
    {
      subject: "Where is the fee receipt download link?",
      senderName: "Harsh Sharma",
      senderEmail: "harsh.s@starlight.edu",
      rollNo: "24CE0098",
      body: "Hello office, can you please tell me how to get a copy of my paid tuition fee receipt for last semester?"
    },
    {
      subject: "How to reset hostel Wi-Fi password?",
      senderName: "Sneha Reddy",
      senderEmail: "sneha.r@starlight.edu",
      rollNo: "24EC0201",
      body: "I forgot my hostel wifi password on my new laptop. Please send steps to reconnect."
    },
    {
      subject: "FREE iPhone 16 Giveaway! Verify your student account",
      senderName: "Lucky Campus Winner",
      senderEmail: "noreply@win-prize-fast.xyz",
      rollNo: "",
      body: "Buy crypto now and claim your free lottery prize! Click this link immediately to double your cash!"
    }
  ];

  // Pre-seeded realistic tickets so dashboard looks impressive on first load
  function createSeedTickets() {
    const now = Date.now();
    const minsAgo = (m) => new Date(now - m * 60000).toISOString();
    return [
      {
        subject: "Found insect in dinner rice at Hostel Mess A",
        senderName: "Aarav Sharma",
        senderEmail: "aarav.s@starlight.edu",
        rollNo: "22CS1015",
        body: "There was a dead insect inside the rice served at Hostel Mess A dinner at 8:00 PM. Attached a photo for proof. Several students skipped dinner—please inspect urgently!",
        createdAt: minsAgo(12),
        attachments: [
          {
            name: "mess-a-dinner-evidence.png",
            type: "image/svg+xml",
            dataUrl: sampleMessPhoto,
            size: 14280
          }
        ]
      },
      {
        subject: "Exam tomorrow 9 AM — Hall ticket download error!",
        senderName: "Ishita Bose",
        senderEmail: "ishita.b@starlight.edu",
        rollNo: "21ME0409",
        body: "My Thermodynamics exam is tomorrow morning at 9 AM and the portal keeps showing 'Error 500: Hall ticket unavailable'. My attendance and fees are fully cleared. Please help immediately!",
        createdAt: minsAgo(28),
        attachments: []
      },
      {
        subject: "Found a Student ID card near Central Library",
        senderName: "Vikram Singh",
        senderEmail: "vikram.s@starlight.edu",
        rollNo: "23CE0217",
        body: "Found a student ID card on the 2nd floor reading table at Central Library about 30 minutes ago. Attached a photo so the owner can collect it.",
        createdAt: minsAgo(46),
        attachments: [
          {
            name: "found-student-id.png",
            type: "image/svg+xml",
            dataUrl: sampleIdPhoto,
            size: 11200
          }
        ]
      },
      {
        subject: "Payment deducted Rs. 65,000 — Fee receipt not generated",
        senderName: "Riya Malhotra",
        senderEmail: "riya.m@starlight.edu",
        rollNo: "22EE0731",
        body: "My semester tuition fee was deducted 2 days ago via net banking, but the portal still shows unpaid and deadline closes tomorrow. Transaction ID TXN99841255.",
        createdAt: minsAgo(64),
        attachments: []
      },
      {
        subject: "Block B Wi-Fi completely down since 2 PM",
        senderName: "Devansh Kapoor",
        senderEmail: "devansh.k@starlight.edu",
        rollNo: "22CS0844",
        body: "Entire Block B 3rd floor Wi-Fi is down. Neither my laptop nor roommates' phones can connect to Starlight-Hostel-5G. Assignment deadline is tonight!",
        createdAt: minsAgo(52),
        attachments: []
      },
      {
        subject: "No internet in Hostel Block B Room 308",
        senderName: "Pooja Hegde",
        senderEmail: "pooja.h@starlight.edu",
        rollNo: "22EC0611",
        body: "Hostel Block B Wi-Fi outage—all rooms on our corridor lost Wi-Fi after lunch. Please restart the access point soon.",
        createdAt: minsAgo(39),
        attachments: []
      },
      {
        subject: "Hostel Block B Wi-Fi keeps disconnecting for everyone",
        senderName: "Aditya Nair",
        senderEmail: "aditya.n@starlight.edu",
        rollNo: "",
        body: "The router in Block B 3rd floor keeps blinking red and nobody can load the LMS portal. Is there an outage?",
        createdAt: minsAgo(22),
        attachments: []
      },
      {
        subject: "Request copy of semester 2 fee receipt",
        senderName: "Kabir Das",
        senderEmail: "kabir.d@starlight.edu",
        rollNo: "23CS0504",
        body: "Hi team, I need a duplicate copy of my semester 2 fee receipt for scholarship documentation. How can I download it?",
        createdAt: minsAgo(95),
        attachments: []
      },
      {
        subject: "How to connect MacBook to hostel Wi-Fi?",
        senderName: "Neha Pillai",
        senderEmail: "neha.p@starlight.edu",
        rollNo: "24IT0132",
        body: "New student here—could you share the steps to connect my laptop to Starlight-Hostel-5G and reset my portal password?",
        createdAt: minsAgo(118),
        attachments: []
      },
      {
        subject: "Where is the Lost & Found office located?",
        senderName: "Raghavendra M",
        senderEmail: "raghav.m@starlight.edu",
        rollNo: "24ME0322",
        body: "Hello, I misplaced my lab coat yesterday. What are the Lost and Found timings so I can drop by and check?",
        createdAt: minsAgo(140),
        attachments: []
      },
      {
        subject: "URGENT: Win $10,000 crypto airdrop for students!!",
        senderName: "Fast Cash Club",
        senderEmail: "promo@easy-crypto-win.biz",
        rollNo: "",
        body: "Congratulations!! Click this link now to claim your FREE gift card and earn unlimited money working 10 minutes a day. Casino bonus included!",
        createdAt: minsAgo(75),
        attachments: []
      }
    ];
  }

  return {
    defaultSettings,
    defaultCategories,
    sampleMessages,
    rushWave,
    createSeedTickets
  };
})();

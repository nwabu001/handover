import type { CatchupDigest, HandoverContent, HandoverMeta } from "./schema.ts";

/**
 * The sample handover that ships with the app (slug "demo").
 * People, teams and links are fictional; links point at example.com.
 * The SQL seed in netlify/database/migrations is generated from this file
 * (see scripts/generate-demo-seed.ts) and a test checks they stay in sync.
 */

export const DEMO_SLUG = "demo";

export const DEMO_META: HandoverMeta = {
  title: "Payments team: Maya's winter handover",
  ownerName: "Maya Okafor",
  ownerRole: "Senior Product Manager",
  team: "Payments",
  awayFrom: "2026-12-19",
  returnOn: "2027-01-05",
  reachability:
    "Offline from Dec 19. For a real emergency (checkout down, money at risk), text Daniel first. He can reach me.",
};

export const DEMO_CONTENT: HandoverContent = {
  summary:
    "Checkout v3 is at 25% of traffic and needs one more go/no-go before it goes to 50% on Jan 6. Refund automation is on track. The card processor contract renewal is blocked on Legal, and the Q1 pricing test is waiting for Finance to sign off. Daniel is covering engineering questions and Priya covers anything customer-facing.",
  workstreams: [
    {
      id: "ws_checkout",
      name: "Checkout v3 rollout",
      status: "at_risk",
      summary:
        "New checkout is live for 25% of traffic. Conversion is up 1.8% but mobile Safari shows a 0.4% higher payment error rate. The 50% ramp is planned for Jan 6 if the error rate is back under 0.5% for three days.",
      cover: "Daniel Reyes",
      nextSteps: [
        "Watch the payment error dashboard each morning",
        "Hold the ramp at 25% unless Daniel signs off",
        "If errors pass 1% for an hour, switch the flag off and tell Daniel",
      ],
      links: [
        { label: "Rollout plan", url: "https://example.com/docs/checkout-v3-rollout" },
        { label: "Error dashboard", url: "https://example.com/dash/payments-errors" },
      ],
    },
    {
      id: "ws_refunds",
      name: "Refund automation",
      status: "on_track",
      summary:
        "Auto-approves refunds under $50 for customers in good standing. Handles 62% of refund tickets so far. Phase 2 (partial refunds) is in design.",
      cover: "Priya Shah",
      nextSteps: ["Review weekly false-positive report (Fridays)", "Share partial refund designs with Support by Dec 30"],
      links: [{ label: "Refund rules", url: "https://example.com/docs/refund-rules" }],
    },
    {
      id: "ws_contract",
      name: "Card processor contract renewal",
      status: "blocked",
      summary:
        "Current contract ends Jan 31. New terms save about 0.15% per transaction. Waiting on Legal to review the liability clause in section 9.",
      cover: "Tomás Lindqvist",
      nextSteps: ["Tomás chases Legal on Dec 22", "Do not sign anything before Legal approves section 9"],
      links: [{ label: "Contract tracker", url: "https://example.com/docs/processor-renewal" }],
    },
    {
      id: "ws_pricing",
      name: "Q1 pricing experiment",
      status: "waiting",
      summary:
        "Test of a lower fee for annual plans in two regions. Design and tracking are ready. Launch waits for Finance sign-off on the revenue model.",
      cover: "Tomás Lindqvist",
      nextSteps: ["Finance decision expected the week of Jan 5", "No launch before I'm back"],
      links: [],
    },
  ],
  openItems: [
    {
      id: "oi_safari",
      title: "Fix mobile Safari payment errors",
      detail: "Likely the 3-D Secure redirect. Fix is in review (PR by Lena). Needs QA on iOS 18 and 19.",
      owner: "Daniel Reyes",
      due: "Jan 5",
      priority: "high",
    },
    {
      id: "oi_support_macros",
      title: "Update support macros for new checkout",
      detail: "Three macros still mention the old 'Pay now' button.",
      owner: "Aisha Bello",
      due: "Dec 23",
      priority: "normal",
    },
    {
      id: "oi_fp_report",
      title: "Weekly refund false-positive report",
      detail: "Pull from the refunds dashboard every Friday and post in #payments.",
      owner: "Priya Shah",
      due: "Fridays",
      priority: "normal",
    },
    {
      id: "oi_q2_brief",
      title: "Q2 roadmap brief",
      detail: "Draft is 70% done. It can wait until I'm back.",
      owner: "Maya Okafor",
      due: "Jan 12",
      priority: "low",
    },
  ],
  decisions: [
    {
      id: "dc_ramp",
      topic: "Ramp checkout v3 to 50% on Jan 6?",
      context: "Depends on the Safari fix and three clean days under 0.5% errors.",
      decider: "Daniel Reyes",
      deadline: "Jan 6",
      recommendation: "Go only if the error rate is under 0.5% for Jan 3 to 5. Otherwise hold at 25% and wait for me.",
    },
    {
      id: "dc_holiday_freeze",
      topic: "Exception to the holiday code freeze for the Safari fix?",
      context: "The freeze runs Dec 20 to Jan 2. The fix is small and behind a flag.",
      decider: "Daniel Reyes",
      deadline: "Dec 20",
      recommendation: "Yes, if it ships behind the flag with QA sign-off.",
    },
  ],
  contacts: [
    {
      id: "ct_daniel",
      name: "Daniel Reyes",
      role: "Engineering lead, Payments",
      askAbout: "Checkout v3, the rollout flag, payment errors, anything that needs an engineering call",
      reach: "Slack @daniel, on call Dec 26 to Jan 2",
    },
    {
      id: "ct_priya",
      name: "Priya Shah",
      role: "Product designer",
      askAbout: "Refund automation, customer-facing copy, partial refund designs",
      reach: "Slack @priya",
    },
    {
      id: "ct_tomas",
      name: "Tomás Lindqvist",
      role: "Finance partner",
      askAbout: "Processor contract, pricing experiment, fees and revenue numbers",
      reach: "Email, back Dec 22",
    },
    {
      id: "ct_aisha",
      name: "Aisha Bello",
      role: "Support lead",
      askAbout: "Support macros, refund tickets, customer escalations",
      reach: "Slack #support-leads",
    },
  ],
  risks: [
    {
      id: "rk_ramp",
      risk: "Someone ramps checkout v3 early because conversion looks good.",
      mitigation: "The ramp needs Daniel's sign-off. The flag is locked at 25%.",
      level: "high",
    },
    {
      id: "rk_contract",
      risk: "Contract lapses on Jan 31 if Legal review slips.",
      mitigation: "Tomás has a 30-day extension letter ready as a fallback.",
      level: "medium",
    },
  ],
  resources: [
    { id: "rs_board", label: "Payments board", url: "https://example.com/board/payments", note: "Every ticket above lives here" },
    { id: "rs_runbook", label: "Checkout runbook", url: "https://example.com/docs/checkout-runbook", note: "How to switch the flag off" },
  ],
  faq: [
    {
      id: "fq_flag",
      q: "Who can change the checkout v3 flag?",
      a: "Daniel and the on-call engineer. Anyone can switch it off in an emergency using the runbook.",
    },
  ],
};

export const DEMO_QUESTIONS: Array<{
  asker: string;
  question: string;
  answer: string;
  coverage: "covered" | "partial" | "not_covered";
  referTo: string;
  hoursAfterStart: number;
}> = [
  {
    asker: "Lena",
    question: "Can we ship the Safari fix during the code freeze?",
    answer:
      "Yes, if it ships behind the flag and has QA sign-off. Maya recommends the exception, and Daniel Reyes makes the call.",
    coverage: "covered",
    referTo: "Daniel Reyes",
    hoursAfterStart: 20,
  },
  {
    asker: "Sam (Support)",
    question: "A customer wants a $120 refund. Does the automation handle it?",
    answer:
      "No. Automation only approves refunds under $50. Larger refunds go through the normal process; Aisha Bello can help with escalations.",
    coverage: "covered",
    referTo: "Aisha Bello",
    hoursAfterStart: 70,
  },
  {
    asker: "Jordan",
    question: "What's the budget for the pricing experiment ads?",
    answer: "The handover doesn't cover an ad budget. Tomás Lindqvist owns the pricing experiment numbers, so he's the best person to ask.",
    coverage: "not_covered",
    referTo: "Tomás Lindqvist",
    hoursAfterStart: 150,
  },
  {
    asker: "Daniel",
    question: "Error rate was 0.45% Jan 3 to 5. Are we good to go to 50%?",
    answer:
      "That meets Maya's condition of three days under 0.5%, so the handover says go to 50% on Jan 6. Daniel Reyes makes the final call.",
    coverage: "covered",
    referTo: "Daniel Reyes",
    hoursAfterStart: 380,
  },
];

export const DEMO_CATCHUP: Omit<CatchupDigest, "generatedAt"> = {
  headline: "4 questions while you were away. One wasn't covered by your handover.",
  bullets: [
    "Lena asked about shipping the Safari fix during the freeze. Answered from your recommendation.",
    "Support checked the $50 refund limit. Covered.",
    "Daniel confirmed three clean days and asked about the 50% ramp. The handover said go.",
    "Jordan asked about an ad budget for the pricing test. Not in your handover.",
  ],
  followUps: [
    "Confirm with Daniel that the ramp to 50% happened on Jan 6.",
    "Tell Jordan whether the pricing test has an ad budget.",
  ],
  questionCount: 4,
};

/** Messy notes that the "Use sample notes" button fills in on the create page. */
export const SAMPLE_NOTES = `ooo dec 19 - jan 5!! stuff ppl need while i'm gone:

checkout v3 - at 25% traffic. conv up ~1.8% but mobile safari errors +0.4%, prob 3DS redirect. Lena has a PR, needs QA on ios 18/19. plan = go to 50% jan 6 ONLY if errors <0.5% for 3 days. daniel decides. if errors >1% for an hour kill the flag (runbook: https://example.com/docs/checkout-runbook) + ping daniel
- freeze is dec 20-jan 2, i'm ok w/ exception for safari fix if behind flag + QA

refunds automation: fine. auto approves <$50 good-standing customers, ~62% of tickets. priya owns while im out. partial refunds designs to support by dec 30. fri false positive report -> #payments

processor contract!! ends jan 31. legal still reviewing section 9 liability. tomas chasing them dec 22. DON'T sign before legal ok. he has 30 day extension letter as backup

pricing test (annual plan discount, 2 regions) ready but waiting finance signoff. no launch till i'm back pls

aisha - support macros still say "pay now", 3 of them, by dec 23
q2 roadmap brief 70% done, can wait

who: daniel reyes eng lead (on call dec 26-jan 2, slack @daniel), priya shah design, tomas lindqvist finance (email, back dec 22), aisha bello support lead #support-leads
board: https://example.com/board/payments
emergencies only: text daniel, he can reach me`;

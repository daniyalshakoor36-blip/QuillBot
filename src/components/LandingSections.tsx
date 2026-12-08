import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ToolId } from "../types/quill";
import type { AuthMode } from "./Header";
import { TOOL_ITEMS } from "./Sidebar";
import { QuillLogo } from "./QuillLogo";

interface LandingSectionsProps {
  onSelectTool: (tool: ToolId) => void;
  onOpenAdmin: () => void;
  onOpenAuth: (mode: AuthMode) => void;
}

const TOOL_DESCRIPTIONS: Record<ToolId, { summary: string; benefit: string }> = {
  paraphraser: {
    summary:
      "Rewrite sentences or full paragraphs across 9 distinct modes with a live synonym slider and freeze-word locking.",
    benefit: "Precision vocabulary control",
  },
  grammar: {
    summary:
      "Catch subtle grammar slips, spelling typos, and punctuation mistakes across US, UK, Canadian, and Australian English.",
    benefit: "One-click Fix All",
  },
  detector: {
    summary:
      "Inspect drafts sentence-by-sentence for repetitive phrasing, uniform cadence, and synthetic transitions.",
    benefit: "Transparent sentence breakdown",
  },
  humanizer: {
    summary:
      "Turn stiff, formulaic prose into natural, readable writing with varied sentence rhythm and active voice.",
    benefit: "Four authentic voice styles",
  },
  summarizer: {
    summary:
      "Distill long articles, research papers, and meeting notes into scannable bullet points or concise executive paragraphs.",
    benefit: "Keyword-focused condensation",
  },
  translator: {
    summary:
      "Translate cleanly across 16+ global languages including English, Urdu, Arabic, Spanish, French, and German.",
    benefit: "Tone-aware localization",
  },
  citation: {
    summary:
      "Auto-format accurate bibliography and in-text citations in APA 7th, MLA 9th, Chicago, Harvard, and IEEE.",
    benefit: "Auto-cite from URL or title",
  },
};

const WORKFLOWS = [
  {
    id: "students",
    label: "Students & Researchers",
    headline: "Clarify complex arguments and format sources without friction",
    before:
      "The researchers did a lot of work to show that the climate changes quickly and this makes farming harder for people in dry regions.",
    after:
      "Empirical findings demonstrate that accelerating climate shifts significantly disrupt agricultural productivity across arid regions.",
    modeUsed: "Academic Mode + APA 7th Citation",
  },
  {
    id: "writers",
    label: "Content Writers",
    headline: "Refresh repetitive drafts and find stronger phrasing in seconds",
    before:
      "Good headlines are really important because they help readers decide if they want to read the rest of your blog post or leave.",
    after:
      "Compelling headlines earn immediate attention, guiding readers straight into the heart of your article.",
    modeUsed: "Creative Mode + Synonym Popover",
  },
  {
    id: "business",
    label: "Business Teams",
    headline: "Keep executive emails concise, polite, and free of typos",
    before:
      "Hey just checking in again to see if you guys had a chance to look over the proposal we sent over last Tuesday?",
    after:
      "I am following up on the proposal shared last Tuesday—please let me know once your team has had a chance to review it.",
    modeUsed: "Formal Mode + Grammar Checker",
  },
  {
    id: "multilingual",
    label: "Multilingual Writers",
    headline: "Write naturally in any dialect or translate across borders",
    before:
      "We are very happy for welcoming you to our platform and we hope it makes your daily writing job much more easy.",
    after:
      "We are delighted to welcome you to our platform and hope it simplifies your daily writing workflow.",
    modeUsed: "Fluency Mode + Translator",
  },
];

const FAQS = [
  {
    q: "How does the Synonym Slider work in the Paraphraser?",
    a: "Moving the Synonyms slider from 1 to 4 controls how aggressively vocabulary and sentence structure are varied. Lower levels stay closer to your original phrasing, while higher levels introduce richer synonyms and deeper restructuring.",
  },
  {
    q: "What are Frozen Words and how do I use them?",
    a: "Frozen Words lock specific brand names, technical terms, or quotes so the Paraphraser keeps them verbatim. You can add terms in the Freeze bar or click any word in the output popover and select Freeze.",
  },
  {
    q: "Can I click individual words in the paraphrased output?",
    a: "Yes. Clicking any word in the right output pane opens a contextual synonym menu where you can swap that word in one click or rephrase the entire surrounding sentence.",
  },
  {
    q: "Which citation formats are supported?",
    a: "The Citation Generator formats both bibliography entries and in-text citations in APA 7th, MLA 9th, Chicago 17th, Harvard, and IEEE styles, with smart auto-fill from a URL, DOI, or title.",
  },
];

export function LandingSections({ onSelectTool, onOpenAdmin, onOpenAuth }: LandingSectionsProps) {
  const [activeWorkflow, setActiveWorkflow] = useState(WORKFLOWS[0].id);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const currentFlow =
    WORKFLOWS.find((w) => w.id === activeWorkflow) ?? WORKFLOWS[0];

  const jumpToTool = (tool: ToolId) => {
    onSelectTool(tool);
    document.getElementById("workbench-root")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="mt-16 space-y-20">
      {/* Section 1: Complete Writing Suite */}
      <section aria-labelledby="suite-heading" className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="max-w-2xl mb-10">
          <h2
            id="suite-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1E242B] dark:text-white text-balance"
          >
            Every writing tool you need in one distraction-free workspace
          </h2>
          <p className="mt-2.5 text-base text-[#4A5568] dark:text-[#A0AEC0] leading-relaxed">
            Switch seamlessly between rewriting, proofreading, summarizing, translating, and citing without losing your draft.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {TOOL_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const details = TOOL_DESCRIPTIONS[item.id];
            const isHeroSpan = idx === 0;
            return (
              <div
                key={item.id}
                className={`p-6 rounded-xl bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] flex flex-col justify-between gap-5 ${
                  isHeroSpan ? "md:col-span-2 lg:col-span-2" : ""
                }`}
              >
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-white ${item.accentBg}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-[#1E242B] dark:text-white">
                        {item.label}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {details.benefit}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-[#4A5568] dark:text-[#A0AEC0] leading-relaxed">
                    {details.summary}
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => jumpToTool(item.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#499557] dark:text-[#6EE787] hover:underline cursor-pointer"
                  >
                    <span>Open {item.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Audience Workflow Showcase */}
      <section aria-labelledby="workflow-heading" className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-2xl p-6 sm:p-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-[#E5E9EC] dark:border-[#242D37]">
            <div>
              <h2
                id="workflow-heading"
                className="text-2xl font-bold tracking-tight text-[#1E242B] dark:text-white text-balance"
              >
                Designed for how you actually write
              </h2>
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
                Compare real before-and-after transformations across modes.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-[#F1F5F9] dark:bg-[#1C252F]">
              {WORKFLOWS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setActiveWorkflow(w.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    activeWorkflow === w.id
                      ? "bg-white dark:bg-[#131920] text-[#499557] dark:text-[#6EE787] shadow-xs"
                      : "text-[#4A5568] dark:text-[#A0AEC0] hover:text-[#1E242B] dark:hover:text-white"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="text-xs font-semibold text-[#499557] dark:text-[#6EE787]">
                {currentFlow.modeUsed}
              </div>
              <h3 className="text-xl font-bold text-[#1E242B] dark:text-white leading-snug">
                {currentFlow.headline}
              </h3>
              <button
                type="button"
                onClick={() => jumpToTool("paraphraser")}
                className="inline-flex items-center gap-2 mt-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#499557] hover:bg-[#3B8249] text-white cursor-pointer"
              >
                <span>Try in Paraphraser</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#F8FAFB] dark:bg-[#161D25] border border-[#E5E9EC] dark:border-[#242D37]">
                <div className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] mb-2">
                  Original Draft
                </div>
                <p className="text-sm leading-relaxed text-[#4A5568] dark:text-[#CBD5E1]">
                  {currentFlow.before}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#ECFDF3]/60 dark:bg-[#15281D] border border-[#499557]/30">
                <div className="text-xs font-semibold text-[#2E6F3A] dark:text-[#6EE787] mb-2">
                  Refined Output
                </div>
                <p className="text-sm leading-relaxed text-[#1E242B] dark:text-white font-medium">
                  {currentFlow.after}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: FAQ Accordion */}
      <section aria-labelledby="faq-heading" className="max-w-[900px] mx-auto px-4 sm:px-6">
        <h2
          id="faq-heading"
          className="text-2xl font-bold tracking-tight text-[#1E242B] dark:text-white text-center mb-8"
        >
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-[#E5E9EC] dark:divide-[#242D37] border-y border-[#E5E9EC] dark:border-[#242D37]">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 text-left text-sm sm:text-base font-semibold text-[#1E242B] dark:text-white cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-[#64748B] transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2.5 text-sm text-[#4A5568] dark:text-[#A0AEC0] leading-relaxed pr-6">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-[#E5E9EC] dark:border-[#242D37] bg-white dark:bg-[#131920] py-10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <QuillLogo className="w-6 h-6" />
            <span className="text-base font-bold font-display text-[#1E242B] dark:text-white">
              QuillBot
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {TOOL_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpToTool(item.id)}
                className="hover:text-[#499557] transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onOpenAuth("signin");
                document.getElementById("workbench-root")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="hover:text-[#499557] transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenAuth("signup");
                document.getElementById("workbench-root")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="hover:text-[#499557] transition-colors cursor-pointer"
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenAuth("register");
                document.getElementById("workbench-root")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="hover:text-[#499557] transition-colors cursor-pointer"
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenAdmin();
                document.getElementById("workbench-root")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="hover:text-[#499557] transition-colors cursor-pointer"
            >
              Admin
            </button>
          </div>

          <p className="text-xs text-[#94A3B8] dark:text-[#64748B]">
            © {new Date().getFullYear()} QuillBot Writing Workbench
          </p>
        </div>
      </footer>
    </div>
  );
}

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Search, Bell, LayoutDashboard, Users, BriefcaseBusiness, FileText, HeartPulse, ScanLine, Scale, Megaphone, FolderOpen, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const features = [
  { icon: Users, title: "Client Management", desc: "Intake, CRM, and client portal" },
  { icon: BriefcaseBusiness, title: "Case Operations", desc: "Matters, interrogatories, and deadlines" },
  { icon: HeartPulse, title: "Medical Technology", desc: "Medical records, MRI/DICOM, and provider access" },
  { icon: FileText, title: "Document Intelligence", desc: "Secure documents and AI-powered processing" },
  { icon: Scale, title: "Legal Intelligence", desc: "Legal research and AI legal assistant" },
  { icon: Megaphone, title: "Firm Growth", desc: "Marketing automation, video, and reputation" },
];

const navItems: { label: string; icon: LucideIcon }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Clients & Intake", icon: Users },
  { label: "Cases & Matters", icon: BriefcaseBusiness },
  { label: "Documents", icon: FolderOpen },
  { label: "Medical Records", icon: HeartPulse },
  { label: "MRI / DICOM Viewer", icon: ScanLine },
  { label: "Legal Research", icon: Scale },
  { label: "Marketing", icon: Megaphone },
];

export default function PlatformPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#05080d] text-[#edf2f8] selection:bg-[#00305b]">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_65%,rgba(0,48,91,0.22),transparent_48%)]" />
      <header className="relative z-10 mx-auto flex max-w-[1440px] items-center justify-between px-6 py-7 lg:px-12">
        <Link href="/" className="flex items-center gap-3">
          <span className="text-[25px] font-semibold tracking-[.12em]">
            GOC<span className="font-light"> LEGAL</span>
          </span>
          <span className="hidden border-l border-white/15 pl-3 text-[10px] tracking-[.24em] text-slate-400 sm:block">LEGAL TECHNOLOGY PLATFORM</span>
        </Link>
        <nav className="hidden items-center gap-9 text-[13px] text-slate-300 lg:flex">
          <Link href="#platform" className="transition hover:text-white">
            Platform
          </Link>
          <Link href="#solutions" className="transition hover:text-white">
            Solutions
          </Link>
          <Link href="#about" className="transition hover:text-white">
            About
          </Link>
        </nav>
        <div className="flex items-center gap-5">
          <Link href="/login" className="text-sm text-slate-300 transition hover:text-white">
            Log In
          </Link>
          <Link
            href="/request-demo"
            className="rounded-full border border-[#47749b]/40 bg-gradient-to-b from-[#173b5d]/80 to-[#0b1b2c]/90 px-5 py-2.5 text-sm text-white shadow-[0_0_24px_rgba(0,48,91,.18)] transition hover:border-[#6594bd]/60 hover:from-[#204a70]"
          >
            Request a Demo
          </Link>
        </div>
      </header>

      <section id="platform" className="relative z-10 mx-auto flex max-w-[1440px] flex-col items-center px-6 pb-10 pt-20 text-center lg:pt-24">
        <div className="mb-7 flex items-center gap-3 rounded-full border border-white/[.06] bg-white/[.025] px-5 py-2 text-[10px] tracking-[.28em] text-slate-300">
          <span className="h-1.5 w-1.5 rounded-full bg-[#4b83b5] shadow-[0_0_12px_#4b83b5]" /> GOC LEGAL PLATFORM
        </div>
        <h1 className="max-w-4xl text-5xl font-light leading-[1.13] tracking-[-.045em] sm:text-6xl lg:text-[76px]">
          Technology that powers <span className="bg-gradient-to-r from-slate-300 via-white to-slate-500 bg-clip-text text-transparent">modern law firms.</span>
        </h1>
        <p className="mt-7 max-w-2xl text-base font-light leading-8 text-slate-400 sm:text-lg">
          A unified legal technology platform to manage clients, cases, medical evidence, documents, and firm operations — all in one secure workspace.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/request-demo"
            className="group flex items-center gap-3 rounded-full border border-[#47749b]/40 bg-gradient-to-b from-[#17436b] to-[#08213a] px-7 py-3.5 text-sm shadow-[0_4px_30px_rgba(0,48,91,.2)] transition hover:brightness-125"
          >
            Request a Demo <ArrowRight size={16} className="transition group-hover:translate-x-1" />
          </Link>
          <Link href="/login" className="rounded-full px-7 py-3.5 text-sm text-slate-300 transition hover:text-white">
            Log In
          </Link>
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-[1240px] px-5 pb-12 pt-12 sm:px-8">
        <div className="absolute left-1/2 top-16 h-56 w-[75%] -translate-x-1/2 rounded-full bg-[#00305b]/20 blur-[100px]" />
        <div className="relative overflow-hidden rounded-[22px] border border-white/[.09] bg-gradient-to-br from-[#101a27] via-[#080e16] to-[#050a11] p-3 shadow-[0_25px_100px_rgba(0,0,0,.55),0_0_55px_rgba(0,48,91,.12)] sm:p-5">
          <div className="flex min-h-[390px]">
            <aside className="hidden w-[205px] shrink-0 border-r border-white/[.055] p-4 md:block">
              <div className="mb-10 text-lg font-semibold tracking-wide">
                GOC<span className="font-light"> LEGAL</span>
              </div>
              <div className="space-y-2 text-[12px] text-slate-400">
                {navItems.map(({ label, icon: Icon }, i) => (
                  <div key={label} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${i === 0 ? "bg-[#16314b]/65 text-white" : "hover:bg-white/[.025]"}`}>
                    <Icon size={15} />
                    {label}
                  </div>
                ))}
              </div>
            </aside>
            <div className="min-w-0 flex-1 p-3 sm:p-6 lg:p-8">
              <div className="flex items-center gap-4">
                <div className="flex flex-1 items-center gap-3 rounded-lg bg-white/[.035] px-4 py-3 text-xs text-slate-500">
                  <Search size={15} /> Search clients, cases, documents...
                </div>
                <Bell size={17} className="text-slate-400" />
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[.07] text-xs text-slate-300">JD</div>
              </div>
              <div className="mt-9">
                <p className="text-xl font-light tracking-tight sm:text-2xl">Good morning, GOC Legal</p>
                <p className="mt-1 text-xs text-slate-500">Here's what's happening in your workspace today.</p>
              </div>
              <div className="mt-8 grid grid-cols-2 gap-5 lg:grid-cols-4">
                {[
                  ["128", "Active Cases"],
                  ["246", "Active Clients"],
                  ["12", "Pending Intake"],
                  ["08", "Tasks Due"],
                ].map(([value, label]) => (
                  <div key={label} className="border-l border-white/[.09] pl-4">
                    <p className="text-2xl font-light tracking-tight text-slate-100">{value}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-9 grid gap-8 lg:grid-cols-[1.3fr_1fr]">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <p className="text-sm text-slate-300">Recent Activity</p>
                    <span className="text-[11px] text-slate-500">
                      View all <ArrowUpRight className="ml-1 inline" size={12} />
                    </span>
                  </div>
                  {[
                    ["New client intake received", "Client Management", "10m ago"],
                    ["Medical records uploaded", "Medical Technology", "1h ago"],
                    ["Interrogatories completed", "Case Operations", "Yesterday"],
                  ].map(([a, b, c]) => (
                    <div key={a} className="flex items-center justify-between border-t border-white/[.055] py-4">
                      <div>
                        <p className="text-xs text-slate-200">{a}</p>
                        <p className="mt-1 text-[10px] text-slate-500">{b}</p>
                      </div>
                      <span className="text-[10px] text-slate-500">{c}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="mb-4 text-sm text-slate-300">Quick Access</p>
                  {["New Client", "Create New Case", "Upload Documents", "Open MRI Viewer"].map((a, i) => (
                    <div key={a} className="flex items-center gap-3 border-t border-white/[.055] py-4 text-xs text-slate-400">
                      <span className="text-slate-500">
                        {[<Users key="u" size={15} />, <BriefcaseBusiness key="b" size={15} />, <FileText key="f" size={15} />, <ScanLine key="s" size={15} />][i]}
                      </span>
                      {a}
                      <ArrowUpRight className="ml-auto text-slate-600" size={13} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#568ab7]/50 to-transparent" />
        </div>
        <p className="mt-4 text-center text-[10px] tracking-wide text-slate-600">A unified workspace for every part of your law firm.</p>
      </section>

      <section id="solutions" className="relative z-10 mx-auto grid max-w-[1400px] grid-cols-2 gap-x-6 gap-y-10 px-7 py-16 sm:grid-cols-3 lg:grid-cols-6 lg:px-12">
        {features.map(({ icon: Icon, title, desc }) => (
          <div key={title} className="group text-center">
            <Icon size={25} strokeWidth={1.25} className="mx-auto mb-5 text-slate-400 transition group-hover:text-blue-300" />
            <h2 className="text-[13px] font-medium text-slate-200">{title}</h2>
            <p className="mx-auto mt-2 max-w-[175px] text-[11px] leading-5 text-slate-500">{desc}</p>
          </div>
        ))}
      </section>

      <section id="about" className="relative z-10 mx-auto max-w-5xl border-t border-white/[.055] px-6 py-20 text-center">
        <p className="text-[10px] tracking-[.3em] text-slate-500">BUILT FOR MODERN LAW FIRMS</p>
        <h2 className="mt-5 text-3xl font-light tracking-tight text-slate-200 sm:text-4xl">A complete legal technology ecosystem.</h2>
        <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-500">
          Everything your firm needs to manage its practice, serve its clients, and operate with confidence — connected in one platform.
        </p>
      </section>

      <footer className="relative z-10 border-t border-white/[.05] px-6 py-8 text-center text-[11px] text-slate-600">© {new Date().getFullYear()} GOC Legal Technology. All rights reserved.</footer>
    </main>
  );
}

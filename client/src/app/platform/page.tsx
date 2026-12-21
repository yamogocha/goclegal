import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Search,
  Bell,
  LayoutDashboard,
  Users,
  BriefcaseBusiness,
  FileText,
  HeartPulse,
  ScanLine,
  Scale,
  Megaphone,
  FolderOpen,
  Stethoscope,
  BrainCircuit,
  Workflow,
  ShieldCheck,
  MonitorSmartphone,
  Video,
  MessageSquare,
  Database,
  Globe,
  Check,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const features: { icon: LucideIcon; title: string; desc: string }[] = [
  { icon: Users, title: "Client Management", desc: "Digital intake, CRM, secure client portals, and communication." },
  { icon: BriefcaseBusiness, title: "Case Operations", desc: "Case workflows, interrogatories, deadlines, and automation." },
  { icon: HeartPulse, title: "Medical Technology", desc: "Medical records, MRI/DICOM imaging, and doctor portal." },
  { icon: FileText, title: "Document Intelligence", desc: "Centralized documents, evidence, and intelligent workflows." },
  { icon: Scale, title: "Legal Intelligence", desc: "Legal research and AI-assisted legal workflows." },
  { icon: Megaphone, title: "Firm Growth", desc: "Video marketing, social publishing, and reputation management." },
];

const differentiators: { number: string; icon: LucideIcon; title: string; desc: string; items: string[] }[] = [
  {
    number: "01",
    icon: Stethoscope,
    title: "Medical Technology, Built Into Legal Workflows",
    desc: "Connect medical evidence and legal operations through a dedicated medical technology environment. Manage records, review imaging, and collaborate with authorized medical providers.",
    items: ["MRI / DICOM image viewing", "Medical records management", "Dedicated doctor portal", "Medical evidence organization"],
  },
  {
    number: "02",
    icon: MonitorSmartphone,
    title: "A Better Experience for Every Client",
    desc: "Give clients a dedicated digital experience from initial intake through case progression. Reduce manual follow-ups and make communication and document sharing part of the workflow.",
    items: ["Digital client intake", "Individual client portals", "Secure document sharing", "Client communications and updates"],
  },
  {
    number: "03",
    icon: BrainCircuit,
    title: "Intelligent Legal Operations",
    desc: "Bring legal workflows, documents, research, and automation together. Reduce repetitive administrative work and give your team a more connected way to operate.",
    items: ["Interrogatories and document workflows", "AI-assisted legal tools", "Legal research capabilities", "Automated case-related processes"],
  },
  {
    number: "04",
    icon: Megaphone,
    title: "Technology That Helps Firms Grow",
    desc: "Extend beyond internal legal operations with tools designed to help law firms build visibility, communicate with audiences, and manage their online presence.",
    items: ["Marketing automation", "AI video and B-roll workflows", "Social media publishing", "Google review workflows"],
  },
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

const activity = [
  { title: "New client intake received", category: "Client Management", time: "10m ago" },
  { title: "Medical records uploaded", category: "Medical Technology", time: "1h ago" },
  { title: "Interrogatories completed", category: "Case Operations", time: "Yesterday" },
];

const quickActions = [
  { title: "New Client", icon: Users },
  { title: "Create New Case", icon: BriefcaseBusiness },
  { title: "Upload Documents", icon: FileText },
  { title: "Open MRI Viewer", icon: ScanLine },
];

export default function PlatformPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#05080d] text-[#edf2f8] selection:bg-[#00305b]">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_55%,rgba(0,48,91,0.20),transparent_52%)]" />
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[650px] bg-[radial-gradient(ellipse_at_50%_0%,rgba(0,48,91,0.12),transparent_65%)]" />

      {/* NAVIGATION */}
      <header className="relative z-10 mx-auto flex max-w-[1440px] items-center justify-between px-6 py-7 lg:px-12">
        <Link href="/" className="flex items-center gap-3">
          <span className="whitespace-nowrap text-2xl font-semibold tracking-[.10em]">
            GOC<span className="font-light"> LEGAL</span>
          </span>
          <span className="hidden border-l border-white/15 pl-4 font-montserrat text-base tracking-wide text-slate-400 sm:block">LEGAL TECHNOLOGY PLATFORM</span>
        </Link>
        <nav className="hidden items-center gap-9 font-montserrat text-base text-slate-300 lg:flex">
          <Link href="#platform" className="transition hover:text-white">
            Platform
          </Link>
          <Link href="#solutions" className="transition hover:text-white">
            Solutions
          </Link>
          <Link href="#difference" className="transition hover:text-white">
            What Sets Us Apart
          </Link>
          <Link href="#about" className="transition hover:text-white">
            About
          </Link>
        </nav>
        <div className="flex items-center gap-4 sm:gap-6">
          <Link href="/login" className="font-montserrat text-base text-slate-300 transition hover:text-white">
            Log In
          </Link>
          <Link
            href="/request-demo"
            className="rounded-full bg-gradient-to-b from-[#173b5d] to-[#0b1b2c] px-5 py-3 font-montserrat text-base font-medium text-white shadow-[0_0_24px_rgba(0,48,91,.20)] transition hover:brightness-125"
          >
            Request a Demo
          </Link>
        </div>
      </header>

      {/* HERO */}
      <section id="platform" className="relative z-10 mx-auto flex max-w-[1440px] flex-col items-center px-6 pb-10 pt-24 text-center lg:pt-28">
        <div className="mb-8 flex items-center gap-3 rounded-full border border-white/[.06] bg-white/[.025] px-5 py-3 font-montserrat text-base tracking-[.16em] text-slate-300">
          <span className="h-2 w-2 rounded-full bg-[#4b83b5] shadow-[0_0_12px_#4b83b5]" />
          GOC LEGAL TECHNOLOGY
        </div>
        <h1 className="max-w-5xl text-5xl font-light leading-[1.13] tracking-[-.045em] sm:text-6xl lg:text-[76px]">
          More than case management. <span className="bg-gradient-to-r from-slate-300 via-white to-slate-500 bg-clip-text text-transparent">A complete legal technology ecosystem.</span>
        </h1>
        <p className="mt-8 max-w-3xl font-montserrat text-base leading-8 text-slate-400 sm:text-lg">
          From client intake and case operations to medical imaging, legal intelligence, and firm growth — bring the technology your law firm needs into one connected platform.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-5">
          <Link
            href="/request-demo"
            className="group flex items-center gap-3 rounded-full bg-gradient-to-b from-[#17436b] to-[#08213a] px-8 py-4 font-montserrat text-base font-medium text-white shadow-[0_4px_30px_rgba(0,48,91,.22)] transition hover:brightness-125"
          >
            Explore the Platform <ArrowRight size={18} className="transition group-hover:translate-x-1" />
          </Link>
          <Link href="/login" className="rounded-full px-8 py-4 font-montserrat text-base font-medium text-slate-300 transition hover:text-white">
            Log In
          </Link>
        </div>
        <div className="mt-12 flex flex-wrap justify-center gap-x-8 gap-y-4 font-montserrat text-base text-slate-500">
          <span className="flex items-center gap-2">
            <Check size={17} className="text-slate-400" /> Legal Operations
          </span>
          <span className="flex items-center gap-2">
            <Check size={17} className="text-slate-400" /> Medical Technology
          </span>
          <span className="flex items-center gap-2">
            <Check size={17} className="text-slate-400" /> Intelligent Workflows
          </span>
        </div>
      </section>

      {/* DASHBOARD PREVIEW */}
      <section className="relative z-10 mx-auto max-w-[1240px] px-5 pb-24 pt-14 sm:px-8">
        <div className="absolute left-1/2 top-20 h-64 w-[75%] -translate-x-1/2 rounded-full bg-[#00305b]/20 blur-[110px]" />
        <div className="relative overflow-hidden rounded-[24px] border border-white/[.07] bg-gradient-to-br from-[#101a27] via-[#080e16] to-[#050a11] p-3 shadow-[0_25px_100px_rgba(0,0,0,.55),0_0_55px_rgba(0,48,91,.12)] sm:p-6">
          <div className="flex min-h-[470px]">
            <aside className="hidden w-[225px] shrink-0 border-r border-white/[.055] p-5 md:block">
              <div className="mb-10 whitespace-nowrap text-xl font-semibold tracking-wide">
                GOC<span className="font-light"> LEGAL</span>
              </div>
              <div className="space-y-2 font-montserrat text-base text-slate-400">
                {navItems.map(({ label, icon: Icon }, i) => (
                  <div key={label} className={`flex items-center gap-3 rounded-lg px-3 py-3 ${i === 0 ? "bg-[#16314b]/65 text-white" : "transition hover:bg-white/[.025] hover:text-white"}`}>
                    <Icon size={19} strokeWidth={1.5} />
                    {label}
                  </div>
                ))}
              </div>
            </aside>
            <div className="min-w-0 flex-1 p-3 sm:p-6 lg:p-8">
              <div className="flex items-center gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl bg-white/[.035] px-4 py-3 font-montserrat text-base text-slate-500">
                  <Search size={19} className="shrink-0" />
                  <span className="truncate">Search clients, cases, documents...</span>
                </div>
                <Bell size={20} className="shrink-0 text-slate-400" />
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[.07] font-montserrat text-base text-slate-300">JD</div>
              </div>
              <div className="mt-10">
                <h2 className="text-2xl font-light tracking-tight sm:text-3xl">Good morning, GOC Legal</h2>
                <p className="mt-2 font-montserrat text-base text-slate-400">Your firm's technology workspace.</p>
              </div>
              <div className="mt-9 grid grid-cols-2 gap-6 lg:grid-cols-4">
                {[
                  ["128", "Active Cases"],
                  ["246", "Active Clients"],
                  ["12", "Pending Intake"],
                  ["08", "Tasks Due"],
                ].map(([value, label]) => (
                  <div key={label} className="border-l border-white/[.09] pl-4">
                    <p className="text-3xl font-light tracking-tight text-slate-100">{value}</p>
                    <p className="mt-2 font-montserrat text-base text-slate-500">{label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-10 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
                <div>
                  <div className="mb-5 flex items-center justify-between">
                    <h3 className="text-lg font-medium text-slate-200">Recent Activity</h3>
                    <span className="flex items-center gap-1 font-montserrat text-base text-slate-500">
                      View all <ArrowUpRight size={17} />
                    </span>
                  </div>
                  {activity.map(({ title, category, time }) => (
                    <div key={title} className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.055] py-5">
                      <div>
                        <p className="font-montserrat text-base text-slate-200">{title}</p>
                        <p className="mt-1 font-montserrat text-base text-slate-500">{category}</p>
                      </div>
                      <span className="font-montserrat text-base text-slate-500">{time}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <h3 className="mb-5 text-lg font-medium text-slate-200">Quick Access</h3>
                  {quickActions.map(({ title, icon: Icon }) => (
                    <div key={title} className="flex items-center gap-3 border-t border-white/[.055] py-5 font-montserrat text-base text-slate-400">
                      <Icon size={19} strokeWidth={1.5} className="text-slate-500" />
                      {title}
                      <ArrowUpRight className="ml-auto text-slate-600" size={17} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#568ab7]/40 to-transparent" />
        </div>
        <p className="mt-5 text-center font-montserrat text-base text-slate-500">One connected workspace. Multiple dimensions of legal technology.</p>
      </section>

      {/* DIFFERENTIATION */}
      <section id="difference" className="relative z-10 mx-auto max-w-[1240px] px-6 py-24">
        <div className="mx-auto mb-20 max-w-3xl text-center">
          <p className="font-montserrat text-base tracking-[.2em] text-slate-500">BEYOND TRADITIONAL CASE MANAGEMENT</p>
          <h2 className="mt-6 text-4xl font-light leading-tight tracking-tight sm:text-5xl">A broader approach to legal technology.</h2>
          <p className="mt-6 font-montserrat text-base leading-8 text-slate-400">
            Legal practices need more than a place to track cases. GOC Legal connects the people, evidence, workflows, and technology that support the entire practice.
          </p>
        </div>
        <div className="space-y-6">
          {differentiators.map(({ number, icon: Icon, title, desc, items }, i) => (
            <div
              key={number}
              className={`grid gap-10 rounded-[24px] bg-gradient-to-br from-white/[.035] to-transparent p-7 sm:p-10 lg:grid-cols-2 lg:items-center ${i % 2 === 1 ? "lg:[&>*:first-child]:order-2" : ""}`}
            >
              <div>
                <div className="flex items-center gap-4">
                  <span className="font-montserrat text-base tracking-widest text-slate-500">{number}</span>
                  <div className="h-px w-12 bg-gradient-to-r from-[#315c81] to-transparent" />
                </div>
                <Icon size={34} strokeWidth={1.25} className="mt-8 text-slate-300" />
                <h3 className="mt-6 text-3xl font-light leading-tight tracking-tight text-slate-100">{title}</h3>
                <p className="mt-5 font-montserrat text-base leading-8 text-slate-400">{desc}</p>
              </div>
              <div className="space-y-5">
                {items.map((item) => (
                  <div key={item} className="flex items-center gap-4 border-b border-white/[.055] pb-4 font-montserrat text-base text-slate-300">
                    <Check size={18} className="shrink-0 text-[#6893b8]" />
                    {item}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PRODUCT ECOSYSTEM */}
      <section id="solutions" className="relative z-10 border-y border-white/[.045] bg-gradient-to-b from-[#09121e]/65 to-transparent px-6 py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="mx-auto mb-16 max-w-3xl text-center">
            <p className="font-montserrat text-base tracking-[.2em] text-slate-500">THE GOC LEGAL ECOSYSTEM</p>
            <h2 className="mt-6 text-4xl font-light tracking-tight sm:text-5xl">Every essential capability. One platform.</h2>
            <p className="mt-6 font-montserrat text-base leading-8 text-slate-400">A collection of connected technology designed to support the complete operations and growth of a modern law firm.</p>
          </div>
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="group">
                <Icon size={32} strokeWidth={1.25} className="mb-6 text-slate-400 transition group-hover:text-blue-300" />
                <h3 className="text-xl font-medium text-slate-200">{title}</h3>
                <p className="mt-3 font-montserrat text-base leading-7 text-slate-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PLATFORM ARCHITECTURE MESSAGE */}
      <section className="relative z-10 mx-auto max-w-[1100px] px-6 py-24 text-center">
        <ShieldCheck size={38} strokeWidth={1.2} className="mx-auto text-slate-400" />
        <p className="mt-7 font-montserrat text-base tracking-[.2em] text-slate-500">ONE CONNECTED ENVIRONMENT</p>
        <h2 className="mt-6 text-4xl font-light tracking-tight sm:text-5xl">Designed around the way law firms work.</h2>
        <p className="mx-auto mt-6 max-w-2xl font-montserrat text-base leading-8 text-slate-400">
          Give attorneys, staff, clients, and authorized medical providers access to the tools and information they need through their own dedicated platform experiences.
        </p>
        <div className="mt-12 flex flex-wrap justify-center gap-8">
          {[
            { icon: Users, title: "Law Firms" },
            { icon: ShieldCheck, title: "Authorized Teams" },
            { icon: MonitorSmartphone, title: "Client Portals" },
            { icon: Stethoscope, title: "Medical Providers" },
          ].map(({ icon: Icon, title }) => (
            <div key={title} className="flex items-center gap-3 font-montserrat text-base text-slate-400">
              <Icon size={21} />
              {title}
            </div>
          ))}
        </div>
      </section>

      {/* ABOUT / CTA */}
      <section id="about" className="relative z-10 mx-auto max-w-5xl px-6 py-24 text-center">
        <div className="rounded-[28px] bg-gradient-to-br from-[#10253b]/80 via-[#0a1420] to-[#070b11] px-7 py-16 shadow-[0_0_80px_rgba(0,48,91,.12)] sm:px-14">
          <p className="font-montserrat text-base tracking-[.2em] text-slate-400">GOC LEGAL TECHNOLOGY</p>
          <h2 className="mt-6 text-4xl font-light leading-tight tracking-tight sm:text-5xl">The future of legal operations starts with a more connected platform.</h2>
          <p className="mx-auto mt-6 max-w-2xl font-montserrat text-base leading-8 text-slate-400">
            Bring your firm's technology together with an integrated ecosystem built to support clients, legal teams, medical evidence, and business growth.
          </p>
          <Link
            href="/request-demo"
            className="group mt-10 inline-flex items-center gap-3 rounded-full bg-gradient-to-b from-[#17436b] to-[#08213a] px-8 py-4 font-montserrat text-base font-medium text-white shadow-[0_4px_30px_rgba(0,48,91,.18)] transition hover:brightness-125"
          >
            Request a Demo <ArrowRight size={18} className="transition group-hover:translate-x-1" />
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-white/[.05] px-6 py-10">
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-5 sm:flex-row">
          <div className="text-xl font-semibold tracking-[.10em]">
            GOC<span className="font-light"> LEGAL</span>
          </div>
          <p className="font-montserrat text-base text-slate-500">© {new Date().getFullYear()} GOC Legal Technology. All rights reserved.</p>
          <div className="flex gap-7 font-montserrat text-base text-slate-500">
            <Link href="/login" className="transition hover:text-white">
              Log In
            </Link>
            <Link href="/request-demo" className="transition hover:text-white">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}

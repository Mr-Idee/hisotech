import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { notifyUser } from '../lib/notifications';
import { formatNgn } from '../lib/solar';
import type { CatalogItem } from '../lib/types';
import type { HomepageContent } from '../lib/homepage';
import heroImage from '../assets/images/hero_solar_array_1794819204906.jpg';
import { Reveal } from './Reveal';
import type { AppRoute, PublicPageRoute } from './TopBar';

interface PublicSiteProps {
  activePage: PublicPageRoute;
  catalog: CatalogItem[];
  homepage: HomepageContent;
  darkMode: boolean;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
}

const WORKFLOW_STEPS = [
  {
    code: '01',
    title: 'Assess',
    subtitle: 'Appliance Audit & Physical Site Survey',
    description:
      'Use the offline-capable Load Estimator or speak with our Abuja desk to calculate exact connected wattage, daily kWh demand, and inverter surge capacity before site visit.',
    deliverables: [
      'Physical roof geometry & shading check',
      'Earthing resistance & DB phase audit',
      'Itemised bill of quantities from Store prices',
    ],
    ctaLabel: 'Open Load Estimator',
    ctaRoute: 'estimator' as AppRoute,
  },
  {
    code: '02',
    title: 'Design',
    subtitle: 'Modular Redundancy & Formal Approval',
    description:
      'Every quotation is built directly from verified Store equipment & service rates, reviewed by the Managing Director, and issued with 7-day price protection.',
    deliverables: [
      'Modular parallel inverter sizing (3kVA to 120kW+)',
      'LiFePO4 storage sizing for 5–15 year lifespan',
      'Invoice & bank payment verification gate',
    ],
    ctaLabel: 'Browse Store Prices',
    ctaRoute: 'store' as AppRoute,
  },
  {
    code: '03',
    title: 'Deliver',
    subtitle: '5-Stage Installation & Lifetime Support',
    description:
      'Managing Director job release dispatches certified COREN & SPVI engineers across Nigeria, with photo-verified stage tracking and dedicated Customer Portal help desk support.',
    deliverables: [
      'Live HISO reference tracking across 5 field stages',
      '2-year installation-only workmanship warranty',
      'Customer Equipment Registry & Help Desk tickets',
    ],
    ctaLabel: 'Track a Project',
    ctaRoute: 'track' as AppRoute,
  },
];

const SERVICES = [
  {
    num: '01.',
    title: 'Hybrid Solar Inverter Systems',
    summary:
      'Seamless integration of PV solar panels, lithium battery banks, and PHCN/utility power across residential homes, offices, and government facilities (15kW–140kW+).',
  },
  {
    num: '02.',
    title: 'Off-Grid Power Plants (60–360V)',
    summary:
      'Standalone solar power plants engineered for remote estates, industrial sites, and rural communities needing total independence from unstable utility grids.',
  },
  {
    num: '03.',
    title: 'Solar Panel & Battery Engineering',
    summary:
      'Certified structural racking, 550W/500W monocrystalline arrays, LiFePO4 battery banks, DC/AC surge protection, and array reorientation or capacity expansion.',
  },
  {
    num: '04.',
    title: 'Solar Street Lighting & Institutional',
    summary:
      'All-in-one solar street lighting for highways and estates plus compliant institutional deployments (Ekiti State Ministry of Health, Nigeria Civil Defence, RAAMP).',
  },
  {
    num: '05.',
    title: 'Investor & Developer Support',
    summary:
      'Turnkey solar feasibility, procurement, commissioning, and long-term asset management engineered to protect infrastructure capital.',
  },
  {
    num: '06.',
    title: 'Operations, Maintenance & Help Desk',
    summary:
      'Preventive thermal checks, inverter firmware diagnostics, battery health audits, and rapid customer service ticket dispatch from your Customer Profile.',
  },
];

const PROJECTS = [
  {
    title: '10kWp / 10kWh Solar Hybrid System',
    location: 'Residential Electrification · Bayelsa',
    sector: 'Residential',
    metric: 'Uninterrupted 24/7 Home Backup',
    image: '/assets/site/project-7-survey-team.jpg',
    detail: 'Lithium battery bank paired with high-efficiency hybrid conversion and smart load prioritization.',
  },
  {
    title: '10kWp / 24kWh - 8kW Business Hybrid',
    location: 'Port Harcourt, Rivers State',
    sector: 'Commercial',
    metric: '10kWp Solar · 24kWh Storage',
    image: '/assets/site/project-3-ph-commercial.jpg',
    detail: 'Commercial office solar hybrid plant engineered for uninterrupted daytime & evening operations.',
  },
  {
    title: '16kW Parallel Hybrid Inverter Array',
    location: 'Utako, FCT Abuja',
    sector: 'Commercial',
    metric: 'Modular 16kW Load Capacity',
    image: '/assets/site/project-6-utako-16kw.jpeg',
    detail: 'Redundant parallel hybrid inverters supporting dual solar charging and PHCN utility integration.',
  },
  {
    title: '15kWh Hybrid Off-Grid Plant',
    location: 'Imiringi, Bayelsa State',
    sector: 'Residential',
    metric: 'Supports PHCN & PV Charging',
    image: '/assets/site/project-4-panels-500w.jpg',
    detail: 'Durable off-grid hybrid configuration eliminating fuel generator dependence.',
  },
  {
    title: '500W Monocrystalline Roof Array',
    location: '24kW Solar Charging · Residential',
    sector: 'Residential',
    metric: '24kW Maximum Array Input',
    image: '/assets/site/project-5-bayelsa-15kwh.jpg',
    detail: 'Precision anodized mounting and clean MC4 string wiring for maximum daily kWh yield.',
  },
  {
    title: 'Residential Rooftop Solar Installation',
    location: 'Residential Electrification · Nigeria',
    sector: 'Residential',
    metric: 'On-site PV array installation',
    image: '/assets/site/project-2-lithium-bank.jpg',
    detail: 'Solar panels installed and commissioned on site by HI-SOTECH field technicians.',
  },
  {
    title: 'Institutional & Health Centre Electrification',
    location: 'Ekiti Health Centre · RAAMP Jos · Maitama',
    sector: 'Institutional',
    metric: 'COREN & NERC Compliant Delivery',
    image: '/assets/site/project-8-inverter-wall.jpg',
    detail: 'Heavy-duty inverter wall, DC/AC breaker distribution, and lithium storage cabinets.',
  },
];

const PACKAGE_PRICE_NOTE =
  'Includes installation and commissioning at 20% of priced items. Cables, mountings, Balance of System (BOS), logistics and other accessories are to be determined. Taxes excluded.';

const PACKAGES = [
  {
    name: 'Starter Home',
    audience: 'Apartments & essential residential backup',
    price: 4500000,
    priceNote: PACKAGE_PRICE_NOTE,
    specs: [
      '6 units × 500W Solar Panels (3.0kW)',
      '1 unit × 3kVA Hybrid Inverter',
      '1 unit × 12kWh Lithium Battery Bank',
      'Cables, mountings, Balance of System (BOS) & logistics — price to be determined',
    ],
  },
  {
    name: 'Business Essential',
    audience: 'Homes with ACs, clinics & growing SMEs',
    price: 15336000,
    priceNote: PACKAGE_PRICE_NOTE,
    specs: [
      '16 units × 500W Solar Panels (8.0kW)',
      '1 unit × 10kVA Hybrid Inverter',
      '2 units × 30kWh Lithium Battery Bank',
      'Cables, mountings, Balance of System (BOS) & logistics — price to be determined',
    ],
  },
  {
    name: 'Premium Off-Grid',
    audience: 'Commercial complexes, factories & institutions',
    price: 25000000,
    priceNote: PACKAGE_PRICE_NOTE,
    specs: [
      '120 units × 500W Solar Panels (60kW)',
      '8 units × 30kVA Parallel Hybrid Inverters',
      '10 units × 120kWh Lithium Battery Bank',
      'Modular redundant engineering & commissioning',
      'Cables, mountings, Balance of System (BOS) & logistics — price to be determined',
    ],
  },
];

const PARTNERS = [
  'Victron Energy',
  'SRNE',
  'Schneider Electric',
  'Felicity Solar',
  'Tesla',
  'Megatech',
  'Simba Group',
  'Livoltek',
];

const BENEFITS = [
  {
    title: 'End-to-end solar solutions',
    description:
      'From site assessment and consultancy through system design, installation, and maintenance—with asset management support for long-term projects.',
  },
  {
    title: 'Reliable backup power',
    description:
      'Hybrid inverters and off-grid systems are engineered to keep essential home, business, and institutional loads running during grid interruptions.',
  },
  {
    title: 'Nationwide project experience',
    description:
      'Our teams have delivered projects across Abuja, Lagos, Plateau, Akwa Ibom, Rivers, Bayelsa, and other parts of Nigeria.',
  },
];

const PUBLIC_PAGE_LINKS: {
  route: Exclude<PublicPageRoute, 'home'>;
  title: string;
  description: string;
}[] = [
  {
    route: 'about',
    title: 'About HI-SOTECH',
    description: 'Learn about our engineering team, values, and commitment to dependable solar power.',
  },
  {
    route: 'services',
    title: 'Solar services',
    description: 'Explore solar design, installation, maintenance, and institutional project support.',
  },
  {
    route: 'projects',
    title: 'Our projects',
    description: 'See residential, commercial, and institutional installations delivered across Nigeria.',
  },
  {
    route: 'pricing',
    title: 'Packages & pricing',
    description: 'Review indicative solar packages, warranty notes, and current Store pricing.',
  },
  {
    route: 'contact',
    title: 'Contact our team',
    description: 'Request a callback or site evaluation from the HI-SOTECH engineering desk.',
  },
];

const PAGE_INTROS: Record<Exclude<PublicPageRoute, 'home'>, { eyebrow: string; title: string; body: string }> = {
  about: {
    eyebrow: 'ABOUT HI-SOTECH',
    title: 'Professional solar engineering built on trust.',
    body: 'Meet the team and learn about the experience, values, and technical standards behind our solar projects.',
  },
  services: {
    eyebrow: 'SERVICES & CAPABILITIES',
    title: 'End-to-end solar solutions for every scale.',
    body: 'Our comprehensive services support homes, businesses, and government institutions from assessment through maintenance.',
  },
  projects: {
    eyebrow: 'PROJECT PORTFOLIO',
    title: 'Powering a brighter future across Nigeria.',
    body: 'Explore installations that demonstrate our commitment to reliable energy, precision engineering, and client success.',
  },
  pricing: {
    eyebrow: 'PACKAGES & PRICING',
    title: 'Solar packages designed around your needs.',
    body: 'Review indicative package pricing and use the Load Estimator or Store to prepare a tailored system proposal.',
  },
  contact: {
    eyebrow: 'FREE CONSULTATION',
    title: 'Let’s plan your solar project.',
    body: 'Tell us about your site and power needs. Our engineering team will help you identify the right next step.',
  },
};

const FAQS = [
  {
    q: 'How can I get an accurate, itemized solar price quote?',
    a: 'Use our offline-capable Load Estimator to size your appliances using live Store prices and submit directly for an engineering HISO reference, or reach our Abuja desk on +234 703 777 0002.',
  },
  {
    q: 'Do you work with government ministries and corporate institutions?',
    a: 'Yes. HI-SOTECH has delivered systems for public and institutional clients including Ekiti State Ministry of Health, RAAMP Plateau, and Nigeria Civil Defence under COREN, SPVI, and NERC standards.',
  },
  {
    q: 'Can I monitor warranty repairs or log a complaint after installation?',
    a: 'Yes. Open the Customer Portal to register your installed inverters, batteries, and panels, edit your site details, and submit service requests or complaints directly to our Help Desk and Admin team.',
  },
  {
    q: 'What is the validity of quotations and warranty coverage?',
    a: 'Formal quotations are valid for 7 days. The supplied quotation specifies a 2-year installation-only warranty; theft, natural disasters, and end-user error are excluded. Expected service life is 5–10 years for inverters, 5–15 years for battery banks, and 10–25 years for solar panels. These are estimates, not product warranty terms, and may vary by model and use.',
  },
];

function PublicPageIntro({ page }: { page: Exclude<PublicPageRoute, 'home'> }) {
  const intro = PAGE_INTROS[page];

  return (
    <section className="bg-[#081E3E] py-12 text-white sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold tracking-widest text-red-300">{intro.eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
          {intro.title}
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">{intro.body}</p>
      </div>
    </section>
  );
}

function ImpactCounter({ target, suffix = '' }: { target: number; suffix?: string }) {
  const elementRef = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(0);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }

    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const duration = 1100;
      const animate = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - progress) ** 3;
        setValue(Math.round(target * eased));
        if (progress < 1) frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [target]);

  return <span ref={elementRef}>{value.toLocaleString('en-NG')}{suffix}</span>;
}

export function PublicSite({ activePage, catalog, homepage, darkMode, themeMode, onToggleTheme, onNavigate }: PublicSiteProps) {
  const [workflowIdx, setWorkflowIdx] = useState(0);
  const [projectSector, setProjectSector] = useState<'All' | 'Residential' | 'Commercial' | 'Institutional'>('All');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [outageMode, setOutageMode] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactLocation, setContactLocation] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [whatsappUpdatesConsent, setWhatsappUpdatesConsent] = useState(false);
  const [whatsappMarketingConsent, setWhatsappMarketingConsent] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');

  const activeWorkflow = WORKFLOW_STEPS[workflowIdx];
  const filteredProjects = PROJECTS.filter((p) => (projectSector === 'All' ? true : p.sector === projectSector));

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setContactError('');
    setSubmittedRef('');
    if (!contactName.trim() || !contactPhone.trim() || !contactLocation.trim()) {
      setContactError('Please enter your name, phone number, and site location.');
      return;
    }
    setContactBusy(true);
    try {
      const created = await api.submitPublicEnquiry({
        customerName: contactName,
        email: contactEmail,
        phone: contactPhone,
        location: contactLocation,
        needSummary: contactMessage || 'General solar consultation request',
        source: 'homepage',
        whatsappUpdatesConsent,
        whatsappMarketingConsent,
      });
      setSubmittedRef(created.refCode);
      setContactName('');
      setContactPhone('');
      setContactEmail('');
      setContactLocation('');
      setContactMessage('');
      setWhatsappUpdatesConsent(false);
      setWhatsappMarketingConsent(false);
      notifyUser(`Thank you, ${contactName.trim()}. Your enquiry ${created.refCode} has been received.`);
    } catch (err) {
      setContactError((err as Error).message);
      notifyUser((err as Error).message, 'error');
    } finally {
      setContactBusy(false);
    }
  }

  return (
    <div id={activePage === 'home' ? 'home' : undefined}>
      {activePage === 'home' && (
        <>
      {/* Hero Section (Immediate render above the fold) */}
      <section className={`relative overflow-hidden bg-[#081E3E] text-white ${homepage.hero.enabled ? '' : 'hidden'}`}>
        <div className="mx-auto grid max-w-7xl items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-widest text-red-300">
              CAC REGISTERED SINCE 2016 · COREN · SPVI · NERC · NEMSA COMPLIANT
            </p>
            <h1 className="mt-4 max-w-xl text-balance text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              {homepage.hero.heading}
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300">
              {homepage.hero.body}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('estimator')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#D61F26] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#B0171D]"
              >
                Open Load Estimator
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('store')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-400 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:border-white hover:bg-white/10"
              >
                Browse Store
              </button>
              <button
                type="button"
                onClick={() => onNavigate('customer')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-3.5 text-sm font-medium text-slate-200 underline-offset-4 hover:text-white hover:underline"
              >
                Customer Service Portal
              </button>
            </div>
            <p className="mt-8 border-t border-white/15 pt-5 text-xs font-medium text-slate-300">
              Designed around your daily load. Delivered with a 5-stage installation and a 2-year installation-only warranty.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className={`energy-flow-panel relative h-full min-h-[380px] overflow-hidden rounded-xl border border-white/15 bg-[#0F2D59] sm:min-h-[430px] ${outageMode ? 'is-outage' : ''}`}>
              <img
                src={heroImage}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover opacity-20"
                referrerPolicy="no-referrer"
                loading="eager"
                fetchPriority="high"
                decoding="async"
              />
              <div className="relative z-10 flex h-full flex-col justify-between bg-gradient-to-br from-[#081E3E]/80 via-[#0F2D59]/65 to-[#081E3E]/90 p-4 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold tracking-[0.18em] text-amber-200">SYSTEM FLOW SIMULATION</p>
                    <p className="mt-1 text-xs text-slate-200">Illustrative energy path, not live equipment telemetry</p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-[10px] font-bold ${outageMode ? 'border-red-300/50 bg-red-500/15 text-red-100' : 'border-sky-300/40 bg-sky-400/10 text-sky-100'}`}>
                    {outageMode ? 'GRID OUTAGE' : 'GRID CONNECTED'}
                  </span>
                </div>

                <svg viewBox="0 0 540 360" role="img" aria-labelledby="energy-flow-title energy-flow-desc" className="energy-flow-diagram my-2 w-full">
                  <title id="energy-flow-title">Solar, inverter, battery, grid, and home energy flow</title>
                  <desc id="energy-flow-desc">Animated paths show solar charging, battery storage, and the home supply. Use the outage switch to simulate utility power loss.</desc>
                  <defs>
                    <linearGradient id="panel-gradient" x1="0" x2="1">
                      <stop offset="0" stopColor="#0ea5e9" />
                      <stop offset="1" stopColor="#38bdf8" />
                    </linearGradient>
                  </defs>
                  <path className="energy-path solar-flow" d="M142 146 H224" />
                  <path className="energy-path battery-charge-flow" d="M310 190 V238" />
                  <path className="energy-path grid-flow" d="M394 64 V99 H328 V118" />
                  <path className="energy-path grid-home-flow" d="M334 148 H440 Q458 148 458 166 V184" />
                  <path className="energy-path battery-home-flow" d="M334 276 H430 Q458 276 458 248 V226" />

                  <g className="flow-node solar-node">
                    <rect x="28" y="106" width="114" height="90" rx="14" />
                    <rect x="47" y="119" width="76" height="43" rx="4" fill="url(#panel-gradient)" />
                    <path d="M72 120v41m26-41v41M48 141h74M85 162v10m-19 2h38" />
                    <text x="85" y="188" textAnchor="middle">SOLAR ARRAY</text>
                  </g>
                  <g className="flow-node inverter-node">
                    <rect x="224" y="105" width="110" height="89" rx="14" />
                    <rect className="inverter-display" x="244" y="121" width="70" height="31" rx="5" />
                    <path d="M255 139h18l7-9 8 15 7-6h10M279 162h0" />
                    <circle className="status-led inverter-status-led" cx="315" cy="174" r="4" />
                    <text x="279" y="210" textAnchor="middle">HYBRID INVERTER</text>
                  </g>
                  <g className="flow-node battery-node">
                    <rect x="224" y="236" width="110" height="80" rx="14" />
                    <rect x="243" y="254" width="72" height="41" rx="5" />
                    <rect x="315" y="266" width="6" height="17" rx="2" />
                    <path d="M258 263v23m14-23v23m14-23v23m14-23v23" />
                    <text x="279" y="337" textAnchor="middle">BATTERY BANK</text>
                  </g>
                  <g className="utility-node">
                    <path d="M382 77 400 28l18 49M389 56h22m-29 12h36m-18-36v66m-22-8h44" />
                    <circle cx="400" cy="35" r="3" />
                    <text x="400" y="111" textAnchor="middle">UTILITY GRID</text>
                  </g>
                  <g className="flow-node home-node">
                    <path className="home-shell" d="m418 198 40-35 40 35v42h-80z" />
                    <path d="M449 240v-27h18v27" />
                    <rect className="house-window" x="428" y="203" width="12" height="12" rx="2" />
                    <rect className="house-window" x="476" y="203" width="12" height="12" rx="2" />
                    <text x="458" y="269" textAnchor="middle">HOME LOAD</text>
                  </g>
                </svg>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
                  <div aria-live="polite" className="text-xs text-slate-200">
                    {outageMode ? 'Battery supplies the home while solar continues charging.' : 'Utility supplies the home while solar can charge the battery.'}
                  </div>
                  <button
                    type="button"
                    aria-pressed={outageMode}
                    onClick={() => setOutageMode((active) => !active)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${outageMode ? 'border-amber-200/50 bg-amber-300/10 text-amber-50 hover:bg-amber-300/20' : 'border-white/30 bg-white/10 text-white hover:bg-white/20'}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${outageMode ? 'bg-red-400' : 'bg-emerald-400'}`} />
                    {outageMode ? 'Restore Grid Supply' : 'Simulate Power Outage'}
                  </button>
                </div>
                <p className="mt-3 text-[10px] text-slate-400">Actual transfer time and operating behavior depend on the selected inverter model and installation.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Workflow Stepper (bamcore.tech/hiso architecture) */}
      <section className={`mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 ${homepage.workflow.enabled ? '' : 'hidden'}`}>
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#D61F26]">ENGINEERING DELIVERY WORKFLOW</p>
              <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white">
                {homepage.workflow.heading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{homepage.workflow.body}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="whitespace-nowrap rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#081E3E] hover:border-[#081E3E] dark:border-slate-700 dark:text-white"
            >
              Track HISO Request
            </button>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-5">
              {WORKFLOW_STEPS.map((step, idx) => {
                const active = workflowIdx === idx;
                return (
                  <button
                    key={step.code}
                    type="button"
                    onClick={() => setWorkflowIdx(idx)}
                    className={`rounded-xl border p-5 text-left transition-colors ${
                      active
                        ? 'border-[#D61F26] bg-[#081E3E] text-white'
                        : 'border-slate-200 bg-white text-[#081E3E] hover:border-slate-400 dark:border-slate-800 dark:bg-[#0B1D39] dark:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="font-mono-num text-[#D61F26] dark:text-red-400">
                        Phase {step.code}
                      </span>
                      <span className={active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}>
                        {step.title}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold">{step.subtitle}</h3>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-7 lg:col-span-7 dark:border-slate-800 dark:bg-[#0B1D39]">
              <div>
                <div className="font-mono-num text-xs font-semibold text-[#D61F26]">
                  {activeWorkflow.code}. {activeWorkflow.title}
                </div>
                <h3 className="mt-2 text-2xl font-bold text-[#081E3E] dark:text-white">
                  {activeWorkflow.subtitle}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeWorkflow.description}
                </p>
                <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-5 text-sm dark:border-slate-800">
                  {activeWorkflow.deliverables.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D61F26]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6 flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onNavigate(activeWorkflow.ctaRoute)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#D61F26] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B0171D]"
                >
                  {activeWorkflow.ctaLabel}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
        </>
      )}

      {activePage !== 'home' && <PublicPageIntro page={activePage} />}

      {/* About & Leadership */}
      {activePage === 'about' && (
      <section id="about" className={`border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-[#091830] ${homepage.about.enabled ? '' : 'hidden'}`}>
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <Reveal>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#0B1D39]">
                <img
                  src="/assets/site/about-team.jpeg"
                  alt="Engr. Oseni Olalekan and the HI-SOTECH Solar Engineering team"
                  className="aspect-[4/3] w-full object-cover"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                />
                <div className="border-t border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39]">
                  <p className="text-xs font-semibold text-[#D61F26]">Founder & Managing Director</p>
                  <h3 className="mt-1 text-lg font-bold text-[#081E3E] dark:text-white">Engr. Oseni Olalekan</h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Founded 2010 · Registered 2016 under Nigeria’s CAC · COREN · SPVI · NERC · NEMSA
                  </p>
                </div>
              </div>
            </Reveal>
            <Reveal delayMs={90}>
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#0B1D39]">
                <img
                  src="/assets/site/project-1-hybrid-10kw.jpg"
                  alt="HI-SOTECH team members reviewing a solar project"
                  className="aspect-[16/9] w-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              </div>
            </Reveal>
          </div>

          <div className="lg:col-span-7">
            <Reveal delayMs={90}>
              <p className="text-xs font-semibold tracking-wider text-[#D61F26]">ABOUT HI-SOTECH</p>
              <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white">
                {homepage.about.heading}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {homepage.about.body}
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1D39]">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#081E3E] dark:text-white">
                    <Award className="h-4 w-4 text-[#D61F26]" />
                    COREN &amp; SPVI Certified
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Registered with the Council for the Regulation of Engineering in Nigeria and Solar Photovoltaic
                    Integration standards.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1D39]">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#081E3E] dark:text-white">
                    <ShieldCheck className="h-4 w-4 text-[#D61F26]" />
                    Core Values &amp; Warranty
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Innovation, Integrity, Quality, and Customer Focus—backed by a 2-year installation-only warranty and
                    manufacturer-specific equipment coverage.
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>
      )}

      {/* Services Section */}
      {activePage === 'services' && (
      <section id="services" className={`mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 ${homepage.services.enabled ? '' : 'hidden'}`}>
        <Reveal>
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#D61F26]">SERVICES &amp; CAPABILITIES</p>
            <h2 className="mt-2 text-balance text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white">
              {homepage.services.heading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{homepage.services.body}</p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((svc, idx) => (
              <Reveal key={svc.num} delayMs={(idx % 3) * 70}>
                <div className="h-full rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-[#081E3E]/40 dark:border-slate-800 dark:bg-[#0B1D39]">
                  <div className="font-mono-num text-sm font-semibold text-[#D61F26]">{svc.num}</div>
                  <h3 className="mt-2 text-lg font-bold text-[#081E3E] dark:text-white">{svc.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{svc.summary}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <div className="mt-12 grid items-center gap-6 overflow-hidden rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39] sm:p-8 lg:grid-cols-2">
            <img
              src="/assets/site/project-9-solar-rack.jpg"
              alt="HI-SOTECH field technicians installing solar equipment"
              className="aspect-video w-full rounded-lg object-cover"
              loading="lazy"
              decoding="async"
            />
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#D61F26]">CONSULTATION &amp; INSTALLATION</p>
              <h3 className="mt-2 text-2xl font-bold text-[#081E3E] dark:text-white">
                Certified technicians, from survey through commissioning.
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Our team can assess your site and install solar panels, batteries, inverters, and supporting equipment.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#D61F26] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B0171D]"
              >
                Request a site evaluation
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </Reveal>
      </section>
      )}

      {/* Selected Projects with Real HI-SOTECH Photography */}
      {activePage === 'projects' && (
      <section id="projects" className={`border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-[#091830] ${homepage.projects.enabled ? '' : 'hidden'}`}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#D61F26]">PROJECTS PORTFOLIO</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white">
                  {homepage.projects.heading}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{homepage.projects.body}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#061327]">
                {(['All', 'Residential', 'Commercial', 'Institutional'] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setProjectSector(sec)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      projectSector === sec
                        ? 'bg-white text-[#081E3E] shadow-sm dark:bg-[#0B1D39] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {sec}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => (
                <article
                  key={project.title}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#0B1D39]"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <img
                      src={project.image}
                      alt={project.title}
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>{project.sector}</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.location}</span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-[#081E3E] dark:text-white">{project.title}</h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{project.detail}</p>
                    <div className="mt-4 border-t border-slate-200 pt-3 font-mono-num text-xs font-semibold text-[#D61F26] dark:border-slate-700">
                      {project.metric}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Reveal>
        </div>
      </section>
      )}

      {activePage === 'home' && (
        <>
      <section aria-label="HI-SOTECH engineering impact" className="border-y border-slate-200 bg-white py-10 dark:border-slate-800 dark:bg-[#091830]">
        <Reveal>
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 sm:px-6 lg:grid-cols-4 lg:px-8">
            <div className="text-center">
              <div className="font-mono-num text-2xl font-extrabold text-[#081E3E] dark:text-white"><ImpactCounter target={50} suffix="MWp+" /></div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Installed nationwide</p>
            </div>
            <div className="text-center">
              <div className="font-mono-num text-2xl font-extrabold text-[#081E3E] dark:text-white"><ImpactCounter target={8} suffix="+ years" /></div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Engineering track record</p>
            </div>
            <div className="text-center">
              <div className="font-mono-num text-2xl font-extrabold text-[#081E3E] dark:text-white"><ImpactCounter target={24} suffix="/7" /></div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Backup power focus</p>
            </div>
            <div className="text-center">
              <div className="font-mono-num text-2xl font-extrabold text-[#081E3E] dark:text-white">2 years</div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Installation workmanship warranty</p>
            </div>
          </div>
        </Reveal>
      </section>

      <section
        id="why-hi-sotech"
        aria-labelledby="why-hi-sotech-heading"
        className="border-b border-slate-200 bg-slate-50 py-16 dark:border-slate-800 dark:bg-[#091830]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#D61F26]">THE HI-SOTECH ADVANTAGE</p>
              <h2
                id="why-hi-sotech-heading"
                className="mt-2 text-balance text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white"
              >
                By working with HI-SOTECH, you gain
              </h2>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {BENEFITS.map((benefit, idx) => (
                <article
                  key={benefit.title}
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0B1D39]"
                >
                  <p className="font-mono-num text-sm font-bold text-[#D61F26]">
                    {String(idx + 1).padStart(2, '0')}
                  </p>
                  <h3 className="mt-3 text-lg font-bold text-[#081E3E] dark:text-white">{benefit.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {benefit.description}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-10 rounded-2xl border border-[#163B70] bg-[#081E3E] p-6 text-white shadow-lg sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-5">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-red-300">GLOBAL PARTNERS</p>
                  <h3 className="mt-2 text-xl font-bold sm:text-2xl">Technology from trusted industry leaders</h3>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                    Our solutions incorporate components from established solar and electrical brands.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#D61F26] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B0171D]"
                >
                  Request a free site evaluation
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <ul className="mt-6 flex flex-wrap gap-2.5" aria-label="HI-SOTECH technology partners">
                {PARTNERS.map((partner) => (
                  <li
                    key={partner}
                    className="rounded-full border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100"
                  >
                    {partner}
                  </li>
                ))}
              </ul>

              <a
                href="tel:+2347037770002"
                className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-amber-200 transition-colors hover:text-white"
              >
                <Phone className="h-4 w-4" />
                Speak to an expert: +234 703 777 0002
              </a>
            </div>
          </Reveal>
        </div>
      </section>
          <section aria-labelledby="public-pages-heading" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <Reveal>
              <div className="max-w-2xl">
                <p className="text-xs font-semibold tracking-wider text-[#D61F26]">EXPLORE HI-SOTECH</p>
                <h2
                  id="public-pages-heading"
                  className="mt-2 text-balance text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white"
                >
                  Find the information you need
                </h2>
              </div>
              <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {PUBLIC_PAGE_LINKS.map((page) => (
                  <button
                    key={page.route}
                    type="button"
                    onClick={() => onNavigate(page.route)}
                    className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-[#D61F26]/50 dark:border-slate-800 dark:bg-[#0B1D39]"
                  >
                    <h3 className="font-bold text-[#081E3E] dark:text-white">{page.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{page.description}</p>
                  </button>
                ))}
              </div>
            </Reveal>
          </section>
        </>
      )}

      {/* Pricing Tiers & Store Snapshot */}
      {activePage === 'pricing' && (
      <section id="pricing" className={`mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 ${homepage.pricing.enabled ? '' : 'hidden'}`}>
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#D61F26]">PACKAGES &amp; STORE PRICING</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white">
                {homepage.pricing.heading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{homepage.pricing.body}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('store')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#081E3E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#D61F26]"
            >
              View Store
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            {PACKAGES.map((pkg) => (
              <div
                key={pkg.name}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{pkg.audience}</p>
                  <h3 className="mt-1 text-xl font-bold text-[#081E3E] dark:text-white">{pkg.name}</h3>
                  <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                    {pkg.specs.map((sp) => (
                      <li key={sp} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D61F26]" />
                        <span>{sp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Starts from</div>
                  <div className="font-mono-num mt-1 text-2xl font-bold text-[#081E3E] dark:text-white">
                    {formatNgn(pkg.price)}
                  </div>
                  {'priceNote' in pkg && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{pkg.priceNote}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('estimator')}
                    className="mt-4 w-full rounded-lg bg-[#081E3E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D61F26] dark:bg-[#D61F26] dark:hover:bg-[#B0171D]"
                  >
                    Customise in Load Estimator
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Quote Validity, Warranty & Lifespans */}
          <div className="mt-8 grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-4 dark:border-slate-800 dark:bg-[#0B1D39]">
            <div>
              <div className="text-xs font-semibold text-[#D61F26]">Quote Validity &amp; Warranty</div>
              <p className="mt-1 text-sm font-bold text-[#081E3E] dark:text-white">
                7-Day Validity · 2-Years Workmanship
              </p>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Lithium Batteries Lifespan</div>
              <p className="font-mono-num mt-1 text-lg font-bold text-[#081E3E] dark:text-white">5–15 Years</p>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Hybrid Inverters Lifespan</div>
              <p className="font-mono-num mt-1 text-lg font-bold text-[#081E3E] dark:text-white">1–20 Years</p>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Solar PV Panels Lifespan</div>
              <p className="font-mono-num mt-1 text-lg font-bold text-[#081E3E] dark:text-white">10–35 Years</p>
            </div>
          </div>

          {catalog.length > 0 && (
            <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">Live Store Rate Snapshot</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('store')}
                  className="text-xs font-semibold text-[#D61F26] hover:underline"
                >
                  Open All {catalog.length} Items in Store →
                </button>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 pr-4 font-semibold">SKU</th>
                      <th className="py-2.5 pr-4 font-semibold">Equipment / Service</th>
                      <th className="py-2.5 pr-4 font-semibold">Type</th>
                      <th className="py-2.5 text-right font-semibold">Store Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {catalog.slice(0, 6).map((item) => (
                      <tr key={item.sku}>
                        <td className="font-mono-num py-2.5 pr-4 text-xs font-medium text-slate-600 dark:text-slate-300">
                          {item.sku}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{item.name}</td>
                        <td className="py-2.5 pr-4 capitalize text-slate-600 dark:text-slate-400">{item.itemType}</td>
                        <td className="font-mono-num py-2.5 text-right font-semibold text-[#081E3E] dark:text-white">
                          {formatNgn(item.priceNgn)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* FAQ Accordion */}
          <div className="mt-10 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
            <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">Frequently Asked Questions</h3>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q} className="py-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 py-1 text-left text-sm font-semibold text-[#081E3E] dark:text-white"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{faq.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      </section>
      )}

      {/* Contact & Consultation Intake */}
      {activePage === 'contact' && (
      <section id="contact" className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-[#091830]">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-wider text-[#D61F26]">ABUJA HEADQUARTERS</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#081E3E] dark:text-white">
              Speak directly with our solar engineering desk.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Wherever there is sunlight, HI-SOTECH Solar Inverter Co. Ltd is ready to serve. Every inquiry receives an
              immediate HISO tracking reference.
            </p>

            <div className="mt-8 space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D61F26]" />
                <span>No. 5 Adamu Fika Street, Life Camp, Abuja, Nigeria</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-[#D61F26]" />
                <a href="tel:+2347037770002" className="font-mono-num font-medium hover:text-[#D61F26]">
                  +234 703 777 0002 (Call &amp; WhatsApp)
                </a>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-[#D61F26]" />
                <span>hisotechnologies@gmail.com</span>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 shrink-0 text-[#D61F26]" />
                <span>Monday – Friday · 9:00 AM – 7:00 PM</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleContactSubmit}
              className="rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8 dark:border-slate-800 dark:bg-[#0B1D39]"
            >
              <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">Request a Technical Callback</h3>

              {submittedRef && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    <span>
                      Enquiry logged with reference <strong className="font-mono-num">{submittedRef}</strong>.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('track')}
                    className="font-semibold underline"
                  >
                    Track Status
                  </button>
                </div>
              )}

              {contactError && (
                <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                  {contactError}
                </p>
              )}

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Full Name *</span>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. Ibrahim Danjuma"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#081E3E] focus:outline-none dark:border-slate-700 dark:bg-[#061327] dark:text-white"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">WhatsApp Number *</span>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+2348030000000"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#081E3E] focus:outline-none dark:border-slate-700 dark:bg-[#061327] dark:text-white"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Email Address</span>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@company.ng"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#081E3E] focus:outline-none dark:border-slate-700 dark:bg-[#061327] dark:text-white"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Site Location *</span>
                  <input
                    type="text"
                    required
                    value={contactLocation}
                    onChange={(e) => setContactLocation(e.target.value)}
                    placeholder="e.g. Maitama, Abuja"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#081E3E] focus:outline-none dark:border-slate-700 dark:bg-[#061327] dark:text-white"
                  />
                </label>
              </div>
              <label className="mt-4 block text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Project Summary</span>
                <textarea
                  rows={3}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Tell us about your building, backup priority, or solar requirement..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#081E3E] focus:outline-none dark:border-slate-700 dark:bg-[#061327] dark:text-white"
                />
              </label>

              <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <label className="flex items-start gap-2">
                  <input type="checkbox" checked={whatsappUpdatesConsent}
                    onChange={(event) => setWhatsappUpdatesConsent(event.target.checked)} className="mt-0.5" />
                  <span>I agree to receive WhatsApp updates about this enquiry, quotations, invoices, and installation. This is optional and I can withdraw consent at any time.</span>
                </label>
                <label className="flex items-start gap-2">
                  <input type="checkbox" checked={whatsappMarketingConsent}
                    onChange={(event) => setWhatsappMarketingConsent(event.target.checked)} className="mt-0.5" />
                  <span>I separately agree to receive HI-SOTECH promotional WhatsApp messages. This is optional and can be withdrawn at any time.</span>
                </label>
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="submit"
                  disabled={contactBusy}
                  className="rounded-lg bg-[#D61F26] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B0171D] disabled:opacity-60"
                >
                  {contactBusy ? 'Submitting...' : 'Submit Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
      )}

      {/* Quiet Footer (No cPanel download button) */}
      <footer className="border-t border-slate-200 bg-[#081E3E] text-slate-300 dark:border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/assets/hisotech-logo-mark.png"
              alt="HI-SOTECH"
              className="h-7 w-7 rounded bg-white p-0.5 object-contain"
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
            />
            <div>
              <p className="text-sm font-semibold text-white">HI-SOTECH Solar Inverter Co. Ltd</p>
              <p className="text-xs text-slate-400">No. 5 Adamu Fika Street, Life Camp, Abuja · Mon–Fri 9 AM – 7 PM</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {PUBLIC_PAGE_LINKS.map((page) => (
              <button key={page.route} type="button" onClick={() => onNavigate(page.route)} className="hover:text-white">
                {page.title.replace(' HI-SOTECH', '')}
              </button>
            ))}
            <button type="button" onClick={() => onNavigate('estimator')} className="hover:text-white">
              Load Estimator
            </button>
            <button type="button" onClick={() => onNavigate('customer')} className="hover:text-white">
              Customer Portal
            </button>
            <button type="button" onClick={() => onNavigate('store')} className="hover:text-white">
              Store
            </button>
            <button type="button" onClick={() => onNavigate('track')} className="hover:text-white">
              Track Request
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Theme: ${themeMode}. Change theme`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
            >
              {darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span className="capitalize">{themeMode}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

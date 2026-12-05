'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Menu, Sparkles, X } from 'lucide-react';

type SectionId = 'overview' | 'how-it-works' | 'architecture';

const NAV_LINKS: readonly { id: SectionId; label: string; href: string }[] = [
  { id: 'overview', label: 'Overview', href: '#overview' },
  { id: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
  { id: 'architecture', label: 'Architecture', href: '#architecture' },
];

/**
 * Editorial 3-column Floating Pill Navbar for the Landing Page (`/`):
 * Left: Brand identity | Center: Section anchor rail | Right: Primary Launch Tutor CTA.
 */
export function LandingFloatingNavbar() {
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mobileMenuId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);

  // Subtle active section tracking as the user scrolls down `/`
  useEffect(() => {
    const sections = NAV_LINKS.map((item) =>
      document.getElementById(item.id),
    ).filter((el): el is HTMLElement => el !== null);

    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (visible?.target?.id) {
          setActiveSection(visible.target.id as SectionId);
        }
      },
      {
        rootMargin: '-28% 0px -52% 0px',
        threshold: [0.1, 0.35, 0.6],
      },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  // Close mobile menu on Escape or outside click
  useEffect(() => {
    if (!mobileMenuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        mobileToggleRef.current?.focus();
      }
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target || wrapperRef.current?.contains(target)) return;
      setMobileMenuOpen(false);
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="pointer-events-none sticky top-3 z-30 mx-auto w-full max-w-6xl px-4 pt-3 sm:top-4 sm:px-6 sm:pt-4 lg:px-8">
      <div ref={wrapperRef} className="relative">
        <div className="pointer-events-auto grid grid-cols-[1fr_auto] items-center gap-3 rounded-full border border-[#E2E8F0]/90 bg-[#FFFFFF]/90 px-2.5 py-2 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.10),0_1px_3px_rgba(15,23,42,0.04)] backdrop-blur-md md:grid-cols-[1fr_auto_1fr] md:px-3.5 md:py-2">
          {/* Column 1 (Left): Brand Lockup */}
          <Link
            href="/"
            className="group flex min-w-0 items-center gap-2.5 justify-self-start rounded-full py-0.5 pl-0.5 pr-2 transition-opacity hover:opacity-85"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#BEF264] bg-[#ECFCCB] text-[#15803D] transition-transform duration-200 motion-safe:group-hover:scale-105"
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="truncate text-sm font-semibold tracking-tight text-[#0F172A] sm:text-[15px]">
              Teach, Don&apos;t Tell
            </span>
          </Link>

          {/* Column 2 (Center): Balanced Section Links */}
          <nav
            aria-label="Page sections"
            className="hidden items-center gap-1 justify-self-center md:flex"
          >
            {NAV_LINKS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => setActiveSection(item.id)}
                  className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs transition-colors ${
                    isActive
                      ? 'bg-[#F1F5F9] font-semibold text-[#0F172A]'
                      : 'font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Column 3 (Right): Primary CTA + Mobile Section Drawer Trigger */}
          <div className="flex items-center gap-1.5 justify-self-end">
            <button
              ref={mobileToggleRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls={mobileMenuId}
              aria-label={
                mobileMenuOpen
                  ? 'Close section navigation'
                  : 'Open section navigation'
              }
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <Link
              href="/tutor"
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#15803D] px-4 py-1.5 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534]"
            >
              <span>Launch Tutor</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Mobile Floating Dropdown Sheet */}
        {mobileMenuOpen && (
          <nav
            id={mobileMenuId}
            aria-label="Mobile page sections"
            className="pointer-events-auto absolute inset-x-0 top-full mt-2 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF]/95 p-2 shadow-lg backdrop-blur-md md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs transition-colors ${
                      isActive
                        ? 'bg-[#F1F5F9] font-semibold text-[#0F172A]'
                        : 'font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}

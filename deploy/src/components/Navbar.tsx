import { NavLink } from 'react-router-dom';

function MicrochipLogo() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 transition-transform duration-300 ease-[var(--ease-enter)] group-hover:scale-105"
    >
      {/* Pins top & bottom */}
      <path
        d="M9.5 3.5V6.5M14 3.5V6.5M18.5 3.5V6.5M9.5 21.5V24.5M14 21.5V24.5M18.5 21.5V24.5"
        stroke="#38BDF8"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Pins left & right */}
      <path
        d="M3.5 9.5H6.5M3.5 14H6.5M3.5 18.5H6.5M21.5 9.5H24.5M21.5 14H24.5M21.5 18.5H24.5"
        stroke="#38BDF8"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Package body */}
      <rect
        x="6.5"
        y="6.5"
        width="15"
        height="15"
        rx="2.5"
        fill="#10243D"
        stroke="#BAE6FD"
        strokeWidth="1.35"
      />
      {/* Inner silicon die */}
      <rect
        x="10.25"
        y="10.25"
        width="7.5"
        height="7.5"
        rx="1.2"
        fill="#07111F"
        stroke="#38BDF8"
        strokeWidth="1.15"
      />
      {/* Pin-1 index dot */}
      <circle cx="14" cy="14" r="1.4" fill="#38BDF8" />
    </svg>
  );
}

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--nav-border)] glass-surface">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3.5 sm:px-8">
        <NavLink
          to="/"
          className="group flex shrink-0 items-center gap-2 sm:gap-3 rounded-lg py-1.5 pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-interactive)]"
        >
          <MicrochipLogo />
          <span
            className="whitespace-nowrap text-[13px] sm:text-[15px] font-semibold tracking-tight text-[var(--text-main)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Arduino UNO{' '}
            <span className="font-medium text-[var(--accent-interactive)]">
              Explorer
            </span>
          </span>
        </NavLink>

        <nav aria-label="Primary navigation" className="flex shrink-0 items-center gap-1 sm:gap-2">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              [
                'relative whitespace-nowrap px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors duration-200 ease-[var(--ease-enter)]',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-interactive)]',
                isActive
                  ? 'text-[var(--text-main)] bg-[rgba(56,189,248,0.1)] border border-[rgba(56,189,248,0.28)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[rgba(186,230,253,0.06)] border border-transparent',
              ].join(' ')
            }
          >
            Home
          </NavLink>

          <NavLink
            to="/virtual-lab"
            className={({ isActive }) =>
              [
                'relative whitespace-nowrap px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors duration-200 ease-[var(--ease-enter)]',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-interactive)]',
                isActive
                  ? 'text-[var(--text-main)] bg-[rgba(56,189,248,0.1)] border border-[rgba(56,189,248,0.28)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[rgba(186,230,253,0.06)] border border-transparent',
              ].join(' ')
            }
          >
            Virtual Lab
          </NavLink>
        </nav>
      </div>
    </header>
  );
}

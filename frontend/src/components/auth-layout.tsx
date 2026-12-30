import { FocusHeader } from "./focus-header";
import { GearTrain } from "./gear-train";

/** Every page where someone signs in, applies for an account or gets a new password: the logo, one form, and the gears below. */
export function AuthLayout({ name, logo, children }: { name: string; logo?: string | null; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-card">
      <FocusHeader name={name} logo={logo} className="enter" />
      <main id="main" className="flex-1 px-4 pb-12 sm:pt-4">{children}</main>
      <GearTrain className="h-28 shrink-0 sm:h-44 lg:h-56" />
    </div>
  );
}

/** Title, one line of help and the form, in a single column. `wide` is for the long application form. */
export function AuthPanel({ title, note, wide, children, foot }: { title: string; note?: React.ReactNode; wide?: boolean; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className={wide ? "mx-auto w-full max-w-3xl" : "mx-auto w-full max-w-[24rem]"}>
      <div className="enter [--i:2]"><h1 className="text-2xl sm:text-[1.75rem]">{title}</h1>{note && <p className="mt-1.5 text-muted">{note}</p>}</div>
      <div className="enter mt-7 [--i:4] [&_[type=submit]]:h-12 [&_[type=submit]]:text-base [&_input:not([type=file],[type=checkbox])]:h-12">{children}</div>
      {foot && <p className="enter mt-8 border-t pt-5 text-sm [--i:6]">{foot}</p>}
    </div>
  );
}

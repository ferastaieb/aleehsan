import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  intro: string;
  children?: ReactNode;
};

export default function PageHeader({ title, intro, children }: PageHeaderProps) {
  return (
    <header className="bg-brand-dark text-white">
      <div className="mx-auto max-w-6xl px-5 pb-8 pt-10 md:px-6 md:pt-14">
        <h1 className="text-4xl font-bold leading-tight md:text-5xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-white/80">{intro}</p>
        {children}
      </div>
    </header>
  );
}

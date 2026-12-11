import type { ReactNode } from "react";

type SectionHeadingProps = {
  id: string;
  eyebrow: string;
  title: string;
  children?: ReactNode;
};

export function SectionHeading({ id, eyebrow, title, children }: SectionHeadingProps) {
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <p className="text-label text-primary-soft">{eyebrow}</p>
      <h2 id={id} className="text-2xl leading-8 font-semibold tracking-tight text-balance md:text-[2rem] md:leading-10">
        {title}
      </h2>
      {children}
    </div>
  );
}

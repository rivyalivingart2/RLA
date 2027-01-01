import { HeadingWords, type HomeSectionProps } from "./section";

/** How ordering works: a real sequence, so it is numbered, along one gold line. */
export function Steps({ section: { texts } }: HomeSectionProps) {
  const steps = [
    { title: texts.step1Title, text: texts.step1Text },
    { title: texts.step2Title, text: texts.step2Text },
    { title: texts.step3Title, text: texts.step3Text },
  ];
  return (
    <section aria-labelledby="ordering" className="section">
      <div className="wrap grid gap-x-16 gap-y-8 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="reveal lg:sticky lg:top-32 lg:self-start">
          <h2 id="ordering">
            <HeadingWords texts={texts} />
          </h2>
          {texts.body ? <p className="mt-3 max-w-md text-muted">{texts.body}</p> : null}
        </div>
        <ol className="border-l border-line-strong">
          {steps.map((step, index) => (
            <li key={index} className="reveal relative pb-10 pl-8 last:pb-0 sm:pl-12">
              <span aria-hidden="true" className="absolute -left-px top-3 h-px w-5 bg-gold sm:w-8" />
              <p aria-hidden="true" className="font-serif text-(length:--text-h1) leading-none text-accent tabular-nums">
                {index + 1}
              </p>
              <h3 className="mt-3">{step.title}</h3>
              <p className="mt-2 max-w-lg text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

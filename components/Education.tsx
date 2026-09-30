import Image from "next/image";
import campus from "@/public/campus.webp";
import { education, about } from "@/data/portfolio";

/* One screen, one photo. The school reads over the open sky top-left;
 * the short about sits bottom-right, where the tree line is already dark
 * enough to carry type without a panel over it. Nothing covers the tower.
 * The photo is dark at every hour it was taken, so the type over it is
 * fixed cream rather than themed. */

const OVER = "#f3f0e8";
const OVER_SOFT = "rgba(243, 240, 232, 0.74)";
const OVER_ACCENT = "#f08a62";

export default function Education() {
  return (
    <section
      id="about"
      className="campus relative isolate overflow-hidden border-b border-rule"
      style={{ scrollMarginTop: "5rem" }}
    >
      <Image
        src={campus}
        alt="BITS Pilani campus at dusk, the clock tower lit against a violet sky"
        fill
        sizes="100vw"
        className="-z-10 object-cover object-center"
      />

      {/* dark down the left for the school, and along the bottom for the
       * about — the tower sits in the gap between them */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(100deg, rgba(10,8,14,0.9) 0%, rgba(10,8,14,0.62) 28%, rgba(10,8,14,0.12) 52%, rgba(10,8,14,0) 72%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(to top, rgba(10,8,14,0.88) 0%, rgba(10,8,14,0.5) 26%, rgba(10,8,14,0) 58%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-20"
        style={{ background: "linear-gradient(to bottom, var(--paper), transparent)" }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-16"
        style={{ background: "linear-gradient(to top, var(--paper), transparent)" }}
      />

      <div className="mx-auto flex min-h-[580px] max-w-[1120px] flex-col justify-between gap-12 px-5 py-16 md:min-h-[620px] md:px-10 md:py-20">
        <div>
          <p className="stamp mb-5" style={{ color: OVER_ACCENT }}>
            {education.stamp}
          </p>

          <h2
            className="display max-w-[9ch] text-[clamp(2.8rem,8vw,5rem)] leading-[0.94]"
            style={{ color: OVER }}
          >
            {education.school}
          </h2>

          <div className="mt-6 flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <span className="stamp" style={{ color: OVER }}>
              {education.degree}
            </span>
            <span className="stamp" style={{ color: OVER_ACCENT }}>
              {education.period}
            </span>
          </div>

          <p className="mt-6 max-w-[42ch] text-[16px] leading-relaxed" style={{ color: OVER_SOFT }}>
            {education.note}
          </p>
        </div>

        {/* bottom right, on the tree line, no panel */}
        <div className="max-w-[36ch] md:ml-auto">
          <p className="stamp mb-3.5" style={{ color: OVER_ACCENT }}>
            {about.stamp}
          </p>
          <p className="text-[15.5px] leading-relaxed" style={{ color: OVER }}>
            {about.text}
          </p>

          <p className="mt-5 text-[15px] leading-snug" style={{ color: OVER_SOFT }}>
            {about.now}
          </p>

          <p className="marginalia mt-3 text-[17px]" style={{ color: OVER_SOFT }}>
            Also: {about.interests}
          </p>
        </div>

      </div>
    </section>
  );
}

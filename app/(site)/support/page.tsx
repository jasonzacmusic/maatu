import type { Metadata } from "next";
import Link from "next/link";
import { SCHOOL, shareTags } from "@/lib/site";

const DESCRIPTION =
  "Help with Maatu voice calls, microphone permissions, audio playback and feedback. Contact Nathaniel School of Music.";

export const metadata: Metadata = {
  title: "Support",
  description: DESCRIPTION,
  alternates: { canonical: "/support" },
  ...shareTags({ title: "Support", description: DESCRIPTION, path: "/support" }),
};

export default function SupportPage() {
  return (
    <article className="site-page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Maatu</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Support</span>
      </nav>
      <header>
        <h1>Maatu Support</h1>
        <p className="lede">
          Need help with a voice call, microphone setup, or a phrase in Kannada, Hindi, Tamil, Malayalam, Telugu, Bengali, or French? We are happy to help.
        </p>
      </header>

      <section className="site-section">
        <h2>Quick checks</h2>
        <div className="prose">
          <p>
            <strong>Microphone not heard:</strong> Make sure microphone permission is allowed for Maatu in your phone settings or browser address bar. On a computer, check the microphone picker inside a call if an external audio interface or virtual device is selected.
          </p>
          <p>
            <strong>No sound from the teacher:</strong> Check that your phone is not on silent mode or connected to an unused Bluetooth device, and tap the screen once if audio playback asks to unlock.
          </p>
          <p>
            <strong>Offline use:</strong> You can browse the course and build sentences while offline, though live voice calls, Hear it audio, and sentence checks require an internet connection.
          </p>
        </div>
      </section>

      <section className="site-section">
        <h2>Contact us</h2>
        <div className="prose">
          <p>
            Email <a href="mailto:music@nathanielschool.com">music@nathanielschool.com</a> with the language you were practising, your device (iPhone, Android, Mac, or Windows), and what happened.
          </p>
          <p>
            Maatu is built by{" "}
            <a href={SCHOOL.url} rel="noopener">
              {SCHOOL.name}
            </a>
            , Bengaluru, India.
          </p>
        </div>
      </section>
    </article>
  );
}

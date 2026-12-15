import type { Metadata } from "next";
import Link from "next/link";
import { SCHOOL, shareTags } from "@/lib/site";

const DESCRIPTION =
  "How Maatu handles microphone audio, local practice progress and session feedback. No account, no ads and no personal tracking.";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  ...shareTags({ title: "Privacy Policy", description: DESCRIPTION, path: "/privacy" }),
};

export default function PrivacyPage() {
  return (
    <article className="site-page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Maatu</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Privacy Policy</span>
      </nav>
      <header>
        <h1>Privacy Policy</h1>
        <p className="lede">
          Maatu is built by {SCHOOL.name} in Bengaluru, India. You can use Maatu without creating an account, giving your name, or sharing an email address.
        </p>
      </header>

      <section className="site-section">
        <h2>What Maatu collects</h2>
        <div className="prose">
          <p>
            <strong>No account required.</strong> Maatu does not ask for your name, email address, phone number, or location.
          </p>
          <p>
            <strong>Microphone audio during live calls and speech checks.</strong> When you start a voice call or tap the microphone in Build, your audio is streamed securely over HTTPS/WebRTC to generate speech recognition, an AI teacher reply, and spoken audio. Maatu never accesses your microphone in the background or when you are not in a call or recording.
          </p>
          <p>
            <strong>Practice progress on your device.</strong> Your chosen language, completed lessons, saved phrases, and voice preferences are stored locally in your browser or app storage.
          </p>
          <p>
            <strong>Anonymous session feedback.</strong> After a voice call, Maatu may save the call transcript, duration, and coach notes under a random anonymous device identifier so you can view your speaking minutes in the Progress tab.
          </p>
          <p>
            <strong>Reports you send.</strong> If you report an AI reply in the iPhone or Android app, we save your note and the teacher&rsquo;s recent replies from that call so our team can review them.
          </p>
        </div>
      </section>

      <section className="site-section">
        <h2>Services that power live speech</h2>
        <div className="prose">
          <p>
            To run live voice conversations and sentence checks, Maatu sends only the audio or sentence text needed for that turn to our infrastructure providers: LiveKit (real-time audio transport), Sarvam AI (Indian language speech-to-text and text-to-speech), Google Gemini (language coaching and feedback), and Neon (anonymous session stats storage).
          </p>
          <p>
            The iPhone and Android apps ask for your permission before sending anything to these AI services. You can change your choice at any time under <strong>Settings &rarr; AI voice services</strong>.
          </p>
          <p>
            Maatu does not show third-party ads, does not sell data, and does not use cross-app tracking.
          </p>
        </div>
      </section>

      <section className="site-section">
        <h2>Deleting your data</h2>
        <div className="prose">
          <p>
            You can clear your saved phrases, completed lessons, and local device identifier at any time inside Maatu under <strong>Settings &rarr; Clear local practice data</strong>. If you would also like any anonymous session reports removed from our server, email{" "}
            <a href="mailto:music@nathanielschool.com">music@nathanielschool.com</a>.
          </p>
        </div>
      </section>

      <section className="site-section">
        <h2>Contact</h2>
        <div className="prose">
          <p>
            Questions about privacy? Write to{" "}
            <a href="mailto:music@nathanielschool.com">music@nathanielschool.com</a> or visit{" "}
            <a href={SCHOOL.url} rel="noopener">
              {SCHOOL.name}
            </a>
            .
          </p>
          <p>Last updated: December 2026.</p>
        </div>
      </section>
    </article>
  );
}
